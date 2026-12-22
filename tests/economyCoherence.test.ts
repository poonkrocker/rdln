import { describe, expect, it } from 'vitest';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  ECONOMY_CONFIG,
  createInitialGameState,
  resolveWeek,
} from '../src/engine';

describe('P1 — Economy coherence (owned-venue upkeep/wear, tour variance & collab cooldown)', () => {
  it('charges progressive weekly upkeep for owned venues with accountant tax shield', () => {
    const base = createInitialGameState(10, 'cordoba');
    base.whiteCash = 2_000_000;
    const v1 = base.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!; // micro: 45k
    const v2 = base.venues.find((v) => v.id === 'cba_club_sanvicente')!; // small: 125k
    v1.ownerId = 'player';
    v2.ownerId = 'player';
    base.ownedVenueIds = [v1.id, v2.id];

    const expectedRaw = Math.round(
      ECONOMY_CONFIG.ownedVenueWeeklyUpkeepByTier.micro * 1.0 +
        ECONOMY_CONFIG.ownedVenueWeeklyUpkeepByTier.small * 1.15,
    );
    const withoutAcc = resolveWeek(base, { workBaseShift: false });
    const upkeepTx = withoutAcc.transactionLog.find((t) => t.destination === 'estructura_locales');
    expect(upkeepTx?.amount).toBe(-expectedRaw);

    base.hasAccountant = true;
    const withAcc = resolveWeek(base, { workBaseShift: false });
    const accUpkeepTx = withAcc.transactionLog.find((t) => t.destination === 'estructura_locales');
    expect(accUpkeepTx?.amount).toBe(-Math.round(expectedRaw * 0.82));
  });

  it('applies condition wear per executed show and restores it via maintainVenueId', () => {
    let state = createInitialGameState(22, 'cordoba');
    state.whiteCash = 2_000_000;
    const venue = state.venues.find((v) => v.id === 'cba_bar_esquina_alberdi')!;
    venue.ownerId = 'player';
    venue.condition = 70;
    state.ownedVenueIds = [venue.id];

    state = resolveWeek(state, {
      workBaseShift: false,
      showBooking: { venueId: venue.id, artistId: 'art_cba_los_de_la_cuadra', day: 'viernes' },
    });
    const afterShowCond = state.venues.find((v) => v.id === venue.id)!.condition;
    expect(afterShowCond).toBeLessThan(70);

    state = resolveWeek(state, {
      workBaseShift: false,
      maintainVenueId: venue.id,
    });
    const afterMaintCond = state.venues.find((v) => v.id === venue.id)!.condition;
    expect(afterMaintCond).toBe(
      Math.min(100, afterShowCond + ECONOMY_CONFIG.venueMaintenanceConditionGain),
    );
  });

  it('produces variable regional tour outcomes based on demand/trend instead of guaranteed profit', () => {
    const cold = createInitialGameState(42, 'cordoba');
    cold.whiteCash = 2_000_000;
    const artist = cold.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    artist.rosterOwnerId = 'player';
    artist.contractWeeksLeft = 20;
    cold.signedArtistIds.push(artist.id);
    cold.cityPulse['santiago_del_estero'] = {
      demandIndex: 0.75,
      activeTrend: 'rock_indie',
      summary: 'Fría',
    };

    const hot = JSON.parse(JSON.stringify(cold)) as typeof cold;
    hot.cityPulse['santiago_del_estero'] = {
      demandIndex: 1.3,
      activeTrend: artist.primaryGenre,
      summary: 'Caliente',
    };

    const coldAfter = resolveWeek(cold, {
      workBaseShift: false,
      tourArtistId: artist.id,
      tourTargetCityId: 'santiago_del_estero',
    });
    const hotAfter = resolveWeek(hot, {
      workBaseShift: false,
      tourArtistId: artist.id,
      tourTargetCityId: 'santiago_del_estero',
    });

    const coldTx = coldAfter.transactionLog.find((t) => t.origin === 'gira_santiago_del_estero')!;
    const hotTx = hotAfter.transactionLog.find((t) => t.origin === 'gira_santiago_del_estero')!;
    expect(hotTx.amount).toBeGreaterThan(coldTx.amount);
    expect(coldTx.amount).not.toBe(hotTx.amount);
  });

  it('enforces collabCooldownWeeks before the same artists can release another collab', () => {
    let state = createInitialGameState(55, 'cordoba');
    state.whiteCash = 2_000_000;
    const idA = 'art_cba_los_de_la_cuadra';
    const idB = 'art_tuc_mili_cachengue';

    state = resolveWeek(state, { workBaseShift: false, collabArtistIds: [idA, idB] });
    const drawAfterFirst = state.artists.find((a) => a.id === idA)!.drawPower;
    expect(state.artists.find((a) => a.id === idA)!.lastCollabWeek).toBe(1);

    // Attempt repeat next week -> blocked by cooldown
    state = resolveWeek(state, { workBaseShift: false, collabArtistIds: [idA, idB] });
    expect(state.artists.find((a) => a.id === idA)!.drawPower).toBe(drawAfterFirst);

    // After cooldown expires -> allowed
    state.week = 1 + ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks;
    state = resolveWeek(state, { workBaseShift: false, collabArtistIds: [idA, idB] });
    expect(state.artists.find((a) => a.id === idA)!.drawPower).toBe(
      drawAfterFirst + ARTIST_ECOSYSTEM_CONFIG.collabDrawGain,
    );
  });
});
