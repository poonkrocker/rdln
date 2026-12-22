import type { Artist, ArtistLifecycleStage, Season, Sponsor, StudyCourse, VenueTier } from '../types';
import { rollLuckFactor as rollLuckBase } from './rng';

export interface EconomyConfig {
  baseWeeklyLivingCost: number;
  baseLegalGigPay: number;
  wageByEscalafon: Record<number, number>;
  ticketBaseByVenueTier: Record<VenueTier, number>;
  rentBaseByVenueTier: Record<VenueTier, number>;
  securityBaseByVenueTier: Record<VenueTier, number>;
  barSpendPerAttendeeBase: number;
  barMarginRatio: number;
  luckRange: readonly [number, number];
  weeklyDebtInterestRate: number;
  maxLoanByEscalafon: number;
  playerHeatDecayPerWeek: number;
  venueHeatDecayPerWeek: number;
  travelCost: number;
  permitInvestmentCost: number;
  permitInvestmentGain: number;
  contactInviteCost: number;
  contactInviteEnergyCost: number;
  sabotageCost: number;
  sabotageEnergyCost: number;
  mendRelationCost: number;
  mendRelationEnergyCost: number;
  baseShiftEnergyCost: number;
  showEnergyCost: number;
  weeklyNaturalEnergyRecovery: number;
  exhaustedEnergyRecovery: number;
  restEnergyRecovery: number;
  freeInformalLaunderWeeklyCap: number;
  launderFeeRatio: number;
  accountantLaunderFactor: number;
  lawyerWeeklyRetainer: number;
  accountantWeeklyRetainer: number;
  securityWeeklyCostPerLevel: number;
  recoveryFloorCalleMin: number;
  ownedVenueWeeklyUpkeepByTier: Record<VenueTier, number>;
  venueMaintenanceCost: number;
  venueMaintenanceConditionGain: number;
}

export interface ConcessionConfig {
  acquisitionCost: number;
  weeklyOverhead: number;
  baseWeeklyRevenue: number;
  revenuePerReputation: number;
  shareRatio: number;
  maxConcessionsBase: number;
}

export interface LegalAndArrestConfig {
  heatThresholdForRaid: number;
  baseArrestChanceAtThreshold: number;
  lawyerHeatReduction: number;
  accountantCleanMoneyFactor: number;
  prisonSentenceWeeksByTier: Record<1 | 2 | 3 | 4, readonly [number, number]>;
  remoteMgmtEfficiencyWithoutLawyer: number;
  remoteMgmtEfficiencyWithLawyer: number;
  bailBaseCost: number;
  frontmanProtectionThreshold: number;
  ambushHostilityThreshold: number;
  ambushBadLuckStreakThreshold: number;
  ambushLoyaltyThreshold: number;
  ambushReinforceCost: number;
  ambushPactCost: number;
  ambushFleeCost: number;
}

export const SHOW_MIN_ESCALAFON_BY_TIER: Record<VenueTier, number> = {
  micro: 1,
  small: 3,
  medium: 5,
  large: 7,
};

export interface PromotionTierConfig {
  label: string;
  cost: number;
  reachBoost: number;
  hypeGain: number;
}

export const PROMOTION_TIERS: Record<'none' | 'callejera' | 'redes' | 'pauta_fuerte', PromotionTierConfig> = {
  none: { label: 'Sin campaña', cost: 0, reachBoost: 0, hypeGain: 0 },
  callejera: { label: 'Volantes y previa', cost: 45_000, reachBoost: 0.14, hypeGain: 1 },
  redes: { label: 'Redes y RRPP', cost: 110_000, reachBoost: 0.28, hypeGain: 2 },
  pauta_fuerte: { label: 'Pauta fuerte + radio', cost: 220_000, reachBoost: 0.44, hypeGain: 3 },
};

export interface PresaleStrategyConfig {
  label: string;
  presaleShare: number;
  priceMult: number;
  conversionLift: number;
}

export const PRESALE_STRATEGIES: Record<'none' | 'anticipada' | 'agresiva', PresaleStrategyConfig> = {
  none: { label: 'Solo puerta', presaleShare: 0, priceMult: 1.0, conversionLift: 1.0 },
  anticipada: { label: 'Preventa estándar', presaleShare: 0.42, priceMult: 0.88, conversionLift: 1.08 },
  agresiva: { label: 'Preventa promo', presaleShare: 0.62, priceMult: 0.78, conversionLift: 1.18 },
};

