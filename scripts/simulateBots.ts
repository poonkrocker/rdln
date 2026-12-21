import {
  CONCESSION_CONFIG,
  STUDY_CATALOG,
  computeNetWorth,
  createInitialGameState,
  resolveEventChoice,
  resolveWeek,
  triggerArrest,
} from '../src/engine';
import type { GameState, WeeklyDecisions } from '../src/types';

type BotProfile =
  | 'conservador'
  | 'agresivo_calle'
  | 'magnate_deuda'
  | 'caida_y_recuperacion';

interface SimSummary {
  netWorth: number;
  escalafon: number;
  timesArrested: number;
  ambushWarnings: number;
  died: boolean;
  softLocked: boolean;
}

function pickBotDecisions(profile: BotProfile, state: GameState): WeeklyDecisions {
  const decisions: WeeklyDecisions = {
    workBaseShift: true,
    ambushResponse: state.ambushWarningActive
      ? state.whiteCash >= 220_000
        ? 'reinforce_security'
        : 'ignore'
      : undefined,
  };

  if (state.prisonWeeksRemaining > 0) {
    if (state.whiteCash >= 600_000) {
      decisions.payBail = true;
    }
    return decisions;
  }

  if (profile === 'conservador') {
    decisions.extraGigId = 'gig_legal_volanteo';
    if (!state.activeStudyId) {
      const nextStudy = STUDY_CATALOG.find(
        (c) => !state.studiesCompleted.includes(c.id) && state.whiteCash >= c.cost + 200_000,
      );
      if (nextStudy) decisions.enrollStudyId = nextStudy.id;
    }
    if (state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 350_000 && state.barConcessions < 2) {
      decisions.buyBarConcession = true;
    }
  }

  if (profile === 'agresivo_calle') {
    if (state.streetTier >= 3 && state.escalafon >= 4) {
      decisions.extraGigId = 'gig_sub_t4_distribucion';
    } else if (state.streetTier >= 2 && state.escalafon >= 3) {
      decisions.extraGigId = 'gig_sub_t3_remis_nocturno';
    } else if (state.streetTier >= 1 && state.escalafon >= 2) {
      decisions.extraGigId = 'gig_sub_t2_guardarropa';
    } else {
      decisions.extraGigId = 'gig_sub_t1_bano';
    }
    if (state.blackCash >= 400_000) {
      decisions.launderAmount = Math.round(state.blackCash * 0.5);
    }
    if (!state.hasLawyer && state.whiteCash >= 600_000) {
      decisions.toggleLawyer = true;
    }
  }

  if (profile === 'magnate_deuda') {
    decisions.extraGigId = 'gig_legal_carga_sonido';
    if (state.barConcessions === 0 && state.debt === 0 && state.whiteCash < CONCESSION_CONFIG.acquisitionCost) {
      decisions.takeLoanAmount = CONCESSION_CONFIG.acquisitionCost - state.whiteCash + 150_000;
    }
    if (state.barConcessions < 2 && state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 100_000) {
      decisions.buyBarConcession = true;
    }
    if (state.debt > 0 && state.whiteCash >= 350_000) {
      decisions.payDebtAmount = Math.min(state.debt, 200_000);
    }
    // Book a sensible local show once cash buffer exists
    if (state.whiteCash >= 1_200_000) {
      const venue = state.venues.find((v) => v.cityId === state.activeCityId && v.tier === 'small');
      const artist = state.artists.find((a) => a.homeCityId === state.activeCityId && a.cachet <= 350_000);
      if (venue && artist) {
        decisions.showBooking = { venueId: venue.id, artistId: artist.id, ticketPriceFactor: 1.05 };
      }
    }
    // Buy a cheap lot when flush
    if (state.ownedVenueIds.length === 0 && state.whiteCash >= 1_300_000) {
      const lot = state.availableLots.find((l) => l.cityId === state.activeCityId && l.salePrice <= 1_000_000);
      if (lot) decisions.purchaseLotId = lot.id;
    }
  }

  if (profile === 'caida_y_recuperacion') {
    if (state.week < 20) {
      decisions.extraGigId = 'gig_border_reventa_vip';
      if (state.whiteCash >= CONCESSION_CONFIG.acquisitionCost + 150_000 && state.barConcessions < 1) {
        decisions.buyBarConcession = true;
      }
    } else {
      // Recovery mode: clean shifts + legal hustle + studies
      decisions.extraGigId = 'gig_legal_carga_sonido';
      if (state.debt > 0 && state.whiteCash >= 300_000) {
        decisions.payDebtAmount = Math.min(state.debt, 150_000);
      }
    }
  }

  return decisions;
}

function runSimulation(profile: BotProfile, seed: number, totalWeeks = 52): SimSummary {
  let state = createInitialGameState(seed, 'cordoba');
  let ambushWarnings = 0;
  let softLocked = false;

  for (let w = 1; w <= totalWeeks; w++) {
    if (state.isDead) break;

    if (state.pendingEvent) {
      const safeOption = state.pendingEvent.opciones[0];
      if (safeOption) {
        state = resolveEventChoice(state, safeOption.id);
      }
    }

    // Force a realistic crisis & arrest on week 20 for recovery test
    if (profile === 'caida_y_recuperacion' && w === 20) {
      state.whiteCash = 0;
      state.blackCash = 250_000;
      state.barConcessions = 1;
      triggerArrest(
        state,
        2,
        (entry) => {
          state.transactionLog.unshift({ ...entry, id: `tx_sim_${w}`, week: w });
        },
        [],
        'Caída simulada de mitad de temporada',
      );
    }

    const decisions = pickBotDecisions(profile, state);
    state = resolveWeek(state, decisions);

    if (state.ambushWarningActive) ambushWarnings += 1;
    if (state.whiteCash < -5_000_000 && state.blackCash < 50_000) {
      softLocked = true;
    }
  }

  return {
    netWorth: computeNetWorth(state),
    escalafon: state.escalafon,
    timesArrested: state.timesArrested,
    ambushWarnings,
    died: state.isDead,
    softLocked,
  };
}

const profiles: BotProfile[] = [
  'conservador',
  'agresivo_calle',
  'magnate_deuda',
  'caida_y_recuperacion',
];

console.log('=== El Rey de la Noche — Simulación de Economía (50 semillas x 52 semanas) ===');
for (const profile of profiles) {
  const runs = Array.from({ length: 50 }, (_, i) => runSimulation(profile, 1000 + i, 52));
  const avgNetWorth = Math.round(runs.reduce((a, r) => a + r.netWorth, 0) / runs.length);
  const avgEscalafon = (runs.reduce((a, r) => a + r.escalafon, 0) / runs.length).toFixed(2);
  const avgArrests = (runs.reduce((a, r) => a + r.timesArrested, 0) / runs.length).toFixed(2);
  const deaths = runs.filter((r) => r.died).length;
  const softLocks = runs.filter((r) => r.softLocked).length;

  console.log(
    `[${profile.padEnd(20)}] patrimonio prom: $${avgNetWorth.toLocaleString('es-AR').padStart(11)} | escalafón: ${avgEscalafon} | arrestos: ${avgArrests} | muertes: ${deaths} | softLocks: ${softLocks}/50`,
  );
}
