import type { GameState, ShowBookingDecision, WeeklyDecisions } from '../types';
import { isArtistUnlocked } from './artistUnlocks';
import {
  CONCESSION_CONFIG,
  STUDY_CATALOG,
  canEnrollStudy,
  getArtistSigningCost,
  getMaxBarConcessions,
  getMaxWeeklyShows,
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
  const isTired = state.energy < 40;
  const decisions: WeeklyDecisions = {
    workBaseShift: !isTired || state.whiteCash < 150_000,
    restThisWeek: isTired,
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
    if (!isTired) decisions.extraGigId = state.escalafon >= 3 ? 'gig_legal_privada_vip' : 'gig_legal_volanteo';
    if (!state.activeStudyId) {
      const nextStudy = STUDY_CATALOG.find(
        (c) =>
          canEnrollStudy(c, state).ok &&
          state.whiteCash >= c.cost + 180_000,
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
    if (!isTired) {
      if (state.streetTier >= 3 && state.escalafon >= 4) {
        decisions.extraGigId = 'gig_sub_t4_distribucion';
      } else if (state.streetTier >= 2 && state.escalafon >= 3) {
        decisions.extraGigId = 'gig_sub_t3_remis_nocturno';
      } else if (state.streetTier >= 1 && state.escalafon >= 2) {
        decisions.extraGigId = 'gig_sub_t2_guardarropa';
      } else {
        decisions.extraGigId = 'gig_sub_t1_bano';
      }
    }
    if (state.blackCash >= 350_000) {
      decisions.launderAmount = Math.min(state.blackCash, 400_000);
    }
    if (!state.hasLawyer && state.whiteCash >= 500_000) {
      decisions.toggleLawyer = true;
    }
  }

  if (profile === 'magnate_deuda') {
    if (!isTired) decisions.extraGigId = 'gig_legal_carga_sonido';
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
    // Sign an affordable emerging free-agent artist when flush
    if (state.signedArtistIds.length === 0 && state.whiteCash >= 700_000) {
      const freeArtist = state.artists
        .filter((a) => isArtistUnlocked(a) && a.rosterOwnerId === null && a.stage !== 'retirado')
        .sort((a, b) => a.cachet - b.cachet)[0];
      if (freeArtist && state.whiteCash >= getArtistSigningCost(freeArtist, state.studiesCompleted) + 250_000) {
        decisions.signArtistId = freeArtist.id;
      }
    }
    // Book up to maxShows when energy permits
    if (state.energy >= 60) {
      const maxSlots = getMaxWeeklyShows(state.escalafon, state.studiesCompleted);
      const affordableVenues = state.venues
        .filter((v) => v.cityId === state.activeCityId && v.status !== 'closed')
        .sort((a, b) => b.capacity - a.capacity);
      const localArtists = state.artists
        .filter((a) => isArtistUnlocked(a) && a.stage !== 'retirado' && a.homeCityId === state.activeCityId)
        .sort((a, b) => a.cachet - b.cachet);
      const bookings: ShowBookingDecision[] = [];
      for (const v of affordableVenues) {
        if (bookings.length >= maxSlots) break;
        const a = localArtists[bookings.length % localArtists.length];
        if (a && canBookShow(state, v, a).ok) {
          bookings.push({ venueId: v.id, artistId: a.id, ticketPriceFactor: 1.05 });
        }
      }
      if (bookings.length > 0) decisions.showBookings = bookings;
    }
    if (state.ownedVenueIds.length === 0 && state.whiteCash >= 1_400_000) {
      const lot = state.availableLots.find(
        (l) => l.cityId === state.activeCityId && l.salePrice <= 1_000_000,
      );
      if (lot) decisions.purchaseLotId = lot.id;
    }
  }

  if (profile === 'exploit_shows') {
    if (!isTired) decisions.extraGigId = 'gig_legal_carga_sonido';
    const biggestVenue = [...state.venues]
      .filter((v) => v.cityId === state.activeCityId && v.status !== 'closed')
      .sort((a, b) => b.capacity - a.capacity)[0];
    const biggestArtist = [...state.artists]
      .filter((a) => isArtistUnlocked(a) && a.stage !== 'retirado')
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
      if (!isTired) decisions.extraGigId = 'gig_border_reventa_vip';
      if (
        state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 150_000 &&
        state.barConcessions < Math.min(1, getMaxBarConcessions(state.escalafon))
      ) {
        decisions.buyBarConcession = true;
      }
    } else {
      if (!isTired) decisions.extraGigId = 'gig_legal_carga_sonido';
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