export const ECONOMY_CONFIG: EconomyConfig = {
  baseWeeklyLivingCost: 110_000,
  baseLegalGigPay: 145_000,
  wageByEscalafon: {
    1: 145_000,
    2: 175_000,
    3: 215_000,
    4: 270_000,
    5: 340_000,
    6: 430_000,
    7: 550_000,
    8: 700_000,
    9: 900_000,
    10: 1_200_000,
  },
  ticketBaseByVenueTier: {
    micro: 3_200,
    small: 4_500,
    medium: 6_200,
    large: 8_500,
  },
  rentBaseByVenueTier: {
    micro: 150_000,
    small: 520_000,
    medium: 1_450_000,
    large: 4_200_000,
  },
  securityBaseByVenueTier: {
    micro: 65_000,
    small: 220_000,
    medium: 520_000,
    large: 1_400_000,
  },
  barSpendPerAttendeeBase: 5_000,
  barMarginRatio: 0.45,
  luckRange: [0.8, 1.25],
  weeklyDebtInterestRate: 0.04,
  maxLoanByEscalafon: 950_000,
  playerHeatDecayPerWeek: 4,
  venueHeatDecayPerWeek: 3,
  travelCost: 85_000,
  permitInvestmentCost: 220_000,
  permitInvestmentGain: 25,
  contactInviteCost: 45_000,
  contactInviteEnergyCost: 20,
  sabotageCost: 95_000,
  sabotageEnergyCost: 20,
  mendRelationCost: 140_000,
  mendRelationEnergyCost: 10,
  baseShiftEnergyCost: 30,
  showEnergyCost: 30,
  weeklyNaturalEnergyRecovery: 50,
  exhaustedEnergyRecovery: 40,
  restEnergyRecovery: 95,
  // Informal small cash circulates freely; fees only apply above $400k/week
  freeInformalLaunderWeeklyCap: 400_000,
  launderFeeRatio: 0.12,
  accountantLaunderFactor: 0.94,
  lawyerWeeklyRetainer: 110_000,
  accountantWeeklyRetainer: 85_000,
  securityWeeklyCostPerLevel: 95_000,
  recoveryFloorCalleMin: 10,
  ownedVenueWeeklyUpkeepByTier: {
    micro: 45_000,
    small: 125_000,
    medium: 310_000,
    large: 780_000,
  },
  venueMaintenanceCost: 140_000,
  venueMaintenanceConditionGain: 14,
};

/**
 * Balanced bar concession parameters (~11-14 week payback depending on reputation).
 */
export const CONCESSION_CONFIG: ConcessionConfig = {
  acquisitionCost: 850_000,
  weeklyOverhead: 280_000,
  baseWeeklyRevenue: 1_550_000,
  revenuePerReputation: 3_500,
  shareRatio: 0.2,
  maxConcessionsBase: 4,
};

export function getMaxBarConcessions(escalafon: number): number {
  return Math.min(CONCESSION_CONFIG.maxConcessionsBase, Math.max(1, escalafon) + 1);
}

/**
 * Multi-show weekly slots: scales with escalafon and long career study.
 */
export function getMaxWeeklyShows(escalafon: number, studiesCompleted: string[] = []): number {
  const bonus = studiesCompleted.includes('study_carrera_admin_espectaculos') ? 1 : 0;
  if (escalafon >= 7) return 3;
  if (escalafon >= 4) return Math.min(3, 2 + bonus);
  return Math.min(2, 1 + bonus);
}

export function getArtistSigningCost(artist: Artist, studiesCompleted: string[] = []): number {
  const hasProd = studiesCompleted.includes('study_produccion_musical');
  return Math.round(artist.cachet * (hasProd ? 1.8 : 2.2));
}

export function computeLaunderNet(
  grossAmount: number,
  hasAccountant: boolean,
): { netClean: number; feePaid: number; freePart: number; taxedPart: number } {
  const gross = Math.max(0, Math.round(grossAmount));
  const freePart = Math.min(gross, ECONOMY_CONFIG.freeInformalLaunderWeeklyCap);
  const taxedPart = Math.max(0, gross - freePart);
  const taxedNet = Math.round(
    taxedPart * (hasAccountant ? ECONOMY_CONFIG.accountantLaunderFactor : 1 - ECONOMY_CONFIG.launderFeeRatio),
  );
  const netClean = freePart + taxedNet;
  return { netClean, feePaid: gross - netClean, freePart, taxedPart };
}

/**
 * Canonical single source of truth for raid, prison, forfeiture, and ambush rules.
 */
