import { describe, expect, it } from 'vitest';
import {
  buildNarrativeChapterEvent,
  createInitialGameState,
  resolveEventChoice,
} from '../src/engine';

describe('Phase 4 — Persistent narrative chains', () => {
  it('advances artist_rising chain across chapters and mutates artist loyalty/drawPower persistently', () => {
    const state = createInitialGameState(42, 'cordoba');
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    const rival = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    const initialDraw = artist.drawPower;
    const initialLoyalty = artist.fanLoyalty ?? 50;

    state.narrativeChains = [
      {
        id: 'chain_test_artist',
        templateId: 'artist_rising',
        title: `${artist.name} en la mira`,
        stage: 1,
        status: 'active',
        startedWeek: 3,
        lastUpdatedWeek: 3,
        nextChapterWeek: 3,
        entities: { artistId: artist.id, ownerId: rival.id },
        vars: {},
      },
    ];

    state.pendingEvent = buildNarrativeChapterEvent(state.narrativeChains[0]!, state);
    expect(state.pendingEvent?.chainId).toBe('chain_test_artist');

    const afterStage1 = resolveEventChoice(state, 'hold_firm');
    expect(afterStage1.pendingEvent).toBeNull();
    expect(afterStage1.narrativeChains?.[0]?.stage).toBe(2);
    expect(afterStage1.narrativeChains?.[0]?.status).toBe('active');
    expect(afterStage1.artists.find((a) => a.id === artist.id)?.fanLoyalty).toBeGreaterThan(
      initialLoyalty,
    );

    // Chapter 2 closes the chain
    afterStage1.pendingEvent = buildNarrativeChapterEvent(afterStage1.narrativeChains![0]!, afterStage1);
    const afterStage2 = resolveEventChoice(afterStage1, 'cement_alliance');
    expect(afterStage2.narrativeChains?.[0]?.status).toBe('completed');
    expect(afterStage2.artists.find((a) => a.id === artist.id)?.drawPower).toBeGreaterThan(
      initialDraw,
    );
  });

  it('updates owner relationshipMemory during friday_war chain', () => {
    const state = createInitialGameState(55, 'cordoba');
    const rival = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    const initialHostility = rival.rivalHostility;

    state.narrativeChains = [
      {
        id: 'chain_test_friday',
        templateId: 'friday_war',
        title: `Guerra de viernes con ${rival.name}`,
        stage: 1,
        status: 'active',
        startedWeek: 4,
        lastUpdatedWeek: 4,
        nextChapterWeek: 4,
        entities: { ownerId: rival.id },
        vars: {},
      },
    ];
    state.pendingEvent = buildNarrativeChapterEvent(state.narrativeChains[0]!, state);
    const after = resolveEventChoice(state, 'fight_price');
    const updatedRival = after.owners.find((o) => o.id === rival.id)!;

    expect(updatedRival.rivalHostility).toBeGreaterThan(initialHostility);
    expect(updatedRival.relationshipMemory?.betrayals).toBe(1);
  });

  it('closes troubled_venue as failed on step_back at stage 1 and applies let_grow artist boost', () => {
    const state = createInitialGameState(88, 'cordoba');
    const venue = state.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!;
    const initCond = venue.condition;

    state.narrativeChains = [
      {
        id: 'chain_test_venue',
        templateId: 'troubled_venue',
        title: `El dilema de ${venue.name}`,
        stage: 1,
        status: 'active',
        startedWeek: 5,
        lastUpdatedWeek: 5,
        nextChapterWeek: 5,
        entities: { venueId: venue.id },
        vars: {},
      },
    ];
    state.pendingEvent = buildNarrativeChapterEvent(state.narrativeChains[0]!, state);
    const failed = resolveEventChoice(state, 'step_back');
    expect(failed.narrativeChains?.[0]?.status).toBe('failed');
    expect(failed.venues.find((v) => v.id === venue.id)?.condition).toBeLessThan(initCond);

    // let_grow boosts artist drawPower & cachet
    const artistState = createInitialGameState(99, 'cordoba');
    const artist = artistState.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    const draw0 = artist.drawPower;
    const cachet0 = artist.cachet;
    artistState.narrativeChains = [
      {
        id: 'chain_test_grow',
        templateId: 'artist_rising',
        title: `${artist.name} en la mira`,
        stage: 2,
        status: 'active',
        startedWeek: 5,
        lastUpdatedWeek: 8,
        nextChapterWeek: 8,
        entities: { artistId: artist.id },
        vars: {},
      },
    ];
    artistState.pendingEvent = buildNarrativeChapterEvent(artistState.narrativeChains[0]!, artistState);
    const grown = resolveEventChoice(artistState, 'let_grow');
    const afterArt = grown.artists.find((a) => a.id === artist.id)!;
    expect(afterArt.drawPower).toBe(draw0 + 2);
    expect(afterArt.cachet).toBeGreaterThan(cachet0);
  });
});
