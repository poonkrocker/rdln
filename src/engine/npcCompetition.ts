import type {
  GameState,
  MusicGenre,
  NpcOwner,
  OwnerGoal,
  OwnerMemory,
  Venue,
  WeeklyHeadline,
} from '../types';
import { isArtistUnlocked } from './artistUnlocks';

export const NPC_ALLIANCE_CONFIG = {
  minTrust: 60,
  cost: 180_000,
  energyCost: 10,
};

const DEFAULT_MEMORY: OwnerMemory = {
  favors: 0,
  betrayals: 0,
  truceActive: false,
  allianceActive: false,
};

export function getDefaultGoalForArchetype(archetype: NpcOwner['archetype']): OwnerGoal {
  switch (archetype) {
    case 'estructura_pesada':
      return 'expand_venues';
    case 'operadora_media':
      return 'sign_artists';
    case 'vieja_guardia':
    case 'borde_callejero':
    default:
      return 'protect_turf';
  }
}

export function getOwnerGoalLabel(goal: OwnerGoal | undefined): string {
  switch (goal) {
    case 'expand_venues':
      return 'Expandir locales';
    case 'sign_artists':
      return 'Firmar artistas';
    case 'recover_legal':
      return 'Bajar frente legal';
    case 'protect_turf':
    default:
      return 'Cuidar plaza';
  }
}

export function hydrateNpcOwner(owner: NpcOwner, venues: Venue[] = []): NpcOwner {
  const ownedVenue = venues.find((v) => v.ownerId === owner.id);
  const favoredGenre: MusicGenre =
    owner.favoredGenre ?? ownedVenue?.preferredGenres[0] ?? 'cuarteto';
  const memory: OwnerMemory = {
    ...DEFAULT_MEMORY,
    ...(owner.relationshipMemory ?? {}),
  };

  return {
    ...owner,
    goal: owner.goal ?? getDefaultGoalForArchetype(owner.archetype),
    favoredGenre,
    relationshipMemory: memory,
    scheduledShow: owner.scheduledShow ?? null,
  };
}

export function recordOwnerMemory(
  owner: NpcOwner,
  action: 'favor' | 'betrayal' | 'truce' | 'alliance',
  week: number,
): void {
  const mem: OwnerMemory = {
    ...DEFAULT_MEMORY,
    ...(owner.relationshipMemory ?? {}),
  };
  mem.lastInteractionWeek = week;

  if (action === 'favor') {
    mem.favors += 1;
  } else if (action === 'betrayal') {
    mem.betrayals += 1;
    mem.truceActive = false;
    mem.allianceActive = false;
  } else if (action === 'truce') {
    mem.truceActive = true;
  } else if (action === 'alliance') {
    mem.allianceActive = true;
    mem.truceActive = false;
  }

  owner.relationshipMemory = mem;
}

/**
 * Updates NPC goals, schedules competing autonomous shows, and occasionally
 * lets music-focused rivals sign unlocked free-agent artists.
 */
export function runNpcCompetitionTick(
  state: GameState,
  headlines: WeeklyHeadline[],
  rng: () => number,
): void {
  const activeOwners = state.owners.filter((o) => o.cityId === state.activeCityId);

  for (const owner of activeOwners) {
    if (!owner.relationshipMemory) {
      owner.relationshipMemory = { ...DEFAULT_MEMORY };
    }

    // Update strategic goal dynamically
    if (owner.legalTrouble >= 55) {
      owner.goal = 'recover_legal';
    } else {
      owner.goal = getDefaultGoalForArchetype(owner.archetype);
    }

    // Clear expired autonomous show
    if (owner.scheduledShow && owner.scheduledShow.week < state.week) {
      owner.scheduledShow = null;
    }

    const openVenues = state.venues.filter(
      (v) =>
        v.ownerId === owner.id &&
        !state.ownedVenueIds.includes(v.id) &&
        v.status === 'open',
    );

    // Schedule an autonomous competing show (next week) if owner has an open venue and cash
    if (
      !owner.scheduledShow &&
      openVenues.length > 0 &&
      owner.cash >= 250_000 &&
      !owner.relationshipMemory.allianceActive &&
      rng() < (owner.rivalHostility >= 45 ? 0.42 : 0.24)
    ) {
      const venue = openVenues[Math.floor(rng() * openVenues.length)]!;
      const genre = venue.preferredGenres[0] ?? owner.favoredGenre ?? 'cuarteto';
      owner.scheduledShow = {
        week: state.week + 1,
        genre,
        strength: owner.rivalHostility >= 55 ? 8 : 5,
        venueName: venue.name,
      };
      owner.cash = Math.max(0, owner.cash - 120_000);
      headlines.push({
        id: `hl_npc_show_${owner.id}_${state.week}`,
        week: state.week,
        cityId: owner.cityId,
        severity: owner.rivalHostility >= 55 ? 'alerta' : 'info',
        text: `${owner.name} anunció una fecha fuerte de ${genre} en ${venue.name} para la semana próxima.`,
      });
    }

    // Strategic autonomous artist signing for wealthy music-focused rivals
    if (
      owner.goal === 'sign_artists' &&
      owner.cash >= 900_000 &&
      rng() < 0.08
    ) {
      const candidate = state.artists.find(
        (a) =>
          isArtistUnlocked(a) &&
          a.rosterOwnerId === null &&
          a.stage === 'emergente' &&
          a.homeCityId === owner.cityId &&
          a.cachet <= 320_000,
      );
      if (candidate) {
        candidate.rosterOwnerId = owner.id;
        owner.cash = Math.max(0, owner.cash - candidate.cachet * 2);
        headlines.push({
          id: `hl_npc_sign_${owner.id}_${candidate.id}_${state.week}`,
          week: state.week,
          cityId: owner.cityId,
          severity: 'alerta',
          text: `${owner.name} cerró a ${candidate.name} antes que vos para su propio roster.`,
        });
      }
    }
  }
}