export const LEGAL_AND_ARREST_CONFIG: LegalAndArrestConfig = {
  heatThresholdForRaid: 80,
  baseArrestChanceAtThreshold: 0.35,
  lawyerHeatReduction: 0.4,
  accountantCleanMoneyFactor: 0.75,
  prisonSentenceWeeksByTier: {
    1: [1, 2],
    2: [2, 4],
    3: [4, 7],
    4: [6, 12],
  },
  remoteMgmtEfficiencyWithoutLawyer: 0.15,
  remoteMgmtEfficiencyWithLawyer: 0.55,
  bailBaseCost: 180_000,
  frontmanProtectionThreshold: 70,
  ambushHostilityThreshold: 85,
  ambushBadLuckStreakThreshold: 3,
  ambushLoyaltyThreshold: 30,
  ambushReinforceCost: 220_000,
  ambushPactCost: 300_000,
  ambushFleeCost: 150_000,
};

export const ARTIST_STAGE_MODIFIERS: Record<
  ArtistLifecycleStage,
  { drawMult: number; cachetMult: number; durationWeeks: number }
> = {
  emergente: { drawMult: 0.85, cachetMult: 0.8, durationWeeks: 14 },
  pico: { drawMult: 1.25, cachetMult: 1.15, durationWeeks: 18 },
  meseta: { drawMult: 1.0, cachetMult: 1.0, durationWeeks: 22 },
  desgaste: { drawMult: 0.72, cachetMult: 0.8, durationWeeks: 16 },
  retirado: { drawMult: 0, cachetMult: 0, durationWeeks: 999 },
};

export const ESCALAFON_LABELS: Record<number, { stage: string; title: string }> = {
  1: { stage: 'El Rebusque', title: 'RRPP / Barra Inicial' },
  2: { stage: 'El Rebusque', title: 'Plomo & Seguridad' },
  3: { stage: 'El Rebusque', title: 'Encargado de Turno' },
  4: { stage: 'Operador Local', title: 'Concesionario de Barra' },
  5: { stage: 'Operador Local', title: 'Productor Chico' },
  6: { stage: 'Operador Local', title: 'Padrino de Plaza' },
  7: { stage: 'Cúpula Local', title: 'Capo de Circuito' },
  8: { stage: 'Cúpula Local', title: 'Magnate Municipal' },
  9: { stage: 'Cúpula Local', title: 'Rey de la Ciudad' },
  10: { stage: 'El Salto Nacional', title: 'Mega Productor Nacional' },
};

export interface EscalafonThreshold {
  netWorth: number;
  ownedVenues: number;
  reputacion: number;
  hype: number;
  calle: number;
  rosterOrConcessions: number;
}

export const ESCALAFON_THRESHOLDS: Record<number, EscalafonThreshold> = {
  2: { netWorth: 550_000, ownedVenues: 0, reputacion: 34, hype: 18, calle: 20, rosterOrConcessions: 1 },
  3: { netWorth: 1_200_000, ownedVenues: 0, reputacion: 46, hype: 28, calle: 28, rosterOrConcessions: 2 },
  4: { netWorth: 2_400_000, ownedVenues: 0, reputacion: 56, hype: 38, calle: 36, rosterOrConcessions: 3 },
  5: { netWorth: 4_500_000, ownedVenues: 1, reputacion: 66, hype: 48, calle: 44, rosterOrConcessions: 4 },
  6: { netWorth: 8_000_000, ownedVenues: 1, reputacion: 74, hype: 58, calle: 52, rosterOrConcessions: 5 },
  7: { netWorth: 14_000_000, ownedVenues: 2, reputacion: 82, hype: 68, calle: 60, rosterOrConcessions: 6 },
  8: { netWorth: 24_000_000, ownedVenues: 3, reputacion: 88, hype: 76, calle: 70, rosterOrConcessions: 7 },
  9: { netWorth: 38_000_000, ownedVenues: 4, reputacion: 93, hype: 84, calle: 78, rosterOrConcessions: 8 },
  10: { netWorth: 60_000_000, ownedVenues: 5, reputacion: 97, hype: 92, calle: 85, rosterOrConcessions: 10 },
};

/**
 * Expanded 12-course catalog across 3 tracks:
 * - oficio (short practical courses)
 * - instrumento (musical & DJ training)
 * - carrera (long strategic careers unlocking real multipliers)
 */
