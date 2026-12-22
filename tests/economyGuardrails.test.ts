import { describe, expect, it } from 'vitest';
import {
  canBookShow,
  createInitialGameState,
  estimateShowRange,
  getCityById,
  resolveShow,
  resolveWeek,
  runAllBotSimulations,
} from '../src/engine';

describe('Economy guardrails & anti-exploit checks', () => {
  it('blocks Esc. 1 player from booking Arena Circunvalación both in canBookShow and resolveWeek', () => {
    const state = createInitialGameState(20260401, 'cordoba');
    const arena = state.venues.find((v) => v.id === 'cba_arena_circunvalacion')!;
    const star = state.artists.find((a) => a.id === 'art_cba_el_rey_de_alberdi')!;

    const check = canBookShow(state, arena, star);
    expect(check.ok).toBe(false);
    expect(check.minEscalafon).toBe(7);

    const next = resolveWeek(state, {
      workBaseShift: true,
      showBooking: { venueId: arena.id, artistId: star.id },
    });
    expect(next.lastShowReport).toBeNull();
    expect(next.whiteCash).toBeLessThan(500_000);
  });

  it('scales attendance by artist drawPower, NOT venue capacity', () => {
    const state = createInitialGameState(99, 'cordoba');
    const city = getCityById('cordoba')!;
    const arena = state.venues.find((v) => v.id === 'cba_arena_circunvalacion')!;
    const emerging = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const report = resolveShow({
      rngSeed: 99,
      week: 1,
      season: 'verano',
      city,
      venue: arena,
      artist: emerging,
      playerHype: 12,
      playerReputation: 25,
      isOwnedByPlayer: false,
    });

    expect(report.attendance).toBeLessThan(500);
    expect(report.netProfit).toBeLessThan(0);
  });

  it('returns non-spoiler estimateShowRange without mutating state', () => {
    const state = createInitialGameState(77, 'cordoba');
    const city = getCityById('cordoba')!;
    const micro = state.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!;
    const emerging = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const snapshot = JSON.stringify(state);
    const est = estimateShowRange({
      rngSeed: state.rngSeed,
      week: 1,
      season: 'verano',
      city,
      venue: micro,
      artist: emerging,
      playerHype: state.hype,
      playerReputation: state.reputacion,
      isOwnedByPlayer: false,
    });

    expect(est.minAttendance).toBeLessThanOrEqual(est.maxAttendance);
    expect(est.minProfit).toBeLessThanOrEqual(est.maxProfit);
    expect(est.upfrontCost).toBeGreaterThan(0);
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('keeps all 5 bot profiles free of soft-locks and below $35M avg in 52 weeks', () => {
    const summaries = runAllBotSimulations(15, 52);
    expect(summaries.length).toBe(5);
    for (const s of summaries) {
      expect(s.softLocks).toBe(0);
      expect(s.avgNetWorth).toBeLessThan(35_000_000);
    }
  }, 15_000);
});
