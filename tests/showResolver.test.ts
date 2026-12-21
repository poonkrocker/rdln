import { describe, expect, it } from 'vitest';
import { createInitialGameState, getCityById, resolveShow } from '../src/engine';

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
});
