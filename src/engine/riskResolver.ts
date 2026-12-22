import type {
  AmbushResponse,
  GameState,
  TransactionEntry,
  WeeklyHeadline,
} from '../types';
import { ECONOMY_CONFIG, LEGAL_AND_ARREST_CONFIG } from './economyConfig';
import { createSeededRng, deriveSeed } from './rng';

export interface RiskEvalContext {
  state: GameState;
  headlines: WeeklyHeadline[];
  addTx: (entry: Omit<TransactionEntry, 'id' | 'week'>) => void;
  prisonTierHint?: 1 | 2 | 3 | 4;
  forceRaidCheck?: boolean;
  lastMainVenueLuck?: number | null;
  ambushResponse?: AmbushResponse;
}

/**
 * Applies staged forfeiture while honoring frontmanProtectionThreshold
 * and preserving studiesCompleted, careerHistory, and calle >= recoveryFloorCalleMin.
 */
export function applyForfeiture(
  state: GameState,
  addTx: (entry: Omit<TransactionEntry, 'id' | 'week'>) => void,
  headlines: WeeklyHeadline[],
): void {
  const cfg = LEGAL_AND_ARREST_CONFIG;
  const protectedByFrontman = state.frontmanLoyalty >= cfg.frontmanProtectionThreshold;

  // Step 1: Seize black cash & bar concessions
  if (state.blackCash > 0) {
    const seizedBlack = protectedByFrontman
      ? Math.round(state.blackCash * 0.5)
      : state.blackCash;
    state.blackCash -= seizedBlack;
    addTx({
      origin: 'caja_negra',
      destination: 'embargo_judicial',
      category: 'embargo',
      amount: -seizedBlack,
      currency: 'black',
      cause: protectedByFrontman
        ? 'Secuestro parcial de caja negra (testaferro cubrió la mitad)'
        : 'Secuestro total de caja negra en allanamiento',
    });
  }

  if (state.barConcessions > 0) {
    const lostBars = protectedByFrontman
      ? Math.max(0, state.barConcessions - 1)
      : state.barConcessions;
    if (lostBars > 0) {
      state.barConcessions -= lostBars;
      headlines.push({
        id: `hl_forfeit_bars_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'critico',
        text: `Perdiste ${lostBars} concesión(es) de barra tras el operativo judicial.`,
      });
    }
  }

  // Step 2: Auction highest-heat unapproved venue
  if (state.ownedVenueIds.length > 0) {
    const candidateVenues = state.ownedVenueIds
      .map((id) => state.venues.find((v) => v.id === id))
      .filter((v): v is NonNullable<typeof v> => Boolean(v))
      .filter((v) => v.permitStatus !== 'approved')
      .sort((a, b) => b.heat - a.heat);

    const target = candidateVenues[0];
    if (target && !(protectedByFrontman && target.id === state.primaryVenueId)) {
      state.ownedVenueIds = state.ownedVenueIds.filter((id) => id !== target.id);
      target.ownerId = 'owner_cba_sindicato';
      target.status = 'contested';
      target.permitStatus = 'revoked';
      const refund = Math.round(target.salePrice * 0.35);
      state.whiteCash += refund;
      if (state.primaryVenueId === target.id) {
        state.primaryVenueId = state.ownedVenueIds[0] ?? null;
      }
      addTx({
        origin: 'remate_judicial',
        destination: 'caja_blanca',
        category: 'embargo',
        amount: refund,
        currency: 'white',
        cause: `Remate de ${target.name} por falta de habilitación definitiva`,
      });
    }
  }

  // Step 3: Contest primary venue if player cannot cover base bail (accountant protects clean cash margin)
  const effectiveBailThreshold = state.hasAccountant
    ? Math.round(cfg.bailBaseCost * cfg.accountantCleanMoneyFactor)
    : cfg.bailBaseCost;
  if (
    state.primaryVenueId &&
    state.whiteCash < effectiveBailThreshold &&
    !protectedByFrontman
  ) {
    const primary = state.venues.find((v) => v.id === state.primaryVenueId);
    if (primary) {
      primary.status = 'contested';
      primary.permitStatus = 'conditional';
      headlines.push({
        id: `hl_contest_primary_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'critico',
        text: `Tu local principal (${primary.name}) entró en disputa judicial por fianza impaga.`,
      });
    }
  }

  // Guarantee recovery floor (GDD §3.1)
  state.calle = Math.max(ECONOMY_CONFIG.recoveryFloorCalleMin, state.calle);
}

