import { describe, expect, it } from 'vitest';
import {
  getCities,
  getExtraGigs,
  getInitialArtists,
  getInitialWorldVenues,
  validateStaticData,
} from '../src/engine';

describe('Static data integrity', () => {
  it('passes full cross-reference validation', () => {
    const result = validateStaticData();
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it('includes all 4 cities with at least 2 exclusive events each', () => {
    const cities = getCities();
    expect(cities.map((c) => c.id)).toEqual([
      'cordoba',
      'tucuman',
      'santiago_del_estero',
      'moron',
    ]);
    for (const city of cities) {
      expect(city.eventos_exclusivos.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('populates owners, venues, and lots with explicit cityId and normalized ranges', () => {
    const world = getInitialWorldVenues();
    expect(world.owners.length).toBeGreaterThanOrEqual(10);
    expect(world.venues.length).toBeGreaterThanOrEqual(19);
    expect(world.availableLots.length).toBeGreaterThanOrEqual(7);

    for (const lot of world.availableLots) {
      expect(lot.cityId).toBeTruthy();
      expect(lot.neighborFriction).toBeGreaterThanOrEqual(0);
      expect(lot.neighborFriction).toBeLessThanOrEqual(1);
    }

    for (const owner of world.owners) {
      expect(typeof owner.rivalHostility).toBe('number');
      expect(typeof owner.cash).toBe('number');
      expect(typeof owner.heat).toBe('number');
    }
  });

  it('contains extra gigs across all 5 categories including legal recovery floor', () => {
    const gigs = getExtraGigs();
    const categories = new Set(gigs.map((g) => g.category));
    expect(categories).toEqual(
      new Set([
        'legal_hustle',
        'border_hustle',
        'narcotics_ladder',
        'mafia_sabotage',
        'negative_trap',
      ]),
    );
    expect(gigs.length).toBe(16);
  });

  it('contains at least 30 artists covering all 7 genres with progressive unlocks', () => {
    const artists = getInitialArtists();
    expect(artists.length).toBeGreaterThanOrEqual(30);
    const genres = new Set(artists.map((a) => a.primaryGenre));
    expect(genres.size).toBe(7);

    const visibleLocked = artists.filter((a) => a.isUnlocked === false && a.unlock?.visibility === 'visible_locked');
    const hiddenLocked = artists.filter((a) => a.isUnlocked === false && a.unlock?.visibility === 'hidden_until_unlock');
    expect(visibleLocked.length).toBeGreaterThanOrEqual(4);
    expect(hiddenLocked.length).toBeGreaterThanOrEqual(8);
  });
});
