import type {
  CityExclusiveEvent,
  GameState,
  NarrativeChain,
  WeeklyHeadline,
} from '../types';
import { syncArtistCachetWithDraw } from './artistEcosystem';
import { isArtistUnlocked } from './artistUnlocks';
import { recordOwnerMemory } from './npcCompetition';

const MAX_ACTIVE_CHAINS = 2;

function ensureChains(state: GameState): NarrativeChain[] {
  if (!Array.isArray(state.narrativeChains)) {
    state.narrativeChains = [];
  }
  return state.narrativeChains;
}

export function buildNarrativeChapterEvent(
  chain: NarrativeChain,
  state: GameState,
): CityExclusiveEvent | null {
  const artist = chain.entities.artistId
    ? state.artists.find((a) => a.id === chain.entities.artistId)
    : undefined;
  const owner = chain.entities.ownerId
    ? state.owners.find((o) => o.id === chain.entities.ownerId)
    : undefined;
  const venue = chain.entities.venueId
    ? state.venues.find((v) => v.id === chain.entities.venueId)
    : undefined;

  if (chain.templateId === 'artist_rising') {
    const name = artist?.name ?? 'un artista en alza';
    const rivalName = owner?.name ?? 'un productor rival';
    if (chain.stage === 1) {
      return {
        id: `evt_${chain.id}_s1`,
        chainId: chain.id,
        chainStage: 1,
        etapa_minima: 1,
        titulo: `${name} empieza a sonar fuerte`,
        situacion: `${rivalName} ya preguntó por ${name}. Podés apostar fuerte ahora o dejar que corra el rumor.`,
        opciones: [
          {
            id: 'hold_firm',
            texto: 'Bancar al artista y subir su prensa',
            efecto: { plata: -60_000, hype: 6, reputacion: 3 },
          },
          {
            id: 'share_dates',
            texto: 'Proponer fechas compartidas con la plaza',
            efecto: { reputacion: 4, calle: 2 },
          },
        ],
      };
    }
    return {
      id: `evt_${chain.id}_s2`,
      chainId: chain.id,
      chainStage: 2,
      etapa_minima: 1,
      titulo: `Definición con ${name}`,
      situacion: `Llegó la hora de cerrar el futuro de ${name} frente a la presión de ${rivalName}.`,
      opciones: [
        {
          id: 'cement_alliance',
          texto: 'Renovar apuesta y blindar la relación',
          efecto: { plata: -90_000, reputacion: 6, hype: 6 },
        },
        {
          id: 'let_grow',
          texto: 'Cobrar comisión y dejarlo volar',
          efecto: { plata: 160_000, calle: 3 },
        },
      ],
    };
  }

  if (chain.templateId === 'friday_war') {
    const rivalName = owner?.name ?? 'un competidor local';
    if (chain.stage === 1) {
      return {
        id: `evt_${chain.id}_s1`,
        chainId: chain.id,
        chainStage: 1,
        etapa_minima: 1,
        titulo: `La guerra de los viernes: ${rivalName}`,
        situacion: `${rivalName} anunció una programación agresiva en tu mismo horario. ¿Cómo respondés?`,
        opciones: [
          {
            id: 'fight_price',
            texto: 'Salir a competir fuerte en la calle',
            efecto: { hype: 5, calle: 4, playerHeat: 4 },
          },
          {
            id: 'open_talk',
            texto: 'Mandar un café y abrir diálogo',
            efecto: { plata: -45_000, reputacion: 3 },
          },
        ],
      };
    }
    return {
      id: `evt_${chain.id}_s2`,
      chainId: chain.id,
      chainStage: 2,
      etapa_minima: 1,
      titulo: `Desenlace con ${rivalName}`,
      situacion: `La pulseada de los viernes llegó a un punto de quiebre. ¿Cerrás pacto o sostenés la rivalidad?`,
      opciones: [
        {
          id: 'seal_pact',
          texto: 'Acordar reparto de fechas y calma',
          efecto: { reputacion: 5, playerHeat: -4 },
        },
        {
          id: 'keep_war',
          texto: 'Marcar territorio y disputar el público',
          efecto: { hype: 7, calle: 4, playerHeat: 6 },
        },
      ],
    };
  }

  // troubled_venue
  const venueName = venue?.name ?? 'un local histórico';
  if (chain.stage === 1) {
    return {
      id: `evt_${chain.id}_s1`,
      chainId: chain.id,
      chainStage: 1,
      etapa_minima: 1,
      titulo: `El local problemático: ${venueName}`,
      situacion: `${venueName} tiene mística pero arrastra quejas vecinales y desgaste. ¿Te metés a ordenarlo?`,
      opciones: [
        {
          id: 'invest_sound',
          texto: 'Invertir en acústica y limpieza',
          efecto: { plata: -110_000, reputacion: 5, playerHeat: -4 },
        },
        {
          id: 'step_back',
          texto: 'Evitar quilombos por ahora',
          efecto: { energia: 10 },
        },
      ],
    };
  }
  return {
    id: `evt_${chain.id}_s2`,
    chainId: chain.id,
    chainStage: 2,
    etapa_minima: 1,
    titulo: `Inspección final en ${venueName}`,
    situacion: `Los vecinos y la muni evalúan cómo evolucionó ${venueName} estas semanas.`,
    opciones: [
      {
        id: 'formalize',
        texto: 'Presentar plan formal y cerrar el conflicto',
        efecto: { reputacion: 7, playerHeat: -6 },
      },
      {
        id: 'push_through',
        texto: 'Priorizar caja rápida antes que papeles',
        efecto: { plata: 140_000, playerHeat: 6 },
      },
    ],
  };
}

