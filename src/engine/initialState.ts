import type { CityId, CityPulseState, GameState, MusicGenre } from '../types';
import { hydrateArtistEcosystem } from './artistEcosystem';
import { getCities, getInitialArtists, getInitialWorldVenues } from './dataLoader';
import { getSeasonForWeek } from './economyConfig';
import { hydrateNpcOwner } from './npcCompetition';

export const CURRENT_SCHEMA_VERSION = 6;

export function buildInitialCityPulse(): Record<string, CityPulseState> {
  const pulse: Record<string, CityPulseState> = {};
  for (const city of getCities()) {
    const entries = Object.entries(city.gustos_musicales) as Array<[MusicGenre, number]>;
    entries.sort((a, b) => b[1] - a[1]);
    const activeTrend: MusicGenre = entries[0]?.[0] ?? 'cuarteto';
    pulse[city.id] = {
      demandIndex: 1.0,
      activeTrend,
      summary: `Temporada estable con foco en ${activeTrend}.`,
    };
  }
  return pulse;
}

export function createInitialGameState(
  rngSeed = 20260401,
  activeCityId: CityId = 'cordoba',
): GameState {
  const world = getInitialWorldVenues();
  const artists = getInitialArtists().map((a) => hydrateArtistEcosystem(a));
  const owners = world.owners.map((o) => hydrateNpcOwner(o, world.venues));

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    rngSeed: rngSeed >>> 0,
    week: 1,
    year: 1,
    season: getSeasonForWeek(1),
    activeCityId,

    whiteCash: 300_000,
    blackCash: 0,
    debt: 0,
    barConcessions: 0,

    escalafon: 1,
    energy: 100,
    maxEnergy: 100,
    reputacion: 25,
    calle: 15,
    hype: 12,
    streetTier: 0,
    studiesCompleted: [],
    activeStudyId: null,
    activeStudyWeeksLeft: 0,
    careerHistory: ['Semana 1: Arrancás desde abajo en la noche argentina.'],
    specialization: {
      magnate: 10,
      idolo: 10,
      titiritero: 10,
    },

    playerHeat: 0,
    rightHandLoyalty: 65,
    frontmanLoyalty: 55,
    prisonWeeksRemaining: 0,
    timesArrested: 0,
    hasLawyer: false,
    hasAccountant: false,
    securityLevel: 0,

    ownedVenueIds: [],
    primaryVenueId: null,
    signedArtistIds: [],
    unlockedSponsorIds: [],
    badLuckStreakMainVenue: 0,
    ambushWarningActive: false,
    ambushSourceOwnerId: null,
    isDead: false,
    deathReason: null,

    owners,
    venues: world.venues,
    availableLots: world.availableLots,
    artists,
    cityPulse: buildInitialCityPulse(),

    pendingEvent: null,
    narrativeChains: [],
    weeklyDigest: [
      {
        id: 'hl_init_1',
        week: 1,
        cityId: activeCityId,
        severity: 'info',
        text: 'Arranca la temporada. Administrá bien la energía, meté laburo y sumá contactos reales.',
      },
      {
        id: 'hl_init_2',
        week: 1,
        cityId: 'cordoba',
        severity: 'oportunidad',
        text: 'En Córdoba el cuarteto lidera la convocatoria y Bar La Esquina está listo para arrancar chico.',
      },
      {
        id: 'hl_init_3',
        week: 1,
        cityId: activeCityId,
        severity: 'info',
        text: 'La plata chica en efectivo cubre gastos diarios sin comisión; cuidá el Cobanímetro.',
      },
    ],
    lastShowReport: null,
    lastWeekShowReports: [],
    transactionLog: [
      {
        id: 'tx_init_1',
        week: 1,
        origin: 'ahorros_iniciales',
        destination: 'caja_blanca',
        category: 'sueldo',
        amount: 300_000,
        currency: 'white',
        cause: 'Capital inicial para arrancar en la noche',
      },
    ],
  };
}
