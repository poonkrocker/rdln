import type { Artist, CityConfig, GameState, Season, ShowReport, Venue } from '../types';
import { getCityById } from './dataLoader';
import {
  ARTIST_STAGE_MODIFIERS,
  ECONOMY_CONFIG,
  SHOW_MIN_ESCALAFON_BY_TIER,
  rollLuckFactor,
} from './economyConfig';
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

export interface ShowBookabilityResult {
  ok: boolean;
  reason?: string;
  minEscalafon: number;
  upfrontCost: number;
}

export interface ShowRangeEstimate {
  minAttendance: number;
  maxAttendance: number;
  minProfit: number;
  maxProfit: number;
  upfrontCost: number;
  genreAffinity: number;
  capacity: number;
}

export function computeShowCosts(
  city: CityConfig,
  venue: Venue,
  artist: Artist,
  isOwnedByPlayer: boolean,
): { rentCost: number; securityCost: number; artistCachet: number; upfrontCost: number } {
  const stageMod = ARTIST_STAGE_MODIFIERS[artist.stage];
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
  const upfrontCost = Math.round(rentCost + securityCost + artistCachet * 0.5);

  return { rentCost, securityCost, artistCachet, upfrontCost };
}

export function canBookShow(
  state: GameState,
  venue: Venue,
  artist: Artist,
): ShowBookabilityResult {
  const city = getCityById(venue.cityId);
  const isOwned = state.ownedVenueIds.includes(venue.id);
  const minEscalafon = SHOW_MIN_ESCALAFON_BY_TIER[venue.tier];
  const costs = city
    ? computeShowCosts(city, venue, artist, isOwned)
    : { rentCost: 0, securityCost: 0, artistCachet: artist.cachet, upfrontCost: artist.cachet };

  if (artist.stage === 'retirado') {
    return {
      ok: false,
      reason: `${artist.name} ya se retiró de los escenarios.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
  }

  if (venue.status === 'closed') {
    return {
      ok: false,
      reason: `${venue.name} está clausurado.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
  }

  if (!isOwned && state.escalafon < minEscalafon) {
    return {
      ok: false,
      reason: `Requiere Escalafón ${minEscalafon} para alquilar un local "${venue.tier}".`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
  }

  if (!isOwned) {
    const owner = state.owners.find((o) => o.id === venue.ownerId);
    if (owner && owner.rivalHostility >= 75) {
      return {
        ok: false,
        reason: `${owner.name} no te alquila el local por alta hostilidad (${owner.rivalHostility}/100).`,
        minEscalafon,
        upfrontCost: costs.upfrontCost,
      };
    }
  }

  if (state.whiteCash < costs.upfrontCost) {
    return {
      ok: false,
      reason: `Necesitás $${costs.upfrontCost.toLocaleString('es-AR')} de inversión previa en blanco.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
  }

  return {
    ok: true,
    minEscalafon,
    upfrontCost: costs.upfrontCost,
  };
}

function evaluateShowWithLuck(input: ResolveShowInput, luckFactor: number): ShowReport {
  const {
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
  const promoterFactor = 0.65 + (playerReputation / 100) * 0.3 + (playerHype / 100) * 0.25;
  const conditionFactor = 0.65 + (venue.condition / 100) * 0.35;
  const freqFactor = 0.82 + city.economia.frecuencia_baile_semanal * 0.16;

  // Step 1: Artist-driven convocatoria (no longer scales magically with venue capacity!)
  const artistBaseAudience = Math.round(25 + Math.pow(artist.drawPower / 25, 2.75) * 35);
  const rawDemand =
    artistBaseAudience *
    stageMod.drawMult *
    genreAffinity *
    seasonalityMult *
    promoterFactor *
    conditionFactor *
    priceElasticity *
    freqFactor *
    luckFactor;

  const attendance = Math.max(0, Math.min(venue.capacity, Math.round(rawDemand)));
  const occupancyRate = venue.capacity > 0 ? attendance / venue.capacity : 0;

  // Step 2: Rentabilidad (P&L)
  const ticketPrice =
    ECONOMY_CONFIG.ticketBaseByVenueTier[venue.tier] *
    venue.priceMultiplier *
    city.economia.precio_entrada_sugerido *
    clampedPriceFactor;

  const ticketShare = isOwnedByPlayer ? 0.8 : 0.55;
  const ticketRevenue = Math.round(attendance * ticketPrice * ticketShare);

  const barGross =
    attendance *
    ECONOMY_CONFIG.barSpendPerAttendeeBase *
    city.economia.margen_barra *
    (0.85 + occupancyRate * 0.25);
  const playerBarShare = isOwnedByPlayer ? 1.0 : 0.15;
  const barRevenue = Math.round(barGross * ECONOMY_CONFIG.barMarginRatio * playerBarShare);

  const { rentCost, securityCost, artistCachet, upfrontCost } = computeShowCosts(
    city,
    venue,
    artist,
    isOwnedByPlayer,
  );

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
    upfrontCost,
    netProfit,
    venueHeatDelta,
  };
}

/**
 * Separates show resolution into:
 *   1) convocatoria (artist-driven audience bounded by venue capacity)
 *   2) rentabilidad (ticket + bar share - rent - security - artist cachet)
 * Uses a single deterministic uniform luckFactor [0.80, 1.25] seeded by (rngSeed, week, venue.id).
 */
export function resolveShow(input: ResolveShowInput): ShowReport {
  const rng = createSeededRng(deriveSeed(input.rngSeed, input.week, input.venue.id));
  const luckFactor = rollLuckFactor(rng, ECONOMY_CONFIG);
  return evaluateShowWithLuck(input, luckFactor);
}

/**
 * Non-spoiler range forecast using [minLuck, maxLuck] so the UI does NOT reveal
 * the hidden weekly RNG roll before the player commits.
 */
export function estimateShowRange(input: ResolveShowInput): ShowRangeEstimate {
  const [minLuck, maxLuck] = ECONOMY_CONFIG.luckRange;
  const low = evaluateShowWithLuck(input, minLuck);
  const high = evaluateShowWithLuck(input, maxLuck);
  return {
    minAttendance: low.attendance,
    maxAttendance: high.attendance,
    minProfit: low.netProfit,
    maxProfit: high.netProfit,
    upfrontCost: low.upfrontCost,
    genreAffinity: low.genreAffinity,
    capacity: low.capacity,
  };
}
