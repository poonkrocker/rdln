import type { Artist, CityId } from '../types';
import { getCities } from './dataLoader';
import { hashSeed } from './rng';

export const ARTIST_ECOSYSTEM_CONFIG = {
  defaultContractWeeks: 26,
  tourCostRatio: 0.4,
  tourGrossRatio: 0.52,
  tourEnergyCost: 10,
  tourCooldownWeeks: 4,
  tourPopularityGain: 18,
  collabCostBothSigned: 120_000,
  collabCostWithGuest: 220_000,
  collabEnergyCost: 10,
  collabPopularityGain: 8,
  collabLoyaltyGain: 6,
  collabDrawGain: 3,
  scoutCost: 85_000,
  scoutEnergyCost: 10,
  scoutWeeksAdvance: 4,
  scoutGrowthGain: 8,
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

  return {
    ...artist,
    popularityByCity: mergedPop,
    fanLoyalty: typeof artist.fanLoyalty === 'number' ? clamp(artist.fanLoyalty, 0, 100) : defaultLoyalty,
    growthPotential:
      typeof artist.growthPotential === 'number'
        ? clamp(artist.growthPotential, 0, 100)
        : defaultGrowth,
    showsPlayed: typeof artist.showsPlayed === 'number' ? Math.max(0, artist.showsPlayed) : 0,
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
