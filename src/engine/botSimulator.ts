import type { GameState, WeeklyDecisions } from '../types';
import {
  CONCESSION_CONFIG,
  STUDY_CATALOG,
  getMaxBarConcessions,
} from './economyConfig';
import { createInitialGameState } from './initialState';
import { computeNetWorth } from './progression';
import { triggerArrest } from './riskResolver';
import { canBookShow } from './showResolver';
import { resolveEventChoice, resolveWeek } from './weeklyResolver';

export type BotProfile =
  | 'conservador'
  | 'agresivo_calle'
  | 'magnate_deuda'
  | 'exploit_shows'
  | 'caida_y_recuperacion';

export interface BotRunResult {
  seed: number;
  netWorth: number;
  escalafon: number;
  timesArrested: number;
  ambushWarnings: number;
  died: boolean;
  softLocked: boolean;
}

export interface BotProfileSummary {
  profile: BotProfile;
  label: string;
  seeds: number;
  totalWeeks: number;
  avgNetWorth: number;
  maxNetWorth: number;
  avgEscalafon: number;
  avgArrests: number;
  deaths: number;
  softLocks: number;
  runs: BotRunResult[];
}

export const BOT_PROFILES: Array<{ id: BotProfile; label: string }> = [
  { id: 'conservador', label: 'Conservador' },
  { id: 'agresivo_calle', label: 'Agresivo calle' },
  { id: 'magnate_deuda', label: 'Magnate deuda' },
  { id: 'exploit_shows', label: 'Exploit shows' },
  { id: 'caida_y_recuperacion', label: 'Caída y recup.' },
];

function pickBotDecisions(profile: BotProfile, state: GameState): WeeklyDecisions {
  const decisions: WeeklyDecisions = {
    workBaseShift: true,
    ambushResponse: state.ambushWarningActive
      ? state.whiteCash >= 220_000
        ? 'reinforce_security'
        : 'ignore'
      : undefined,
  };

  if (state.prisonWeeksRemaining > 0) {
    if (state.whiteCash >= 600_000) {
      decisions.payBail = true;
    }
    return decisions;
  }

  if (profile === 'conservador') {
    decisions.extraGigId = 'gig_legal_volanteo';
    if (!state.activeStudyId) {
      const nextStudy = STUDY_CATALOG.find(
        (c) => !state.studiesCompleted.includes(c.id) && state.whiteCash >= c.cost + 200_000,
      );
      if (nextStudy) decisions.enrollStudyId = nextStudy.id;
    }
    if (
      state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 350_000 &&
      state.barConcessions < Math.min(2, getMaxBarConcessions(state.escalafon))
    ) {
      decisions.buyBarConcession = true;
    }
  }

  if (profile === 'agresivo_calle') {
    if (state.streetTier >= 3 && state.escalafon >= 4) {
      decisions.extraGigId = 'gig_sub_t4_distribucion';
    } else if (state.streetTier >= 2 && state.escalafon >= 3) {
      decisions.extraGigId = 'gig_sub_t3_remis_nocturno';
    } else if (state.streetTier >= 1 && state.escalafon >= 2) {
      decisions.extraGigId = 'gig_sub_t2_guardarropa';
    } else {
      decisions.extraGigId = 'gig_sub_t1_bano';
    }
    if (state.blackCash >= 400_000) {
      decisions.launderAmount = Math.round(state.blackCash * 0.5);
    }
    if (!state.hasLawyer && state.whiteCash >= 600_000) {
      decisions.toggleLawyer = true;
    }
  }

  if (profile === 'magnate_deuda') {
    decisions.extraGigId = 'gig_legal_carga_sonido';
    if (
      state.barConcessions === 0 &&
      state.debt === 0 &&
      state.whiteCash < CONCESSION_CONFIG.acquisitionCost
    ) {
      decisions.takeLoanAmount = CONCESSION_CONFIG.acquisitionCost - state.whiteCash + 150_000;
    }
    if (
      state.barConcessions < getMaxBarConcessions(state.escalafon) &&
      state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 150_000
    ) {
      decisions.buyBarConcession = true;
    }
    if (state.debt > 0 && state.whiteCash >= 350_000) {
      decisions.payDebtAmount = Math.min(state.debt, 200_000);
    }
    // Book a sensible affordable show matching current escalafón
    const affordableVenues = state.venues
      .filter((v) => v.cityId === state.activeCityId && v.status !== 'closed')
      .sort((a, b) => b.capacity - a.capacity);
    const localArtists = state.artists
      .filter((a) => a.stage !== 'retirado' && a.homeCityId === state.activeCityId)
      .sort((a, b) => a.cachet - b.cachet);
    for (const v of affordableVenues) {
      const a = localArtists[0];
      if (a && canBookShow(state, v, a).ok) {
        decisions.showBooking = { venueId: v.id, artistId: a.id, ticketPriceFactor: 1.05 };
        break;
      }
    }
    // Buy a cheap lot when flush
    if (state.ownedVenueIds.length === 0 && state.whiteCash >= 1_400_000) {
      const lot = state.availableLots.find(
        (l) => l.cityId === state.activeCityId && l.salePrice <= 1_000_000,
      );
      if (lot) decisions.purchaseLotId = lot.id;
    }
  }

  if (profile === 'exploit_shows') {
    // Adversarial bot: greedily tries to rent the BIGGEST venue with the BIGGEST artist every week.
    decisions.extraGigId = 'gig_legal_carga_sonido';
    const biggestVenue = [...state.venues]
      .filter((v) => v.cityId === state.activeCityId && v.status !== 'closed')
      .sort((a, b) => b.capacity - a.capacity)[0];
    const biggestArtist = [...state.artists]
      .filter((a) => a.stage !== 'retirado')
      .sort((a, b) => b.drawPower - a.drawPower)[0];
    if (biggestVenue && biggestArtist) {
      decisions.showBooking = {
        venueId: biggestVenue.id,
        artistId: biggestArtist.id,
        ticketPriceFactor: 1.2,
      };
    }
  }

  if (profile === 'caida_y_recuperacion') {
    if (state.week < 20) {
      decisions.extraGigId = 'gig_border_reventa_vip';
      if (
        state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 150_000 &&
        state.barConcessions < Math.min(1, getMaxBarConcessions(state.escalafon))
      ) {
        decisions.buyBarConcession = true;
      }
    } else {
      decisions.extraGigId = 'gig_legal_carga_sonido';
      if (state.debt > 0 && state.whiteCash >= 300_000) {
        decisions.payDebtAmount = Math.min(state.debt, 150_000);
      }
    }
  }

  return decisions;
}