export function triggerArrest(
  state: GameState,
  tier: 1 | 2 | 3 | 4,
  addTx: (entry: Omit<TransactionEntry, 'id' | 'week'>) => void,
  headlines: WeeklyHeadline[],
  reason: string,
): void {
  const cfg = LEGAL_AND_ARREST_CONFIG;
  const rng = createSeededRng(deriveSeed(state.rngSeed, state.week, `arrest_${tier}`));
  const [minWeeks, maxWeeks] = cfg.prisonSentenceWeeksByTier[tier];
  const rawSentence = minWeeks + Math.floor(rng() * (maxWeeks - minWeeks + 1));
  const sentence = state.hasLawyer ? Math.max(1, rawSentence - 1) : rawSentence;

  state.timesArrested += 1;
  state.prisonWeeksRemaining = Math.max(state.prisonWeeksRemaining, sentence);
  state.playerHeat = Math.min(state.playerHeat, 40);
  state.careerHistory.push(`Semana ${state.week}: Detención (${sentence} sem.) — ${reason}`);

  applyForfeiture(state, addTx, headlines);

  headlines.push({
    id: `hl_arrest_${state.week}`,
    week: state.week,
    cityId: state.activeCityId,
    severity: 'critico',
    text: `¡Caíste detenido (${sentence} sem.)! ${reason}. Tus estudios y oficio siguen intactos.`,
  });
}

export function evaluateRaidCheck(ctx: RiskEvalContext): void {
  const { state, headlines, addTx, prisonTierHint = 1, forceRaidCheck = false } = ctx;
  if (state.prisonWeeksRemaining > 0) return;

  const cfg = LEGAL_AND_ARREST_CONFIG;
  const effectiveHeat = state.hasLawyer
    ? state.playerHeat * (1 - cfg.lawyerHeatReduction * 0.45)
    : state.playerHeat;

  if (!forceRaidCheck && effectiveHeat < cfg.heatThresholdForRaid) {
    return;
  }

  const rng = createSeededRng(deriveSeed(state.rngSeed, state.week, 'raid_check'));
  const overThresholdBoost = Math.max(0, (effectiveHeat - cfg.heatThresholdForRaid) * 0.015);
  const lawyerReduction = state.hasLawyer ? cfg.lawyerHeatReduction : 0;
  const chance = Math.max(
    0.05,
    (cfg.baseArrestChanceAtThreshold + overThresholdBoost) * (1 - lawyerReduction),
  );

  if (rng() < chance) {
    triggerArrest(state, prisonTierHint, addTx, headlines, 'Exposición policial crítica');
  }
}

/**
 * Implements GDD §3.2 Hard Game Over:
 * Only triggers when ALL 3 conditions converge simultaneously:
 *   (a) rivalHostility >= 85 on at least one rival owner
 *   (b) badLuckStreakMainVenue >= 3 consecutive weeks with luckFactor < 1.0
 *   (c) rightHandLoyalty < 30
 * First week sets ambushWarningActive = true giving 1 week to react.
 * Second week resolves response (reinforce_security / pact / flee_city / ignore).
 */
