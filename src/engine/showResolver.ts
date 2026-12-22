import type { Artist, CityConfig, GameState, Season, ShowReport, Sponsor, Venue } from '../types';
import { checkArtistUnlockRequirements, isArtistUnlocked } from './artistUnlocks';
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
  isSignedArtist?: boolean;
  ownerTrust?: number;
  studiesCompleted?: string[];
  sponsor?: Sponsor | null;
  isExhausted?: boolean;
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
  rentDiscountPct: number;
  cachetDiscountPct: number;
}

export function computeShowCosts(
  city: CityConfig,
  venue: Venue,
  artist: Artist,
  isOwnedByPlayer: boolean,
  options?: {
    isSignedArtist?: boolean;
    ownerTrust?: number;
    studiesCompleted?: string[];
  },
): {
  rentCost: number;
  securityCost: number;
  artistCachet: number;
  upfrontCost: number;
  rentDiscountPct: number;
  cachetDiscountPct: number;
} {
  const stageMod = ARTIST_STAGE_MODIFIERS[artist.stage];
  const studies = options?.studiesCompleted ?? [];
  const trust = options?.ownerTrust ?? 0;

  let rentMult = 1;
  if (!isOwnedByPlayer && trust >= 40) rentMult *= 0.85;
  if (studies.includes('study_carrera_gerencia_nocturna')) rentMult *= 0.85;

  const baseRent = isOwnedByPlayer
    ? ECONOMY_CONFIG.rentBaseByVenueTier[venue.tier] * venue.rentIndex * 0.22
    : ECONOMY_CONFIG.rentBaseByVenueTier[venue.tier] *
      venue.rentIndex *
      city.economia.costo_alquiler;
  const rentCost = Math.round(baseRent * rentMult);

  const secMult = studies.includes('study_produccion_sonido') ? 0.9 : 1;
  const securityCost = Math.round(
    ECONOMY_CONFIG.securityBaseByVenueTier[venue.tier] * city.economia.costo_seguridad * secMult,
  );

  let cachetMult = 1;
  if (options?.isSignedArtist) {
    cachetMult = studies.includes('study_produccion_musical') ? 0.45 : 0.6;
  }
  const artistCachet = Math.round(artist.cachet * stageMod.cachetMult * cachetMult);
  const upfrontCost = Math.round(rentCost + securityCost + artistCachet * 0.5);

  return {
    rentCost,
    securityCost,
    artistCachet,
    upfrontCost,
    rentDiscountPct: Math.round((1 - rentMult) * 100),
    cachetDiscountPct: Math.round((1 - cachetMult) * 100),
  };
}

export function canBookShow(
  state: GameState,
  venue: Venue,
  artist: Artist,
): ShowBookabilityResult {
  const city = getCityById(venue.cityId);
  const isOwned = state.ownedVenueIds.includes(venue.id);
  const owner = !isOwned ? state.owners.find((o) => o.id === venue.ownerId) : undefined;
  const trust = owner?.playerTrust ?? 0;
  const isSignedArtist = state.signedArtistIds.includes(artist.id);

  // Trusted contact (65+ trust) opens doors 1 escalafon earlier!
  const baseMinEsc = SHOW_MIN_ESCALAFON_BY_TIER[venue.tier];
  const minEscalafon = !isOwned && trust >= 65 ? Math.max(1, baseMinEsc - 1) : baseMinEsc;

  const costs = city
    ? computeShowCosts(city, venue, artist, isOwned, {
        isSignedArtist,
        ownerTrust: trust,
        studiesCompleted: state.studiesCompleted,
      })
    : { rentCost: 0, securityCost: 0, artistCachet: artist.cachet, upfrontCost: artist.cachet };

  if (!isArtistUnlocked(artist)) {
    const req = checkArtistUnlockRequirements(artist, state);
    return {
      ok: false,
      reason: `${artist.name} todavía está bloqueado (${req.reason ?? 'no disponible'}).`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
  }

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

  if (!isOwned && owner && owner.rivalHostility >= 75) {
    return {
      ok: false,
      reason: `${owner.name} no te alquila el local por alta hostilidad (${owner.rivalHostility}/100).`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
    };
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
    isSignedArtist = false,
    ownerTrust = 0,
    studiesCompleted = [],
    sponsor = null,
    isExhausted = false,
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
  const djBonus = studiesCompleted.includes('study_inst_dj_mezcla') ? 1.06 : 1;
  const sponsorLift = sponsor ? 1 + sponsor.hypeBonusPct / 100 : 1;
  const exhaustedMult = isExhausted ? 0.9 : 1;

  // Step 1: Artist-driven convocatoria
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
    djBonus *
    sponsorLift *
    exhaustedMult *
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
    { isSignedArtist, ownerTrust, studiesCompleted },
  );

  const sponsorBonus = sponsor ? sponsor.bonusCash : 0;
  const netProfit =
    ticketRevenue + barRevenue + sponsorBonus - rentCost - securityCost - artistCachet;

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
    sponsorName: sponsor?.name,
    sponsorBonus: sponsorBonus || undefined,
    exhaustedPenalty: isExhausted || undefined,
  };
}

export function resolveShow(input: ResolveShowInput): ShowReport {
  const rng = createSeededRng(deriveSeed(input.rngSeed, input.week, input.venue.id));
  const luckFactor = rollLuckFactor(rng, ECONOMY_CONFIG);
  return evaluateShowWithLuck(input, luckFactor);
}

export function estimateShowRange(input: ResolveShowInput): ShowRangeEstimate {
  const [minLuck, maxLuck] = ECONOMY_CONFIG.luckRange;
  const low = evaluateShowWithLuck(input, minLuck);
  const high = evaluateShowWithLuck(input, maxLuck);
  const costs = computeShowCosts(input.city, input.venue, input.artist, input.isOwnedByPlayer, {
    isSignedArtist: input.isSignedArtist,
    ownerTrust: input.ownerTrust,
    studiesCompleted: input.studiesCompleted,
  });
  return {
    minAttendance: low.attendance,
    maxAttendance: high.attendance,
    minProfit: low.netProfit,
    maxProfit: high.netProfit,
    upfrontCost: low.upfrontCost,
    genreAffinity: low.genreAffinity,
    capacity: low.capacity,
    rentDiscountPct: costs.rentDiscountPct,
    cachetDiscountPct: costs.cachetDiscountPct,
  };
}
