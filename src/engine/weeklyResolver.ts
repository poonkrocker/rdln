import type {
  EventStatEffect,
  GameState,
  TransactionEntry,
  WeeklyDecisions,
  WeeklyHeadline,
} from '../types';
import { getCityById, getExtraGigById } from './dataLoader';
import {
  CONCESSION_CONFIG,
  ECONOMY_CONFIG,
  LEGAL_AND_ARREST_CONFIG,
  STUDY_CATALOG,
  estimateConcessionNetProfit,
  getMaxBarConcessions,
  getSeasonForWeek,
  rollLuckFactor,
} from './economyConfig';
import { evaluateEscalafonPromotion } from './progression';
import { evaluateAmbushAndHardGameOver, evaluateRaidCheck, triggerArrest } from './riskResolver';
import { createSeededRng, deriveSeed, rollRange } from './rng';
import { canBookShow, resolveShow } from './showResolver';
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
 * Given identical (state, decisions), always produces identical next GameState.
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

  // Recover weekly energy baseline
  state.energy = state.maxEnergy;

  if (decisions.restThisWeek && state.prisonWeeksRemaining === 0) {
    state.playerHeat = Math.max(0, state.playerHeat - 6);
    state.rightHandLoyalty = clamp(state.rightHandLoyalty + 2, 0, 100);
    headlines.push({
      id: `hl_rest_${currentWeek}`,
      week: currentWeek,
      cityId: state.activeCityId,
      severity: 'info',
      text: 'Te tomaste la semana más tranqui para bajar el perfil y cuidar la cabeza.',
    });
  }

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
    state.playerHeat = Math.max(0, state.playerHeat - ECONOMY_CONFIG.playerHeatDecayPerWeek * 2);

    const eff = state.hasLawyer
      ? LEGAL_AND_ARREST_CONFIG.remoteMgmtEfficiencyWithLawyer
      : LEGAL_AND_ARREST_CONFIG.remoteMgmtEfficiencyWithoutLawyer;

    const remoteBarNet = Math.round(
      estimateConcessionNetProfit(state.reputacion, state.barConcessions) * eff,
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

  // Optional money laundering (blackCash -> whiteCash)
  if (decisions.launderAmount && decisions.launderAmount > 0 && state.blackCash > 0) {
    const gross = Math.min(decisions.launderAmount, state.blackCash);
    const factor = state.hasAccountant
      ? ECONOMY_CONFIG.accountantLaunderFactor
      : 1 - ECONOMY_CONFIG.launderFeeRatio;
    const netClean = Math.round(gross * factor);
    state.blackCash -= gross;
    state.whiteCash += netClean;
    state.playerHeat = Math.max(0, state.playerHeat - 2);
    addTx({
      origin: 'caja_negra',
      destination: 'caja_blanca',
      category: 'legal',
      amount: netClean,
      currency: 'white',
      cause: state.hasAccountant
        ? 'Blanqueo contable con estudio asesor'
        : 'Blanqueo informal de caja negra',
    });
  }

  // Base legal shift income (anti-soft-lock floor)
  if (decisions.workBaseShift) {
    const rng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'base_shift'));
    const baseWage = ECONOMY_CONFIG.wageByEscalafon[state.escalafon] ?? ECONOMY_CONFIG.baseLegalGigPay;
    const pay = Math.round(baseWage * rollRange(rng, 0.92, 1.08));
    state.whiteCash += pay;
    state.energy = clamp(state.energy - 35, 0, state.maxEnergy);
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
  }

  // Extra gig execution
  let arrestHintTier: 1 | 2 | 3 | 4 = 1;
  let extraGigBustTriggered = false;
  if (decisions.extraGigId) {
    const gig = getExtraGigById(decisions.extraGigId);
    if (
      gig &&
      state.energy >= gig.energyCost &&
      state.escalafon >= gig.minEscalafon &&
      state.streetTier >= gig.streetTierRequired
    ) {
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
          cause: `Rebusque paralelo: ${gig.title}`,
        });
      }

      if (gig.streetTierGain > 0) {
        state.streetTier = clamp(state.streetTier + gig.streetTierGain, 0, 4);
      }
      if (gig.deltas.calle) {
        state.calle = clamp(state.calle + gig.deltas.calle, ECONOMY_CONFIG.recoveryFloorCalleMin, 100);
      }
      if (gig.deltas.reputacion) {
        const repCap = isLegal && gig.deltas.reputacion > 0 ? 38 : 100;
        if (gig.deltas.reputacion < 0 || state.reputacion < repCap) {
          state.reputacion = clamp(state.reputacion + gig.deltas.reputacion, 0, repCap);
        }
      }
      if (gig.deltas.hype) {
        const hypeCap = isLegal && gig.deltas.hype > 0 ? 28 : 100;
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

  // Weekly income from bar concessions (balanced model)
  if (state.barConcessions > 0) {
    const rng = createSeededRng(deriveSeed(state.rngSeed, currentWeek, 'bar_concessions'));
    const luck = rollLuckFactor(rng, ECONOMY_CONFIG);
    const baseNet = estimateConcessionNetProfit(state.reputacion, state.barConcessions);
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

  // Purchase an existing venue
  if (decisions.purchaseVenueId) {
    const venue = state.venues.find((v) => v.id === decisions.purchaseVenueId);
    if (
      venue &&
      !state.ownedVenueIds.includes(venue.id) &&
      state.whiteCash >= venue.salePrice
    ) {
      const prevOwner = state.owners.find((o) => o.id === venue.ownerId);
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

  // Purchase an available lot
  if (decisions.purchaseLotId) {
    const lot = state.availableLots.find((l) => l.id === decisions.purchaseLotId);
    if (lot && state.whiteCash >= lot.salePrice) {
      state.whiteCash -= lot.salePrice;
      state.availableLots = state.availableLots.filter((l) => l.id !== lot.id);
      state.venues.push({
        id: lot.id.replace(/^lot_/, 'owned_'),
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
      const newId = lot.id.replace(/^lot_/, 'owned_');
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

  // Sabotage or mend relation with NPC owner
  if (decisions.sabotageOwnerId && state.whiteCash >= ECONOMY_CONFIG.sabotageCost) {
    const rival = state.owners.find((o) => o.id === decisions.sabotageOwnerId);
    if (rival) {
      state.whiteCash -= ECONOMY_CONFIG.sabotageCost;
      rival.rivalHostility = clamp(rival.rivalHostility + 22, 0, 100);
      rival.legalTrouble = clamp(rival.legalTrouble + 14, 0, 100);
      rival.heat = clamp(rival.heat + 12, 0, 100);
      state.playerHeat = clamp(state.playerHeat + 8, 0, 100);
      state.specialization.titiritero = clamp(state.specialization.titiritero + 5, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: 'operativo_rival',
        category: 'legal',
        amount: -ECONOMY_CONFIG.sabotageCost,
        currency: 'white',
        cause: `Sabotaje / denuncia contra ${rival.name}`,
      });
    }
  }

  if (decisions.mendRelationOwnerId && state.whiteCash >= ECONOMY_CONFIG.mendRelationCost) {
    const rival = state.owners.find((o) => o.id === decisions.mendRelationOwnerId);
    if (rival) {
      state.whiteCash -= ECONOMY_CONFIG.mendRelationCost;
      rival.rivalHostility = clamp(rival.rivalHostility - 20, 0, 100);
      rival.playerTrust = clamp(rival.playerTrust + 14, 0, 100);
      state.rightHandLoyalty = clamp(state.rightHandLoyalty + 4, 0, 100);
      addTx({
        origin: 'caja_blanca',
        destination: rival.name,
        category: 'legal',
        amount: -ECONOMY_CONFIG.mendRelationCost,
        currency: 'white',
        cause: `Acuerdo de convivencia con ${rival.name}`,
      });
    }
  }

  // Produce a show (separate convocatoria vs rentabilidad)
  let lastMainVenueLuck: number | null = null;
  if (decisions.showBooking && state.energy >= 20) {
    const venue = state.venues.find((v) => v.id === decisions.showBooking?.venueId);
    const artist = state.artists.find((a) => a.id === decisions.showBooking?.artistId);
    const city = venue ? getCityById(venue.cityId) : undefined;
    if (venue && artist && city) {
      const check = canBookShow(state, venue, artist);
      if (!check.ok) {
        headlines.push({
          id: `hl_show_blocked_${currentWeek}`,
          week: currentWeek,
          cityId: city.id,
          severity: 'alerta',
          text: `No se pudo cerrar la fecha en ${venue.name}: ${check.reason ?? 'requisitos no cumplidos'}`,
        });
      } else {
        const report = resolveShow({
          rngSeed: state.rngSeed,
          week: currentWeek,
          season: state.season,
          city,
          venue,
          artist,
          playerHype: state.hype,
          playerReputation: state.reputacion,
          isOwnedByPlayer: state.ownedVenueIds.includes(venue.id),
          ticketPriceFactor: decisions.showBooking.ticketPriceFactor,
        });

      state.energy = clamp(state.energy - 20, 0, state.maxEnergy);
      state.whiteCash += report.ticketRevenue + report.barRevenue;
      const costs = report.rentCost + report.securityCost + report.artistCachet;
      state.whiteCash -= costs;
      venue.heat = clamp(venue.heat + report.venueHeatDelta, 0, 100);
      state.hype = clamp(state.hype + (report.occupancyRate >= 0.7 ? 5 : 2), 0, 100);
      state.reputacion = clamp(state.reputacion + (report.occupancyRate >= 0.65 ? 3 : 1), 0, 100);
      state.specialization.idolo = clamp(
        state.specialization.idolo + (report.occupancyRate >= 0.7 ? 5 : 2),
        0,
        100,
      );
      state.lastShowReport = report;

      if (venue.id === state.primaryVenueId || (!state.primaryVenueId && report.attendance > 0)) {
        lastMainVenueLuck = report.luckFactor;
      }

      addTx({
        origin: `taquilla_${venue.name}`,
        destination: 'caja_blanca',
        category: 'show_taquilla',
        amount: report.ticketRevenue,
        currency: 'white',
        cause: `${artist.name} en ${venue.name} (${report.attendance}/${report.capacity})`,
      });
      addTx({
        origin: `barra_${venue.name}`,
        destination: 'caja_blanca',
        category: 'show_barra',
        amount: report.barRevenue,
        currency: 'white',
        cause: `Consumo en barra (${report.occupancyRate * 100 >= 1 ? Math.round(report.occupancyRate * 100) : 0}% ocup.)`,
      });
      addTx({
        origin: 'caja_blanca',
        destination: 'produccion_show',
        category: 'show_costos',
        amount: -costs,
        currency: 'white',
        cause: `Alquiler + seguridad + cachet de ${artist.name}`,
      });

        headlines.push({
          id: `hl_show_${currentWeek}`,
          week: currentWeek,
          cityId: city.id,
          severity: report.netProfit >= 0 ? 'oportunidad' : 'alerta',
          text: `Fecha en ${venue.name}: ${report.attendance}/${report.capacity} personas, balance ${report.netProfit >= 0 ? '+' : ''}$${report.netProfit.toLocaleString('es-AR')} (suerte ${report.luckFactor.toFixed(2)}x).`,
        });
      }
    }
  }

  // Study enrollment & weekly progress
  if (
    decisions.enrollStudyId &&
    !state.activeStudyId &&
    !state.studiesCompleted.includes(decisions.enrollStudyId)
  ) {
    const course = STUDY_CATALOG.find((c) => c.id === decisions.enrollStudyId);
    if (course && state.whiteCash >= course.cost) {
      state.whiteCash -= course.cost;
      state.activeStudyId = course.id;
      state.activeStudyWeeksLeft = course.weeks;
      addTx({
        origin: 'caja_blanca',
        destination: 'capacitacion',
        category: 'estudio',
        amount: -course.cost,
        currency: 'white',
        cause: `Inscripción: ${course.title}`,
      });
    }
  }

  if (state.activeStudyId && state.activeStudyWeeksLeft > 0) {
    state.activeStudyWeeksLeft -= 1;
    if (state.activeStudyWeeksLeft === 0) {
      const course = STUDY_CATALOG.find((c) => c.id === state.activeStudyId);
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
          text: `Terminaste la formación "${course.title}".`,
        });
      }
      state.activeStudyId = null;
    }
  }

  // Retainers & living expenses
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

  state.whiteCash -= ECONOMY_CONFIG.baseWeeklyLivingCost;
  addTx({
    origin: 'caja_blanca',
    destination: 'gastos_personales',
    category: 'vida',
    amount: -ECONOMY_CONFIG.baseWeeklyLivingCost,
    currency: 'white',
    cause: 'Costo de vida semanal',
  });

  if (state.debt > 0) {
    const interest = Math.round(state.debt * ECONOMY_CONFIG.weeklyDebtInterestRate);
    state.debt += interest;
  }

  // Natural heat & hype decay (playerHeat and venueHeat strictly separate)
  if (!decisions.showBooking && state.hype > 10) {
    state.hype = Math.max(10, state.hype - 2);
  }
  if (!decisions.extraGigId || getExtraGigById(decisions.extraGigId)?.category === 'legal_hustle') {
    state.playerHeat = Math.max(0, state.playerHeat - ECONOMY_CONFIG.playerHeatDecayPerWeek);
  }
  for (const venue of state.venues) {
    if (venue.id !== decisions.showBooking?.venueId && venue.heat > 0) {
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
      text: `¡Ascendiste al Escalafón ${newEscalafon}! Nuevos contratos y mayor caja disponible.`,
    });
  }

  // Trigger an exclusive city event occasionally when none is pending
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

  // World Engine tick & digest curation
  state.weeklyDigest = runWorldEngineTick(state, headlines);

  // Advance calendar
  state.week += 1;
  state.year = Math.ceil(state.week / 52);
  state.season = getSeasonForWeek(state.week);
  state.transactionLog = state.transactionLog.slice(0, MAX_TRANSACTION_LOG);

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

  // Check requirement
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

  state.weeklyDigest = state.weeklyDigest.slice(0, 6);
  state.pendingEvent = null;
  state.transactionLog = state.transactionLog.slice(0, MAX_TRANSACTION_LOG);
  return state;
}