export function evaluateAmbushAndHardGameOver(ctx: RiskEvalContext): void {
  const { state, headlines, addTx, lastMainVenueLuck, ambushResponse = 'ignore' } = ctx;
  const cfg = LEGAL_AND_ARREST_CONFIG;

  if (state.isDead) return;

  // Update bad luck streak on primary venue
  if (typeof lastMainVenueLuck === 'number') {
    if (lastMainVenueLuck < 1.0) {
      state.badLuckStreakMainVenue += 1;
    } else {
      state.badLuckStreakMainVenue = 0;
    }
  }

  // If a warning was already active from previous week, resolve the ambush now
  if (state.ambushWarningActive) {
    const sourceOwner =
      state.owners.find((o) => o.id === state.ambushSourceOwnerId) ??
      state.owners.find((o) => o.rivalHostility >= cfg.ambushHostilityThreshold);

    const rng = createSeededRng(deriveSeed(state.rngSeed, state.week, 'ambush_resolve'));

    if (ambushResponse === 'reinforce_security' && state.whiteCash >= cfg.ambushReinforceCost) {
      state.whiteCash -= cfg.ambushReinforceCost;
      state.securityLevel = Math.min(3, state.securityLevel + 1);
      state.ambushWarningActive = false;
      state.ambushSourceOwnerId = null;
      state.badLuckStreakMainVenue = 0;
      addTx({
        origin: 'caja_blanca',
        destination: 'custodia_privada',
        category: 'seguridad',
        amount: -cfg.ambushReinforceCost,
        currency: 'white',
        cause: 'Operativo de seguridad de emergencia ante emboscada',
      });
      if (sourceOwner) sourceOwner.rivalHostility = Math.max(50, sourceOwner.rivalHostility - 18);
      headlines.push({
        id: `hl_ambush_survived_sec_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: 'Reforzaste la custodia y frenaste el apriete a tiempo. La plaza quedó tensa pero seguís en pie.',
      });
      return;
    }

    if (ambushResponse === 'pact' && state.whiteCash >= cfg.ambushPactCost) {
      state.whiteCash -= cfg.ambushPactCost;
      state.ambushWarningActive = false;
      state.ambushSourceOwnerId = null;
      state.badLuckStreakMainVenue = 0;
      state.rightHandLoyalty = Math.min(100, state.rightHandLoyalty + 18);
      if (sourceOwner) {
        sourceOwner.rivalHostility = Math.max(30, sourceOwner.rivalHostility - 38);
        sourceOwner.playerTrust = Math.min(100, sourceOwner.playerTrust + 15);
      }
      addTx({
        origin: 'caja_blanca',
        destination: sourceOwner?.name ?? 'rival',
        category: 'legal',
        amount: -cfg.ambushPactCost,
        currency: 'white',
        cause: 'Pacto de tregua para desactivar emboscada',
      });
      headlines.push({
        id: `hl_ambush_survived_pact_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: `Cerraste tregua con ${sourceOwner?.name ?? 'la competencia'}. Se enfrió el atentado.`,
      });
      return;
    }

    if (ambushResponse === 'flee_city' && state.whiteCash >= cfg.ambushFleeCost) {
      state.whiteCash -= cfg.ambushFleeCost;
      const otherCities = ['cordoba', 'tucuman', 'santiago_del_estero', 'moron'].filter(
        (id) => id !== state.activeCityId,
      );
      const escapeCity = otherCities[Math.floor(rng() * otherCities.length)] ?? 'tucuman';
      state.activeCityId = escapeCity;
      state.ambushWarningActive = false;
      state.ambushSourceOwnerId = null;
      state.badLuckStreakMainVenue = 0;
      state.playerHeat = Math.max(0, state.playerHeat - 10);
      addTx({
        origin: 'caja_blanca',
        destination: 'escape_ruta',
        category: 'vida',
        amount: -cfg.ambushFleeCost,
        currency: 'white',
        cause: `Salida de emergencia hacia ${escapeCity}`,
      });
      headlines.push({
        id: `hl_ambush_fled_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'alerta',
        text: `Te esfumaste de la plaza hacia ${escapeCity} antes de que se cerrara la encerrona.`,
      });
      return;
    }

    // Ignored warning or couldn't pay: risky escape roll mitigated by securityLevel
    const escapeChance = Math.min(0.45, state.securityLevel * 0.14);
    if (rng() < escapeChance) {
      state.ambushWarningActive = false;
      state.ambushSourceOwnerId = null;
      state.badLuckStreakMainVenue = 0;
      state.energy = Math.max(15, state.energy - 40);
      state.rightHandLoyalty = Math.max(0, state.rightHandLoyalty - 10);
      headlines.push({
        id: `hl_ambush_lucky_${state.week}`,
        week: state.week,
        cityId: state.activeCityId,
        severity: 'critico',
        text: 'Zafaste de milagro del ajuste de cuentas gracias a tu custodia. No tientes más a la suerte.',
      });
      return;
    }

    // Hard Game Over
    state.isDead = true;
    state.deathReason = 'hit_rival';
    state.careerHistory.push(
      `Semana ${state.week}: Ajuste de cuentas fatal ordenado por ${sourceOwner?.name ?? 'un rival'}.`,
    );
    headlines.push({
      id: `hl_hard_game_over_${state.week}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: 'critico',
      text: `Final de la partida: la traición interna y el odio de ${sourceOwner?.name ?? 'la competencia'} derivaron en un atentado fatal.`,
    });
    return;
  }

  // Evaluate first convergence
  const hostileRival = state.owners.find(
    (o) => o.rivalHostility >= cfg.ambushHostilityThreshold,
  );
  const badLuckTriggered = state.badLuckStreakMainVenue >= cfg.ambushBadLuckStreakThreshold;
  const loyaltyBroken = state.rightHandLoyalty < cfg.ambushLoyaltyThreshold;

  if (hostileRival && badLuckTriggered && loyaltyBroken) {
    state.ambushWarningActive = true;
    state.ambushSourceOwnerId = hostileRival.id;
    headlines.push({
      id: `hl_ambush_warning_${state.week}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: 'critico',
      text: `ADVERTENCIA DE EMBOSCADA: ${hostileRival.name} preparó un ajuste y tu mano derecha no te cuida la espalda. Tenés 1 semana para reforzar seguridad, pactar o salir de la ciudad.`,
    });
  }
}
