import { describe, expect, it } from 'vitest';
import {
  canBookShow,
  computeRepeatShowMultiplier,
  createInitialGameState,
  resolveWeek,
} from '../src/engine';

function makeEsc7Cordoba(cash = 10_000_000) {
  const s = createInitialGameState(20260401, 'cordoba');
  s.escalafon = 7;
  s.whiteCash = cash;
  s.hype = 55;
  s.reputacion = 65;
  s.energy = 100;
  for (const a of s.artists) a.isUnlocked = true;
  return s;
}

describe('P0 — Show scheduling integrity (day slots, working capital & cannibalization)', () => {
  it('blocks same-day venue collision and same-day artist collision', () => {
    const state = makeEsc7Cordoba(15_000_000);
    const v1 = state.venues.find((v) => v.id === 'cba_patio_alberdi')!;
    const v2 = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const a1 = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const a2 = state.artists.find((a) => a.id === 'art_cba_santi_la_22')!;

    const existing = [{ venueId: v1.id, artistId: a1.id, day: 'viernes' as const }];

    const sameVenueSameDay = canBookShow(state, v1, a2, { day: 'viernes', existingBookings: existing });
    expect(sameVenueSameDay.ok).toBe(false);
    expect(sameVenueSameDay.reason).toContain('ya tiene una fecha');

    const sameArtistSameDay = canBookShow(state, v2, a1, { day: 'viernes', existingBookings: existing });
    expect(sameArtistSameDay.ok).toBe(false);
    expect(sameArtistSameDay.reason).toContain('simultáneas');

    const nextDay = canBookShow(state, v1, a2, { day: 'sabado', existingBookings: existing });
    expect(nextDay.ok).toBe(true);
  });

  it('prevents mid-week working-capital bypass (Show #1 revenue cannot self-finance Show #2)', () => {
    // Upfront cost for Tunga @ Patio Alberdi (rented + 20% rival agency fee) is ~$2.51M each (~$5.02M for 2)
    const state = makeEsc7Cordoba(2_650_000);
    const after = resolveWeek(state, {
      workBaseShift: false,
      showBookings: [
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'viernes' },
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'sabado' },
      ],
    });
    expect(after.lastWeekShowReports.length).toBe(1);
    expect(after.weeklyDigest.some((h) => h.text.includes('Capital de trabajo insuficiente'))).toBe(true);
  });

  it('Scenario A & B: penalizes repeating the same artist at the same venue and caps at 2 shows/week', () => {
    const state = makeEsc7Cordoba(15_000_000);
    const after = resolveWeek(state, {
      workBaseShift: false,
      showBookings: [
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'viernes' },
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'sabado' },
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'jueves' },
      ],
    });

    // Max 2 shows/week per artist (3rd blocked)
    expect(after.lastWeekShowReports.length).toBe(2);
    const [first, second] = after.lastWeekShowReports;
    expect(second!.repeatPenaltyPct).toBeGreaterThan(0);
    expect(second!.attendance).toBeLessThan(first!.attendance);
    expect(second!.netProfit).toBeLessThan(first!.netProfit);
    expect(second!.luckFactor).not.toBe(first!.luckFactor);
  });

  it('softens repeat penalty when the prior show sold out', () => {
    const state = makeEsc7Cordoba();
    const artist = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const notSoldOut = computeRepeatShowMultiplier(artist, 'cordoba', 'cba_patio_alberdi', 5, [
      {
        week: 5,
        cityId: 'cordoba',
        venueId: 'cba_patio_alberdi',
        attendance: 900,
        capacity: 1350,
        soldOut: false,
      },
    ]);
    const soldOut = computeRepeatShowMultiplier(artist, 'cordoba', 'cba_patio_alberdi', 5, [
      {
        week: 5,
        cityId: 'cordoba',
        venueId: 'cba_patio_alberdi',
        attendance: 1350,
        capacity: 1350,
        soldOut: true,
      },
    ]);

    expect(soldOut).toBeGreaterThan(notSoldOut);
    expect(soldOut).toBeLessThan(1);
  });

  it('allows Scenario F: 3 different artists on 3 different days at the same venue with sufficient cash', () => {
    const state = makeEsc7Cordoba(15_000_000);
    const after = resolveWeek(state, {
      workBaseShift: false,
      showBookings: [
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_banda_del_tunga', day: 'viernes' },
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_santi_la_22', day: 'sabado' },
        { venueId: 'cba_patio_alberdi', artistId: 'art_cba_la_docta_sinfonica', day: 'jueves' },
      ],
    });
    expect(after.lastWeekShowReports.length).toBe(3);
  });
});
