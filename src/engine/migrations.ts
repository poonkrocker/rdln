import type { GameState } from '../types';
import { hydrateArtistEcosystem } from './artistEcosystem';
import { checkArtistUnlockRequirements, isArtistUnlocked } from './artistUnlocks';
import { getCities, getInitialArtists, getInitialWorldVenues } from './dataLoader';
import { getSeasonForWeek } from './economyConfig';
import {
  CURRENT_SCHEMA_VERSION,
  buildInitialCityPulse,
  createInitialGameState,
} from './initialState';
import { hydrateNpcOwner } from './npcCompetition';

/**
 * Pure schema migration pipeline.
 * Upgrades partial v0/v1/v2/v3 saves to CURRENT_SCHEMA_VERSION and backfills
 * newly added cities, owners, venues, lots, artists, and ecosystem/NPC metadata.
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
  const existingVenues = Array.isArray(raw.venues) ? raw.venues : [];
  const existingVenueIds = new Set(existingVenues.map((v) => v.id));
  const mergedVenues = [
    ...existingVenues,
    ...world.venues.filter((v) => !existingVenueIds.has(v.id)),
  ];

  const existingOwners = Array.isArray(raw.owners) ? raw.owners : [];
  const existingOwnerIds = new Set(existingOwners.map((o) => o.id));
  const mergedOwners = [
    ...existingOwners,
    ...world.owners.filter((o) => !existingOwnerIds.has(o.id)),
  ].map((o) => hydrateNpcOwner(o, mergedVenues));

  const existingLots = Array.isArray(raw.availableLots) ? raw.availableLots : [];
  const existingLotIds = new Set(existingLots.map((l) => l.id));
  const mergedLots = [
    ...existingLots,
    ...world.availableLots.filter((l) => !existingLotIds.has(l.id)),
  ];

  const week = typeof raw.week === 'number' && raw.week >= 1 ? raw.week : base.week;
  const escalafon = typeof raw.escalafon === 'number' ? raw.escalafon : base.escalafon;
  const reputacion = typeof raw.reputacion === 'number' ? raw.reputacion : base.reputacion;

  const existingArtists = Array.isArray(raw.artists) ? raw.artists : [];
  const existingArtistIds = new Set(existingArtists.map((a) => a.id));
  const catalogArtists = getInitialArtists();
  const backfilledArtists = catalogArtists
    .filter((a) => !existingArtistIds.has(a.id))
    .map((artist) => {
      if (isArtistUnlocked(artist)) return artist;
      const req = checkArtistUnlockRequirements(artist, {
        week,
        escalafon,
        reputacion,
        owners: mergedOwners,
      });
      if (req.ok) {
        return {
          ...artist,
          isUnlocked: true,
          unlockedAtWeek: artist.unlock?.minWeek ?? week,
        };
      }
      return artist;
    });
  const signedSet = new Set(Array.isArray(raw.signedArtistIds) ? raw.signedArtistIds : []);
  const mergedArtists = [...existingArtists, ...backfilledArtists].map((a) => {
    const normalized =
      signedSet.has(a.id) && !a.rosterOwnerId ? { ...a, rosterOwnerId: 'player' } : a;
    return hydrateArtistEcosystem(normalized);
  });

  const defaultPulse = buildInitialCityPulse();
  const mergedPulse = { ...defaultPulse, ...(raw.cityPulse ?? {}) };
  for (const city of getCities()) {
    if (!mergedPulse[city.id]) {
      mergedPulse[city.id] = defaultPulse[city.id]!;
    }
  }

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
    narrativeChains: Array.isArray(raw.narrativeChains) ? raw.narrativeChains : [],
    weeklyDigest: Array.isArray(raw.weeklyDigest) ? raw.weeklyDigest : base.weeklyDigest,
    transactionLog: Array.isArray(raw.transactionLog) ? raw.transactionLog : base.transactionLog,
  };
}
