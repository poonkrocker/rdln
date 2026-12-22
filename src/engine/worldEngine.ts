import type { GameState, MusicGenre, WeeklyHeadline } from '../types';
import { hydrateArtistEcosystem, syncArtistCachetWithDraw } from './artistEcosystem';
import { isArtistUnlocked, processArtistUnlocks } from './artistUnlocks';
import { getCities } from './dataLoader';
import { ARTIST_STAGE_MODIFIERS } from './economyConfig';
import { runNpcCompetitionTick } from './npcCompetition';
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

  // 1. Autonomous NPC owner economy across ALL cities (emit headlines mainly for active city)
  for (const owner of state.owners) {
    const isActiveCity = owner.cityId === state.activeCityId;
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
      if (isActiveCity) {
        headlines.push({
          id: `hl_npc_fine_${owner.id}_${state.week}`,
          week: state.week,
          cityId: owner.cityId,
          severity: 'oportunidad',
          text: `${owner.name} tuvo que pagar una multa municipal pesada. Podría vender barato alguno de sus locales.`,
        });
      }
    } else if (owner.rivalHostility >= 60 && rng() < 0.22) {
      // Competitive friction raises tension without silently draining player stats
      owner.heat = Math.min(100, owner.heat + 3);
      if (isActiveCity) {
        headlines.push({
          id: `hl_npc_pressure_${owner.id}_${state.week}`,
          week: state.week,
          cityId: owner.cityId,
          severity: 'alerta',
          text: `${owner.name} está apretando fechas en la plaza para frenar tu avance.`,
        });
      }
    } else {
      owner.heat = Math.max(0, owner.heat - 2);
      owner.legalTrouble = Math.max(0, owner.legalTrouble - 1);
    }

    // Small trust/hostility decay when calm
    if (owner.rivalHostility > 15 && rng() < 0.3) {
      owner.rivalHostility = Math.max(0, owner.rivalHostility - 1);
    }
  }

  // Phase 3: Autonomous NPC goals, competing shows & rival artist signings
  runNpcCompetitionTick(state, headlines, rng);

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

  // 2b. Contract expiration (covers player, NPC, and retired artists) & weekly artist energy recovery
  for (const artist of state.artists) {
    if (artist.stage === 'retirado') {
      if (artist.rosterOwnerId !== null || state.signedArtistIds.includes(artist.id)) {
        artist.rosterOwnerId = null;
        artist.contractWeeksLeft = undefined;
        state.signedArtistIds = state.signedArtistIds.filter((id) => id !== artist.id);
      }
      continue;
    }

    if (
      isArtistUnlocked(artist) &&
      artist.rosterOwnerId !== null &&
      typeof artist.contractWeeksLeft === 'number'
    ) {
      artist.contractWeeksLeft -= 1;
      if (artist.contractWeeksLeft <= 0) {
        const wasPlayer = artist.rosterOwnerId === 'player';
        artist.rosterOwnerId = null;
        artist.contractWeeksLeft = undefined;
        if (wasPlayer) {
          state.signedArtistIds = state.signedArtistIds.filter((id) => id !== artist.id);
          headlines.push({
            id: `hl_contract_end_${artist.id}_${state.week}`,
            week: state.week,
            cityId: artist.homeCityId,
            severity: 'alerta',
            text: `Venció el contrato exclusivo de ${artist.name}: volvió a ser agente libre.`,
          });
        }
      }
    }

    if (isArtistUnlocked(artist)) {
      const showsThisWeek = (artist.recentShows ?? []).filter((s) => s.week === state.week).length;
      const hasCommittedFutureShow =
        (artist.recentShows ?? []).some((s) => s.week > state.week) ||
        state.owners.some(
          (o) =>
            !o.relationshipMemory?.allianceActive &&
            o.scheduledShow?.artistId === artist.id &&
            o.scheduledShow.week > state.week,
        );
      const recovery =
        showsThisWeek > 0
          ? showsThisWeek === 1
            ? 10
            : 4
          : hasCommittedFutureShow
            ? 0
            : 26;
      artist.energy = Math.min(100, Math.max(0, (artist.energy ?? 100) + recovery));
    }
  }

  // 3. Artist lifecycle progression & Phase 2 ecosystem events
  const activeUnlockedArtists = state.artists.filter(
    (a) => isArtistUnlocked(a) && a.stage !== 'retirado',
  );
  for (const artist of activeUnlockedArtists) {
    artist.weeksInStage += 1;

    const growth = artist.growthPotential ?? 50;
    const loyalty = artist.fanLoyalty ?? 50;
    const limit = ARTIST_STAGE_MODIFIERS[artist.stage].durationWeeks;
    const transitionChance =
      artist.stage === 'emergente'
        ? 0.28 + (growth / 100) * 0.22
        : artist.stage === 'meseta'
          ? Math.max(0.18, 0.42 - (loyalty / 100) * 0.2)
          : 0.35;

    if (artist.weeksInStage >= limit && rng() < transitionChance) {
      artist.weeksInStage = 0;
      if (artist.stage === 'emergente') {
        artist.stage = 'pico';
        const drawJump = growth >= 70 ? 15 : 11;
        artist.drawPower = Math.min(98, artist.drawPower + drawJump);
        artist.cachet = Math.round(artist.cachet * 1.24);
        syncArtistCachetWithDraw(artist);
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
        artist.desgasteCycles = (artist.desgasteCycles ?? 0) + 1;
        const drop = loyalty >= 65 ? 5 : 8;
        artist.drawPower = Math.max(25, artist.drawPower - drop);
      } else if (artist.stage === 'desgaste') {
        const cycles = artist.desgasteCycles ?? 1;
        if ((cycles >= 2 && loyalty < 62) || cycles >= 3) {
          artist.stage = 'retirado';
          artist.rosterOwnerId = null;
          artist.contractWeeksLeft = undefined;
          state.signedArtistIds = state.signedArtistIds.filter((id) => id !== artist.id);
          headlines.push({
            id: `hl_artist_retire_${artist.id}_${state.week}`,
            week: state.week,
            cityId: artist.homeCityId,
            severity: 'info',
            text: `${artist.name} anunció su retiro definitivo de los escenarios.`,
          });
        } else {
          artist.stage = loyalty >= 60 ? 'meseta' : 'emergente';
          artist.drawPower = Math.min(96, Math.max(38, artist.drawPower + (loyalty >= 60 ? 8 : 6)));
          syncArtistCachetWithDraw(artist);
          headlines.push({
            id: `hl_artist_comeback_${artist.id}_${state.week}`,
            week: state.week,
            cityId: artist.homeCityId,
            severity: 'oportunidad',
            text: `${artist.name} se reinventó y volvió a llenar pistas en ${artist.homeCityId}.`,
          });
        }
      }
    }
  }

  // Generational scene renewal: spawn emerging band if a city drops below 4 active home artists after week 40
  if (state.week >= 40) {
    const prefixes = ['Los pibes de', 'La nueva de', 'Pulso', 'Ritmo', 'Banda del'];
    const suffixes = ['Norte', 'Sur', 'Alba', 'Fuego', 'Barrio', 'Noche'];
    for (const city of cities) {
      const localActive = state.artists.filter(
        (a) => a.homeCityId === city.id && isArtistUnlocked(a) && a.stage !== 'retirado',
      );
      if (localActive.length >= 4) continue;
      const genId = `art_gen_${city.id}_w${state.week}`;
      if (state.artists.some((a) => a.id === genId)) continue;
      const sortedGenres = ALL_GENRES.slice().sort(
        (a, b) => (city.gustos_musicales[b] ?? 0) - (city.gustos_musicales[a] ?? 0),
      );
      const genre = sortedGenres[Math.floor(rng() * 3)] ?? 'cuarteto';
      const name = `${prefixes[Math.floor(rng() * prefixes.length)]} ${suffixes[Math.floor(rng() * suffixes.length)]}`;
      const newBand = hydrateArtistEcosystem({
        id: genId,
        name,
        homeCityId: city.id,
        primaryGenre: genre,
        drawPower: 40 + Math.floor(rng() * 14),
        cachet: 175_000 + Math.floor(rng() * 65_000),
        stage: 'emergente',
        weeksInStage: 0,
        rosterOwnerId: null,
        isUnlocked: true,
        unlockedAtWeek: state.week,
      });
      state.artists.push(newBand);
      headlines.push({
        id: `hl_artist_gen_${genId}`,
        week: state.week,
        cityId: city.id,
        severity: 'oportunidad',
        text: `¡Nueva camada en ${city.nombre}! Debutó ${newBand.name} (${genre}) en el circuito under.`,
      });
    }
  }

  // Autonomous musical event (max 1 per week: viral hit or scandal)
  if (activeUnlockedArtists.length > 0 && rng() < 0.14) {
    const pick = activeUnlockedArtists[Math.floor(rng() * activeUnlockedArtists.length)];
    if (pick) {
      if (pick.stage === 'emergente' || pick.stage === 'meseta') {
        pick.drawPower = Math.min(98, pick.drawPower + 4);
        pick.cachet = Math.round(pick.cachet * 1.08);
        syncArtistCachetWithDraw(pick);
        pick.fanLoyalty = Math.min(100, (pick.fanLoyalty ?? 50) + 4);
        headlines.push({
          id: `hl_artist_viral_${pick.id}_${state.week}`,
          week: state.week,
          cityId: pick.homeCityId,
          severity: 'oportunidad',
          text: `¡Hit viral! ${pick.name} la pegó en redes y subió su convocatoria.`,
        });
      } else if (pick.stage === 'pico') {
        pick.drawPower = Math.max(30, pick.drawPower - 4);
        headlines.push({
          id: `hl_artist_scandal_${pick.id}_${state.week}`,
          week: state.week,
          cityId: pick.homeCityId,
          severity: 'alerta',
          text: `Escándalo mediático de ${pick.name}: cayó un poco su convocatoria esta semana.`,
        });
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