export function runBotSingle(
  profile: BotProfile,
  seed: number,
  totalWeeks = 52,
): BotRunResult {
  let state = createInitialGameState(seed, 'cordoba');
  let ambushWarnings = 0;
  let softLocked = false;

  for (let w = 1; w <= totalWeeks; w++) {
    if (state.isDead) break;

    if (state.pendingEvent) {
      const safeOption = state.pendingEvent.opciones[0];
      if (safeOption) {
        state = resolveEventChoice(state, safeOption.id);
      }
    }

    if (profile === 'caida_y_recuperacion' && w === 20) {
      state.whiteCash = 0;
      state.blackCash = 250_000;
      state.barConcessions = 1;
      triggerArrest(
        state,
        2,
        (entry) => {
          state.transactionLog.unshift({ ...entry, id: `tx_sim_${w}`, week: w });
        },
        [],
        'Caída simulada de mitad de temporada',
      );
    }

    const decisions = pickBotDecisions(profile, state);
    state = resolveWeek(state, decisions);

    if (state.ambushWarningActive) ambushWarnings += 1;
    if (state.whiteCash < -5_000_000 && state.blackCash < 50_000) {
      softLocked = true;
    }
  }

  return {
    seed,
    netWorth: computeNetWorth(state),
    escalafon: state.escalafon,
    timesArrested: state.timesArrested,
    ambushWarnings,
    died: state.isDead,
    softLocked,
  };
}

export function runBotProfile(
  profile: BotProfile,
  seeds = 50,
  totalWeeks = 52,
): BotProfileSummary {
  const label = BOT_PROFILES.find((p) => p.id === profile)?.label ?? profile;
  const runs = Array.from({ length: seeds }, (_, i) =>
    runBotSingle(profile, 1000 + i, totalWeeks),
  );
  const avgNetWorth = Math.round(runs.reduce((a, r) => a + r.netWorth, 0) / runs.length);
  const maxNetWorth = Math.max(...runs.map((r) => r.netWorth));
  const avgEscalafon = Number(
    (runs.reduce((a, r) => a + r.escalafon, 0) / runs.length).toFixed(2),
  );
  const avgArrests = Number(
    (runs.reduce((a, r) => a + r.timesArrested, 0) / runs.length).toFixed(2),
  );
  const deaths = runs.filter((r) => r.died).length;
  const softLocks = runs.filter((r) => r.softLocked).length;

  return {
    profile,
    label,
    seeds,
    totalWeeks,
    avgNetWorth,
    maxNetWorth,
    avgEscalafon,
    avgArrests,
    deaths,
    softLocks,
    runs,
  };
}

export function runAllBotSimulations(seeds = 50, totalWeeks = 52): BotProfileSummary[] {
  return BOT_PROFILES.map((p) => runBotProfile(p.id, seeds, totalWeeks));
}
