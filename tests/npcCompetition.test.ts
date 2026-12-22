import { describe, expect, it } from 'vitest';
import {
  NPC_ALLIANCE_CONFIG,
  computeRivalPressurePct,
  createInitialGameState,
  resolveWeek,
} from '../src/engine';

describe('Phase 3 — Autonomous NPCs and competition', () => {
  it('hydrates owner goals, favoredGenre, and relationshipMemory on initial state', () => {
    const state = createInitialGameState(42, 'cordoba');
    for (const owner of state.owners) {
      expect(owner.goal).toBeTruthy();
      expect(owner.favoredGenre).toBeTruthy();
      expect(owner.relationshipMemory).toEqual({
        favors: 0,
        betrayals: 0,
        truceActive: false,
        allianceActive: false,
      });
    }
  });

  it('records persistent relationship memory across favor, truce, alliance, and betrayal', () => {
    let state = createInitialGameState(77, 'cordoba');
    state.whiteCash = 2_000_000;
    const ownerId = 'owner_cba_ruiz';

    state = resolveWeek(state, { workBaseShift: false, inviteOwnerId: ownerId });
    expect(state.owners.find((o) => o.id === ownerId)?.relationshipMemory?.favors).toBe(1);

    state = resolveWeek(state, { workBaseShift: false, mendRelationOwnerId: ownerId });
    expect(state.owners.find((o) => o.id === ownerId)?.relationshipMemory?.truceActive).toBe(true);

    const partner = state.owners.find((o) => o.id === ownerId)!;
    partner.playerTrust = NPC_ALLIANCE_CONFIG.minTrust;
    state = resolveWeek(state, { workBaseShift: false, allyOwnerId: ownerId });
    expect(state.owners.find((o) => o.id === ownerId)?.relationshipMemory?.allianceActive).toBe(true);
    expect(state.owners.find((o) => o.id === ownerId)?.relationshipMemory?.truceActive).toBe(false);

    // Betrayal breaks active alliance and records betrayal
    state = resolveWeek(state, { workBaseShift: false, sabotageOwnerId: ownerId });
    const afterBetrayal = state.owners.find((o) => o.id === ownerId)?.relationshipMemory;
    expect(afterBetrayal?.betrayals).toBe(1);
    expect(afterBetrayal?.allianceActive).toBe(false);
  });

  it('applies competing scheduledShow pressure by genre and removes it for allied owners', () => {
    const state = createInitialGameState(99, 'cordoba');
    const ruiz = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    const baseline = computeRivalPressurePct(state, 'cordoba', 'cuarteto');

    ruiz.scheduledShow = {
      week: state.week,
      genre: 'cuarteto',
      strength: 8,
      venueName: 'Patio Alberdi',
    };
    const withCompetingShow = computeRivalPressurePct(state, 'cordoba', 'cuarteto');
    const differentGenre = computeRivalPressurePct(state, 'cordoba', 'rock_indie');

    expect(withCompetingShow).toBeGreaterThan(baseline);
    expect(withCompetingShow).toBeGreaterThan(differentGenre);

    // Once allied, this owner stops exerting rival pressure
    ruiz.relationshipMemory = {
      favors: 2,
      betrayals: 0,
      truceActive: false,
      allianceActive: true,
    };
    const withAlliance = computeRivalPressurePct(state, 'cordoba', 'cuarteto');
    expect(withAlliance).toBeLessThan(withCompetingShow);
  });
});
