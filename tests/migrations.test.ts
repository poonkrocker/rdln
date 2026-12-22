import { describe, expect, it } from 'vitest';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  CURRENT_SCHEMA_VERSION,
  migrateGameState,
  resolveWeek,
} from '../src/engine';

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

  it('P2.1: backfills valid contractWeeksLeft for pre-v6 contracted NPC and player artists and expires them', () => {
    const legacyV5Save = {
      schemaVersion: 5,
      rngSeed: 4242,
      week: 10,
      year: 1,
      season: 'otono',
      activeCityId: 'cordoba',
      signedArtistIds: ['art_cba_los_de_la_cuadra'],
      artists: [
        {
          id: 'art_cba_la_banda_del_tunga',
          name: 'La Banda del Tunga',
          homeCityId: 'cordoba',
          primaryGenre: 'cuarteto',
          drawPower: 78,
          cachet: 680000,
          stage: 'pico',
          weeksInStage: 4,
          rosterOwnerId: 'owner_cba_ruiz',
          isUnlocked: true,
        },
        {
          id: 'art_cba_los_de_la_cuadra',
          name: 'Los de la Cuadra',
          homeCityId: 'cordoba',
          primaryGenre: 'cumbia',
          drawPower: 44,
          cachet: 190000,
          stage: 'emergente',
          weeksInStage: 1,
          rosterOwnerId: null, // Listed in signedArtistIds without rosterOwnerId
          isUnlocked: true,
        },
      ],
    };

    const migrated = migrateGameState(legacyV5Save);
    const npcArtist = migrated.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const playerArtist = migrated.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    expect(npcArtist.rosterOwnerId).toBe('owner_cba_ruiz');
    expect(npcArtist.contractWeeksLeft).toBe(ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks);
    expect(playerArtist.rosterOwnerId).toBe('player');
    expect(playerArtist.contractWeeksLeft).toBe(ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks);

    // One week later, both contracts decrement cleanly
    const afterOneWeek = resolveWeek(migrated, { workBaseShift: false });
    expect(
      afterOneWeek.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')?.contractWeeksLeft,
    ).toBe(ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks - 1);
    expect(
      afterOneWeek.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')?.contractWeeksLeft,
    ).toBe(ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks - 1);

    // When contractWeeksLeft reaches 1, next tick expires the NPC contract instead of leaving it indefinite
    const expiring = { ...afterOneWeek };
    expiring.artists = expiring.artists.map((a) =>
      a.id === 'art_cba_la_banda_del_tunga' ? { ...a, contractWeeksLeft: 1 } : a,
    );
    const afterExpiry = resolveWeek(expiring, { workBaseShift: false });
    const expiredNpc = afterExpiry.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    expect(expiredNpc.rosterOwnerId).toBeNull();
    expect(expiredNpc.contractWeeksLeft).toBeUndefined();
  });
});
