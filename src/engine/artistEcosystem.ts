import type { Artist, ArtistRecentShow, CityId } from '../types';
import { getCities } from './dataLoader';
import { hashSeed } from './rng';

export const ARTIST_ECOSYSTEM_CONFIG = {
  defaultContractWeeks: 26,
  tourCostRatio: 0.4,
  tourGrossRatio: 0.52,
  tourEnergyCost: 10,
  tourArtistEnergyCost: 24,
  tourCooldownWeeks: 4,
  tourPopularityGain: 18,
  collabCostBothSigned: 120_000,
  collabCostWithGuest: 220_000,
  collabEnergyCost: 10,
  collabCooldownWeeks: 6,
  collabPopularityGain: 8,
  collabLoyaltyGain: 6,
  collabDrawGain: 3,
  scoutCost: 85_000,
  scoutEnergyCost: 10,
  scoutWeeksAdvance: 4,
  scoutGrowthGain: 8,
  minEnergyToBook: 30,
  secondWeeklyShowMinEnergy: 55,
  showArtistEnergyCost: 28,
  secondShowExtraEnergyCost: 10,
  weeklyIdleEnergyRecovery: 26,
  weeklySingleShowEnergyRecovery: 10,
  maxArtistWeeklyShows: 2,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function buildDefaultPopularityByCity(artist: Artist): Record<string, number> {
  const map: Record<string, number> = {};
  const homePop = clamp(Math.round(42 + artist.drawPower * 0.45), 35, 92);
  for (const city of getCities()) {
    if (city.id === artist.homeCityId) {
      map[city.id] = homePop;
    } else {
      const taste = city.gustos_musicales[artist.primaryGenre] ?? 40;
      const awayPop = clamp(Math.round(12 + artist.drawPower * 0.16 + taste * 0.18), 10, 68);
      map[city.id] = awayPop;
    }
  }
  return map;
}

export function hydrateArtistEcosystem(artist: Artist): Artist {
  const defaultPop = buildDefaultPopularityByCity(artist);
  const mergedPop: Partial<Record<CityId, number>> = {
    ...defaultPop,
    ...(artist.popularityByCity ?? {}),
  };

  // Deterministic growth potential based on id + lifecycle stage so there is no drift across runs
  const idHash = hashSeed(artist.id);
  const stageBase =
    artist.stage === 'emergente'
      ? 58
      : artist.stage === 'pico'
        ? 42
        : artist.stage === 'meseta'
          ? 34
          : 28;
  const defaultGrowth = clamp(stageBase + (idHash % 33), 25, 95);
  const defaultLoyalty = clamp(
    Math.round(40 + (artist.drawPower * 0.25) + (artist.stage === 'meseta' ? 12 : 0) + (idHash % 11)),
    30,
    88,
  );

  const contractWeeksLeft =
    artist.rosterOwnerId !== null
      ? typeof artist.contractWeeksLeft === 'number' && artist.contractWeeksLeft > 0
        ? Math.round(artist.contractWeeksLeft)
        : ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks
      : undefined;

  return {
    ...artist,
    contractWeeksLeft,
    popularityByCity: mergedPop,
    fanLoyalty: typeof artist.fanLoyalty === 'number' ? clamp(artist.fanLoyalty, 0, 100) : defaultLoyalty,
    growthPotential:
      typeof artist.growthPotential === 'number'
        ? clamp(artist.growthPotential, 0, 100)
        : defaultGrowth,
    showsPlayed: typeof artist.showsPlayed === 'number' ? Math.max(0, artist.showsPlayed) : 0,
    energy: typeof artist.energy === 'number' ? clamp(artist.energy, 0, 100) : 100,
    recentShows: Array.isArray(artist.recentShows) ? artist.recentShows.slice(-8) : [],
  };
}

export function getArtistCityPopularity(artist: Artist, cityId: CityId): number {
  const existing = artist.popularityByCity?.[cityId];
  if (typeof existing === 'number') {
    return clamp(existing, 0, 100);
  }
  const fallback = buildDefaultPopularityByCity(artist);
  return fallback[cityId] ?? 40;
}

/**
 * Maps territorial popularity (0..100) into a gentle demand multiplier (0.86..1.14)
 * so home-town artists and toured artists draw noticeably better than unknown outsiders.
 */
export function getTerritorialMultiplier(artist: Artist, cityId: CityId): number {
  const pop = getArtistCityPopularity(artist, cityId);
  const raw = 0.86 + (pop / 100) * 0.28;
  return Number(clamp(raw, 0.86, 1.14).toFixed(3));
}

/**
 * Context-aware commercial cannibalization multiplier for recent shows by the same artist.
 * Accounts for same-week vs 1-3 weeks prior, same venue vs same city, sellout relief
 * ("segunda función por entradas agotadas"), fan loyalty, and emerging momentum.
 */
export function computeRepeatShowMultiplier(
  artist: Artist,
  cityId: CityId,
  venueId: string,
  week: number,
  priorShows?: ArtistRecentShow[],
): number {
  const shows = priorShows ?? artist.recentShows ?? [];
  if (shows.length === 0) return 1;

  const loyalty = clamp(artist.fanLoyalty ?? 50, 0, 100);
  let mult = 1;

  for (const s of shows) {
    const delta = week - s.week;
    if (delta < 0 || delta > 3) continue;

    const sameVenue = s.venueId === venueId;
    const sameCity = s.cityId === cityId;
    if (!sameVenue && !sameCity) continue;

    const soldOut = s.isForecast
      ? Boolean(s.soldOut)
      : s.soldOut || (s.capacity > 0 && s.attendance >= s.capacity * 0.95);
    let penalty = 0;

    if (delta === 0) {
      if (sameVenue) {
        penalty = 0.46 - (soldOut ? 0.14 : 0) - (loyalty / 100) * 0.06;
      } else {
        penalty = 0.3 - (soldOut ? 0.08 : 0) - (loyalty / 100) * 0.05;
      }
      penalty = clamp(penalty, 0.16, 0.55);
    } else {
      const sameVenueTable = [0, 0.24, 0.15, 0.08];
      const sameCityTable = [0, 0.12, 0.07, 0.04];
      const base = sameVenue ? (sameVenueTable[delta] ?? 0) : (sameCityTable[delta] ?? 0);
      const loyaltySoftener = (loyalty / 100) * 0.2 + (artist.stage === 'emergente' ? 0.1 : 0);
      const selloutRelief = soldOut ? 0.05 : 0;
      penalty = Math.max(0, base * (1 - Math.min(0.3, loyaltySoftener)) - selloutRelief);
    }

    mult *= 1 - penalty;
  }

  return Number(clamp(mult, 0.35, 1.0).toFixed(3));
}

export function recordArtistRecentShow(
  artist: Artist,
  entry: ArtistRecentShow,
): void {
  const prev = Array.isArray(artist.recentShows) ? artist.recentShows : [];
  artist.recentShows = [...prev, entry].slice(-8);
}

export function syncArtistCachetWithDraw(artist: Artist): void {
  const marketFloor = Math.round(
    75_000 + Math.pow(Math.max(0, artist.drawPower - 25) / 20, 2.35) * 105_000,
  );
  if (marketFloor > artist.cachet) {
    artist.cachet = marketFloor;
  }
}

export function recordArtistShowImpact(
  artist: Artist,
  cityId: CityId,
  occupancyRate: number,
): void {
  if (!artist.popularityByCity) {
    artist.popularityByCity = buildDefaultPopularityByCity(artist);
  }
  const currentPop = getArtistCityPopularity(artist, cityId);
  const popGain = occupancyRate >= 0.75 ? 7 : occupancyRate >= 0.45 ? 4 : 2;
  artist.popularityByCity[cityId] = clamp(currentPop + popGain, 0, 100);

  // Small spill-over to other cities when a show packs the house
  if (occupancyRate >= 0.75) {
    for (const city of getCities()) {
      if (city.id === cityId) continue;
      const other = getArtistCityPopularity(artist, city.id);
      artist.popularityByCity[city.id] = clamp(other + 1, 0, 100);
    }
  }

  artist.showsPlayed = (artist.showsPlayed ?? 0) + 1;
  const loyaltyGain = occupancyRate >= 0.65 ? 2 : occupancyRate < 0.25 ? -1 : 0;
  artist.fanLoyalty = clamp((artist.fanLoyalty ?? 50) + loyaltyGain, 0, 100);

  // Emerging artists with high growthPotential gain momentum from successful gigs
  if (
    artist.stage === 'emergente' &&
    occupancyRate >= 0.65 &&
    (artist.growthPotential ?? 50) >= 60 &&
    artist.showsPlayed % 3 === 0
  ) {
    artist.drawPower = clamp(artist.drawPower + 1, 25, 98);
    syncArtistCachetWithDraw(artist);
  }
}

export function getTourCost(artist: Artist): number {
  return Math.round(artist.cachet * ARTIST_ECOSYSTEM_CONFIG.tourCostRatio);
}

export function getCollabCost(a: Artist, b: Artist, signedArtistIds: string[]): number {
  const bothSigned = signedArtistIds.includes(a.id) && signedArtistIds.includes(b.id);
  return bothSigned
    ? ARTIST_ECOSYSTEM_CONFIG.collabCostBothSigned
    : ARTIST_ECOSYSTEM_CONFIG.collabCostWithGuest;
}
