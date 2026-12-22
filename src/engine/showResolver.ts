import type {
  Artist,
  ArtistRecentShow,
  CityConfig,
  CityPulseState,
  GameState,
  PresaleStrategy,
  PromotionTier,
  Season,
  ShowBookingDecision,
  ShowDay,
  ShowFunnelBreakdown,
  ShowReport,
  Sponsor,
  Venue,
} from '../types';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  computeRepeatShowMultiplier,
  getArtistCityPopularity,
  getTerritorialMultiplier,
} from './artistEcosystem';
import { checkArtistUnlockRequirements, isArtistUnlocked } from './artistUnlocks';
import { getCityById } from './dataLoader';
import {
  ARTIST_STAGE_MODIFIERS,
  ECONOMY_CONFIG,
  PRESALE_STRATEGIES,
  PROMOTION_TIERS,
  SHOW_MIN_ESCALAFON_BY_TIER,
  rollLuckFactor,
} from './economyConfig';
import { getDominantSpecialization } from './progression';
import { createSeededRng, deriveSeed } from './rng';

export const SHOW_DAY_ORDER: ShowDay[] = ['viernes', 'sabado', 'jueves'];

export const SHOW_DAY_LABELS: Record<ShowDay, string> = {
  jueves: 'Jueves',
  viernes: 'Viernes',
  sabado: 'Sábado',
};

export const SHOW_DAY_DEMAND_MULT: Record<ShowDay, number> = {
  jueves: 0.84,
  viernes: 1.0,
  sabado: 1.05,
};

/**
 * Assigns default weekend slots (viernes -> sabado -> jueves) to bookings that
 * omit `day`, while preserving explicit `day` values so same-day collisions can
 * be detected and rejected cleanly.
 */
export function normalizeBookingDays(
  bookings: ShowBookingDecision[],
): Array<ShowBookingDecision & { day: ShowDay }> {
  const usedDays = new Set<ShowDay>();
  for (const b of bookings) {
    if (b.day) usedDays.add(b.day);
  }
  let autoCursor = 0;
  return bookings.map((b) => {
    if (b.day) {
      return { ...b, day: b.day };
    }
    while (autoCursor < SHOW_DAY_ORDER.length && usedDays.has(SHOW_DAY_ORDER[autoCursor]!)) {
      autoCursor += 1;
    }
    const assigned = SHOW_DAY_ORDER[autoCursor] ?? 'viernes';
    usedDays.add(assigned);
    autoCursor += 1;
    return { ...b, day: assigned };
  });
}

export function pickNextFreeShowDay(existingBookings: ShowBookingDecision[]): ShowDay {
  const normalized = normalizeBookingDays(existingBookings);
  const used = new Set(normalized.map((b) => b.day));
  return SHOW_DAY_ORDER.find((d) => !used.has(d)) ?? 'viernes';
}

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
  promotionTier?: PromotionTier;
  presaleStrategy?: PresaleStrategy;
  cityPulse?: CityPulseState | null;
  rivalPressurePct?: number;
  sameCityShowsThisWeek?: number;
  activeSpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
  secondarySpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
  day?: ShowDay;
  priorArtistShows?: ArtistRecentShow[];
  bookingSlotKey?: string;
  externalAgencyFee?: boolean;
}

export interface ShowBookabilityResult {
  ok: boolean;
  reason?: string;
  minEscalafon: number;
  upfrontCost: number;
  priorCommittedCost?: number;
  day?: ShowDay;
}

export interface ShowScenario {
  attendance: number;
  netProfit: number;
  presaleTickets: number;
  doorTickets: number;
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
  promotionCost: number;
  rivalPressurePct: number;
  repeatPenaltyPct: number;
  artistFatiguePct: number;
  cityDemandIndex: number;
  trendBonusApplied: boolean;
  reachRate: number;
  territorialPopularity: number;
  scenarios: {
    conservative: ShowScenario;
    probable: ShowScenario;
    favorable: ShowScenario;
  };
}

