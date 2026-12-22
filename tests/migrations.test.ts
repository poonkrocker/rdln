import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, migrateGameState } from '../src/engine';

describe('Schema migrations', () => {
  it('upgrades a minimal v3.3 starter save to v1 and backfills all cities/entities', () => {
    const legacyV33Save = {
      schemaVersion: 0,
      rngSeed: 9090,
      week: 12,
      year: 1,
      season: 'verano',
      activeCityId: 'cordoba',
      playerHeat: 33,
      ownedVenueIds: [],
      primaryVenueId: null,
      badLuckStreakMainVenue: 1,
      ambushWarningActive: false,
      isDead: false,
      deathReason: null,
    };

    const migrated = migrateGameState(legacyV33Save);

    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.rngSeed).toBe(9090);
    expect(migrated.week).toBe(12);
    expect(migrated.playerHeat).toBe(33);
    expect(migrated.badLuckStreakMainVenue).toBe(1);
    expect(migrated.owners.length).toBeGreaterThanOrEqual(10);
    expect(migrated.venues.length).toBeGreaterThanOrEqual(19);
    expect(migrated.artists.length).toBeGreaterThanOrEqual(30);
    expect(migrated.artists.find((a) => a.id === 'art_cba_nueva_ola_alberdi')?.isUnlocked).toBe(true);
    expect(migrated.artists.find((a) => a.id === 'art_tuc_fuego_del_jardin')?.isUnlocked).toBe(true);
    expect(migrated.artists.find((a) => a.id === 'art_cba_nocturno_guemes')?.isUnlocked).toBe(false);
    expect(Object.keys(migrated.cityPulse)).toEqual(
      expect.arrayContaining(['cordoba', 'tucuman', 'santiago_del_estero', 'moron']),
    );
  });

  it('returns a fresh valid state when given invalid input', () => {
    const migrated = migrateGameState(null);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.week).toBe(1);
  });
});
