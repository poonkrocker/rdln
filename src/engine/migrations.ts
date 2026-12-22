import type { GameState } from '../types';
import { getCities, getInitialArtists, getInitialWorldVenues } from './dataLoader';
import { getSeasonForWeek } from './economyConfig';
import {
  CURRENT_SCHEMA_VERSION,
  buildInitialCityPulse,
  createInitialGameState,
} from './initialState';

/**
 * Pure schema migration pipeline.
 * Upgrades partial v0/v3.3 starter saves to CURRENT_SCHEMA_VERSION and backfills
 * newly added cities, owners, venues, lots, and artists without wiping player progress.
 */
export function migrateGameState(input: unknown): GameState {
  if (!input || typeof input !== 'object') {
    return createInitialGameState();
  }

  const raw = input as Partial<GameState>;
  const seed = typeof raw.rngSeed === 'number' ? raw.rngSeed : 20260401;
  const activeCity = raw.activeCityId ?? 'cordoba';
  const base = createInitialGameState(seed, activeCity);

  const world = getInitialWorldVenues();
  const existingOwners = Array.isArray(raw.owners) ? raw.owners : [];
  const existingOwnerIds = new Set(existingOwners.map((o) => o.id));
  const mergedOwners = [
    ...existingOwners,
    ...world.owners.filter((o) => !existingOwnerIds.has(o.id)),
  ];

  const existingVenues = Array.isArray(raw.venues) ? raw.venues : [];
  const existingVenueIds = new Set(existingVenues.map((v) => v.id));
  const mergedVenues = [
    ...existingVenues,
    ...world.venues.filter((v) => !existingVenueIds.has(v.id)),
  ];

  const existingLots = Array.isArray(raw.availableLots) ? raw.availableLots : [];
  const existingLotIds = new Set(existingLots.map((l) => l.id));
  const mergedLots = [
    ...existingLots,
    ...world.availableLots.filter((l) => !existingLotIds.has(l.id)),
  ];

  const existingArtists = Array.isArray(raw.artists) ? raw.artists : [];
  const existingArtistIds = new Set(existingArtists.map((a) => a.id));
  const catalogArtists = getInitialArtists();
  const mergedArtists = [
    ...existingArtists,
    ...catalogArtists.filter((a) => !existingArtistIds.has(a.id)),
  ];

  const defaultPulse = buildInitialCityPulse();
  const mergedPulse = { ...defaultPulse, ...(raw.cityPulse ?? {}) };
  for (const city of getCities()) {
    if (!mergedPulse[city.id]) {
      mergedPulse[city.id] = defaultPulse[city.id]!;
    }
  }

  const week = typeof raw.week === 'number' && raw.week >= 1 ? raw.week : base.week;

  return {
    ...base,
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    week,
    year: typeof raw.year === 'number' && raw.year >= 1 ? raw.year : Math.ceil(week / 52),
    season: raw.season ?? getSeasonForWeek(week),
    owners: mergedOwners,
    venues: mergedVenues,
    availableLots: mergedLots,
    artists: mergedArtists,
    cityPulse: mergedPulse,
    specialization: {
      ...base.specialization,
      ...(raw.specialization ?? {}),
    },
    studiesCompleted: Array.isArray(raw.studiesCompleted) ? raw.studiesCompleted : [],
    careerHistory: Array.isArray(raw.careerHistory) ? raw.careerHistory : base.careerHistory,
    ownedVenueIds: Array.isArray(raw.ownedVenueIds) ? raw.ownedVenueIds : [],
    signedArtistIds: Array.isArray(raw.signedArtistIds) ? raw.signedArtistIds : [],
    unlockedSponsorIds: Array.isArray(raw.unlockedSponsorIds) ? raw.unlockedSponsorIds : [],
    lastWeekShowReports: Array.isArray(raw.lastWeekShowReports) ? raw.lastWeekShowReports : [],
    weeklyDigest: Array.isArray(raw.weeklyDigest) ? raw.weeklyDigest : base.weeklyDigest,
    transactionLog: Array.isArray(raw.transactionLog) ? raw.transactionLog : base.transactionLog,
  };
}
