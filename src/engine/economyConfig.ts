import type { ArtistLifecycleStage, Season, StudyCourse, VenueTier } from '../types';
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
  sabotageCost: number;
  mendRelationCost: number;
  launderFeeRatio: number;
  accountantLaunderFactor: number;
  lawyerWeeklyRetainer: number;
  accountantWeeklyRetainer: number;
  securityWeeklyCostPerLevel: number;
  recoveryFloorCalleMin: number;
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
  sabotageCost: 120_000,
  mendRelationCost: 140_000,
  launderFeeRatio: 0.25,
  accountantLaunderFactor: 0.85,
  lawyerWeeklyRetainer: 110_000,
  accountantWeeklyRetainer: 85_000,
  securityWeeklyCostPerLevel: 95_000,
  recoveryFloorCalleMin: 10,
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
 * Canonical single source of truth for raid, prison, forfeiture, and ambush rules.
 * (Previously duplicated inside extra_gigs.json in starter v3.3.)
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

export const STUDY_CATALOG: StudyCourse[] = [
  {
    id: 'study_gestion_bar',
    title: 'Costos y Stock de Barra',
    weeks: 2,
    cost: 120_000,
    description: 'Mejora el control de compras, mermas y márgenes de noche.',
    effects: { reputacion: 4, magnate: 12 },
  },
  {
    id: 'study_produccion_sonido',
    title: 'Producción Técnica de Bailes',
    weeks: 3,
    cost: 185_000,
    description: 'Aprende riders, acústica y armado rápido para evitar papelones.',
    effects: { reputacion: 6, hype: 6, idolo: 14 },
  },
  {
    id: 'study_marketing_nocturno',
    title: 'Marketing de Redes y RRPP',
    weeks: 2,
    cost: 160_000,
    description: 'Optimiza campañas locales y venta anticipada en cada plaza.',
    effects: { hype: 10, idolo: 12 },
  },
  {
    id: 'study_habilitaciones_derecho',
    title: 'Normativa Municipal y Habilitaciones',
    weeks: 3,
    cost: 240_000,
    description: 'Clave para destrabar depósitos, reducir fricción vecinal y negociar con inspectores.',
    effects: { reputacion: 8, calle: 6, magnate: 10, titiritero: 10 },
  },
  {
    id: 'study_negociacion_rosca',
    title: 'Negociación de Contratos y Rosca',
    weeks: 4,
    cost: 340_000,
    description: 'Te enseña a cerrar fechas pesadas sin regalar la llave del local.',
    effects: { calle: 12, titiritero: 18, magnate: 6 },
  },
];

export function getSeasonForWeek(week: number): Season {
  const w = ((week - 1) % 52) + 1;
  // Southern hemisphere calendar starting in January (verano)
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

export function estimateConcessionNetProfit(reputation: number, concessionsCount: number): number {
  if (concessionsCount <= 0) return 0;
  const gross =
    (CONCESSION_CONFIG.baseWeeklyRevenue + reputation * CONCESSION_CONFIG.revenuePerReputation) *
    CONCESSION_CONFIG.shareRatio;
  return Math.round((gross - CONCESSION_CONFIG.weeklyOverhead) * concessionsCount);
}
