import { describe, expect, it } from 'vitest';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  createInitialGameState,
  getArtistCityPopularity,
  getTerritorialMultiplier,
  resolveWeek,
} from '../src/engine';

describe('Phase 2 — Musical ecosystem', () => {
  it('hydrates territorial popularity, loyalty, and growthPotential deterministically', () => {
    const state = createInitialGameState(42, 'cordoba');
    const homeArtist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;

    expect(getArtistCityPopularity(homeArtist, 'cordoba')).toBeGreaterThan(
      getArtistCityPopularity(homeArtist, 'santiago_del_estero'),
    );
    expect(getTerritorialMultiplier(homeArtist, 'cordoba')).toBeGreaterThan(
      getTerritorialMultiplier(homeArtist, 'santiago_del_estero'),
    );
    expect(homeArtist.fanLoyalty).toBeGreaterThanOrEqual(30);
    expect(homeArtist.growthPotential).toBeGreaterThanOrEqual(25);
    expect(homeArtist.showsPlayed).toBe(0);
  });

  it('assigns contract duration on signing, runs a regional tour, and enforces cooldown', () => {
    let state = createInitialGameState(101, 'cordoba');
    state.whiteCash = 2_000_000;
    const artistId = 'art_cba_los_de_la_cuadra';

    state = resolveWeek(state, { workBaseShift: false, signArtistId: artistId });
    const signed = state.artists.find((a) => a.id === artistId)!;
    expect(signed.contractWeeksLeft).toBe(ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks - 1);

    const beforePop = getArtistCityPopularity(signed, 'tucuman');
    state = resolveWeek(state, {
      workBaseShift: false,
      tourArtistId: artistId,
      tourTargetCityId: 'tucuman',
    });
    const afterTour = state.artists.find((a) => a.id === artistId)!;
    expect(getArtistCityPopularity(afterTour, 'tucuman')).toBeGreaterThan(beforePop);
    expect(afterTour.lastTourWeek).toBe(2);
    expect(state.weeklyDigest.some((h) => h.id === `hl_tour_${artistId}_2`)).toBe(true);

    // Next week tour should be blocked by cooldown
    const popAtWeek3Before = getArtistCityPopularity(afterTour, 'tucuman');
    state = resolveWeek(state, {
      workBaseShift: false,
      tourArtistId: artistId,
      tourTargetCityId: 'tucuman',
    });
    expect(getArtistCityPopularity(state.artists.find((a) => a.id === artistId)!, 'tucuman')).toBe(
      popAtWeek3Before,
    );
  });

  it('runs a collaboration that boosts drawPower, loyalty, and cross-city popularity', () => {
    let state = createInitialGameState(55, 'cordoba');
    state.whiteCash = 1_000_000;
    const idA = 'art_cba_los_de_la_cuadra';
    const idB = 'art_tuc_mili_cachengue';
    const beforeA = state.artists.find((a) => a.id === idA)!;
    const drawBefore = beforeA.drawPower;
    const tucPopBefore = getArtistCityPopularity(beforeA, 'tucuman');

    state = resolveWeek(state, { workBaseShift: false, collabArtistIds: [idA, idB] });
    const afterA = state.artists.find((a) => a.id === idA)!;

    expect(afterA.drawPower).toBe(drawBefore + ARTIST_ECOSYSTEM_CONFIG.collabDrawGain);
    expect(getArtistCityPopularity(afterA, 'tucuman')).toBeGreaterThan(tucPopBefore);
    expect(state.weeklyDigest.some((h) => h.id === 'hl_collab_1')).toBe(true);
  });

  it('accelerates hidden band debut when scouting is used', () => {
    let state = createInitialGameState(77, 'cordoba');
    state.whiteCash = 500_000;
    const nextHidden = state.artists.find((a) => a.id === 'art_cba_nueva_ola_alberdi')!;
    expect(nextHidden.unlock?.minWeek).toBe(4);

    state = resolveWeek(state, { workBaseShift: false, scoutArtist: true });
    const updated = state.artists.find((a) => a.id === 'art_cba_nueva_ola_alberdi')!;
    expect(updated.isUnlocked).toBe(true);
  });
});
