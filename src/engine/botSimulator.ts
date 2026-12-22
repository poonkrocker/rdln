import type { GameState, ShowBookingDecision, WeeklyDecisions } from '../types';
import { isArtistUnlocked } from './artistUnlocks';
import { getCityById } from './dataLoader';
import {
  CONCESSION_CONFIG,
  STUDY_CATALOG,
  canEnrollStudy,
  getArtistSigningCost,
  getMaxBarConcessions,
  getMaxWeeklyShows,
} from './economyConfig';
import { createInitialGameState } from './initialState';
import { computeNetWorth, getDominantSpecialization } from './progression';
import { triggerArrest } from './riskResolver';
import { canBookShow, computeRivalPressurePct, estimateShowRange, pickNextFreeShowDay } from './showResolver';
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
    const city = getCityById(state.activeCityId);
    const maxSlots = getMaxWeeklyShows(state.escalafon, state.studiesCompleted);
    const domSpec = getDominantSpecialization(state);
    const activeSpecPerk = domSpec.active ? domSpec.key : null;
    const secondarySpecPerk = domSpec.secondaryActive ? domSpec.secondaryKey : null;
    let committedCash = 0;

    if (
      state.barConcessions < getMaxBarConcessions(state.escalafon) &&
      state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 1_200_000
    ) {
      decisions.buyBarConcession = true;
      committedCash += CONCESSION_CONFIG.acquisitionCost;
    }

    const wornOwned = state.ownedVenueIds
      .map((id) => state.venues.find((v) => v.id === id))
      .find((v) => v && v.condition < 65);
    if (wornOwned && state.whiteCash - committedCash >= 600_000) {
      decisions.maintainVenueId = wornOwned.id;
      committedCash += 140_000;
    }

    const ownedCap = Math.min(2, Math.max(1, Math.floor(state.escalafon / 3)));
    if (state.ownedVenueIds.length < ownedCap) {
      const buyableVenue = [...state.venues]
        .filter((v) => {
          if (v.cityId !== state.activeCityId || state.ownedVenueIds.includes(v.id)) return false;
          const ow = state.owners.find((o) => o.id === v.ownerId);
          const minEsc = ow && ow.playerTrust >= 65
            ? Math.max(1, ({ micro: 1, small: 3, medium: 5, large: 7 }[v.tier] ?? 1) - 1)
            : ({ micro: 1, small: 3, medium: 5, large: 7 }[v.tier] ?? 1);
          return state.escalafon >= minEsc;
        })
        .sort((a, b) => b.capacity - a.capacity)
        .find((v) => state.whiteCash - committedCash >= v.salePrice + 2_000_000);
      if (buyableVenue) {
        decisions.purchaseVenueId = buyableVenue.id;
        committedCash += buyableVenue.salePrice;
      }
    }

    if (city && !isTired) {
      const tierMinEsc: Record<string, number> = { micro: 1, small: 3, medium: 5, large: 7 };
      const venues = state.venues.filter((v) => {
        if (v.cityId !== state.activeCityId || v.status === 'closed') return false;
        if (state.ownedVenueIds.includes(v.id)) return true;
        const owner = state.owners.find((o) => o.id === v.ownerId);
        const baseMin = tierMinEsc[v.tier] ?? 1;
        const minEsc = owner && owner.playerTrust >= 65 ? Math.max(1, baseMin - 1) : baseMin;
        return state.escalafon >= minEsc;
      });
      const artists = state.artists
        .filter((a) => isArtistUnlocked(a) && a.stage !== 'retirado' && (a.energy ?? 100) >= 30)
        .sort(
          (a, b) =>
            (b.homeCityId === state.activeCityId ? 10 : 0) +
            b.drawPower -
            ((a.homeCityId === state.activeCityId ? 10 : 0) + a.drawPower),
        )
        .slice(0, 8);
      const bookings: ShowBookingDecision[] = [];
      let energyLeft = state.energy;

      while (bookings.length < maxSlots && energyLeft >= 30) {
        const day = pickNextFreeShowDay(bookings);
        let bestBooking: ShowBookingDecision | null = null;
        let bestProfit = 50_000;

        for (const v of venues) {
          const isOwned = state.ownedVenueIds.includes(v.id);
          const owner = !isOwned ? state.owners.find((o) => o.id === v.ownerId) : undefined;
          for (const a of artists) {
            const check = canBookShow(state, v, a, {
              day,
              existingBookings: bookings,
              committedCash,
              activeSpecPerk,
              secondarySpecPerk,
            });
            if (!check.ok) continue;
            const rosterOwner =
              a.rosterOwnerId && a.rosterOwnerId !== 'player'
                ? state.owners.find((o) => o.id === a.rosterOwnerId)
                : undefined;
            const priorArtistShows = [
              ...(a.recentShows ?? []),
              ...bookings
                .filter((b) => b.artistId === a.id)
                .map((b) => {
                  const bv = state.venues.find((x) => x.id === b.venueId);
                  return {
                    week: state.week,
                    cityId: city.id,
                    venueId: b.venueId,
                    attendance: bv?.capacity ?? 0,
                    capacity: bv?.capacity ?? 1,
                    soldOut: false,
                  };
                }),
            ];
            const est = estimateShowRange({
              rngSeed: state.rngSeed,
              week: state.week,
              season: state.season,
              city,
              venue: v,
              artist: a,
              playerHype: state.hype,
              playerReputation: state.reputacion,
              isOwnedByPlayer: isOwned,
              isSignedArtist: state.signedArtistIds.includes(a.id),
              ownerTrust: owner?.playerTrust ?? 0,
              studiesCompleted: state.studiesCompleted,
              cityPulse: state.cityPulse[city.id] ?? null,
              rivalPressurePct: computeRivalPressurePct(state, city.id, a.primaryGenre),
              sameCityShowsThisWeek: bookings.length + 1,
              activeSpecPerk,
              secondarySpecPerk,
              day,
              priorArtistShows,
              externalAgencyFee: Boolean(rosterOwner && !rosterOwner.relationshipMemory?.allianceActive),
            });
            if (est.scenarios.probable.netProfit > bestProfit) {
              bestProfit = est.scenarios.probable.netProfit;
              bestBooking = { venueId: v.id, artistId: a.id, day };
            }
          }
        }
        if (!bestBooking) break;
        bookings.push(bestBooking);
        energyLeft -= 30;
      }

      if (bookings.length > 0) {
        decisions.showBookings = bookings;
        decisions.workBaseShift = bookings.length < 2;
      } else {
        decisions.extraGigId = 'gig_legal_carga_sonido';
      }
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