export function computeRivalPressurePct(
  state: Pick<GameState, 'owners' | 'activeCityId' | 'week'>,
  cityId: string,
  genre?: Artist['primaryGenre'],
): number {
  const rivals = state.owners.filter(
    (o) => o.cityId === cityId && !o.relationshipMemory?.allianceActive,
  );
  const hostilePressure = rivals.reduce((sum, o) => {
    if (o.rivalHostility < 45) return sum;
    return sum + (o.relationshipMemory?.truceActive ? 2 : 4);
  }, 0);
  const activeRivals = rivals.filter((o) => o.heat < 60 && o.cash >= 300_000).length;
  const competingShowPressure = rivals.reduce((sum, o) => {
    if (!o.scheduledShow || o.scheduledShow.week !== state.week) return sum;
    if (genre && o.scheduledShow.genre === genre) {
      return sum + o.scheduledShow.strength;
    }
    return sum + 2;
  }, 0);
  const raw = hostilePressure + Math.min(2, activeRivals) * 2 + competingShowPressure;
  return Math.max(0, Math.min(24, raw));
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
    promotionTier?: PromotionTier;
    activeSpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
    secondarySpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
    externalAgencyFee?: boolean;
  },
): {
  rentCost: number;
  securityCost: number;
  artistCachet: number;
  promotionCost: number;
  upfrontCost: number;
  rentDiscountPct: number;
  cachetDiscountPct: number;
} {
  const stageMod = ARTIST_STAGE_MODIFIERS[artist.stage];
  const studies = options?.studiesCompleted ?? [];
  const trust = options?.ownerTrust ?? 0;
  const promoCfg = PROMOTION_TIERS[options?.promotionTier ?? 'none'] ?? PROMOTION_TIERS.none;

  let rentMult = 1;
  if (!isOwnedByPlayer && trust >= 40) rentMult *= 0.85;
  if (studies.includes('study_carrera_gerencia_nocturna')) rentMult *= 0.85;
  if (options?.activeSpecPerk === 'magnate') rentMult *= 0.92;
  else if (options?.secondarySpecPerk === 'magnate') rentMult *= 0.96;

  const baseRent = isOwnedByPlayer
    ? ECONOMY_CONFIG.rentBaseByVenueTier[venue.tier] * venue.rentIndex * 0.58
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
  } else if (options?.externalAgencyFee) {
    cachetMult = 1.2;
  }
  const artistCachet = Math.round(artist.cachet * stageMod.cachetMult * cachetMult);
  const promotionCost = promoCfg.cost;
  const upfrontCost = Math.round(rentCost + securityCost + promotionCost + artistCachet * 0.5);

  return {
    rentCost,
    securityCost,
    artistCachet,
    promotionCost,
    upfrontCost,
    rentDiscountPct: Math.round((1 - rentMult) * 100),
    cachetDiscountPct: Math.round((1 - cachetMult) * 100),
  };
}

