import type {
  EventStatEffect,
  GameState,
  ShowBookingDecision,
  ShowReport,
  TransactionEntry,
  WeeklyDecisions,
  WeeklyHeadline,
} from '../types';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  getArtistCityPopularity,
  getCollabCost,
  getTourCost,
  recordArtistRecentShow,
  recordArtistShowImpact,
  syncArtistCachetWithDraw,
} from './artistEcosystem';
import { isArtistUnlocked } from './artistUnlocks';
import { getCityById, getExtraGigById } from './dataLoader';
import {
  CONCESSION_CONFIG,
  ECONOMY_CONFIG,
  LEGAL_AND_ARREST_CONFIG,
  PROMOTION_TIERS,
  SHOW_MIN_ESCALAFON_BY_TIER,
  SPONSOR_CATALOG,
  STUDY_CATALOG,
  canEnrollStudy,
  computeLaunderNet,
  estimateConcessionNetProfit,
  getArtistSigningCost,
  getMaxBarConcessions,
  getMaxWeeklyShows,
  getSeasonForWeek,
  rollLuckFactor,
} from './economyConfig';
import { advanceNarrativeChainAfterChoice, tickNarrativeChains } from './narrativeChains';
import { NPC_ALLIANCE_CONFIG, recordOwnerMemory } from './npcCompetition';
import { evaluateEscalafonPromotion, getDominantSpecialization } from './progression';
import { evaluateAmbushAndHardGameOver, evaluateRaidCheck, triggerArrest } from './riskResolver';
import { createSeededRng, deriveSeed, rollRange } from './rng';
import {
  canBookShow,
  computeRivalPressurePct,
  normalizeBookingDays,
  resolveShow,
} from './showResolver';
import { runWorldEngineTick } from './worldEngine';

const MAX_TRANSACTION_LOG = 180;