/**
 * Starts new persistent narrative chains occasionally and schedules pending chapter events.
 */
export function tickNarrativeChains(
  state: GameState,
  headlines: WeeklyHeadline[],
  rng: () => number,
): void {
  if (state.pendingEvent || state.isDead || state.prisonWeeksRemaining > 0) return;

  const chains = ensureChains(state);
  const active = chains.filter((c) => c.status === 'active');

  // 1. Trigger due chapter from an active chain belonging to the active city (or global)
  const due = active.find((c) => {
    if (state.week < c.nextChapterWeek) return false;
    if (c.entities.venueId) {
      const v = state.venues.find((x) => x.id === c.entities.venueId);
      if (v && v.cityId !== state.activeCityId) return false;
    } else if (c.entities.ownerId) {
      const o = state.owners.find((x) => x.id === c.entities.ownerId);
      if (o && o.cityId !== state.activeCityId) return false;
    }
    return true;
  });
  if (due) {
    const evt = buildNarrativeChapterEvent(due, state);
    if (evt) {
      state.pendingEvent = evt;
      due.lastUpdatedWeek = state.week;
      return;
    }
  }

  // 2. Possibly start a new chain if below active cap (templates can recur after 26 weeks)
  if (active.length >= MAX_ACTIVE_CHAINS || state.week < 3 || rng() >= 0.16) return;

  const RECURRENCE_COOLDOWN = 26;
  const blockedTemplates = new Set(
    chains
      .filter((c) => c.status === 'active' || state.week - c.lastUpdatedWeek < RECURRENCE_COOLDOWN)
      .map((c) => c.templateId),
  );
  const recentArtistIds = new Set(
    chains.filter((c) => c.templateId === 'artist_rising').slice(-2).map((c) => c.entities.artistId),
  );
  const recentOwnerIds = new Set(
    chains.filter((c) => c.templateId === 'friday_war').slice(-2).map((c) => c.entities.ownerId),
  );
  const recentVenueIds = new Set(
    chains.filter((c) => c.templateId === 'troubled_venue').slice(-2).map((c) => c.entities.venueId),
  );
  const candidates: NarrativeChain[] = [];

  if (!blockedTemplates.has('artist_rising')) {
    const localArtists = state.artists.filter(
      (a) => isArtistUnlocked(a) && a.stage !== 'retirado' && a.homeCityId === state.activeCityId,
    );
    const artist = localArtists.find((a) => !recentArtistIds.has(a.id)) ?? localArtists[0];
    const rival = state.owners.find((o) => o.cityId === state.activeCityId);
    if (artist && rival) {
      candidates.push({
        id: `chain_artist_${state.week}`,
        templateId: 'artist_rising',
        title: `${artist.name} en la mira`,
        stage: 1,
        status: 'active',
        startedWeek: state.week,
        lastUpdatedWeek: state.week,
        nextChapterWeek: state.week,
        entities: { artistId: artist.id, ownerId: rival.id },
        vars: {},
      });
    }
  }

  if (!blockedTemplates.has('friday_war')) {
    const eligibleRivals = state.owners.filter(
      (o) => o.cityId === state.activeCityId && !o.relationshipMemory?.allianceActive,
    );
    const rival = eligibleRivals.find((o) => !recentOwnerIds.has(o.id)) ?? eligibleRivals[0];
    if (rival) {
      candidates.push({
        id: `chain_friday_${state.week}`,
        templateId: 'friday_war',
        title: `Guerra de viernes con ${rival.name}`,
        stage: 1,
        status: 'active',
        startedWeek: state.week,
        lastUpdatedWeek: state.week,
        nextChapterWeek: state.week,
        entities: { ownerId: rival.id },
        vars: {},
      });
    }
  }

  if (!blockedTemplates.has('troubled_venue')) {
    const localVenues = state.venues.filter(
      (v) => v.cityId === state.activeCityId && v.status !== 'closed',
    );
    const venue = localVenues.find((v) => !recentVenueIds.has(v.id)) ?? localVenues[0];
    if (venue) {
      candidates.push({
        id: `chain_venue_${state.week}`,
        templateId: 'troubled_venue',
        title: `El dilema de ${venue.name}`,
        stage: 1,
        status: 'active',
        startedWeek: state.week,
        lastUpdatedWeek: state.week,
        nextChapterWeek: state.week,
        entities: { venueId: venue.id },
        vars: {},
      });
    }
  }

  if (candidates.length === 0) return;
  const chosen = candidates[Math.floor(rng() * candidates.length)]!;
  chains.push(chosen);
  const evt = buildNarrativeChapterEvent(chosen, state);
  if (evt) {
    state.pendingEvent = evt;
    headlines.push({
      id: `hl_chain_start_${chosen.id}`,
      week: state.week,
      cityId: state.activeCityId,
      severity: 'info',
      text: `Nueva historia abierta: ${chosen.title}.`,
    });
  }
}