export const STUDY_CATALOG: StudyCourse[] = [
  // Oficios (4)
  {
    id: 'study_gestion_bar',
    track: 'oficio',
    title: 'Costos y Stock de Barra',
    weeks: 2,
    cost: 120_000,
    weeklyEnergyCost: 10,
    description: 'Control de compras, mermas y márgenes de noche.',
    perkSummary: '+15% ganancia neta en barras concesionadas',
    effects: { reputacion: 4, magnate: 10 },
  },
  {
    id: 'study_produccion_sonido',
    track: 'oficio',
    title: 'Producción Técnica de Bailes',
    weeks: 3,
    cost: 185_000,
    weeklyEnergyCost: 10,
    description: 'Riders, acústica y armado rápido para evitar papelones.',
    perkSummary: '-10% costo de seguridad/técnica en fechas',
    effects: { reputacion: 6, hype: 6, idolo: 10 },
  },
  {
    id: 'study_marketing_nocturno',
    track: 'oficio',
    title: 'Marketing de Redes y RRPP',
    weeks: 3,
    cost: 160_000,
    weeklyEnergyCost: 10,
    description: 'Campañas locales y venta anticipada en cada plaza.',
    perkSummary: '+10 Hype inmediato y mejor base de convocatoria',
    effects: { hype: 10, idolo: 10 },
  },
  {
    id: 'study_habilitaciones_derecho',
    track: 'oficio',
    title: 'Normativa Municipal y Habilitaciones',
    weeks: 4,
    cost: 240_000,
    weeklyEnergyCost: 10,
    description: 'Destraba depósitos, baja fricción vecinal y ordena papeles.',
    perkSummary: '+8 Reputación, +6 Calle y mejor posición legal',
    effects: { reputacion: 8, calle: 6, magnate: 8, titiritero: 8 },
  },

  // Instrumentos & Música (5)
  {
    id: 'study_inst_teclado',
    track: 'instrumento',
    title: 'Teclado Cuartetero',
    weeks: 4,
    cost: 170_000,
    weeklyEnergyCost: 10,
    description: 'Bases de tunga-tunga y arreglos para sumarte a bandas locales.',
    perkSummary: 'Habilita Producción Musical + sube Talento',
    effects: { idolo: 12, reputacion: 4, hype: 4 },
  },
  {
    id: 'study_inst_percusion',
    track: 'instrumento',
    title: 'Percusión y Congas',
    weeks: 5,
    cost: 205_000,
    weeklyEnergyCost: 10,
    description: 'Ritmo de escenario para cuarteto, cumbia y folklore.',
    perkSummary: 'Habilita Producción Musical + sube Calle y Talento',
    effects: { idolo: 12, calle: 6, hype: 4 },
  },
  {
    id: 'study_inst_dj_mezcla',
    track: 'instrumento',
    title: 'DJing y Mezcla en Vivo',
    weeks: 5,
    cost: 240_000,
    weeklyEnergyCost: 10,
    description: 'Control de pista, transiciones y armado de previas.',
    perkSummary: '+6% convocatoria en tus fechas + habilita Producción Musical',
    effects: { idolo: 14, hype: 8 },
  },
  {
    id: 'study_inst_acordeon',
    track: 'instrumento',
    title: 'Acordeón y Folklore Popular',
    weeks: 6,
    cost: 290_000,
    weeklyEnergyCost: 10,
    minEscalafon: 2,
    description: 'Sello clásico del interior y gran llegada a públicos tradicionales.',
    perkSummary: 'Habilita Producción Musical + fuerte boost de Reputación',
    effects: { idolo: 15, reputacion: 8, calle: 4 },
  },
  {
    id: 'study_produccion_musical',
    track: 'instrumento',
    title: 'Producción Musical en Estudio',
    weeks: 8,
    cost: 480_000,
    weeklyEnergyCost: 20,
    requiresAnyTrack: 'instrumento',
    description: 'Grabar demos propios y desarrollar bandas exclusivas desde cero.',
    perkSummary: 'Descuento extra al firmar (-15% cachet) y coste de firma reducido',
    effects: { idolo: 20, magnate: 8, reputacion: 8 },
  },

  // Carreras Largas (3)
  {
    id: 'study_negociacion_rosca',
    track: 'carrera',
    title: 'Negociación de Contratos y Rosca',
    weeks: 6,
    cost: 340_000,
    weeklyEnergyCost: 15,
    minEscalafon: 2,
    description: 'Cerrar fechas pesadas y artistas sin regalar la llave del local.',
    perkSummary: '+12 Calle y +18 Titiritero',
    effects: { calle: 12, titiritero: 18, magnate: 6 },
  },
  {
    id: 'study_carrera_admin_espectaculos',
    track: 'carrera',
    title: 'Tecnicatura en Admin. de Espectáculos',
    weeks: 10,
    cost: 680_000,
    weeklyEnergyCost: 20,
    minEscalafon: 3,
    description: 'Carrera formal para manejar producción múltiple y logística simultánea.',
    perkSummary: '+1 fecha adicional por semana (hasta Esc. 6)',
    effects: { magnate: 16, reputacion: 10, titiritero: 8 },
  },
  {
    id: 'study_carrera_gerencia_nocturna',
    track: 'carrera',
    title: 'Diplomatura en Gerencia Nocturna',
    weeks: 14,
    cost: 1_150_000,
    weeklyEnergyCost: 20,
    minEscalafon: 4,
    description: 'Dirección profesional de complejos, contratos y plazas múltiples.',
    perkSummary: '-15% costo de alquiler en todas las fechas',
    effects: { magnate: 22, reputacion: 14, hype: 6 },
  },
];