function cloneState(state: GameState): GameState {
  return JSON.parse(JSON.stringify(state)) as GameState;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function applyStatEffect(
  state: GameState,
  effect: EventStatEffect | undefined,
  addTx: (entry: Omit<TransactionEntry, 'id' | 'week'>) => void,
  cause: string,
): void {
  if (!effect) return;
  if (typeof effect.plata === 'number' && effect.plata !== 0) {
    state.whiteCash += effect.plata;
    addTx({
      origin: effect.plata >= 0 ? 'evento_ciudad' : 'caja_blanca',
      destination: effect.plata >= 0 ? 'caja_blanca' : 'evento_ciudad',
      category: 'evento',
      amount: effect.plata,
      currency: 'white',
      cause,
    });
  }
  if (typeof effect.energia === 'number') {
    state.energy = clamp(state.energy + effect.energia, 0, state.maxEnergy);
  }
  if (typeof effect.reputacion === 'number') {
    state.reputacion = clamp(state.reputacion + effect.reputacion, 0, 100);
  }
  if (typeof effect.calle === 'number') {
    state.calle = clamp(state.calle + effect.calle, ECONOMY_CONFIG.recoveryFloorCalleMin, 100);
  }
  if (typeof effect.playerHeat === 'number') {
    state.playerHeat = clamp(state.playerHeat + effect.playerHeat, 0, 100);
  }
  if (typeof effect.hype === 'number') {
    state.hype = clamp(state.hype + effect.hype, 0, 100);
  }
}

/**
 * Pure, deterministic weekly turn resolver.
 * Energy now persists across weeks: actions deduct real energy and only recover
 * partially at end of week (or fully when resting).
 */
export function resolveWeek(inputState: GameState, decisions: WeeklyDecisions): GameState {
  if (inputState.isDead) {
    return cloneState(inputState);
  }

  const state = cloneState(inputState);
  const currentWeek = state.week;
  const headlines: WeeklyHeadline[] = [];
  let txSeq = 0;

  const addTx = (entry: Omit<TransactionEntry, 'id' | 'week'>): void => {
    txSeq += 1;
    state.transactionLog.unshift({
      ...entry,
      id: `tx_w${currentWeek}_${txSeq}`,
      week: currentWeek,
    });
  };

  // Start turn with persisted energy (clamped) and clear this week's show reports
  state.energy = clamp(state.energy, 0, state.maxEnergy);
  state.lastWeekShowReports = [];

  // Toggle lawyer / accountant retainers
  if (decisions.toggleLawyer) {
    state.hasLawyer = !state.hasLawyer;
  }
  if (decisions.toggleAccountant) {
    state.hasAccountant = !state.hasAccountant;
  }
  if (decisions.securityLevelDelta) {
    state.securityLevel = clamp(state.securityLevel + decisions.securityLevelDelta, 0, 3);
  }

  // Voluntary bail payment if imprisoned
  if (state.prisonWeeksRemaining > 0 && decisions.payBail) {
    const bailCost = LEGAL_AND_ARREST_CONFIG.bailBaseCost * Math.max(1, state.prisonWeeksRemaining);
    if (state.whiteCash >= bailCost) {
      state.whiteCash -= bailCost;
      state.prisonWeeksRemaining = 0;
      addTx({
        origin: 'caja_blanca',
        destination: 'fianza_judicial',
        category: 'legal',
        amount: -bailCost,
        currency: 'white',
        cause: 'Pago de fianza para salida anticipada',
      });
      headlines.push({
        id: `hl_bail_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'oportunidad',
        text: 'Pagaste la fianza y recuperaste la libertad de inmediato.',
      });
    }
  }

  // Prison turn path
  if (state.prisonWeeksRemaining > 0) {
    state.prisonWeeksRemaining -= 1;
    state.energy = clamp(state.energy + 45, 0, state.maxEnergy);
    state.playerHeat = Math.max(0, state.playerHeat - ECONOMY_CONFIG.playerHeatDecayPerWeek * 2);

    const eff = state.hasLawyer
      ? LEGAL_AND_ARREST_CONFIG.remoteMgmtEfficiencyWithLawyer
      : LEGAL_AND_ARREST_CONFIG.remoteMgmtEfficiencyWithoutLawyer;

    const remoteBarNet = Math.round(
      estimateConcessionNetProfit(state.reputacion, state.barConcessions, state.studiesCompleted) * eff,
    );
    if (remoteBarNet !== 0) {
      state.whiteCash += remoteBarNet;
      addTx({
        origin: 'barra_remota',
        destination: 'caja_blanca',
        category: 'barra_concesion',
        amount: remoteBarNet,
        currency: 'white',
        cause: `Gestión remota de barras (${Math.round(eff * 100)}% eficiencia)`,
      });
    }

    const livingPrison = Math.round(ECONOMY_CONFIG.baseWeeklyLivingCost * 0.4);
    state.whiteCash -= livingPrison;
    addTx({
      origin: 'caja_blanca',
      destination: 'gastos_penal',
      category: 'vida',
      amount: -livingPrison,
      currency: 'white',
      cause: 'Gastos mínimos durante detención',
    });

    if (state.debt > 0) {
      const interest = Math.round(state.debt * ECONOMY_CONFIG.weeklyDebtInterestRate);
      state.debt += interest;
    }

    if (state.prisonWeeksRemaining === 0) {
      headlines.push({
        id: `hl_released_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'oportunidad',
        text: 'Saliste en libertad. Tu oficio, tus estudios y el rebusque base siguen disponibles.',
      });
    } else {
      headlines.push({
        id: `hl_in_prison_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: `Seguís detenido (${state.prisonWeeksRemaining} sem. restante(s)).`,
      });
    }

    state.weeklyDigest = runWorldEngineTick(state, headlines);
    state.week += 1;
    state.year = Math.ceil(state.week / 52);
    state.season = getSeasonForWeek(state.week);
    state.transactionLog = state.transactionLog.slice(0, MAX_TRANSACTION_LOG);
    return state;
  }

  // Optional travel between cities
  if (
    decisions.travelToCityId &&
    decisions.travelToCityId !== state.activeCityId &&
    getCityById(decisions.travelToCityId) &&
    state.whiteCash >= ECONOMY_CONFIG.travelCost
  ) {
    state.whiteCash -= ECONOMY_CONFIG.travelCost;
    state.activeCityId = decisions.travelToCityId;
    const targetCity = getCityById(decisions.travelToCityId);
    addTx({
      origin: 'caja_blanca',
      destination: 'logistica_viaje',
      category: 'vida',
      amount: -ECONOMY_CONFIG.travelCost,
      currency: 'white',
      cause: `Viaje a plaza ${targetCity?.nombre ?? decisions.travelToCityId}`,
    });
    headlines.push({
      id: `hl_travel_${currentWeek}`,
      week: currentWeek,
      cityId: state.activeCityId,
      severity: 'info',
      text: `Desembarcaste en ${targetCity?.nombre ?? decisions.travelToCityId} para explorar nuevas fechas.`,
    });
  }

  // Loan / Debt repayment
  if (decisions.takeLoanAmount && decisions.takeLoanAmount > 0) {
    const maxLoan = ECONOMY_CONFIG.maxLoanByEscalafon * state.escalafon;
    const allowed = Math.max(0, Math.min(decisions.takeLoanAmount, maxLoan - state.debt));
    if (allowed > 0) {
      state.whiteCash += allowed;
      state.debt += allowed;
      addTx({
        origin: 'prestamista_local',
        destination: 'caja_blanca',
        category: 'deuda',
        amount: allowed,
        currency: 'white',
        cause: 'Préstamo de capital de trabajo (4% semanal)',
      });
    }
  }

  if (decisions.payDebtAmount && decisions.payDebtAmount > 0 && state.debt > 0) {
    const payment = Math.min(decisions.payDebtAmount, state.debt, Math.max(0, state.whiteCash));
    if (payment > 0) {
      state.whiteCash -= payment;
      state.debt -= payment;
      addTx({
        origin: 'caja_blanca',
        destination: 'prestamista_local',
        category: 'deuda',
        amount: -payment,
        currency: 'white',
        cause: 'Cancelación parcial/total de deuda',
      });
    }
  }

  // Smart informal cash / laundering (0% fee up to freeInformalLaunderWeeklyCap)
  if (decisions.launderAmount && decisions.launderAmount > 0 && state.blackCash > 0) {
    const gross = Math.min(decisions.launderAmount, state.blackCash);
    const { netClean, feePaid, taxedPart } = computeLaunderNet(gross, state.hasAccountant);
    state.blackCash -= gross;
    state.whiteCash += netClean;
    state.playerHeat = Math.max(0, state.playerHeat - 2);
    addTx({
      origin: 'caja_negra',
      destination: 'caja_blanca',
      category: 'legal',
      amount: netClean,
      currency: 'white',
      cause:
        taxedPart === 0
          ? `Efectivo pasado a caja sin comisión (monto chico ≤ $${ECONOMY_CONFIG.freeInformalLaunderWeeklyCap.toLocaleString('es-AR')})`
          : `Blanqueo (${state.hasAccountant ? 'con contador' : 'informal'}), comisión $${feePaid.toLocaleString('es-AR')}`,
    });
  }

  // Rest flag info (applied at end of week for full energy recovery)
  if (decisions.restThisWeek) {
    state.playerHeat = Math.max(0, state.playerHeat - 6);
    state.rightHandLoyalty = clamp(state.rightHandLoyalty + 2, 0, 100);
    headlines.push({
      id: `hl_rest_${currentWeek}`,
      week: currentWeek,
      cityId: state.activeCityId,
      severity: 'info',
      text: 'Te tomaste la semana más tranqui: recargás energía a fondo y bajás el Cobanímetro.',
    });
  }

  // Base legal shift income (anti-soft-lock floor)
  if (decisions.workBaseShift) {
    if (state.energy >= ECONOMY_CONFIG.baseShiftEnergyCost || state.whiteCash < ECONOMY_CONFIG.baseWeeklyLivingCost) {
      const rng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'base_shift'));
      const baseWage = ECONOMY_CONFIG.wageByEscalafon[state.escalafon] ?? ECONOMY_CONFIG.baseLegalGigPay;
      const pay = Math.round(baseWage * rollRange(rng, 0.92, 1.08));
      state.whiteCash += pay;
      state.energy = clamp(state.energy - ECONOMY_CONFIG.baseShiftEnergyCost, 0, state.maxEnergy);
      if (state.reputacion < 35) {
        state.reputacion = clamp(state.reputacion + 1, 0, 35);
      }
      state.specialization.magnate = clamp(state.specialization.magnate + 1, 0, 100);
      addTx({
        origin: 'empleo_noche',
        destination: 'caja_blanca',
        category: 'sueldo',
        amount: pay,
        currency: 'white',
        cause: `Turno base semanal (escalafón ${state.escalafon})`,
      });
    } else {
      headlines.push({
        id: `hl_shift_tired_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: 'No te alcanzó la energía para meter el turno base completo.',
      });
    }
  }

  // Extra gig execution
  let arrestHintTier: 1 | 2 | 3 | 4 = 1;
  let extraGigBustTriggered = false;
  if (decisions.extraGigId) {
    const gig = getExtraGigById(decisions.extraGigId);
    if (
      gig &&
      state.escalafon >= gig.minEscalafon &&
      state.streetTier >= gig.streetTierRequired
    ) {
      if (state.energy >= gig.energyCost) {
        const rng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, `gig_${gig.id}`));
        const payout = Math.round(rollRange(rng, gig.payout.min, gig.payout.max));
        state.energy = clamp(state.energy - gig.energyCost, 0, state.maxEnergy);

        const isLegal = gig.category === 'legal_hustle';
        if (isLegal) {
          state.whiteCash += payout;
          addTx({
            origin: gig.title,
            destination: 'caja_blanca',
            category: 'rebusque',
            amount: payout,
            currency: 'white',
            cause: `Rebusque legal: ${gig.title}`,
          });
        } else {
          state.blackCash += payout;
          state.specialization.titiritero = clamp(state.specialization.titiritero + 2, 0, 100);
          addTx({
            origin: gig.title,
            destination: 'caja_negra',
            category: 'rebusque',
            amount: payout,
            currency: 'black',
            cause: `Rebusque en efectivo: ${gig.title}`,
          });
        }

        if (gig.streetTierGain > 0) {
          state.streetTier = clamp(state.streetTier + gig.streetTierGain, 0, 4);
        }
        if (gig.deltas.calle) {
          state.calle = clamp(state.calle + gig.deltas.calle, ECONOMY_CONFIG.recoveryFloorCalleMin, 100);
        }
        if (gig.deltas.reputacion) {
          const repCap = isLegal && gig.deltas.reputacion > 0 ? 42 : 100;
          if (gig.deltas.reputacion < 0 || state.reputacion < repCap) {
            state.reputacion = clamp(state.reputacion + gig.deltas.reputacion, 0, repCap);
          }
        }
        if (gig.deltas.hype) {
          const hypeCap = isLegal && gig.deltas.hype > 0 ? 32 : 100;
          if (gig.deltas.hype < 0 || state.hype < hypeCap) {
            state.hype = clamp(state.hype + gig.deltas.hype, 0, hypeCap);
          }
        }
        if (gig.deltas.playerHeat) {
          state.playerHeat = clamp(state.playerHeat + gig.deltas.playerHeat, 0, 100);
        }

        if (gig.bustRisk.chance > 0) {
          const lawyerCut = state.hasLawyer ? 0.65 : 1;
          if (rng() < gig.bustRisk.chance * lawyerCut) {
            state.playerHeat = clamp(state.playerHeat + gig.bustRisk.heatSpike, 0, 100);
            arrestHintTier = gig.bustRisk.prisonTier;
            extraGigBustTriggered = true;
            triggerArrest(
              state,
              gig.bustRisk.prisonTier,
              addTx,
              headlines,
              `Te engancharon en "${gig.title}"`,
            );
          }
        }
      } else {
        headlines.push({
          id: `hl_gig_tired_${currentWeek}`,
          week: currentWeek,
          cityId: state.activeCityId,
          severity: 'alerta',
          text: `Quedaste corto de energía para hacer "${gig.title}".`,
        });
      }
    }
  }

  // Buy bar concession (capped by escalafon)
  if (
    decisions.buyBarConcession &&
    state.whiteCash >= CONCESSION_CONFIG.acquisitionCost &&
    state.barConcessions < getMaxBarConcessions(state.escalafon)
  ) {
    state.whiteCash -= CONCESSION_CONFIG.acquisitionCost;
    state.barConcessions += 1;
    state.specialization.magnate = clamp(state.specialization.magnate + 6, 0, 100);
    addTx({
      origin: 'caja_blanca',
      destination: 'concesion_barra',
      category: 'compra_activo',
      amount: -CONCESSION_CONFIG.acquisitionCost,
      currency: 'white',
      cause: `Compra de concesión de barra #${state.barConcessions}`,
    });
    headlines.push({
      id: `hl_bar_buy_${currentWeek}`,
      week: currentWeek,
      cityId: state.activeCityId,
      severity: 'oportunidad',
      text: `Cerraste una nueva concesión de barra (total: ${state.barConcessions}).`,
    });
  }

  // Weekly income from bar concessions
  if (state.barConcessions > 0) {
    const rng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'bar_concessions'));
    const luck = rollLuckFactor(rng, ECONOMY_CONFIG);
    const baseNet = estimateConcessionNetProfit(
      state.reputacion,
      state.barConcessions,
      state.studiesCompleted,
    );
    const netBar = Math.round(baseNet * luck);
    state.whiteCash += netBar;
    addTx({
      origin: 'barras_concesionadas',
      destination: 'caja_blanca',
      category: 'barra_concesion',
      amount: netBar,
      currency: 'white',
      cause: `Balance neto de ${state.barConcessions} barra(s) (suerte ${luck.toFixed(2)}x)`,
    });
  }

  // Unlock a neighborhood sponsor
  if (decisions.unlockSponsorId && !state.unlockedSponsorIds.includes(decisions.unlockSponsorId)) {
    const sponsor = SPONSOR_CATALOG.find((s) => s.id === decisions.unlockSponsorId);
    if (
      sponsor &&
      state.whiteCash >= sponsor.unlockCost &&
      state.calle >= sponsor.minCalle &&
      state.reputacion >= sponsor.minReputacion &&
      state.escalafon >= (sponsor.minEscalafon ?? 1)
    ) {
      state.whiteCash -= sponsor.unlockCost;
      state.unlockedSponsorIds.push(sponsor.id);
      addTx({
        origin: 'caja_blanca',
        destination: sponsor.name,
        category: 'auspicio',
        amount: -sponsor.unlockCost,
        currency: 'white',
        cause: `Acuerdo de auspicio con ${sponsor.name}`,
      });
      headlines.push({
        id: `hl_sponsor_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'oportunidad',
        text: `¡Cerraste auspicio con ${sponsor.name}! (+${sponsor.hypeBonusPct}% Hype y bono en tus fechas).`,
      });
    }
  }

  // Sign a free-agent artist to player's roster
  if (decisions.signArtistId && !state.signedArtistIds.includes(decisions.signArtistId)) {
    const artist = state.artists.find((a) => a.id === decisions.signArtistId);
    if (
      artist &&
      isArtistUnlocked(artist) &&
      artist.rosterOwnerId === null &&
      artist.stage !== 'retirado'
    ) {
      const signCost = getArtistSigningCost(artist, state.studiesCompleted);
      if (state.whiteCash >= signCost) {
        state.whiteCash -= signCost;
        state.signedArtistIds.push(artist.id);
        artist.rosterOwnerId = 'player';
        artist.contractWeeksLeft = ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks;
        state.specialization.titiritero = clamp(state.specialization.titiritero + 6, 0, 100);
        addTx({
          origin: 'caja_blanca',
          destination: artist.name,
          category: 'compra_activo',
          amount: -signCost,
          currency: 'white',
          cause: `Firma exclusiva de ${artist.name} (${artist.contractWeeksLeft} sem.)`,
        });
        state.careerHistory.push(`Semana ${currentWeek}: Firmaste a ${artist.name} en tu roster.`);
        headlines.push({
          id: `hl_sign_${currentWeek}`,
          week: currentWeek,
          cityId: state.activeCityId,
          severity: 'oportunidad',
          text: `¡Firmaste a ${artist.name}! Descuento fuerte en cachet y regalías semanales.`,
        });
      }
    }
  }

  // Phase 2: Regional tour for a signed artist
  if (decisions.tourArtistId && decisions.tourTargetCityId) {
    const artist = state.artists.find((a) => a.id === decisions.tourArtistId);
    const targetCity = getCityById(decisions.tourTargetCityId);
    const onCooldown =
      typeof artist?.lastTourWeek === 'number' &&
      currentWeek - artist.lastTourWeek < ARTIST_ECOSYSTEM_CONFIG.tourCooldownWeeks;
    const conflictingNpcForTour =
      artist &&
      state.owners.some(
        (o) =>
          !o.relationshipMemory?.allianceActive &&
          o.scheduledShow?.week === currentWeek &&
          o.scheduledShow.artistId === artist.id,
      );
    if (
      artist &&
      targetCity &&
      isArtistUnlocked(artist) &&
      state.signedArtistIds.includes(artist.id) &&
      artist.stage !== 'retirado' &&
      !onCooldown &&
      !conflictingNpcForTour &&
      (artist.energy ?? 100) >= ARTIST_ECOSYSTEM_CONFIG.minEnergyToBook
    ) {
      const tourCost = getTourCost(artist);
      if (
        state.whiteCash >= tourCost &&
        state.energy >= ARTIST_ECOSYSTEM_CONFIG.tourEnergyCost
      ) {
        state.whiteCash -= tourCost;
        state.energy = clamp(state.energy - ARTIST_ECOSYSTEM_CONFIG.tourEnergyCost, 0, state.maxEnergy);
        artist.energy = clamp((artist.energy ?? 100) - ARTIST_ECOSYSTEM_CONFIG.tourArtistEnergyCost, 0, 100);
        const pulse = state.cityPulse[targetCity.id];
        const trendMult = pulse?.activeTrend === artist.primaryGenre ? 1.25 : 1.0;
        const tourRng = createSeededRng(
          deriveSeed(state.rngSeed, currentWeek, `tour_${artist.id}_${targetCity.id}`),
        );
        const tasteFactor =
          0.75 + ((targetCity.gustos_musicales[artist.primaryGenre] ?? 40) / 100) * 0.45;
        const popFactor = 0.85 + (getArtistCityPopularity(artist, targetCity.id) / 100) * 0.3;
        const demandFactor = pulse?.demandIndex ?? 1.0;
        const luck = rollRange(tourRng, 0.82, 1.22);
        const gross = Math.round(
          artist.cachet * 0.44 * tasteFactor * popFactor * demandFactor * trendMult * luck,
        );
        state.whiteCash += gross;
        artist.lastTourWeek = currentWeek;
        artist.showsPlayed = (artist.showsPlayed ?? 0) + 1;
        recordArtistRecentShow(artist, {
          week: currentWeek,
          cityId: targetCity.id,
          venueId: `tour_${targetCity.id}`,
          attendance: Math.round(250 * tasteFactor * popFactor * luck),
          capacity: 300,
          soldOut: luck >= 1.15 && demandFactor >= 1.05,
        });
        artist.popularityByCity = {
          ...(artist.popularityByCity ?? {}),
          [targetCity.id]: clamp(
            getArtistCityPopularity(artist, targetCity.id) +
              ARTIST_ECOSYSTEM_CONFIG.tourPopularityGain,
            0,
            100,
          ),
        };
        artist.fanLoyalty = clamp((artist.fanLoyalty ?? 50) + 4, 0, 100);
        state.hype = clamp(state.hype + 3, 0, 100);
        state.specialization.idolo = clamp(state.specialization.idolo + 4, 0, 100);
        addTx({
          origin: `gira_${targetCity.id}`,
          destination: 'caja_blanca',
          category: 'show_taquilla',
          amount: gross - tourCost,
          currency: 'white',
          cause: `Gira de ${artist.name} por ${targetCity.nombre} (suerte ${luck.toFixed(2)}x)`,
        });
        headlines.push({
          id: `hl_tour_${artist.id}_${currentWeek}`,
          week: currentWeek,
          cityId: targetCity.id,
          severity: gross >= tourCost ? 'oportunidad' : 'info',
          text: `${artist.name} giró por ${targetCity.nombre} (${gross >= tourCost ? '+' : ''}$${(gross - tourCost).toLocaleString('es-AR')}, +${ARTIST_ECOSYSTEM_CONFIG.tourPopularityGain} pop.).`,
        });
      }
    }
  }

  // Phase 2: Collaboration / joint single between two active unlocked artists (with cooldown)
  if (decisions.collabArtistIds && decisions.collabArtistIds[0] !== decisions.collabArtistIds[1]) {
    const [idA, idB] = decisions.collabArtistIds;
    const artA = state.artists.find((a) => a.id === idA);
    const artB = state.artists.find((a) => a.id === idB);
    const aOnCooldown =
      typeof artA?.lastCollabWeek === 'number' &&
      currentWeek - artA.lastCollabWeek < ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks;
    const bOnCooldown =
      typeof artB?.lastCollabWeek === 'number' &&
      currentWeek - artB.lastCollabWeek < ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks;
    if (
      artA &&
      artB &&
      isArtistUnlocked(artA) &&
      isArtistUnlocked(artB) &&
      artA.stage !== 'retirado' &&
      artB.stage !== 'retirado' &&
      !aOnCooldown &&
      !bOnCooldown
    ) {
      const collabCost = getCollabCost(artA, artB, state.signedArtistIds);
      if (
        state.whiteCash >= collabCost &&
        state.energy >= ARTIST_ECOSYSTEM_CONFIG.collabEnergyCost
      ) {
        state.whiteCash -= collabCost;
        state.energy = clamp(
          state.energy - ARTIST_ECOSYSTEM_CONFIG.collabEnergyCost,
          0,
          state.maxEnergy,
        );
        artA.lastCollabWeek = currentWeek;
        artB.lastCollabWeek = currentWeek;
        for (const [primary, other] of [
          [artA, artB],
          [artB, artA],
        ] as const) {
          primary.drawPower = clamp(
            primary.drawPower + ARTIST_ECOSYSTEM_CONFIG.collabDrawGain,
            25,
            98,
          );
          syncArtistCachetWithDraw(primary);
          primary.fanLoyalty = clamp(
            (primary.fanLoyalty ?? 50) + ARTIST_ECOSYSTEM_CONFIG.collabLoyaltyGain,
            0,
            100,
          );
          primary.popularityByCity = {
            ...(primary.popularityByCity ?? {}),
            [other.homeCityId]: clamp(
              getArtistCityPopularity(primary, other.homeCityId) +
                ARTIST_ECOSYSTEM_CONFIG.collabPopularityGain,
              0,
              100,
            ),
          };
        }
        state.hype = clamp(state.hype + 5, 0, 100);
        state.specialization.idolo = clamp(state.specialization.idolo + 5, 0, 100);
        addTx({
          origin: 'caja_blanca',
          destination: 'produccion_musical',
          category: 'estudio',
          amount: -collabCost,
          currency: 'white',
          cause: `Colaboración: ${artA.name} x ${artB.name}`,
        });
        headlines.push({
          id: `hl_collab_${currentWeek}`,
          week: currentWeek,
          cityId: state.activeCityId,
          severity: 'oportunidad',
          text: `¡Estreno! ${artA.name} y ${artB.name} sacaron tema juntos y cruzaron públicos.`,
        });
      }
    }
  }

  // Phase 2: Scouting — accelerate next hidden band debut or boost local emerging growth
  if (decisions.scoutArtist) {
    if (
      state.whiteCash >= ARTIST_ECOSYSTEM_CONFIG.scoutCost &&
      state.energy >= ARTIST_ECOSYSTEM_CONFIG.scoutEnergyCost
    ) {
      state.whiteCash -= ARTIST_ECOSYSTEM_CONFIG.scoutCost;
      state.energy = clamp(
        state.energy - ARTIST_ECOSYSTEM_CONFIG.scoutEnergyCost,
        0,
        state.maxEnergy,
      );
      const nextHidden = state.artists
        .filter(
          (a) =>
            !isArtistUnlocked(a) &&
            a.unlock?.visibility === 'hidden_until_unlock' &&
            typeof a.unlock.minWeek === 'number',
        )
        .sort((a, b) => (a.unlock?.minWeek ?? 999) - (b.unlock?.minWeek ?? 999))[0];

      if (nextHidden && nextHidden.unlock) {
        nextHidden.unlock.minWeek = Math.max(
          currentWeek,
          (nextHidden.unlock.minWeek ?? currentWeek) - ARTIST_ECOSYSTEM_CONFIG.scoutWeeksAdvance,
        );
        addTx({
          origin: 'caja_blanca',
          destination: 'scouting_under',
          category: 'contacto',
          amount: -ARTIST_ECOSYSTEM_CONFIG.scoutCost,
          currency: 'white',
          cause: `Scouting: adelantaste el radar de ${nextHidden.name}`,
        });
        headlines.push({
          id: `hl_scout_${currentWeek}`,
          week: currentWeek,
          cityId: nextHidden.homeCityId,
          severity: 'info',
          text: `Tu scouting detectó movimiento fuerte en el under (debut cercano en ${nextHidden.homeCityId}).`,
        });
      } else {
        const localEmerging = state.artists.find(
          (a) =>
            isArtistUnlocked(a) &&
            a.stage === 'emergente' &&
            a.homeCityId === state.activeCityId,
        );
        if (localEmerging) {
          localEmerging.growthPotential = clamp(
            (localEmerging.growthPotential ?? 50) + ARTIST_ECOSYSTEM_CONFIG.scoutGrowthGain,
            25,
            100,
          );
          addTx({
            origin: 'caja_blanca',
            destination: localEmerging.name,
            category: 'contacto',
            amount: -ARTIST_ECOSYSTEM_CONFIG.scoutCost,
            currency: 'white',
            cause: `Desarrollo artístico de ${localEmerging.name}`,
          });
        }
      }
    }
  }

  // Purchase an existing venue (respects escalafón gate so ownership cannot bypass tier progression)
  if (decisions.purchaseVenueId) {
    const venue = state.venues.find((v) => v.id === decisions.purchaseVenueId);
    const prevOwner = venue ? state.owners.find((o) => o.id === venue.ownerId) : undefined;
    const baseMinEsc = venue ? SHOW_MIN_ESCALAFON_BY_TIER[venue.tier] : 1;
    const minEsc = prevOwner && prevOwner.playerTrust >= 65 ? Math.max(1, baseMinEsc - 1) : baseMinEsc;
    if (
      venue &&
      !state.ownedVenueIds.includes(venue.id) &&
      state.escalafon >= minEsc &&
      state.whiteCash >= venue.salePrice
    ) {
      state.whiteCash -= venue.salePrice;
      state.ownedVenueIds.push(venue.id);
      if (!state.primaryVenueId) state.primaryVenueId = venue.id;
      venue.ownerId = 'player';
      venue.status = venue.permitStatus === 'approved' ? 'open' : 'contested';
      state.specialization.magnate = clamp(state.specialization.magnate + 12, 0, 100);
      if (prevOwner) {
        prevOwner.cash += venue.salePrice;
        prevOwner.playerTrust = clamp(prevOwner.playerTrust + 8, 0, 100);
      }
      addTx({
        origin: 'caja_blanca',
        destination: prevOwner?.name ?? 'propietario',
        category: 'compra_activo',
        amount: -venue.salePrice,
        currency: 'white',
        cause: `Compra del local ${venue.name}`,
      });
      state.careerHistory.push(`Semana ${currentWeek}: Compraste ${venue.name} (${venue.neighborhood}).`);
      headlines.push({
        id: `hl_venue_buy_${currentWeek}`,
        week: currentWeek,
        cityId: venue.cityId,
        severity: 'oportunidad',
        text: `¡Cerraste la compra de ${venue.name} en ${venue.neighborhood}!`,
      });
    }
  }

  // Purchase an available lot (1 escalafón earlier than ready-made venue)
  if (decisions.purchaseLotId) {
    const lot = state.availableLots.find((l) => l.id === decisions.purchaseLotId);
    const minLotEsc = lot ? Math.max(1, SHOW_MIN_ESCALAFON_BY_TIER[lot.tier] - 1) : 1;
    if (lot && state.escalafon >= minLotEsc && state.whiteCash >= lot.salePrice) {
      state.whiteCash -= lot.salePrice;
      state.availableLots = state.availableLots.filter((l) => l.id !== lot.id);
      const newId = lot.id.replace(/^lot_/, 'owned_');
      state.venues.push({
        id: newId,
        cityId: lot.cityId,
        name: lot.name,
        neighborhood: lot.neighborhood,
        tier: lot.tier,
        capacity: lot.capacity,
        ownerId: 'player',
        status: lot.permitProgress >= 100 ? 'open' : 'contested',
        permitStatus: lot.permitProgress >= 100 ? 'approved' : 'conditional',
        priceMultiplier: lot.priceMultiplier,
        rentIndex: 0.7,
        neighborFriction: lot.neighborFriction,
        condition: 55,
        heat: lot.heat,
        preferredGenres: ['cuarteto', 'cumbia'],
        salePrice: Math.round(lot.salePrice * 1.15),
      });
      state.ownedVenueIds.push(newId);
      if (!state.primaryVenueId) state.primaryVenueId = newId;
      state.specialization.magnate = clamp(state.specialization.magnate + 8, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: 'escritura_lote',
        category: 'compra_activo',
        amount: -lot.salePrice,
        currency: 'white',
        cause: `Adquisición de lote: ${lot.name}`,
      });
      headlines.push({
        id: `hl_lot_buy_${currentWeek}`,
        week: currentWeek,
        cityId: lot.cityId,
        severity: 'oportunidad',
        text: `Adquiriste ${lot.name} para desarrollar tu próximo baile propio.`,
      });
    }
  }

  // Upgrade permit on conditional owned venue
  if (decisions.investPermitLotId) {
    const ownedVenue = state.venues.find(
      (v) => v.id === decisions.investPermitLotId && state.ownedVenueIds.includes(v.id),
    );
    if (
      ownedVenue &&
      ownedVenue.permitStatus !== 'approved' &&
      state.whiteCash >= ECONOMY_CONFIG.permitInvestmentCost
    ) {
      state.whiteCash -= ECONOMY_CONFIG.permitInvestmentCost;
      ownedVenue.permitStatus = 'approved';
      ownedVenue.status = 'open';
      ownedVenue.heat = Math.max(0, ownedVenue.heat - 10);
      addTx({
        origin: 'caja_blanca',
        destination: 'municipalidad',
        category: 'habilitacion',
        amount: -ECONOMY_CONFIG.permitInvestmentCost,
        currency: 'white',
        cause: `Habilitación definitiva de ${ownedVenue.name}`,
      });
      headlines.push({
        id: `hl_permit_ok_${currentWeek}`,
        week: currentWeek,
        cityId: ownedVenue.cityId,
        severity: 'oportunidad',
        text: `${ownedVenue.name} consiguió habilitación definitiva.`,
      });
    }
  }

  // Maintenance / repair on owned venue
  if (decisions.maintainVenueId) {
    const ownedVenue = state.venues.find(
      (v) => v.id === decisions.maintainVenueId && state.ownedVenueIds.includes(v.id),
    );
    if (
      ownedVenue &&
      ownedVenue.condition < 100 &&
      state.whiteCash >= ECONOMY_CONFIG.venueMaintenanceCost
    ) {
      state.whiteCash -= ECONOMY_CONFIG.venueMaintenanceCost;
      ownedVenue.condition = clamp(
        ownedVenue.condition + ECONOMY_CONFIG.venueMaintenanceConditionGain,
        0,
        100,
      );
      if (ownedVenue.status === 'struggling' && ownedVenue.condition >= 60) {
        ownedVenue.status = 'open';
      }
      addTx({
        origin: 'caja_blanca',
        destination: 'mantenimiento_local',
        category: 'show_costos',
        amount: -ECONOMY_CONFIG.venueMaintenanceCost,
        currency: 'white',
        cause: `Mantenimiento y sonido de ${ownedVenue.name} (cond. ${ownedVenue.condition}%)`,
      });
      headlines.push({
        id: `hl_maintain_${ownedVenue.id}_${currentWeek}`,
        week: currentWeek,
        cityId: ownedVenue.cityId,
        severity: 'info',
        text: `Puesta a punto en ${ownedVenue.name} (estado ahora ${ownedVenue.condition}%).`,
      });
    }
  }

  // Meaningful Contact Actions
  if (decisions.inviteOwnerId) {
    const contact = state.owners.find((o) => o.id === decisions.inviteOwnerId);
    if (
      contact &&
      state.whiteCash >= ECONOMY_CONFIG.contactInviteCost &&
      state.energy >= ECONOMY_CONFIG.contactInviteEnergyCost
    ) {
      state.whiteCash -= ECONOMY_CONFIG.contactInviteCost;
      state.energy = clamp(state.energy - ECONOMY_CONFIG.contactInviteEnergyCost, 0, state.maxEnergy);
      contact.playerTrust = clamp(contact.playerTrust + 12, 0, 100);
      contact.rivalHostility = clamp(contact.rivalHostility - 10, 0, 100);
      recordOwnerMemory(contact, 'favor', currentWeek);
      state.calle = clamp(state.calle + 3, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: contact.name,
        category: 'contacto',
        amount: -ECONOMY_CONFIG.contactInviteCost,
        currency: 'white',
        cause: `Fernet y previa con ${contact.name} (+12 Confianza)`,
      });
      headlines.push({
        id: `hl_invite_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'info',
        text: `Compartiste una previa con ${contact.name}. Confianza: ${contact.playerTrust}/100.`,
      });
    }
  }

  if (
    decisions.sabotageOwnerId &&
    state.whiteCash >= ECONOMY_CONFIG.sabotageCost &&
    state.energy >= ECONOMY_CONFIG.sabotageEnergyCost
  ) {
    const rival = state.owners.find((o) => o.id === decisions.sabotageOwnerId);
    if (rival) {
      state.whiteCash -= ECONOMY_CONFIG.sabotageCost;
      state.energy = clamp(state.energy - ECONOMY_CONFIG.sabotageEnergyCost, 0, state.maxEnergy);
      rival.rivalHostility = clamp(rival.rivalHostility + 22, 0, 100);
      rival.legalTrouble = clamp(rival.legalTrouble + 14, 0, 100);
      rival.heat = clamp(rival.heat + 12, 0, 100);
      recordOwnerMemory(rival, 'betrayal', currentWeek);
      state.playerHeat = clamp(state.playerHeat + 8, 0, 100);
      state.specialization.titiritero = clamp(state.specialization.titiritero + 5, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: 'operativo_rival',
        category: 'contacto',
        amount: -ECONOMY_CONFIG.sabotageCost,
        currency: 'white',
        cause: `Inspección/apriete contra ${rival.name}`,
      });
    }
  }

  if (
    decisions.mendRelationOwnerId &&
    state.whiteCash >= ECONOMY_CONFIG.mendRelationCost &&
    state.energy >= ECONOMY_CONFIG.mendRelationEnergyCost
  ) {
    const rival = state.owners.find((o) => o.id === decisions.mendRelationOwnerId);
    if (rival) {
      state.whiteCash -= ECONOMY_CONFIG.mendRelationCost;
      state.energy = clamp(state.energy - ECONOMY_CONFIG.mendRelationEnergyCost, 0, state.maxEnergy);
      rival.rivalHostility = clamp(rival.rivalHostility - 20, 0, 100);
      rival.playerTrust = clamp(rival.playerTrust + 14, 0, 100);
      recordOwnerMemory(rival, 'truce', currentWeek);
      state.rightHandLoyalty = clamp(state.rightHandLoyalty + 4, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: rival.name,
        category: 'contacto',
        amount: -ECONOMY_CONFIG.mendRelationCost,
        currency: 'white',
        cause: `Tregua formal con ${rival.name}`,
      });
    }
  }

  // Phase 3: Formal Alliance with a trusted NPC owner
  if (
    decisions.allyOwnerId &&
    state.whiteCash >= NPC_ALLIANCE_CONFIG.cost &&
    state.energy >= NPC_ALLIANCE_CONFIG.energyCost
  ) {
    const partner = state.owners.find((o) => o.id === decisions.allyOwnerId);
    if (
      partner &&
      partner.cityId === state.activeCityId &&
      partner.playerTrust >= NPC_ALLIANCE_CONFIG.minTrust &&
      !partner.relationshipMemory?.allianceActive
    ) {
      state.whiteCash -= NPC_ALLIANCE_CONFIG.cost;
      state.energy = clamp(state.energy - NPC_ALLIANCE_CONFIG.energyCost, 0, state.maxEnergy);
      partner.rivalHostility = clamp(partner.rivalHostility - 25, 0, 100);
      if (partner.scheduledShow && partner.scheduledShow.week >= currentWeek && partner.scheduledShow.artistId) {
        const cancelled = partner.scheduledShow;
        const cancelledArtist = state.artists.find((a) => a.id === cancelled.artistId);
        if (cancelledArtist) {
          const cancelledVenueId = cancelled.venueId ?? cancelled.venueName;
          const hadEntry = (cancelledArtist.recentShows ?? []).some(
            (s) => s.week === cancelled.week && s.venueId === cancelledVenueId,
          );
          if (hadEntry) {
            cancelledArtist.recentShows = (cancelledArtist.recentShows ?? []).filter(
              (s) => !(s.week === cancelled.week && s.venueId === cancelledVenueId),
            );
            cancelledArtist.energy = clamp(
              (cancelledArtist.energy ?? 100) + ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost,
              0,
              100,
            );
          }
        }
      }
      partner.scheduledShow = null;
      recordOwnerMemory(partner, 'alliance', currentWeek);
      state.specialization.titiritero = clamp(state.specialization.titiritero + 8, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: partner.name,
        category: 'contacto',
        amount: -NPC_ALLIANCE_CONFIG.cost,
        currency: 'white',
        cause: `Alianza estratégica con ${partner.name}`,
      });
      headlines.push({
        id: `hl_alliance_${partner.id}_${currentWeek}`,
        week: currentWeek,
        cityId: partner.cityId,
        severity: 'oportunidad',
        text: `¡Alianza cerrada con ${partner.name}! Ya no te compite fechas en la plaza.`,
      });
    }
  }

  // Produce 1..N shows per week (scaled by escalafon & admin career)
  const rawBookings: ShowBookingDecision[] = [];
  if (Array.isArray(decisions.showBookings) && decisions.showBookings.length > 0) {
    rawBookings.push(...decisions.showBookings);
  } else if (decisions.showBooking) {
    rawBookings.push(decisions.showBooking);
  }
  const maxShows = getMaxWeeklyShows(state.escalafon, state.studiesCompleted);
  const normalizedBookings = normalizeBookingDays(rawBookings.slice(0, maxShows));
  const domSpec = getDominantSpecialization(state);
  const activeSpecPerk = domSpec.active ? domSpec.key : null;
  const secondarySpecPerk = domSpec.secondaryActive ? domSpec.secondaryKey : null;

  // Phase A: Pre-validate all queued bookings against pre-weekend cash, energy & day-slot conflicts
  // so Show #1's box-office revenue CANNOT self-finance Show #2's upfront deposit!
  const acceptedBookings: Array<
    ShowBookingDecision & {
      day: NonNullable<ShowBookingDecision['day']>;
      cityId: string;
    }
  > = [];
  let projectedEnergy = state.energy;

  normalizedBookings.forEach((booking, idx) => {
    const venue = state.venues.find((v) => v.id === booking.venueId);
    const artist = state.artists.find((a) => a.id === booking.artistId);
    const city = venue ? getCityById(venue.cityId) : undefined;
    if (!venue || !artist || !city) return;

    if (projectedEnergy < ECONOMY_CONFIG.showEnergyCost) {
      headlines.push({
        id: `hl_show_tired_${currentWeek}_${idx}`,
        week: currentWeek,
        cityId: city.id,
        severity: 'alerta',
        text: `No te dio la energía para producir la fecha en ${venue.name}.`,
      });
      return;
    }

    const promotionTier = booking.promotionTier ?? 'none';
    const check = canBookShow(state, venue, artist, {
      promotionTier,
      day: booking.day,
      existingBookings: acceptedBookings,
      activeSpecPerk,
      secondarySpecPerk,
    });
    if (!check.ok) {
      headlines.push({
        id: `hl_show_blocked_${currentWeek}_${idx}`,
        week: currentWeek,
        cityId: city.id,
        severity: 'alerta',
        text: `No se pudo cerrar la fecha en ${venue.name}: ${check.reason ?? 'requisitos no cumplidos'}`,
      });
      return;
    }

    acceptedBookings.push({ ...booking, day: check.day ?? booking.day, cityId: city.id });
    projectedEnergy = clamp(projectedEnergy - ECONOMY_CONFIG.showEnergyCost, 0, state.maxEnergy);
  });

  // Snapshot pre-weekend player hype & rep so Show #1 doesn't artificially inflate Show #2
  const preWeekendHype = state.hype;
  const preWeekendRep = state.reputacion;
  const preWeekendCityShows = new Map<string, number>();
  for (const ab of acceptedBookings) {
    preWeekendCityShows.set(ab.cityId, (preWeekendCityShows.get(ab.cityId) ?? 0) + 1);
  }

  const bookedArtistIds = new Set<string>();
  const showReports: ShowReport[] = [];
  const pendingImpacts: Array<{
    artistId: string;
    cityId: string;
    venueId: string;
    attendance: number;
    capacity: number;
    occupancyRate: number;
    promoHype: number;
  }> = [];
  const sameWeekArtistShows = new Map<
    string,
    Array<{
      week: number;
      cityId: string;
      venueId: string;
      attendance: number;
      capacity: number;
      soldOut: boolean;
    }>
  >();
  let lastMainVenueLuck: number | null = null;

  acceptedBookings.forEach((booking, idx) => {
    const venue = state.venues.find((v) => v.id === booking.venueId);
    const artist = state.artists.find((a) => a.id === booking.artistId);
    const city = venue ? getCityById(venue.cityId) : undefined;
    if (!venue || !artist || !city) return;

    const promotionTier = booking.promotionTier ?? 'none';
    const presaleStrategy = booking.presaleStrategy ?? 'none';
    const isOwned = state.ownedVenueIds.includes(venue.id);
    const owner = !isOwned ? state.owners.find((o) => o.id === venue.ownerId) : undefined;
    const isSignedArtist = state.signedArtistIds.includes(artist.id);
    const rosterOwner =
      artist.rosterOwnerId && artist.rosterOwnerId !== 'player'
        ? state.owners.find((o) => o.id === artist.rosterOwnerId)
        : undefined;
    const externalAgencyFee = Boolean(
      rosterOwner && !rosterOwner.relationshipMemory?.allianceActive,
    );
    const sponsor =
      idx === 0 && decisions.sponsorId && state.unlockedSponsorIds.includes(decisions.sponsorId)
        ? SPONSOR_CATALOG.find((s) => s.id === decisions.sponsorId) ?? null
        : null;
    const isExhausted = state.energy < 20;
    const sameCityShowsThisWeek = preWeekendCityShows.get(city.id) ?? 1;
    const rivalPressurePct = computeRivalPressurePct(state, city.id, artist.primaryGenre);
    const priorSameWeek = sameWeekArtistShows.get(artist.id) ?? [];
    const priorArtistShows = [...(artist.recentShows ?? []), ...priorSameWeek];
    const bookingSlotKey =
      idx === 0 && booking.day === 'viernes' ? undefined : `${booking.day}_${idx}`;

    const report = resolveShow({
      rngSeed: state.rngSeed,
      week: currentWeek,
      season: state.season,
      city,
      venue,
      artist,
      playerHype: preWeekendHype,
      playerReputation: preWeekendRep,
      isOwnedByPlayer: isOwned,
      ticketPriceFactor: booking.ticketPriceFactor,
      isSignedArtist,
      ownerTrust: owner?.playerTrust ?? 0,
      studiesCompleted: state.studiesCompleted,
      sponsor,
      isExhausted,
      promotionTier,
      presaleStrategy,
      cityPulse: state.cityPulse[city.id] ?? null,
      rivalPressurePct,
      sameCityShowsThisWeek,
      activeSpecPerk,
      secondarySpecPerk,
      day: booking.day,
      priorArtistShows,
      bookingSlotKey,
      externalAgencyFee,
    });

    bookedArtistIds.add(artist.id);
    const isSecondShow = priorSameWeek.length > 0;
    const artistEnergySpend =
      ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost +
      (isSecondShow ? ARTIST_ECOSYSTEM_CONFIG.secondShowExtraEnergyCost : 0);
    artist.energy = clamp((artist.energy ?? 100) - artistEnergySpend, 0, 100);
    sameWeekArtistShows.set(artist.id, [
      ...priorSameWeek,
      {
        week: currentWeek,
        cityId: city.id,
        venueId: venue.id,
        attendance: report.attendance,
        capacity: report.capacity,
        soldOut: report.attendance >= report.capacity * 0.95,
      },
    ]);
    pendingImpacts.push({
      artistId: artist.id,
      cityId: city.id,
      venueId: venue.id,
      attendance: report.attendance,
      capacity: report.capacity,
      occupancyRate: report.occupancyRate,
      promoHype: (PROMOTION_TIERS[promotionTier] ?? PROMOTION_TIERS.none).hypeGain,
    });

    state.energy = clamp(state.energy - ECONOMY_CONFIG.showEnergyCost, 0, state.maxEnergy);
    state.whiteCash += report.ticketRevenue + report.barRevenue + (report.sponsorBonus ?? 0);
    const promoCost = report.promotionCost ?? 0;
    const costs = report.rentCost + report.securityCost + report.artistCachet + promoCost;
    state.whiteCash -= costs;
    venue.heat = clamp(venue.heat + report.venueHeatDelta, 0, 100);
    venue.condition = clamp(venue.condition - (report.occupancyRate >= 0.75 ? 3 : 2), 25, 100);
    state.lastShowReport = report;
    showReports.push(report);

    if (venue.id === state.primaryVenueId || (!state.primaryVenueId && report.attendance > 0)) {
      lastMainVenueLuck = report.luckFactor;
    }

    addTx({
      origin: `taquilla_${venue.name}`,
      destination: 'caja_blanca',
      category: 'show_taquilla',
      amount: report.ticketRevenue,
      currency: 'white',
      cause:
        (report.presaleTickets ?? 0) > 0
          ? `${artist.name} en ${venue.name} (${report.presaleTickets} prev. + ${report.doorTickets} puerta)`
          : `${artist.name} en ${venue.name} (${report.attendance}/${report.capacity})`,
    });
    addTx({
      origin: `barra_${venue.name}`,
      destination: 'caja_blanca',
      category: 'show_barra',
      amount: report.barRevenue,
      currency: 'white',
      cause: `Consumo en barra (${Math.round(report.occupancyRate * 100)}% ocup.)`,
    });
    if (report.sponsorBonus && report.sponsorName) {
      addTx({
        origin: report.sponsorName,
        destination: 'caja_blanca',
        category: 'auspicio',
        amount: report.sponsorBonus,
        currency: 'white',
        cause: `Auspicio de ${report.sponsorName}`,
      });
    }
    addTx({
      origin: 'caja_blanca',
      destination: 'produccion_show',
      category: 'show_costos',
      amount: -costs,
      currency: 'white',
      cause:
        promoCost > 0
          ? `Alquiler + seguridad + cachet + promo de ${artist.name}`
          : `Alquiler + seguridad + cachet de ${artist.name}`,
    });

    headlines.push({
      id: `hl_show_${currentWeek}_${idx}`,
      week: currentWeek,
      cityId: city.id,
      severity: report.netProfit >= 0 ? 'oportunidad' : 'alerta',
      text: `Fecha (${booking.day}) en ${venue.name}: ${report.attendance}/${report.capacity} pers., balance ${report.netProfit >= 0 ? '+' : ''}$${report.netProfit.toLocaleString('es-AR')} (suerte ${report.luckFactor.toFixed(2)}x).`,
    });
  });

  // Apply deferred post-weekend artist popularity/loyalty/recentShows & player hype/rep updates
  for (const impact of pendingImpacts) {
    const artist = state.artists.find((a) => a.id === impact.artistId);
    if (artist) {
      recordArtistShowImpact(artist, impact.cityId, impact.occupancyRate);
      recordArtistRecentShow(artist, {
        week: currentWeek,
        cityId: impact.cityId,
        venueId: impact.venueId,
        attendance: impact.attendance,
        capacity: impact.capacity,
        soldOut: impact.attendance >= impact.capacity * 0.95,
      });
    }
    state.hype = clamp(
      state.hype + (impact.occupancyRate >= 0.7 ? 5 : 2) + impact.promoHype,
      0,
      100,
    );
    state.reputacion = clamp(state.reputacion + (impact.occupancyRate >= 0.65 ? 3 : 1), 0, 100);
    state.specialization.idolo = clamp(
      state.specialization.idolo + (impact.occupancyRate >= 0.7 ? 5 : 2),
      0,
      100,
    );
  }
  state.lastWeekShowReports = showReports;

  // Passive royalties from signed artists NOT booked by player this week
  for (const artistId of state.signedArtistIds) {
    if (bookedArtistIds.has(artistId)) continue;
    const artist = state.artists.find((a) => a.id === artistId);
    if (!artist || artist.stage === 'retirado') continue;
    const royalty = Math.round(artist.cachet * 0.12);
    if (royalty > 0) {
      state.whiteCash += royalty;
      addTx({
        origin: artist.name,
        destination: 'caja_blanca',
        category: 'regalias',
        amount: royalty,
        currency: 'white',
        cause: `Regalías de circuito de ${artist.name}`,
      });
    }
  }

  // Study enrollment & weekly progress (consumes real weekly energy!)
  if (decisions.enrollStudyId) {
    const course = STUDY_CATALOG.find((c) => c.id === decisions.enrollStudyId);
    if (course && canEnrollStudy(course, state).ok) {
      state.whiteCash -= course.cost;
      state.activeStudyId = course.id;
      state.activeStudyWeeksLeft = course.weeks;
      addTx({
        origin: 'caja_blanca',
        destination: 'capacitacion',
        category: 'estudio',
        amount: -course.cost,
        currency: 'white',
        cause: `Inscripción: ${course.title} (${course.weeks} sem.)`,
      });
    }
  }

  if (state.activeStudyId && state.activeStudyWeeksLeft > 0) {
    const course = STUDY_CATALOG.find((c) => c.id === state.activeStudyId);
    const studyEnergy = course?.weeklyEnergyCost ?? 10;
    if (state.energy >= studyEnergy) {
      state.energy = clamp(state.energy - studyEnergy, 0, state.maxEnergy);
      state.activeStudyWeeksLeft -= 1;
      if (state.activeStudyWeeksLeft === 0) {
        if (course) {
          state.studiesCompleted.push(course.id);
          state.reputacion = clamp(state.reputacion + (course.effects.reputacion ?? 0), 0, 100);
          state.calle = clamp(state.calle + (course.effects.calle ?? 0), 0, 100);
          state.hype = clamp(state.hype + (course.effects.hype ?? 0), 0, 100);
          state.specialization.magnate = clamp(
            state.specialization.magnate + (course.effects.magnate ?? 0),
            0,
            100,
          );
          state.specialization.idolo = clamp(
            state.specialization.idolo + (course.effects.idolo ?? 0),
            0,
            100,
          );
          state.specialization.titiritero = clamp(
            state.specialization.titiritero + (course.effects.titiritero ?? 0),
            0,
            100,
          );
          state.careerHistory.push(`Semana ${currentWeek}: Completaste "${course.title}".`);
          headlines.push({
            id: `hl_study_${currentWeek}`,
            week: currentWeek,
            cityId: state.activeCityId,
            severity: 'oportunidad',
            text: `¡Terminaste "${course.title}"! Beneficio: ${course.perkSummary}.`,
          });
        }
        state.activeStudyId = null;
      }
    } else if (course) {
      headlines.push({
        id: `hl_study_pause_${currentWeek}`,
        week: currentWeek,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: `No te dio la energía para cursar "${course.title}" esta semana (se pausa sin perder avance).`,
      });
    }
  }

  // Retainers
  if (state.hasLawyer) {
    state.whiteCash -= ECONOMY_CONFIG.lawyerWeeklyRetainer;
    state.playerHeat = Math.max(0, state.playerHeat - 3);
    addTx({
      origin: 'caja_blanca',
      destination: 'estudio_juridico',
      category: 'staff',
      amount: -ECONOMY_CONFIG.lawyerWeeklyRetainer,
      currency: 'white',
      cause: 'Abono semanal de abogado penalista',
    });
  }
  if (state.hasAccountant) {
    state.whiteCash -= ECONOMY_CONFIG.accountantWeeklyRetainer;
    addTx({
      origin: 'caja_blanca',
      destination: 'estudio_contable',
      category: 'staff',
      amount: -ECONOMY_CONFIG.accountantWeeklyRetainer,
      currency: 'white',
      cause: 'Abono semanal de contador',
    });
  }
  if (state.securityLevel > 0) {
    const secCost = state.securityLevel * ECONOMY_CONFIG.securityWeeklyCostPerLevel;
    state.whiteCash -= secCost;
    state.rightHandLoyalty = clamp(state.rightHandLoyalty + 1, 0, 100);
    addTx({
      origin: 'caja_blanca',
      destination: 'custodia',
      category: 'seguridad',
      amount: -secCost,
      currency: 'white',
      cause: `Equipo de seguridad nivel ${state.securityLevel}`,
    });
  }

  // Owned-venue fixed weekly upkeep (+15% progressive empire overhead per extra venue, -18% with accountant)
  if (state.ownedVenueIds.length > 0) {
    let rawUpkeep = 0;
    state.ownedVenueIds.forEach((vid, idx) => {
      const v = state.venues.find((x) => x.id === vid);
      if (!v) return;
      const baseUpkeep = ECONOMY_CONFIG.ownedVenueWeeklyUpkeepByTier[v.tier] ?? 125_000;
      rawUpkeep += baseUpkeep * (1 + idx * 0.15);
    });
    if (rawUpkeep > 0) {
      const finalUpkeep = Math.round(rawUpkeep * (state.hasAccountant ? 0.82 : 1));
      state.whiteCash -= finalUpkeep;
      addTx({
        origin: 'caja_blanca',
        destination: 'estructura_locales',
        category: 'staff',
        amount: -finalUpkeep,
        currency: 'white',
        cause: `Estructura fija y mantenimiento municipal de ${state.ownedVenueIds.length} local(es)${state.hasAccountant ? ' (-18% contador)' : ''}`,
      });
    }
  }

  // Living expenses: paid from blackCash first when available (no absurd laundering needed for groceries!)
  const livingCost = ECONOMY_CONFIG.baseWeeklyLivingCost;
  if (state.blackCash > 0) {
    const fromBlack = Math.min(state.blackCash, livingCost);
    const fromWhite = livingCost - fromBlack;
    state.blackCash -= fromBlack;
    state.whiteCash -= fromWhite;
    addTx({
      origin: 'caja_negra',
      destination: 'gastos_personales',
      category: 'vida',
      amount: -fromBlack,
      currency: 'black',
      cause: 'Gastos diarios cubiertos en efectivo',
    });
    if (fromWhite > 0) {
      addTx({
        origin: 'caja_blanca',
        destination: 'gastos_personales',
        category: 'vida',
        amount: -fromWhite,
        currency: 'white',
        cause: 'Resto costo de vida semanal',
      });
    }
  } else {
    state.whiteCash -= livingCost;
    addTx({
      origin: 'caja_blanca',
      destination: 'gastos_personales',
      category: 'vida',
      amount: -livingCost,
      currency: 'white',
      cause: 'Costo de vida semanal',
    });
  }

  if (state.debt > 0) {
    const interest = Math.round(state.debt * ECONOMY_CONFIG.weeklyDebtInterestRate);
    state.debt += interest;
  }

  // Anti-soft-lock illiquidity distress sale: sell highest-upkeep owned venue at 65% value if deeply negative
  if (state.whiteCash < -1_200_000 && state.ownedVenueIds.length > 0) {
    const candidates = state.ownedVenueIds
      .map((id) => state.venues.find((v) => v.id === id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v))
      .sort((a, b) => {
        const aPrimary = a.id === state.primaryVenueId ? 1 : 0;
        const bPrimary = b.id === state.primaryVenueId ? 1 : 0;
        if (aPrimary !== bPrimary) return aPrimary - bPrimary;
        const aUpkeep = ECONOMY_CONFIG.ownedVenueWeeklyUpkeepByTier[a.tier] ?? 0;
        const bUpkeep = ECONOMY_CONFIG.ownedVenueWeeklyUpkeepByTier[b.tier] ?? 0;
        return bUpkeep - aUpkeep;
      });
    const target = candidates[0];
    if (target) {
      const buyer = state.owners.find((o) => o.cityId === target.cityId);
      const distressPrice = Math.round(target.salePrice * 0.65);
      state.ownedVenueIds = state.ownedVenueIds.filter((id) => id !== target.id);
      if (state.primaryVenueId === target.id) {
        state.primaryVenueId = state.ownedVenueIds[0] ?? null;
      }
      target.ownerId = buyer?.id ?? 'owner_cba_sindicato';
      state.whiteCash += distressPrice;
      addTx({
        origin: buyer?.name ?? 'comprador_oportunista',
        destination: 'caja_blanca',
        category: 'embargo',
        amount: distressPrice,
        currency: 'white',
        cause: `Venta de emergencia de ${target.name} por iliquidez (65% valor)`,
      });
      headlines.push({
        id: `hl_distress_sale_${target.id}_${currentWeek}`,
        week: currentWeek,
        cityId: target.cityId,
        severity: 'alerta',
        text: `Por falta de liquidez tuviste que vender ${target.name} al 65% de su valor ($${distressPrice.toLocaleString('es-AR')}).`,
      });
    }
  }

  // Natural heat & hype decay
  if (showReports.length === 0 && state.hype > 10) {
    state.hype = Math.max(10, state.hype - 2);
  }
  if (!decisions.extraGigId || getExtraGigById(decisions.extraGigId)?.category === 'legal_hustle') {
    state.playerHeat = Math.max(0, state.playerHeat - ECONOMY_CONFIG.playerHeatDecayPerWeek);
  }
  const bookedVenueIds = new Set(showReports.map((r) => r.venueId));
  for (const venue of state.venues) {
    if (!bookedVenueIds.has(venue.id) && venue.heat > 0) {
      venue.heat = Math.max(0, venue.heat - ECONOMY_CONFIG.venueHeatDecayPerWeek);
    }
  }

  // Risk checks: raid & Hard Game Over
  if (!extraGigBustTriggered) {
    evaluateRaidCheck({ state, headlines, addTx, prisonTierHint: arrestHintTier });
  }
  evaluateAmbushAndHardGameOver({
    state,
    headlines,
    addTx,
    lastMainVenueLuck,
    ambushResponse: decisions.ambushResponse,
  });

  // Escalafón check (2 of 3 thresholds)
  const newEscalafon = evaluateEscalafonPromotion(state);
  if (newEscalafon > state.escalafon) {
    state.escalafon = newEscalafon;
    state.careerHistory.push(`Semana ${currentWeek}: Ascendiste al escalafón ${newEscalafon}.`);
    headlines.push({
      id: `hl_promo_${currentWeek}`,
      week: currentWeek,
      cityId: state.activeCityId,
      severity: 'oportunidad',
      text: `¡Ascendiste al Escalafón ${newEscalafon}! Nuevos locales, misiones y hasta ${getMaxWeeklyShows(newEscalafon, state.studiesCompleted)} fecha(s) por semana.`,
    });
  }

  // Trigger narrative chain chapter first; fall back to exclusive city event
  if (!state.pendingEvent && !state.isDead && state.prisonWeeksRemaining === 0) {
    const chainRng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'narrative_chain'));
    tickNarrativeChains(state, headlines, chainRng);
  }
  if (!state.pendingEvent && !state.isDead && state.prisonWeeksRemaining === 0) {
    const activeCity = getCityById(state.activeCityId);
    const eligible = (activeCity?.eventos_exclusivos ?? []).filter(
      (evt) => state.escalafon >= evt.etapa_minima,
    );
    if (eligible.length > 0) {
      const evtRng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'city_event'));
      if (evtRng() < 0.28) {
        state.pendingEvent = eligible[Math.floor(evtRng() * eligible.length)] ?? null;
      }
    }
  }

  // End-of-week persistent energy recovery
  const recovery = decisions.restThisWeek
    ? ECONOMY_CONFIG.restEnergyRecovery
    : state.energy < 20
      ? ECONOMY_CONFIG.exhaustedEnergyRecovery
      : ECONOMY_CONFIG.weeklyNaturalEnergyRecovery;
  state.energy = clamp(state.energy + recovery, 0, state.maxEnergy);

  // World Engine tick & digest curation
  state.weeklyDigest = runWorldEngineTick(state, headlines);

  // Advance calendar
  state.week += 1;
  state.year = Math.ceil(state.week / 52);
  state.season = getSeasonForWeek(state.week);
  state.transactionLog = state.transactionLog.slice(0, MAX_TRANSACTION_LOG);
  if (state.careerHistory.length > 120) {
    state.careerHistory = [state.careerHistory[0]!, ...state.careerHistory.slice(-119)];
  }

  return state;
}

