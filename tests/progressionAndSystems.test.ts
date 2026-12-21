import { describe, expect, it } from 'vitest';
import {
  STUDY_CATALOG,
  canBookShow,
  canEnrollStudy,
  computeLaunderNet,
  createInitialGameState,
  getCityById,
  getMaxWeeklyShows,
  resolveShow,
  resolveWeek,
} from '../src/engine';

describe('Progression, persistent energy, careers, roster & informal cash', () => {
  it('persists energy across weeks instead of resetting blindly to 100', () => {
    const start = createInitialGameState(123, 'cordoba');
    expect(start.energy).toBe(100);

    // Work base shift (30) + heavy extra gig (20) -> 50 left + 50 recovery = 100
    // Add show (30) -> 20 left + 50 recovery = 70 (NOT 100!)
    const afterBusyWeek = resolveWeek(start, {
      workBaseShift: true,
      extraGigId: 'gig_legal_carga_sonido',
      showBooking: { venueId: 'cba_bar_esquina_alberdi', artistId: 'art_cba_los_de_la_cuadra' },
    });
    expect(afterBusyWeek.energy).toBeLessThan(100);
    expect(afterBusyWeek.energy).toBe(70);

    // Resting recovers to full 100 and drops Cobanímetro
    afterBusyWeek.playerHeat = 20;
    const afterRest = resolveWeek(afterBusyWeek, {
      workBaseShift: false,
      restThisWeek: true,
    });
    expect(afterRest.energy).toBe(100);
    expect(afterRest.playerHeat).toBeLessThan(20);
  });

  it('enforces 12-course catalog prerequisites including instrumento -> producción musical', () => {
    expect(STUDY_CATALOG.length).toBe(12);
    const prod = STUDY_CATALOG.find((c) => c.id === 'study_produccion_musical')!;
    const state = createInitialGameState(45, 'cordoba');
    state.whiteCash = 2_000_000;

    expect(canEnrollStudy(prod, state).ok).toBe(false);
    state.studiesCompleted.push('study_inst_teclado');
    expect(canEnrollStudy(prod, state).ok).toBe(true);
  });

  it('pays everyday living cost from blackCash first and waives laundering fee up to $400k', () => {
    const free = computeLaunderNet(350_000, false);
    expect(free.feePaid).toBe(0);
    expect(free.netClean).toBe(350_000);

    const large = computeLaunderNet(900_000, false);
    expect(large.freePart).toBe(400_000);
    expect(large.feePaid).toBe(Math.round(500_000 * 0.12));

    const state = createInitialGameState(77, 'cordoba');
    state.blackCash = 200_000;
    const initialWhite = state.whiteCash;
    const next = resolveWeek(state, { workBaseShift: false });
    expect(next.blackCash).toBe(90_000); // 110k living deducted from cash!
    expect(next.whiteCash).toBe(initialWhite);
  });

  it('supports multi-show scaling, artist signing discount, passive royalties & contact trust perks', () => {
    expect(getMaxWeeklyShows(1, [])).toBe(1);
    expect(getMaxWeeklyShows(1, ['study_carrera_admin_espectaculos'])).toBe(2);
    expect(getMaxWeeklyShows(4, [])).toBe(2);
    expect(getMaxWeeklyShows(7, [])).toBe(3);

    const state = createInitialGameState(99, 'cordoba');
    const city = getCityById('cordoba')!;
    const smallVenue = state.venues.find((v) => v.id === 'cba_club_sanvicente')!;
    const artist = state.artists.find((a) => a.id === 'art_cba_los_de_la_cuadra')!;
    const owner = state.owners.find((o) => o.id === smallVenue.ownerId)!;

    // Trust >= 65 opens small venue 1 escalafon earlier (Esc. 2 instead of 3)
    state.escalafon = 2;
    state.whiteCash = 2_000_000;
    expect(canBookShow(state, smallVenue, artist).ok).toBe(false);
    owner.playerTrust = 70;
    expect(canBookShow(state, smallVenue, artist).ok).toBe(true);

    // Trust >= 40 lowers rent & signing artist lowers cachet
    const baseline = resolveShow({
      rngSeed: 99,
      week: 1,
      season: 'verano',
      city,
      venue: smallVenue,
      artist,
      playerHype: 20,
      playerReputation: 30,
      isOwnedByPlayer: false,
    });
    const discounted = resolveShow({
      rngSeed: 99,
      week: 1,
      season: 'verano',
      city,
      venue: smallVenue,
      artist,
      playerHype: 20,
      playerReputation: 30,
      isOwnedByPlayer: false,
      isSignedArtist: true,
      ownerTrust: 70,
    });
    expect(discounted.rentCost).toBeLessThan(baseline.rentCost);
    expect(discounted.artistCachet).toBeLessThan(baseline.artistCachet);

    // Signing free agent yields passive weekly royalties when not booked
    const signedState = resolveWeek(state, {
      workBaseShift: false,
      signArtistId: artist.id,
    });
    expect(signedState.signedArtistIds).toContain(artist.id);
    const whiteBefore = signedState.whiteCash;
    const afterRoyalty = resolveWeek(signedState, { workBaseShift: false });
    expect(afterRoyalty.whiteCash).toBeGreaterThan(whiteBefore - 110_000);
  });
});
