import { describe, expect, it } from 'vitest';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  NPC_ALLIANCE_CONFIG,
  canBookShow,
  computeRivalPressurePct,
  createInitialGameState,
  resolveWeek,
  runNpcCompetitionTick,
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

  it('enforces rival roster exclusivity, agency fee, truce expiry, and active-city alliance rule', () => {
    let state = createInitialGameState(123, 'cordoba');
    state.escalafon = 7;
    state.whiteCash = 10_000_000;
    const ruiz = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    const tunga = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!; // rosterOwnerId = owner_cba_ruiz
    const patio = state.venues.find((v) => v.id === 'cba_patio_alberdi')!;
    patio.ownerId = 'player';
    state.ownedVenueIds.push(patio.id);

    // Non-allied rival artist charges +20% agency fee
    const withFee = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: patio.id, artistId: tunga.id, day: 'viernes' },
    });
    expect(withFee.lastShowReport?.artistCachet).toBe(Math.round(tunga.cachet * 1.15 * 1.2));

    // Hostile rival (>= 65) blocks booking their exclusive roster artist
    ruiz.rivalHostility = 70;
    const blockedHostile = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: patio.id, artistId: tunga.id, day: 'viernes' },
    });
    expect(blockedHostile.lastShowReport).toBeNull();
    expect(blockedHostile.weeklyDigest.some((h) => h.text.includes('bloquea'))).toBe(true);

    // Exclusive scheduled show blocks booking that artist same week even at low hostility
    ruiz.rivalHostility = 10;
    ruiz.scheduledShow = {
      week: state.week,
      genre: 'cuarteto',
      strength: 6,
      venueName: 'Sala del Centro',
      artistId: tunga.id,
    };
    const blockedExclusive = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: patio.id, artistId: tunga.id, day: 'viernes' },
    });
    expect(blockedExclusive.lastShowReport).toBeNull();
    expect(blockedExclusive.weeklyDigest.some((h) => h.text.includes('exclusiva'))).toBe(true);

    // Alliance must be in activeCityId
    const tucOwner = state.owners.find((o) => o.cityId === 'tucuman')!;
    tucOwner.playerTrust = 80;
    state = resolveWeek(state, { workBaseShift: false, allyOwnerId: tucOwner.id });
    expect(state.owners.find((o) => o.id === tucOwner.id)?.relationshipMemory?.allianceActive).toBe(false);
  });

  it('P1.1: NPC artist with a scheduled show finishes with less energy than an idle artist across scheduling and show weeks', () => {
    // Isolate Córdoba owner_cba_ruiz so scheduling is deterministic and verifiable
    let state = createInitialGameState(321, 'cordoba');
    for (const o of state.owners) {
      if (o.id !== 'owner_cba_ruiz') {
        o.cash = 0;
        o.scheduledShow = null;
      } else {
        o.cash = 5_000_000;
        o.scheduledShow = null;
        o.rivalHostility = 60;
      }
    }

    const bookedArtist = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const idleArtist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    bookedArtist.energy = 85;
    idleArtist.energy = 85;
    bookedArtist.recentShows = [];
    idleArtist.recentShows = [];

    // Trigger NPC scheduling deterministically for week + 1
    runNpcCompetitionTick(state, [], () => 0.01);
    const ruizAfterSched = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    expect(ruizAfterSched.scheduledShow?.artistId).toBe(bookedArtist.id);
    expect(ruizAfterSched.scheduledShow?.week).toBe(state.week + 1);
    expect(bookedArtist.energy).toBe(85 - ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost);

    // Run full week 1 -> week 2 where bookedArtist has a committed future show
    const ruizScheduledWeek = ruizAfterSched.scheduledShow!.week;
    state = createInitialGameState(321, 'cordoba');
    for (const o of state.owners) {
      if (o.id !== 'owner_cba_ruiz') {
        o.cash = 0;
        o.scheduledShow = null;
      } else {
        o.cash = 5_000_000;
        o.scheduledShow = {
          week: ruizScheduledWeek,
          genre: bookedArtist.primaryGenre,
          strength: 8,
          venueName: 'Patio Alberdi',
          venueId: 'cba_patio_alberdi',
          artistId: bookedArtist.id,
        };
      }
    }
    const b1 = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const i1 = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    b1.energy = 85 - ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost;
    b1.recentShows = [
      {
        week: ruizScheduledWeek,
        cityId: 'cordoba',
        venueId: 'cba_patio_alberdi',
        attendance: 600,
        capacity: 1350,
        soldOut: false,
      },
    ];
    i1.energy = 85;
    i1.recentShows = [];

    // Week 1 tick (scheduling week: b1 has future committed show -> must NOT get idle +26 recovery)
    state = resolveWeek(state, { workBaseShift: false });
    const bAfterSchedWeek = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const iAfterSchedWeek = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    expect(bAfterSchedWeek.energy!).toBeLessThan(iAfterSchedWeek.energy!);

    // Prevent unrelated NPCs from booking i1 during week 2
    for (const o of state.owners) {
      if (o.id !== 'owner_cba_ruiz') o.cash = 0;
    }
    // Week 2 tick (show week: b1 plays committed show -> only +10 recovery, still strictly below idle)
    state = resolveWeek(state, { workBaseShift: false });
    const bAfterShowWeek = state.artists.find((a) => a.id === 'art_cba_la_banda_del_tunga')!;
    const iAfterShowWeek = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    expect(bAfterShowWeek.energy!).toBeLessThan(iAfterShowWeek.energy!);
    expect(bAfterShowWeek.energy).toBe(85 - ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost + 10);
    expect(iAfterShowWeek.energy).toBe(100);
  });

  it('P1.2: blocks booking a free-agent artist reserved by a non-allied NPC in the same week', () => {
    const state = createInitialGameState(456, 'cordoba');
    state.escalafon = 7;
    state.whiteCash = 10_000_000;
    const ruiz = state.owners.find((o) => o.id === 'owner_cba_ruiz')!;
    const freeArtist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    const patio = state.venues.find((v) => v.id === 'cba_patio_alberdi')!;
    expect(freeArtist.rosterOwnerId).toBeNull();

    // Non-allied NPC reserves the free-agent artist for the current week
    ruiz.rivalHostility = 10;
    ruiz.scheduledShow = {
      week: state.week,
      genre: freeArtist.primaryGenre,
      strength: 6,
      venueName: 'Sala del Centro',
      venueId: 'cba_sala_centro',
      artistId: freeArtist.id,
    };

    const check = canBookShow(state, patio, freeArtist, { day: 'viernes' });
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('fecha exclusiva');

    const afterBlocked = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: patio.id, artistId: freeArtist.id, day: 'viernes' },
    });
    expect(afterBlocked.lastWeekShowReports.length).toBe(0);
    expect(afterBlocked.weeklyDigest.some((h) => h.text.includes('fecha exclusiva'))).toBe(true);

    // Explicit alliance lifts the NPC conflict block
    ruiz.relationshipMemory = {
      favors: 2,
      betrayals: 0,
      truceActive: false,
      allianceActive: true,
    };
    const checkAllied = canBookShow(state, patio, freeArtist, { day: 'viernes' });
    expect(checkAllied.ok).toBe(true);
  });
});