export function resolveEventChoice(inputState: GameState, optionId: string): GameState {
  if (!inputState.pendingEvent || inputState.isDead) {
    return cloneState(inputState);
  }
  const state = cloneState(inputState);
  const event = state.pendingEvent!;
  const option = event.opciones.find((o) => o.id === optionId);
  if (!option) {
    return state;
  }

  if (option.requisito) {
    const r = option.requisito;
    if (typeof r.calle === 'number' && state.calle < r.calle) return state;
    if (typeof r.reputacion === 'number' && state.reputacion < r.reputacion) return state;
    if (typeof r.escalafon === 'number' && state.escalafon < r.escalafon) return state;
    if (typeof r.whiteCash === 'number' && state.whiteCash < r.whiteCash) return state;
  }

  let txSeq = 0;
  const addTx = (entry: Omit<TransactionEntry, 'id' | 'week'>): void => {
    txSeq += 1;
    state.transactionLog.unshift({
      ...entry,
      id: `tx_evt_${state.week}_${txSeq}`,
      week: state.week,
    });
  };

  if (typeof option.probabilidad_exito === 'number') {
    const rng = createSeededRng(deriveSeed(state.rngSeed, state.week, `evt_${event.id}_${option.id}`));
    const succeeded = rng() < option.probabilidad_exito;
    applyStatEffect(
      state,
      succeeded ? option.exito : option.fallo,
      addTx,
      `${event.titulo} (${succeeded ? 'éxito' : 'fallo'})`,
    );
    state.weeklyDigest.unshift({
      id: `hl_evt_res_${state.week}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: succeeded ? 'oportunidad' : 'alerta',
      text: `${event.titulo}: ${succeeded ? 'salió bien la jugada.' : 'se complicó la resolución.'}`,
    });
  } else {
    applyStatEffect(state, option.efecto, addTx, event.titulo);
    state.weeklyDigest.unshift({
      id: `hl_evt_res_${state.week}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: 'info',
      text: `Resolviste "${event.titulo}".`,
    });
  }

  if (event.chainId) {
    advanceNarrativeChainAfterChoice(state, event.chainId, option.id);
  }
  state.weeklyDigest = state.weeklyDigest.slice(0, 6);
  state.pendingEvent = null;
  state.transactionLog = state.transactionLog.slice(0, MAX_TRANSACTION_LOG);
  return state;
}
