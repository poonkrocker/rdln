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

  it('tracks artist energy, applies fatigue below 60, blocks booking when exhausted, and cleans up retired contracts', () => {
    let state = createInitialGameState(303, 'cordoba');
    state.whiteCash = 2_000_000;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    const venue = state.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!;

    // Fresh signed artist (exclusive to player so NPCs cannot book them next week):
    // starts at 100 energy, loses 28 on show, recovers 10 end of week => 82
    artist.rosterOwnerId = 'player';
    artist.contractWeeksLeft = 12;
    state.signedArtistIds.push(artist.id);
    expect(artist.energy).toBe(100);
    state = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: venue.id, artistId: artist.id, day: 'viernes' },
    });
    const afterOneShow = state.artists.find((a) => a.id === artist.id)!;
    expect(afterOneShow.energy).toBe(82);

    // Exhausted artist (< 30 energy) is blocked from booking
    afterOneShow.energy = 20;
    const blocked = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: venue.id, artistId: artist.id, day: 'viernes' },
    });
    expect(blocked.lastWeekShowReports.length).toBe(0);
    expect(blocked.weeklyDigest.some((h) => h.text.includes('agotado'))).toBe(true);

    // Retired artist clears rosterOwnerId & signedArtistIds during worldEngine tick
    const retiredState = createInitialGameState(404, 'cordoba');
    const rArtist = retiredState.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    rArtist.rosterOwnerId = 'player';
    rArtist.contractWeeksLeft = 10;
    rArtist.stage = 'retirado';
    retiredState.signedArtistIds.push(rArtist.id);
    const cleaned = resolveWeek(retiredState, { workBaseShift: false });
    expect(cleaned.signedArtistIds).not.toContain(rArtist.id);
    expect(cleaned.artists.find((a) => a.id === rArtist.id)?.rosterOwnerId).toBeNull();
  });
});