/**
 * Advances chain state and applies lasting world consequences after the player picks an option.
 */
export function advanceNarrativeChainAfterChoice(
  state: GameState,
  chainId: string,
  optionId: string,
): void {
  const chains = ensureChains(state);
  const chain = chains.find((c) => c.id === chainId);
  if (!chain || chain.status !== 'active') return;

  chain.vars[`stage_${chain.stage}_choice`] = optionId;
  chain.lastUpdatedWeek = state.week;

  const artist = chain.entities.artistId
    ? state.artists.find((a) => a.id === chain.entities.artistId)
    : undefined;
  const owner = chain.entities.ownerId
    ? state.owners.find((o) => o.id === chain.entities.ownerId)
    : undefined;
  const venue = chain.entities.venueId
    ? state.venues.find((v) => v.id === chain.entities.venueId)
    : undefined;

  if (chain.templateId === 'artist_rising' && artist) {
    if (optionId === 'hold_firm' || optionId === 'cement_alliance') {
      artist.fanLoyalty = Math.min(100, (artist.fanLoyalty ?? 50) + 8);
      artist.drawPower = Math.min(98, artist.drawPower + 3);
      syncArtistCachetWithDraw(artist);
    } else if (optionId === 'share_dates' && owner) {
      owner.playerTrust = Math.min(100, owner.playerTrust + 8);
      recordOwnerMemory(owner, 'favor', state.week);
    } else if (optionId === 'let_grow') {
      artist.drawPower = Math.min(98, artist.drawPower + 2);
      artist.cachet = Math.round(artist.cachet * 1.1);
      syncArtistCachetWithDraw(artist);
    }
  } else if (chain.templateId === 'friday_war' && owner) {
    if (optionId === 'fight_price' || optionId === 'keep_war') {
      owner.rivalHostility = Math.min(100, owner.rivalHostility + 10);
      recordOwnerMemory(owner, 'betrayal', state.week);
    } else if (optionId === 'open_talk' || optionId === 'seal_pact') {
      owner.playerTrust = Math.min(100, owner.playerTrust + 10);
      owner.rivalHostility = Math.max(0, owner.rivalHostility - 12);
      recordOwnerMemory(owner, optionId === 'seal_pact' ? 'truce' : 'favor', state.week);
    }
  } else if (chain.templateId === 'troubled_venue') {
    if (optionId === 'step_back') {
      if (venue) {
        venue.condition = Math.max(20, venue.condition - 4);
      }
      chain.status = 'failed';
      state.careerHistory.push(
        `Semana ${state.week}: Dejaste pasar el conflicto en ${venue?.name ?? chain.title}.`,
      );
      return;
    }
    if (venue) {
      if (optionId === 'invest_sound' || optionId === 'formalize') {
        venue.condition = Math.min(100, venue.condition + 10);
        venue.heat = Math.max(0, venue.heat - 10);
      } else if (optionId === 'push_through') {
        venue.heat = Math.min(100, venue.heat + 8);
      }
    }
  }

  if (chain.stage >= 2) {
    chain.status = 'completed';
    state.careerHistory.push(`Semana ${state.week}: Cerraste la historia "${chain.title}".`);
  } else {
    chain.stage += 1;
    chain.nextChapterWeek = state.week + 3;
  }
}
