import { describe, expect, it } from 'vitest';
import {
  computeRivalPressurePct,
  createInitialGameState,
  estimateShowRange,
  getCityById,
  resolveShow,
} from '../src/engine';

describe('showResolver (convocatoria vs rentabilidad)', () => {
  it('bounds attendance within [0, capacity] and luckFactor within [0.80, 1.25]', () => {
    const state = createInitialGameState(42, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_patio_alberdi')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_el_rey_de_alberdi')!;

    for (let w = 1; w <= 25; w++) {
      const report = resolveShow({
        rngSeed: state.rngSeed,
        week: w,
        season: 'primavera',
        city,
        venue,
        artist,
        playerHype: 90,
        playerReputation: 90,
        isOwnedByPlayer: true,
      });

      expect(report.attendance).toBeGreaterThanOrEqual(0);
      expect(report.attendance).toBeLessThanOrEqual(venue.capacity);
      expect(report.luckFactor).toBeGreaterThanOrEqual(0.8);
      expect(report.luckFactor).toBeLessThanOrEqual(1.25);
    }
  });

  it('rewards owning a venue via higher ticket and bar share', () => {
    const state = createInitialGameState(99, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const rented = resolveShow({
      rngSeed: 99,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 40,
      playerReputation: 45,
      isOwnedByPlayer: false,
    });
    const owned = resolveShow({
      rngSeed: 99,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 40,
      playerReputation: 45,
      isOwnedByPlayer: true,
    });

    expect(owned.attendance).toBe(rented.attendance);
    expect(owned.netProfit).toBeGreaterThan(rented.netProfit);
    expect(owned.barRevenue).toBeGreaterThan(rented.barRevenue);
  });

  it('increases reach and attendance with RRPP promotion and splits presale vs door tickets', () => {
    const state = createInitialGameState(77, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const plain = resolveShow({
      rngSeed: 77,
      week: 6,
      season: 'otono',
      city,
      venue,
      artist,
      playerHype: 25,
      playerReputation: 35,
      isOwnedByPlayer: false,
      promotionTier: 'none',
      presaleStrategy: 'none',
    });

    const promoted = resolveShow({
      rngSeed: 77,
      week: 6,
      season: 'otono',
      city,
      venue,
      artist,
      playerHype: 25,
      playerReputation: 35,
      isOwnedByPlayer: false,
      promotionTier: 'redes',
      presaleStrategy: 'anticipada',
    });

    expect(promoted.funnel!.reachRate).toBeGreaterThan(plain.funnel!.reachRate);
    expect(promoted.attendance).toBeGreaterThan(plain.attendance);
    expect(promoted.promotionCost).toBeGreaterThan(0);
    expect(promoted.presaleTickets).toBeGreaterThan(0);
    expect(promoted.presaleTickets! + promoted.doorTickets!).toBe(promoted.attendance);
    expect(promoted.highlights!.length).toBeGreaterThan(0);
  });

  it('reflects live cityPulse trend and rival pressure in the market funnel and 3-scenario forecast', () => {
    const state = createInitialGameState(123, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const cold = estimateShowRange({
      rngSeed: 123,
      week: 10,
      season: 'invierno',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      cityPulse: { demandIndex: 0.85, activeTrend: 'rock_indie', summary: 'Fría' },
      rivalPressurePct: 18,
    });

    const hot = estimateShowRange({
      rngSeed: 123,
      week: 10,
      season: 'invierno',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      cityPulse: { demandIndex: 1.2, activeTrend: 'cuarteto', summary: 'Encendida' },
      rivalPressurePct: 2,
    });

    expect(hot.trendBonusApplied).toBe(true);
    expect(cold.trendBonusApplied).toBe(false);
    expect(hot.scenarios.probable.attendance).toBeGreaterThan(cold.scenarios.probable.attendance);
    expect(hot.scenarios.conservative.attendance).toBeLessThanOrEqual(hot.scenarios.probable.attendance);
    expect(hot.scenarios.probable.attendance).toBeLessThanOrEqual(hot.scenarios.favorable.attendance);
  });

  it('applies same-city saturation exactly once and handles unknown runtime promo/presale safely', () => {
    const state = createInitialGameState(42, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    const baseRival = computeRivalPressurePct(state, 'cordoba');
    const singleShow = resolveShow({
      rngSeed: 42,
      week: 3,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: baseRival,
      sameCityShowsThisWeek: 1,
    });
    const doubleShow = resolveShow({
      rngSeed: 42,
      week: 3,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: baseRival,
      sameCityShowsThisWeek: 2,
      promotionTier: 'invalid_tier' as never,
      presaleStrategy: 'invalid_strat' as never,
    });

    expect(singleShow.rivalPressurePct).toBe(baseRival);
    expect(doubleShow.rivalPressurePct).toBe(Math.min(28, baseRival + 5));
    expect(doubleShow.promotionCost).toBe(0);
  });
});