export function canBookShow(
  state: GameState,
  venue: Venue,
  artist: Artist,
  options?: {
    promotionTier?: PromotionTier;
    day?: ShowDay;
    existingBookings?: ShowBookingDecision[];
    committedCash?: number;
    activeSpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
    secondarySpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
  },
): ShowBookabilityResult {
  const domSpec = getDominantSpecialization(state);
  const resolvedPrimaryPerk =
    options?.activeSpecPerk !== undefined
      ? options.activeSpecPerk
      : domSpec.active
        ? domSpec.key
        : null;
  const resolvedSecondaryPerk =
    options?.secondarySpecPerk !== undefined
      ? options.secondarySpecPerk
      : domSpec.secondaryActive
        ? domSpec.secondaryKey
        : null;

  const city = getCityById(venue.cityId);
  const isOwned = state.ownedVenueIds.includes(venue.id);
  const owner = !isOwned ? state.owners.find((o) => o.id === venue.ownerId) : undefined;
  const trust = owner?.playerTrust ?? 0;
  const isSignedArtist = state.signedArtistIds.includes(artist.id);
  const rosterOwner =
    artist.rosterOwnerId && artist.rosterOwnerId !== 'player'
      ? state.owners.find((o) => o.id === artist.rosterOwnerId)
      : undefined;
  const externalAgencyFee = Boolean(
    rosterOwner && !rosterOwner.relationshipMemory?.allianceActive,
  );
  const fallbackPromoCost = (PROMOTION_TIERS[options?.promotionTier ?? 'none'] ?? PROMOTION_TIERS.none).cost;
  const existing = normalizeBookingDays(options?.existingBookings ?? []);
  const targetDay: ShowDay = options?.day ?? pickNextFreeShowDay(existing);

  // Trusted contact (65+ trust) opens doors 1 escalafon earlier!
  const baseMinEsc = SHOW_MIN_ESCALAFON_BY_TIER[venue.tier];
  const minEscalafon = !isOwned && trust >= 65 ? Math.max(1, baseMinEsc - 1) : baseMinEsc;

  const costs = city
    ? computeShowCosts(city, venue, artist, isOwned, {
        isSignedArtist,
        ownerTrust: trust,
        studiesCompleted: state.studiesCompleted,
        promotionTier: options?.promotionTier,
        activeSpecPerk: resolvedPrimaryPerk,
        secondarySpecPerk: resolvedSecondaryPerk,
        externalAgencyFee,
      })
    : {
        rentCost: 0,
        securityCost: 0,
        artistCachet: artist.cachet,
        promotionCost: fallbackPromoCost,
        upfrontCost: artist.cachet + fallbackPromoCost,
      };

  // Compute cumulative upfront working capital committed by already-queued shows
  let priorCommittedCost = Math.max(0, Math.round(options?.committedCash ?? 0));
  for (const b of existing) {
    const bv = state.venues.find((v) => v.id === b.venueId);
    const ba = state.artists.find((a) => a.id === b.artistId);
    const bc = bv ? getCityById(bv.cityId) : undefined;
    if (!bv || !ba || !bc) continue;
    const bOwned = state.ownedVenueIds.includes(bv.id);
    const bOwner = !bOwned ? state.owners.find((o) => o.id === bv.ownerId) : undefined;
    const bRosterOwner =
      ba.rosterOwnerId && ba.rosterOwnerId !== 'player'
        ? state.owners.find((o) => o.id === ba.rosterOwnerId)
        : undefined;
    const bCosts = computeShowCosts(bc, bv, ba, bOwned, {
      isSignedArtist: state.signedArtistIds.includes(ba.id),
      ownerTrust: bOwner?.playerTrust ?? 0,
      studiesCompleted: state.studiesCompleted,
      promotionTier: b.promotionTier,
      activeSpecPerk: resolvedPrimaryPerk,
      secondarySpecPerk: resolvedSecondaryPerk,
      externalAgencyFee: Boolean(bRosterOwner && !bRosterOwner.relationshipMemory?.allianceActive),
    });
    priorCommittedCost += bCosts.upfrontCost;
  }

  if (!isArtistUnlocked(artist)) {
    const req = checkArtistUnlockRequirements(artist, state);
    return {
      ok: false,
      reason: `${artist.name} todavía está bloqueado (${req.reason ?? 'no disponible'}).`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (artist.stage === 'retirado') {
    return {
      ok: false,
      reason: `${artist.name} ya se retiró de los escenarios.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (venue.status === 'closed') {
    return {
      ok: false,
      reason: `${venue.name} está clausurado.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (!isOwned && state.escalafon < minEscalafon) {
    return {
      ok: false,
      reason: `Requiere Escalafón ${minEscalafon} para alquilar un local "${venue.tier}".`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (!isOwned && owner && owner.rivalHostility >= 75) {
    return {
      ok: false,
      reason: `${owner.name} no te alquila el local por alta hostilidad (${owner.rivalHostility}/100).`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  // Rival roster hostility block applies to artists signed to that rival
  if (
    rosterOwner &&
    rosterOwner.rivalHostility >= 65 &&
    !rosterOwner.relationshipMemory?.allianceActive
  ) {
    return {
      ok: false,
      reason: `${rosterOwner.name} bloquea a ${artist.name} (artista de su roster) por alta hostilidad (${rosterOwner.rivalHostility}/100).`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  // Global promoter exclusivity: no double-booking any artist (free agent or roster) reserved by a non-allied NPC this week
  const conflictingNpcOwner = state.owners.find(
    (o) =>
      !o.relationshipMemory?.allianceActive &&
      o.scheduledShow?.week === state.week &&
      o.scheduledShow.artistId === artist.id,
  );
  if (conflictingNpcOwner) {
    return {
      ok: false,
      reason: `${artist.name} ya tiene fecha exclusiva cerrada con ${conflictingNpcOwner.name} esta semana.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (existing.some((b) => b.venueId === venue.id && b.day === targetDay)) {
    return {
      ok: false,
      reason: `${venue.name} ya tiene una fecha programada ese ${SHOW_DAY_LABELS[targetDay]}.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  if (existing.some((b) => b.artistId === artist.id && b.day === targetDay)) {
    return {
      ok: false,
      reason: `${artist.name} no puede tocar en dos fechas simultáneas el ${SHOW_DAY_LABELS[targetDay]}.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  const artistCountThisWeek = existing.filter((b) => b.artistId === artist.id).length;
  if (artistCountThisWeek >= ARTIST_ECOSYSTEM_CONFIG.maxArtistWeeklyShows) {
    return {
      ok: false,
      reason: `${artist.name} ya alcanzó el máximo de ${ARTIST_ECOSYSTEM_CONFIG.maxArtistWeeklyShows} presentaciones esta semana.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  // Artist energy projection check
  const projectedArtistEnergy = Math.max(
    0,
    (artist.energy ?? 100) - artistCountThisWeek * ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost,
  );
  const minRequiredEnergy =
    artistCountThisWeek > 0
      ? ARTIST_ECOSYSTEM_CONFIG.secondWeeklyShowMinEnergy
      : ARTIST_ECOSYSTEM_CONFIG.minEnergyToBook;
  if (projectedArtistEnergy < minRequiredEnergy) {
    return {
      ok: false,
      reason: `${artist.name} está agotado (${projectedArtistEnergy}/100 energía; necesita ≥${minRequiredEnergy}) y debe descansar.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  const totalRequiredCash = priorCommittedCost + costs.upfrontCost;
  if (state.whiteCash < totalRequiredCash) {
    return {
      ok: false,
      reason:
        priorCommittedCost > 0
          ? `Capital de trabajo insuficiente para financiar todas las reservas previas ($${totalRequiredCash.toLocaleString('es-AR')} requeridos).`
          : `Necesitás $${costs.upfrontCost.toLocaleString('es-AR')} de inversión previa en blanco.`,
      minEscalafon,
      upfrontCost: costs.upfrontCost,
      priorCommittedCost,
      day: targetDay,
    };
  }

  return {
    ok: true,
    minEscalafon,
    upfrontCost: costs.upfrontCost,
    priorCommittedCost,
    day: targetDay,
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
    promotionTier = 'none',
    presaleStrategy = 'none',
    cityPulse = null,
    rivalPressurePct = 0,
    sameCityShowsThisWeek = 1,
    activeSpecPerk = null,
    secondarySpecPerk = null,
    day = 'viernes',
    priorArtistShows,
    externalAgencyFee = false,
  } = input;

  const clampedPriceFactor = Math.max(0.75, Math.min(1.4, ticketPriceFactor));
  const promoCfg = PROMOTION_TIERS[promotionTier] ?? PROMOTION_TIERS.none;
  const presaleCfg = PRESALE_STRATEGIES[presaleStrategy] ?? PRESALE_STRATEGIES.none;

  // Stage A: Potential market (artist + city/venue taste + seasonality + live cityPulse + day + repeat decay)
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
  const freqFactor = 0.82 + city.economia.frecuencia_baile_semanal * 0.16;
  const cityDemandIndex = cityPulse?.demandIndex ?? 1.0;
  const trendBonusApplied = cityPulse?.activeTrend === artist.primaryGenre;
  const trendMult = trendBonusApplied ? 1.1 : 1.0;
  const territorialPopularity = getArtistCityPopularity(artist, city.id);
  const territorialMult = getTerritorialMultiplier(artist, city.id);
  const dayMultiplier = SHOW_DAY_DEMAND_MULT[day] ?? 1.0;
  const repeatMultiplier = computeRepeatShowMultiplier(
    artist,
    city.id,
    venue.id,
    week,
    priorArtistShows,
  );
  const repeatPenaltyPct = Math.round((1 - repeatMultiplier) * 100);

  const artistBaseAudience = 25 + Math.pow(artist.drawPower / 25, 2.75) * 35;
  const potentialMarket = Math.max(
    1,
    Math.round(
      artistBaseAudience *
        stageMod.drawMult *
        genreAffinity *
        seasonalityMult *
        freqFactor *
        cityDemandIndex *
        trendMult *
        territorialMult *
        dayMultiplier *
        repeatMultiplier,
    ),
  );

  // Stage B: Reach (hype + RRPP/promotion + sponsor + marketing/DJ studies + Ídolo perk)
  const marketingStudyBonus = studiesCompleted.includes('study_marketing_nocturno') ? 0.08 : 0;
  const djBonus = studiesCompleted.includes('study_inst_dj_mezcla') ? 0.06 : 0;
  const specReachBonus =
    activeSpecPerk === 'idolo' ? 0.08 : secondarySpecPerk === 'idolo' ? 0.04 : 0;
  const sponsorReach = sponsor ? (sponsor.hypeBonusPct / 100) * 0.85 : 0;
  const rawReachRate =
    0.8 +
    (playerHype / 100) * 0.22 +
    promoCfg.reachBoost +
    sponsorReach +
    marketingStudyBonus +
    djBonus +
    specReachBonus;
  const reachRate = Number(Math.max(0.65, Math.min(1.55, rawReachRate)).toFixed(3));
  const reach = Math.round(potentialMarket * reachRate);

  // Stage C: Intent (reputation + venue condition + ticket price + presale lift + player & artist energy)
  const priceElasticity = Math.max(0.62, Math.min(1.22, 1.18 - (clampedPriceFactor - 0.8) * 0.85));
  const repFactor = 0.82 + (playerReputation / 100) * 0.28;
  const conditionFactor = 0.65 + (venue.condition / 100) * 0.35;
  const exhaustedMult = isExhausted ? 0.9 : 1;
  const artistEnergy = artist.energy ?? 100;
  const artistFatigueMult =
    artistEnergy < 60
      ? Number((0.78 + ((Math.max(30, artistEnergy) - 30) / 30) * 0.22).toFixed(3))
      : 1;
  const artistFatiguePct = Math.round((1 - artistFatigueMult) * 100);
  const intent = Math.round(
    reach *
      repFactor *
      conditionFactor *
      priceElasticity *
      presaleCfg.conversionLift *
      exhaustedMult *
      artistFatigueMult,
  );

  // Stage D: Competition & saturation (applied once here, reduced by Titiritero perk)
  const specPressureCut =
    activeSpecPerk === 'titiritero' ? 4 : secondarySpecPerk === 'titiritero' ? 2 : 0;
  const effectiveRivalPressurePct = Math.max(
    0,
    Math.min(28, rivalPressurePct - specPressureCut + Math.max(0, sameCityShowsThisWeek - 1) * 5),
  );
  const competitionMult = 1 - effectiveRivalPressurePct / 100;
  const demandAfterCompetition = Math.max(0, Math.round(intent * competitionMult));

  // Stage E: Conversion — presale (low volatility) vs door (weather/luck sensitive)
  const plannedPresale = Math.round(demandAfterCompetition * presaleCfg.presaleShare);
  const plannedDoor = Math.max(0, demandAfterCompetition - plannedPresale);

  const presaleLuck = 1 + (luckFactor - 1) * 0.25;
  const presaleRealized = Math.max(0, Math.round(plannedPresale * presaleLuck));
  const doorRealized = Math.max(0, Math.round(plannedDoor * luckFactor));
  const rawAttendance = presaleRealized + doorRealized;

  const attendance = Math.max(0, Math.min(venue.capacity, rawAttendance));
  const lostToCapacity = Math.max(0, rawAttendance - venue.capacity);
  const presaleTickets = Math.min(attendance, presaleRealized);
  const doorTickets = Math.max(0, attendance - presaleTickets);
  const occupancyRate = venue.capacity > 0 ? attendance / venue.capacity : 0;

  // Stage F: Revenue & bar operational capacity
  const baseTicketPrice =
    ECONOMY_CONFIG.ticketBaseByVenueTier[venue.tier] *
    venue.priceMultiplier *
    city.economia.precio_entrada_sugerido *
    clampedPriceFactor;
  const presaleTicketPrice = baseTicketPrice * presaleCfg.priceMult;

  const ticketShare = isOwnedByPlayer ? 0.65 : 0.55;
  const ticketRevenue = Math.round(
    (presaleTickets * presaleTicketPrice + doorTickets * baseTicketPrice) * ticketShare,
  );

  const barOperationalCap = Math.max(
    40,
    Math.round(venue.capacity * (0.72 + (venue.condition / 100) * 0.36)),
  );
  const normalBarAttendees = Math.min(attendance, barOperationalCap);
  const overflowBarAttendees = Math.max(0, attendance - barOperationalCap);
  const effectiveBarAttendees = normalBarAttendees + overflowBarAttendees * 0.55;
  const spendPerHead =
    ECONOMY_CONFIG.barSpendPerAttendeeBase *
    city.economia.margen_barra *
    (0.85 + occupancyRate * 0.25);

  const barGross = Math.round(effectiveBarAttendees * spendPerHead);
  const barOverflowLoss = Math.round(overflowBarAttendees * 0.45 * spendPerHead * ECONOMY_CONFIG.barMarginRatio);
  const playerBarShare = isOwnedByPlayer ? 0.48 : 0.15;
  const barRevenue = Math.round(barGross * ECONOMY_CONFIG.barMarginRatio * playerBarShare);

  const { rentCost, securityCost, artistCachet, promotionCost, upfrontCost } = computeShowCosts(
    city,
    venue,
    artist,
    isOwnedByPlayer,
    {
      isSignedArtist,
      ownerTrust,
      studiesCompleted,
      promotionTier,
      activeSpecPerk,
      secondarySpecPerk,
      externalAgencyFee,
    },
  );

  const sponsorBonus = sponsor ? sponsor.bonusCash : 0;
  const grossProducerRev = ticketRevenue + barRevenue;
  const crowdAboveMicro = Math.max(0, attendance - 220);
  const perHeadOps =
    venue.tier === 'large'
      ? 1_750
      : venue.tier === 'medium'
        ? 1_350
        : venue.tier === 'small'
          ? 650
          : 0;
  const tier1Rev = Math.max(0, Math.min(grossProducerRev, 2_000_000) - 550_000);
  const tier2Rev = Math.max(0, grossProducerRev - 2_000_000);
  const tier2Rate = isSignedArtist ? 0.44 : 0.52;
  const variableOpsAndBordero = Math.round(
    crowdAboveMicro * perHeadOps + tier1Rev * 0.24 + tier2Rev * tier2Rate,
  );
  const totalSecurityAndOpsCost = securityCost + variableOpsAndBordero;

  const netProfit =
    ticketRevenue +
    barRevenue +
    sponsorBonus -
    rentCost -
    totalSecurityAndOpsCost -
    artistCachet -
    promotionCost;

  const venueHeatDelta = Math.round(
    occupancyRate * venue.neighborFriction * 12 * city.economia.riesgo_clausura +
      (attendance >= venue.capacity * 0.9 ? 3 : 0),
  );

  const highlights: string[] = [];
  if (repeatPenaltyPct >= 8) {
    highlights.push(
      `Desgaste por repetición reciente de ${artist.name} (-${repeatPenaltyPct}% convocatoria).`,
    );
  }
  if (artistFatiguePct >= 5) {
    highlights.push(
      `Fatiga escénica de ${artist.name} resintió la convocatoria (-${artistFatiguePct}%).`,
    );
  }
  if (externalAgencyFee && !isSignedArtist) {
    highlights.push(`Cargo de agencia externa (+20% caché) por contratar artista de roster rival.`);
  }
  if (trendBonusApplied) {
    highlights.push(`Tendencia favorable: ${artist.primaryGenre} en alza en ${city.nombre} (+10%).`);
  }
  if (cityDemandIndex >= 1.1) {
    highlights.push(`Plaza caliente (demanda ${Math.round(cityDemandIndex * 100)}%).`);
  } else if (cityDemandIndex <= 0.9) {
    highlights.push(`Semana fría en ${city.nombre} (demanda ${Math.round(cityDemandIndex * 100)}%).`);
  }
  if (promotionTier !== 'none') {
    highlights.push(`Campaña "${promoCfg.label}" amplió alcance (+${Math.round(promoCfg.reachBoost * 100)}%).`);
  }
  if (presaleTickets > 0) {
    highlights.push(`Preventa aseguró ${presaleTickets} entradas anticipadas.`);
  }
  if (effectiveRivalPressurePct >= 8) {
    highlights.push(`Presión rival restó ~${effectiveRivalPressurePct}% de intención.`);
  }
  if (lostToCapacity > 0) {
    highlights.push(`¡Lleno total! Quedaron ~${lostToCapacity} personas afuera por capacidad.`);
  }
  if (overflowBarAttendees > 0 && isOwnedByPlayer) {
    highlights.push(`Cola en barra: se perdieron ~${formatCompact(barOverflowLoss)} por cuello operativo.`);
  }

  const funnel: ShowFunnelBreakdown = {
    potentialMarket,
    reach,
    reachRate,
    intent,
    rivalPressurePct: effectiveRivalPressurePct,
    demandAfterCompetition,
    presaleTickets,
    doorTickets,
    lostToCapacity,
    barOperationalCap,
    barOverflowLoss,
    cityDemandIndex,
    trendBonusApplied,
    territorialPopularity,
    territorialMult,
    repeatMultiplier,
    dayMultiplier,
  };

  return {
    week,
    day,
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
    barGross,
    rentCost,
    securityCost: totalSecurityAndOpsCost,
    artistCachet,
    promotionCost,
    promotionTier,
    presaleStrategy,
    presaleTickets,
    doorTickets,
    lostToCapacity,
    rivalPressurePct: effectiveRivalPressurePct,
    repeatPenaltyPct: repeatPenaltyPct > 0 ? repeatPenaltyPct : undefined,
    artistFatiguePct: artistFatiguePct > 0 ? artistFatiguePct : undefined,
    upfrontCost,
    netProfit,
    venueHeatDelta,
    sponsorName: sponsor?.name,
    sponsorBonus: sponsorBonus || undefined,
    exhaustedPenalty: isExhausted || undefined,
    funnel,
    highlights,
  };
}

function formatCompact(value: number): string {
  return `$${Math.round(value).toLocaleString('es-AR')}`;
}

export function resolveShow(input: ResolveShowInput): ShowReport {
  const scope = input.bookingSlotKey
    ? `${input.venue.id}:${input.bookingSlotKey}:luck`
    : `${input.venue.id}:luck`;
  const rng = createSeededRng(deriveSeed(input.rngSeed, input.week, scope));
  const luckFactor = rollLuckFactor(rng, ECONOMY_CONFIG);
  return evaluateShowWithLuck(input, luckFactor);
}

export function estimateShowRange(input: ResolveShowInput): ShowRangeEstimate {
  const [minLuck, maxLuck] = ECONOMY_CONFIG.luckRange;
  const midLuck = (minLuck + maxLuck) / 2;
  const low = evaluateShowWithLuck(input, minLuck);
  const mid = evaluateShowWithLuck(input, midLuck);
  const high = evaluateShowWithLuck(input, maxLuck);
  const costs = computeShowCosts(input.city, input.venue, input.artist, input.isOwnedByPlayer, {
    isSignedArtist: input.isSignedArtist,
    ownerTrust: input.ownerTrust,
    studiesCompleted: input.studiesCompleted,
    promotionTier: input.promotionTier,
    activeSpecPerk: input.activeSpecPerk,
    secondarySpecPerk: input.secondarySpecPerk,
    externalAgencyFee: input.externalAgencyFee,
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
    promotionCost: costs.promotionCost,
    rivalPressurePct: mid.rivalPressurePct ?? 0,
    repeatPenaltyPct: mid.repeatPenaltyPct ?? 0,
    artistFatiguePct: mid.artistFatiguePct ?? 0,
    cityDemandIndex: mid.funnel?.cityDemandIndex ?? 1,
    trendBonusApplied: mid.funnel?.trendBonusApplied ?? false,
    reachRate: mid.funnel?.reachRate ?? 1,
    territorialPopularity: mid.funnel?.territorialPopularity ?? getArtistCityPopularity(input.artist, input.city.id),
    scenarios: {
      conservative: {
        attendance: low.attendance,
        netProfit: low.netProfit,
        presaleTickets: low.presaleTickets ?? 0,
        doorTickets: low.doorTickets ?? low.attendance,
      },
      probable: {
        attendance: mid.attendance,
        netProfit: mid.netProfit,
        presaleTickets: mid.presaleTickets ?? 0,
        doorTickets: mid.doorTickets ?? mid.attendance,
      },
      favorable: {
        attendance: high.attendance,
        netProfit: high.netProfit,
        presaleTickets: high.presaleTickets ?? 0,
        doorTickets: high.doorTickets ?? high.attendance,
      },
    },
  };
}

/**
 * Projects an artist's prior shows list for repeat-show forecasting by sequentially
 * estimating probable attendance for any already-queued bookings of the same artist
 * this week. Entries are tagged `isForecast: true` so forecast hypotheses are never
 * mistaken for realized sellouts.
 */
export function buildProjectedArtistShows(
  state: GameState,
  artist: Artist,
  existingBookings: ShowBookingDecision[],
  options?: {
    isExhausted?: boolean;
    activeSpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
    secondarySpecPerk?: 'magnate' | 'idolo' | 'titiritero' | null;
    sameCityShowsThisWeek?: number;
  },
): ArtistRecentShow[] {
  const projected: ArtistRecentShow[] = [...(artist.recentShows ?? [])];
  const sameArtistBookings = existingBookings.filter((b) => b.artistId === artist.id);
  if (sameArtistBookings.length === 0) {
    return projected;
  }

  const domSpec = getDominantSpecialization(state);
  const activeSpecPerk =
    options?.activeSpecPerk !== undefined
      ? options.activeSpecPerk
      : domSpec.active
        ? domSpec.key
        : null;
  const secondarySpecPerk =
    options?.secondarySpecPerk !== undefined
      ? options.secondarySpecPerk
      : domSpec.secondaryActive
        ? domSpec.secondaryKey
        : null;

  const isSignedArtist = state.signedArtistIds.includes(artist.id);
  const rosterOwner =
    artist.rosterOwnerId && artist.rosterOwnerId !== 'player'
      ? state.owners.find((o) => o.id === artist.rosterOwnerId)
      : undefined;
  const externalAgencyFee = Boolean(
    rosterOwner && !rosterOwner.relationshipMemory?.allianceActive,
  );

  for (const b of sameArtistBookings) {
    const bv = state.venues.find((v) => v.id === b.venueId);
    const bc = bv ? getCityById(bv.cityId) : undefined;
    if (!bv || !bc) continue;

    const bOwned = state.ownedVenueIds.includes(bv.id);
    const bOwner = !bOwned ? state.owners.find((o) => o.id === bv.ownerId) : undefined;
    const sameCityCount =
      options?.sameCityShowsThisWeek ??
      existingBookings.filter(
        (x) => state.venues.find((v) => v.id === x.venueId)?.cityId === bc.id,
      ).length;

    const priorEst = estimateShowRange({
      rngSeed: state.rngSeed,
      week: state.week,
      season: state.season,
      city: bc,
      venue: bv,
      artist,
      playerHype: state.hype,
      playerReputation: state.reputacion,
      isOwnedByPlayer: bOwned,
      ticketPriceFactor: b.ticketPriceFactor,
      isSignedArtist,
      ownerTrust: bOwner?.playerTrust ?? 0,
      studiesCompleted: state.studiesCompleted,
      isExhausted: options?.isExhausted,
      promotionTier: b.promotionTier,
      presaleStrategy: b.presaleStrategy,
      cityPulse: state.cityPulse[bc.id] ?? null,
      rivalPressurePct: computeRivalPressurePct(state, bc.id, artist.primaryGenre),
      sameCityShowsThisWeek: Math.max(1, sameCityCount),
      activeSpecPerk,
      secondarySpecPerk,
      day: b.day,
      priorArtistShows: projected,
      externalAgencyFee,
    });

    const probableAttendance = priorEst.scenarios.probable.attendance;
    projected.push({
      week: state.week,
      cityId: bc.id,
      venueId: bv.id,
      attendance: probableAttendance,
      capacity: bv.capacity,
      soldOut: bv.capacity > 0 && probableAttendance >= bv.capacity * 0.95,
      isForecast: true,
    });
  }

  return projected;
}
