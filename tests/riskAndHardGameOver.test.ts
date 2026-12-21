import { describe, expect, it } from 'vitest';
import {
  applyForfeiture,
  createInitialGameState,
  evaluateAmbushAndHardGameOver,
} from '../src/engine';
import type { WeeklyHeadline } from '../src/types';

describe('Risk separation, forfeiture protection & Hard Game Over', () => {
  it('protects primary venue and partial cash when frontmanLoyalty >= 70 and preserves studies/calle floor', () => {
    const state = createInitialGameState(123, 'cordoba');
    state.blackCash = 400_000;
    state.barConcessions = 2;
    state.studiesCompleted = ['study_gestion_bar'];
    state.calle = 6;
    state.frontmanLoyalty = 80;
    state.ownedVenueIds = ['cba_club_sanvicente'];
    state.primaryVenueId = 'cba_club_sanvicente';
    const v = state.venues.find((x) => x.id === 'cba_club_sanvicente')!;
    v.permitStatus = 'conditional';
    v.heat = 90;

    const headlines: WeeklyHeadline[] = [];
    applyForfeiture(state, () => undefined, headlines);

    expect(state.blackCash).toBe(200_000);
    expect(state.barConcessions).toBe(1);
    expect(state.ownedVenueIds).toContain('cba_club_sanvicente');
    expect(state.studiesCompleted).toEqual(['study_gestion_bar']);
    expect(state.calle).toBeGreaterThanOrEqual(10);
  });

  it('triggers ambushWarningActive first and allows saving life via pact or security', () => {
    const state = createInitialGameState(321, 'cordoba');
    state.owners[0]!.rivalHostility = 92;
    state.badLuckStreakMainVenue = 2;
    state.rightHandLoyalty = 20;
    state.whiteCash = 500_000;

    const headlines: WeeklyHeadline[] = [];
    evaluateAmbushAndHardGameOver({
      state,
      headlines,
      addTx: () => undefined,
      lastMainVenueLuck: 0.85,
    });

    expect(state.ambushWarningActive).toBe(true);
    expect(state.isDead).toBe(false);

    // Respond by paying pact
    evaluateAmbushAndHardGameOver({
      state,
      headlines,
      addTx: () => undefined,
      ambushResponse: 'pact',
    });

    expect(state.ambushWarningActive).toBe(false);
    expect(state.isDead).toBe(false);
    expect(state.owners[0]!.rivalHostility).toBeLessThan(85);
  });

  it('triggers Hard Game Over (hit_rival) when ambush warning is ignored without security', () => {
    const state = createInitialGameState(555, 'cordoba');
    state.owners[0]!.rivalHostility = 95;
    state.badLuckStreakMainVenue = 3;
    state.rightHandLoyalty = 15;
    state.securityLevel = 0;
    state.ambushWarningActive = true;
    state.ambushSourceOwnerId = state.owners[0]!.id;

    const headlines: WeeklyHeadline[] = [];
    evaluateAmbushAndHardGameOver({
      state,
      headlines,
      addTx: () => undefined,
      ambushResponse: 'ignore',
    });

    expect(state.isDead).toBe(true);
    expect(state.deathReason).toBe('hit_rival');
  });
});
