import { describe, expect, it } from 'vitest';
import {
  canBookShow,
  createInitialGameState,
  isArtistUnlocked,
  isArtistVisibleToPlayer,
  resolveWeek,
} from '../src/engine';

describe('Progressive artist unlocks', () => {
  it('starts with 16 unlocked artists, 6 visible locked, and 10 hidden new bands', () => {
    const state = createInitialGameState(42, 'cordoba');
    const unlocked = state.artists.filter((a) => isArtistUnlocked(a));
    const visibleLocked = state.artists.filter(
      (a) => !isArtistUnlocked(a) && isArtistVisibleToPlayer(a),
    );
    const hiddenLocked = state.artists.filter(
      (a) => !isArtistUnlocked(a) && !isArtistVisibleToPlayer(a),
    );

    expect(state.artists.length).toBe(32);
    expect(unlocked.length).toBe(16);
    expect(visibleLocked.length).toBe(6);
    expect(hiddenLocked.length).toBe(10);
  });

  it('blocks booking a locked visible artist until requirements are met', () => {
    const state = createInitialGameState(42, 'cordoba');
    state.whiteCash = 10_000_000;
    const lockedArtist = state.artists.find((a) => a.id === 'art_cba_santi_la_22')!;
    const venue = state.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!;

    expect(isArtistUnlocked(lockedArtist)).toBe(false);
    expect(isArtistVisibleToPlayer(lockedArtist)).toBe(true);

    const blocked = canBookShow(state, venue, lockedArtist);
    expect(blocked.ok).toBe(false);
    expect(blocked.reason).toContain('bloqueado');
  });

  it('unlocks hidden band at week 4 and announces formation in weeklyDigest', () => {
    let state = createInitialGameState(42, 'cordoba');
    const targetId = 'art_cba_nueva_ola_alberdi';
    expect(isArtistUnlocked(state.artists.find((a) => a.id === targetId)!)).toBe(false);

    for (let i = 0; i < 4; i++) {
      state = resolveWeek(state, { workBaseShift: true });
    }

    const after = state.artists.find((a) => a.id === targetId)!;
    expect(isArtistUnlocked(after)).toBe(true);
    expect(after.unlockedAtWeek).toBe(4);
    expect(state.weeklyDigest.some((h) => h.id === `hl_artist_unlock_${targetId}_4`)).toBe(true);
    expect(state.weeklyDigest.some((h) => h.text.includes('La Nueva de Alberdi'))).toBe(true);
  });

  it('unlocks visible owner-trust artist when trust threshold is reached', () => {
    let state = createInitialGameState(42, 'cordoba');
    const ruiz = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    ruiz.playerTrust = 55;

    state = resolveWeek(state, { workBaseShift: true });

    const santi = state.artists.find((a) => a.id === 'art_cba_santi_la_22')!;
    expect(isArtistUnlocked(santi)).toBe(true);
    expect(santi.unlockedAtWeek).toBe(1);
    expect(state.weeklyDigest.some((h) => h.id === 'hl_artist_unlock_art_cba_santi_la_22_1')).toBe(
      true,
    );
  });
});
