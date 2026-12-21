import type { Artist, CityConfig, Season, ShowReport, Venue } from '../types';
import { ARTIST_STAGE_MODIFIERS, ECONOMY_CONFIG, rollLuckFactor } from './economyConfig';
import { createSeededRng, deriveSeed } from './rng';

export interface ResolveShowInput {
  rngSeed: number;
  week: number;
  season: Season;
  city: CityConfig;
  venue: Venue;
  artist: Artist;
  playerHype: number;
  playerReputation: number;
  isOwnedByPlayer: boolean;
  ticketPriceFactor?: number;
}

/**
 * Separates show resolution into:
 *   1) convocatoria (attendance bounded by venue capacity and genre/season/artist affinity)
 *   2) rentabilidad (ticket + bar revenue - rent - security - artist cachet)
 * Uses a single deterministic uniform luckFactor [0.80, 1.25] seeded by (rngSeed, week, venue.id).
 */
export function resolveShow(input: ResolveShowInput): ShowReport {
  const {
    rngSeed,
    week,
    season,
    city,
    venue,
    artist,
    playerHype,
    playerReputation,
    isOwnedByPlayer,
    ticketPriceFactor = 1,
  } = input;

  const clampedPriceFactor = Math.max(0.75, Math.min(1.4, ticketPriceFactor));
  const rng = createSeededRng(deriveSeed(rngSeed, week, venue.id));
  const luckFactor = rollLuckFactor(rng, ECONOMY_CONFIG);

  const cityTaste = city.gustos_musicales[artist.primaryGenre] ?? 35;
  const secondaryTaste = artist.secondaryGenre
    ? (city.gustos_musicales[artist.secondaryGenre] ?? 25)
    : 0;
  const blendedTaste = Math.max(cityTaste, cityTaste * 0.8 + secondaryTaste * 0.25);

  const venueGenreBonus = venue.preferredGenres.includes(artist.primaryGenre)
    ? 1.12
    : artist.secondaryGenre && venue.preferredGenres.includes(artist.secondaryGenre)
      ? 1.05
      : 0.88;

  const genreAffinity = Math.max(0.45, Math.min(1.3, (blendedTaste / 80) * venueGenreBonus));
  const seasonalityMult = city.estacionalidad[season] ?? 1;
  const stageMod = ARTIST_STAGE_MODIFIERS[artist.stage];
  const priceElasticity = Math.max(0.62, Math.min(1.22, 1.18 - (clampedPriceFactor - 0.8) * 0.85));
  const reputationLift = 0.72 + (playerReputation / 100) * 0.28 + (playerHype / 100) * 0.25;
  const conditionFactor = 0.65 + (venue.condition / 100) * 0.35;
  const freqFactor = 0.82 + city.economia.frecuencia_baile_semanal * 0.16;

  // Step 1: Convocatoria (attendance)
  const rawDemandRatio =
    (artist.drawPower / 100) *
    stageMod.drawMult *
    genreAffinity *
    seasonalityMult *
    reputationLift *
    conditionFactor *
    priceElasticity *
    freqFactor *
    luckFactor;

  const attendance = Math.max(
    0,
    Math.min(venue.capacity, Math.round(venue.capacity * Math.min(1.08, rawDemandRatio))),
  );
  const occupancyRate = venue.capacity > 0 ? attendance / venue.capacity : 0;

  // Step 2: Rentabilidad (P&L)
  const ticketPrice =
    ECONOMY_CONFIG.ticketBaseByVenueTier[venue.tier] *
    venue.priceMultiplier *
    city.economia.precio_entrada_sugerido *
    clampedPriceFactor;

  const ticketShare = isOwnedByPlayer ? 0.85 : 0.62;
  const ticketRevenue = Math.round(attendance * ticketPrice * ticketShare);

  const barGross =
    attendance *
    ECONOMY_CONFIG.barSpendPerAttendeeBase *
    city.economia.margen_barra *
    (0.85 + occupancyRate * 0.25);
  const playerBarShare = isOwnedByPlayer ? 1.0 : 0.25;
  const barRevenue = Math.round(barGross * ECONOMY_CONFIG.barMarginRatio * playerBarShare);

  const rentCost = isOwnedByPlayer
    ? Math.round(ECONOMY_CONFIG.rentBaseByVenueTier[venue.tier] * venue.rentIndex * 0.22)
    : Math.round(
        ECONOMY_CONFIG.rentBaseByVenueTier[venue.tier] *
          venue.rentIndex *
          city.economia.costo_alquiler,
      );

  const securityCost = Math.round(
    ECONOMY_CONFIG.securityBaseByVenueTier[venue.tier] * city.economia.costo_seguridad,
  );
  const artistCachet = Math.round(artist.cachet * stageMod.cachetMult);

  const netProfit = ticketRevenue + barRevenue - rentCost - securityCost - artistCachet;

  // Venue heat scales with occupancy & neighbor friction (separate from playerHeat)
  const venueHeatDelta = Math.round(
    occupancyRate * venue.neighborFriction * 12 * city.economia.riesgo_clausura +
      (attendance >= venue.capacity * 0.9 ? 3 : 0),
  );

  return {
    week,
    venueId: venue.id,
    venueName: venue.name,
    cityId: city.id,
    artistId: artist.id,
    artistName: artist.name,
    genre: artist.primaryGenre,
    capacity: venue.capacity,
    attendance,
    occupancyRate: Number(occupancyRate.toFixed(3)),
    luckFactor: Number(luckFactor.toFixed(3)),
    genreAffinity: Number(genreAffinity.toFixed(3)),
    ticketRevenue,
    barRevenue,
    rentCost,
    securityCost,
    artistCachet,
    netProfit,
    venueHeatDelta,
  };
}
