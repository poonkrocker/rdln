import type { GameState } from '../types';
import { ESCALAFON_LABELS, ESCALAFON_THRESHOLDS } from './economyConfig';

export function computeNetWorth(state: GameState): number {
  const venueAssets = state.ownedVenueIds.reduce((sum, id) => {
    const venue = state.venues.find((v) => v.id === id);
    return sum + (venue ? venue.salePrice : 0);
  }, 0);
  const concessionAssets = state.barConcessions * 850_000;
  return Math.round(
    state.whiteCash + state.blackCash + venueAssets + concessionAssets - state.debt,
  );
}

/**
 * Weighted combined power index across the 3 stackable specializations:
 * Magnate (capital/venues), Ídolo (fame/shows), Titiritero (street/network).
 */
export function computePowerIndex(state: GameState): number {
  const { magnate, idolo, titiritero } = state.specialization;
  return Math.round(magnate * 0.4 + idolo * 0.35 + titiritero * 0.25);
}

export function getEscalafonLabel(escalafon: number): { stage: string; title: string } {
  const clamped = Math.max(1, Math.min(10, escalafon));
  return ESCALAFON_LABELS[clamped] ?? { stage: 'El Rebusque', title: 'RRPP / Barra Inicial' };
}

export function checkEscalafonCriteria(
  state: GameState,
  targetEscalafon: number,
): { metCount: number; assetsOk: boolean; fameOk: boolean; networkOk: boolean } {
  const t = ESCALAFON_THRESHOLDS[targetEscalafon];
  if (!t) {
    return { metCount: 0, assetsOk: false, fameOk: false, networkOk: false };
  }
  const netWorth = computeNetWorth(state);
  const assetsOk =
    netWorth >= t.netWorth || (t.ownedVenues > 0 && state.ownedVenueIds.length >= t.ownedVenues);
  const fameOk = state.reputacion >= t.reputacion && state.hype >= t.hype;
  const signedBonus = state.signedArtistIds.length * 2;
  const networkScore =
    targetEscalafon >= 5
      ? state.barConcessions + state.ownedVenueIds.length * 2 + signedBonus
      : state.barConcessions + state.ownedVenueIds.length + state.studiesCompleted.length + signedBonus;
  const networkOk = state.calle >= t.calle && networkScore >= t.rosterOrConcessions;

  const metCount = [assetsOk, fameOk, networkOk].filter(Boolean).length;
  return { metCount, assetsOk, fameOk, networkOk };
}

/**
 * Per GDD §3.5: advancing an escalafón requires meeting at least 2 of 3 pillars.
 */
export function evaluateEscalafonPromotion(state: GameState): number {
  let current = state.escalafon;
  while (current < 10) {
    const next = current + 1;
    const { metCount } = checkEscalafonCriteria(state, next);
    if (metCount >= 2) {
      current = next;
    } else {
      break;
    }
  }
  return current;
}

export type SpecializationKey = 'magnate' | 'idolo' | 'titiritero';

export interface DominantSpecializationInfo {
  key: SpecializationKey;
  label: string;
  score: number;
  active: boolean;
  perkSummary: string;
  secondaryKey: SpecializationKey | null;
  secondaryLabel: string | null;
  secondaryScore: number;
  secondaryActive: boolean;
}

export function getDominantSpecialization(state: GameState): DominantSpecializationInfo {
  const { magnate, idolo, titiritero } = state.specialization;
  const entries: Array<{ key: SpecializationKey; label: string; score: number; perkSummary: string }> = [
    {
      key: 'magnate',
      label: 'Magnate',
      score: magnate,
      perkSummary: '-8% alquiler de locales (activo desde 40; -4% sec. desde 75)',
    },
    {
      key: 'idolo',
      label: 'Ídolo',
      score: idolo,
      perkSummary: '+8% alcance orgánico en fechas (activo desde 40; +4% sec. desde 75)',
    },
    {
      key: 'titiritero',
      label: 'Titiritero',
      score: titiritero,
      perkSummary: '-4 pts presión rival en la plaza (activo desde 40; -2 sec. desde 75)',
    },
  ];
  entries.sort((a, b) => b.score - a.score);
  const top = entries[0]!;
  const second = entries[1]!;
  return {
    ...top,
    active: top.score >= 40,
    secondaryKey: second.score >= 75 ? second.key : null,
    secondaryLabel: second.label,
    secondaryScore: second.score,
    secondaryActive: second.score >= 75,
  };
}
