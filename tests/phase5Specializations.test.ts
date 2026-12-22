import { describe, expect, it } from 'vitest';
import {
  createInitialGameState,
  getCityById,
  getDominantSpecialization,
  resolveShow,
} from '../src/engine';

describe('Phase 5 — Dominant specialization perks', () => {
  it('activates Magnate (-8% rent), Idolo (+8% reach), and Titiritero (-4 rival pressure) perks at score >= 40', () => {
    const state = createInitialGameState(42, 'cordoba');
    const city = getCityById('cordoba')!;
    const venue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    expect(getDominantSpecialization(state).active).toBe(false);

    state.specialization = { magnate: 50, idolo: 20, titiritero: 15 };
    expect(getDominantSpecialization(state)).toMatchObject({ key: 'magnate', active: true });

    const base = resolveShow({
      rngSeed: 42,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: 12,
    });
    const magnate = resolveShow({
      rngSeed: 42,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: 12,
      activeSpecPerk: 'magnate',
    });
    const idolo = resolveShow({
      rngSeed: 42,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: 12,
      activeSpecPerk: 'idolo',
    });
    const titiritero = resolveShow({
      rngSeed: 42,
      week: 5,
      season: 'verano',
      city,
      venue,
      artist,
      playerHype: 30,
      playerReputation: 40,
      isOwnedByPlayer: false,
      rivalPressurePct: 12,
      activeSpecPerk: 'titiritero',
    });

    expect(magnate.rentCost).toBeLessThan(base.rentCost);
    expect(idolo.funnel!.reachRate).toBeGreaterThan(base.funnel!.reachRate);
    expect(titiritero.rivalPressurePct).toBe(8);
  });
});