export const SPONSOR_CATALOG: Sponsor[] = [
  {
    id: 'spon_kiosco_esquina',
    name: 'El Kiosco de la Esquina',
    cityId: 'cordoba',
    minCalle: 0,
    minReputacion: 28,
    unlockCost: 35_000,
    bonusCash: 95_000,
    hypeBonusPct: 10,
    tagline: 'Hielo, birra y volantes en el mostrador de Alberdi.',
  },
  {
    id: 'spon_hielo_alberdi',
    name: 'Hielo y Bebidas Alberdi',
    cityId: 'cordoba',
    minCalle: 25,
    minReputacion: 0,
    unlockCost: 65_000,
    bonusCash: 165_000,
    hypeBonusPct: 10,
    tagline: 'Reparto de madrugada y carteles en las previas.',
  },
  {
    id: 'spon_radio_docta',
    name: 'FM La Docta 99.5',
    cityId: 'cordoba',
    minCalle: 0,
    minReputacion: 45,
    unlockCost: 110_000,
    bonusCash: 240_000,
    hypeBonusPct: 14,
    tagline: 'Menciones al aire toda la semana y sorteo de entradas.',
  },
  {
    id: 'spon_distribuidora_norte',
    name: 'Distribuidora El Norte',
    cityId: 'all',
    minCalle: 30,
    minReputacion: 40,
    minEscalafon: 4,
    unlockCost: 160_000,
    bonusCash: 340_000,
    hypeBonusPct: 12,
    tagline: 'Auspicio regional para giras y bailes de mediana/gran escala.',
  },
];

export function canEnrollStudy(
  course: StudyCourse,
  state: { escalafon: number; studiesCompleted: string[]; whiteCash: number; activeStudyId: string | null },
): { ok: boolean; reason?: string } {
  if (state.studiesCompleted.includes(course.id)) return { ok: false, reason: 'Ya completado' };
  if (state.activeStudyId) return { ok: false, reason: 'Ya estás cursando otro estudio' };
  if (course.minEscalafon && state.escalafon < course.minEscalafon) {
    return { ok: false, reason: `Req. Escalafón ${course.minEscalafon}` };
  }
  if (course.requiresStudyIds?.some((id) => !state.studiesCompleted.includes(id))) {
    return { ok: false, reason: 'Falta materia previa' };
  }
  if (course.requiresAnyTrack) {
    const hasTrack = STUDY_CATALOG.some(
      (c) => c.track === course.requiresAnyTrack && state.studiesCompleted.includes(c.id),
    );
    if (!hasTrack) {
      return { ok: false, reason: 'Requiere completar un instrumento primero' };
    }
  }
  if (state.whiteCash < course.cost) {
    return { ok: false, reason: `Necesitás $${course.cost.toLocaleString('es-AR')}` };
  }
  return { ok: true };
}

export function getSeasonForWeek(week: number): Season {
  const w = ((week - 1) % 52) + 1;
  if (w <= 12 || w >= 49) return 'verano';
  if (w <= 25) return 'otono';
  if (w <= 38) return 'invierno';
  return 'primavera';
}

export function getMonthForWeek(week: number): number {
  const w = ((week - 1) % 52) + 1;
  return Math.min(13, Math.ceil(w / 4));
}

export function rollLuckFactor(rng: () => number, cfg = ECONOMY_CONFIG): number {
  return rollLuckBase(rng, cfg.luckRange);
}

export function estimateConcessionNetProfit(
  reputation: number,
  concessionsCount: number,
  studiesCompleted: string[] = [],
): number {
  if (concessionsCount <= 0) return 0;
  const gross =
    (CONCESSION_CONFIG.baseWeeklyRevenue + reputation * CONCESSION_CONFIG.revenuePerReputation) *
    CONCESSION_CONFIG.shareRatio;
  const rawNet = (gross - CONCESSION_CONFIG.weeklyOverhead) * concessionsCount;
  const barStudyBonus = studiesCompleted.includes('study_gestion_bar') && rawNet > 0 ? 1.15 : 1;
  return Math.round(rawNet * barStudyBonus);
}
