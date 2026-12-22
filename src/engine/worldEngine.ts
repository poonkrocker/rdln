import type { GameState, MusicGenre, WeeklyHeadline } from '../types';
import { isArtistUnlocked, processArtistUnlocks } from './artistUnlocks';
import { getCities } from './dataLoader';
import { ARTIST_STAGE_MODIFIERS } from './economyConfig';
import { createSeededRng, deriveSeed } from './rng';

const ALL_GENRES: MusicGenre[] = [
  'cuarteto',
  'cumbia',
  'cachengue',
  'rkt',
  'guaracha',
  'folklore',
  'rock_indie',
];

/**
 * Autonomous weekly world simulation:
 * - Active city NPC owners execute 1-2 bounded actions based on cash, heat & legalTrouble.
 * - Inactive cities update synthetic cityPulse demandIndex and trending genre.
 * - Artists advance their seasonal lifecycle (emergente -> pico -> meseta -> desgaste -> retirado).
 * - Curates 3-6 concise headlines for weeklyDigest.
 */
export function runWorldEngineTick(
  state: GameState,
  existingHeadlines: WeeklyHeadline[],
): WeeklyHeadline[] {
  const headlines = [...existingHeadlines];
  const cities = getCities();
  const rng = createSeededRng(deriveSeed(state.rngSeed, state.week, 'world_engine'));

  // 1. Active city NPC owner autonomy (max 1-2 bounded actions per owner)
  const activeOwners = state.owners.filter((o) => o.cityId === state.activeCityId);
  for (const owner of activeOwners) {
    const ownedVenues = state.venues.filter(
      (v) => v.ownerId === owner.id && !state.ownedVenueIds.includes(v.id),
    );
    const weeklyBurn = ownedVenues.length * 140_000;
    const weeklyIncome = ownedVenues.reduce(
      (sum, v) => sum + (v.status === 'open' ? Math.round(v.capacity * 180) : 0),
      0,
    );
    owner.cash = Math.max(0, owner.cash + weeklyIncome - weeklyBurn);

    // Bounded Action 1: Maintenance or struggling status
    if (ownedVenues.length > 0 && owner.cash > 400_000) {
      const weakest = [...ownedVenues].sort((a, b) => a.condition - b.condition)[0];
      if (weakest && weakest.condition < 65) {
        weakest.condition = Math.min(95, weakest.condition + 6);
        owner.cash -= 220_000;
        if (weakest.condition >= 60 && weakest.status === 'struggling') {
          weakest.status = 'open';
        }
      }
    }

    // Bounded Action 2: Legal/heat drift or competitive pressure
    if (owner.legalTrouble >= 55 && rng() < 0.25) {
      owner.legalTrouble = Math.max(15, owner.legalTrouble - 8);
      owner.heat = Math.max(10, owner.heat - 6);
      const fine = 350_000;
      owner.cash = Math.max(0, owner.cash - fine);
      headlines.push({
        id: `hl_npc_fine_${owner.id}_${state.week}`,
        week: state.week,
        cityId: owner.cityId,
        severity: 'oportunidad',
        text: `${owner.name} tuvo que pagar una multa municipal pesada. Podría vender barato alguno de sus locales.`,
      });
    } else if (owner.rivalHostility >= 60 && rng() < 0.22) {
      // Competitive friction raises tension without silently draining player stats
      owner.heat = Math.min(100, owner.heat + 3);
      headlines.push({
        id: `hl_npc_pressure_${owner.id}_${state.week}`,
        week: state.week,
        cityId: owner.cityId,
        severity: 'alerta',
        text: `${owner.name} está apretando fechas en la plaza para frenar tu avance.`,
      });
    } else {
      owner.heat = Math.max(0, owner.heat - 2);
      owner.legalTrouble = Math.max(0, owner.legalTrouble - 1);
    }

    // Small trust/hostility decay when calm
    if (owner.rivalHostility > 15 && rng() < 0.3) {
      owner.rivalHostility = Math.max(0, owner.rivalHostility - 1);
    }
  }

  // 2. Synthetic persistent simulation for all cities (especially non-active ones)
  for (const city of cities) {
    const prev = state.cityPulse[city.id] ?? {
      demandIndex: 1,
      activeTrend: 'cuarteto' as MusicGenre,
      summary: 'Actividad estable.',
    };
    const delta = (rng() - 0.48) * 0.14;
    const nextDemand = Number(Math.max(0.75, Math.min(1.3, prev.demandIndex + delta)).toFixed(2));
    let activeTrend = prev.activeTrend;
    if (rng() < 0.18) {
      // Bias toward city's top genres
      const sortedGenres = ALL_GENRES.slice().sort(
        (a, b) => (city.gustos_musicales[b] ?? 0) - (city.gustos_musicales[a] ?? 0),
      );
      const topPool = sortedGenres.slice(0, 3);
      activeTrend = topPool[Math.floor(rng() * topPool.length)] ?? prev.activeTrend;
    }
    const summary =
      nextDemand >= 1.12
        ? `Plaza encendida: el ${activeTrend} viene llenando fuerte.`
        : nextDemand <= 0.88
          ? `Semana fría: cuesta levantar convocatoria salvo con buen precio.`
          : `Circuito parejo con empuje de ${activeTrend}.`;

    state.cityPulse[city.id] = { demandIndex: nextDemand, activeTrend, summary };

    if (city.id !== state.activeCityId && rng() < 0.35) {
      headlines.push({
        id: `hl_city_${city.id}_${state.week}`,
        week: state.week,
        cityId: city.id,
        severity: nextDemand >= 1.1 ? 'oportunidad' : 'info',
        text: `${city.nombre}: ${summary}`,
      });
    }
  }

  // 3. Artist lifecycle progression (GDD §3.6)
  for (const artist of state.artists) {
    if (!isArtistUnlocked(artist) || artist.stage === 'retirado') continue;
    artist.weeksInStage += 1;
    const limit = ARTIST_STAGE_MODIFIERS[artist.stage].durationWeeks;
    if (artist.weeksInStage >= limit && rng() < 0.35) {
      artist.weeksInStage = 0;
      if (artist.stage === 'emergente') {
        artist.stage = 'pico';
        artist.drawPower = Math.min(98, artist.drawPower + 12);
        artist.cachet = Math.round(artist.cachet * 1.25);
        headlines.push({
          id: `hl_artist_up_${artist.id}_${state.week}`,
          week: state.week,
          cityId: artist.homeCityId,
          severity: 'oportunidad',
          text: `${artist.name} explotó en el circuito y entró en su pico de convocatoria.`,
        });
      } else if (artist.stage === 'pico') {
        artist.stage = 'meseta';
      } else if (artist.stage === 'meseta') {
        artist.stage = 'desgaste';
        artist.drawPower = Math.max(25, artist.drawPower - 8);
      } else if (artist.stage === 'desgaste') {
        artist.stage = 'emergente';
        artist.drawPower = Math.max(38, artist.drawPower + 6);
      }
    }
  }

  // 4. Progressive artist unlocks (time-based new bands & escalafon/trust unlocks)
  processArtistUnlocks(state, headlines);

  // Fill with calm flavor headlines so digest always sits in 3-6 items
  const fillerPool = [
    'La muni recordó que los controles de decibeles se intensifican el fin de semana.',
    'Proveedores de hielo y bebidas ajustaron listas por temporada en todo el país.',
    'Productores del interior negocian giras compartidas para bajar fletes.',
    'Los RRPP de redes están cobrando fuerte en las previas del viernes.',
  ];

  // Prioritize critical & alert items first, then cap to 6
  const priority = { critico: 0, alerta: 1, oportunidad: 2, info: 3 };
  headlines.sort((a, b) => priority[a.severity] - priority[b.severity]);

  let fillerIdx = Math.floor(rng() * fillerPool.length);
  while (headlines.length < 3) {
    const text = fillerPool[fillerIdx % fillerPool.length] ?? 'Semana tranquila en la noche.';
    headlines.push({
      id: `hl_filler_${state.week}_${headlines.length}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: 'info',
      text,
    });
    fillerIdx += 1;
  }

  return headlines.slice(0, 6);
}
