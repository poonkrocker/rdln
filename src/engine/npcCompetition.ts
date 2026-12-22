import type {
  GameState,
  MusicGenre,
  NpcOwner,
  OwnerGoal,
  OwnerMemory,
  Venue,
  WeeklyHeadline,
} from '../types';
import { ARTIST_ECOSYSTEM_CONFIG, recordArtistRecentShow } from './artistEcosystem';
import { isArtistUnlocked } from './artistUnlocks';

export const NPC_ALLIANCE_CONFIG = {
  minTrust: 60,
  cost: 180_000,
  energyCost: 10,
};

export const NPC_TRUCE_DURATION_WEEKS = 8;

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
    mem.truceUntilWeek = undefined;
    mem.allianceActive = false;
  } else if (action === 'truce') {
    mem.truceActive = true;
    mem.truceUntilWeek = week + NPC_TRUCE_DURATION_WEEKS;
  } else if (action === 'alliance') {
    mem.allianceActive = true;
    mem.truceActive = false;
    mem.truceUntilWeek = undefined;
  }

  owner.relationshipMemory = mem;
}

/**
 * Updates NPC goals, expires truces, executes venue expansion investments,
 * schedules competing autonomous shows linked to real artists (consuming energy
 * & recording recentShows for player-NPC rule parity), and lets music-focused
 * rivals sign unlocked free-agent artists with contract expiration across all cities.
 */
export function runNpcCompetitionTick(
  state: GameState,
  headlines: WeeklyHeadline[],
  rng: () => number,
): void {
  const bookedNpcArtistIds = new Set<string>();
  for (const existing of state.owners) {
    if (existing.scheduledShow && existing.scheduledShow.week >= state.week && existing.scheduledShow.artistId) {
      bookedNpcArtistIds.add(existing.scheduledShow.artistId);
    }
  }

  for (const owner of state.owners) {
    const isActiveCity = owner.cityId === state.activeCityId;
    if (!owner.relationshipMemory) {
      owner.relationshipMemory = { ...DEFAULT_MEMORY };
    }

    // Expire truce after duration elapses
    if (
      owner.relationshipMemory.truceActive &&
      typeof owner.relationshipMemory.truceUntilWeek === 'number' &&
      state.week > owner.relationshipMemory.truceUntilWeek
    ) {
      owner.relationshipMemory.truceActive = false;
      owner.relationshipMemory.truceUntilWeek = undefined;
    }

    // Update strategic goal dynamically
    if (owner.legalTrouble >= 55) {
      owner.goal = 'recover_legal';
    } else {
      owner.goal = getDefaultGoalForArchetype(owner.archetype);
    }

    // Execute/record scheduled show occurring this week if not yet deducted (e.g. seeded state)
    if (
      owner.scheduledShow &&
      owner.scheduledShow.week === state.week &&
      owner.scheduledShow.artistId &&
      !owner.relationshipMemory?.allianceActive
    ) {
      const scheduledArtist = state.artists.find((a) => a.id === owner.scheduledShow?.artistId);
      const alreadyRecorded = (scheduledArtist?.recentShows ?? []).some(
        (s) => s.week === state.week,
      );
      if (scheduledArtist && !alreadyRecorded) {
        const venueCap =
          state.venues.find((v) => v.id === owner.scheduledShow?.venueId)?.capacity ?? 400;
        const estAtt = Math.round(venueCap * 0.6);
        scheduledArtist.energy = Math.max(
          0,
          (scheduledArtist.energy ?? 100) - ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost,
        );
        recordArtistRecentShow(scheduledArtist, {
          week: state.week,
          cityId: owner.cityId,
          venueId: owner.scheduledShow.venueId ?? owner.scheduledShow.venueName,
          attendance: estAtt,
          capacity: venueCap,
          soldOut: false,
        });
      }
    }

    // Clear expired autonomous show & settle bounded box-office result
    if (owner.scheduledShow && owner.scheduledShow.week < state.week) {
      owner.scheduledShow = null;
    }

    const ownedVenues = state.venues.filter(
      (v) => v.ownerId === owner.id && !state.ownedVenueIds.includes(v.id),
    );
    const openVenues = ownedVenues.filter((v) => v.status === 'open');

    // Goal: expand_venues — wealthy owners invest in upgrading/reopening their venues
    if (
      owner.goal === 'expand_venues' &&
      owner.cash >= 6_000_000 &&
      ownedVenues.length > 0 &&
      rng() < 0.16
    ) {
      const targetVenue = [...ownedVenues].sort((a, b) => a.condition - b.condition)[0];
      if (targetVenue && (targetVenue.condition < 90 || targetVenue.status === 'struggling' || targetVenue.status === 'contested')) {
        owner.cash -= 650_000;
        targetVenue.condition = Math.min(98, targetVenue.condition + 10);
        if (targetVenue.status !== 'closed' && targetVenue.condition >= 65) {
          targetVenue.status = 'open';
        }
        if (isActiveCity) {
          headlines.push({
            id: `hl_npc_expand_${owner.id}_${state.week}`,
            week: state.week,
            cityId: owner.cityId,
            severity: 'info',
            text: `${owner.name} renovó ${targetVenue.name} para sostener su peso en la plaza.`,
          });
        }
      }
    }

    // Schedule an autonomous competing show (next week) linked to a real available artist
    const baseShowChance = owner.rivalHostility >= 45 ? 0.42 : 0.24;
    const scheduleChance = owner.relationshipMemory.truceActive ? baseShowChance * 0.45 : baseShowChance;
    if (
      !owner.scheduledShow &&
      openVenues.length > 0 &&
      owner.cash >= 250_000 &&
      !owner.relationshipMemory.allianceActive &&
      rng() < scheduleChance
    ) {
      const venue = openVenues[Math.floor(rng() * openVenues.length)]!;
      const desiredGenre = owner.favoredGenre ?? venue.preferredGenres[0] ?? 'cuarteto';

      const eligibleArtists = state.artists.filter(
        (a) =>
          isArtistUnlocked(a) &&
          a.stage !== 'retirado' &&
          (a.energy ?? 100) >= ARTIST_ECOSYSTEM_CONFIG.minEnergyToBook + 5 &&
          (a.rosterOwnerId === owner.id || a.rosterOwnerId === null) &&
          !bookedNpcArtistIds.has(a.id),
      );
      const favoredArtist =
        eligibleArtists.find(
          (a) => a.rosterOwnerId === owner.id && a.primaryGenre === desiredGenre,
        ) ??
        eligibleArtists.find((a) => a.homeCityId === owner.cityId && a.primaryGenre === desiredGenre) ??
        eligibleArtists.find((a) => a.rosterOwnerId === owner.id) ??
        eligibleArtists.find((a) => a.homeCityId === owner.cityId);

      const genre = favoredArtist?.primaryGenre ?? owner.favoredGenre ?? venue.preferredGenres[0] ?? 'cuarteto';
      const showWeek = state.week + 1;
      owner.scheduledShow = {
        week: showWeek,
        genre,
        strength: owner.rivalHostility >= 55 ? 8 : 5,
        venueName: venue.name,
        venueId: venue.id,
        artistId: favoredArtist?.id,
      };
      // Upfront investment minus bounded projected return for NPC cash stability
      const estAtt = Math.min(venue.capacity, Math.round(venue.capacity * (0.45 + rng() * 0.35)));
      const npcNet = Math.round(estAtt * 900 - 120_000);
      owner.cash = Math.max(0, owner.cash + Math.min(450_000, Math.max(-180_000, npcNet)));

      if (favoredArtist) {
        bookedNpcArtistIds.add(favoredArtist.id);
        favoredArtist.energy = Math.max(
          0,
          (favoredArtist.energy ?? 100) - ARTIST_ECOSYSTEM_CONFIG.showArtistEnergyCost,
        );
        recordArtistRecentShow(favoredArtist, {
          week: showWeek,
          cityId: owner.cityId,
          venueId: venue.id,
          attendance: estAtt,
          capacity: venue.capacity,
          soldOut: estAtt >= venue.capacity * 0.95,
        });
      }

      if (isActiveCity) {
        headlines.push({
          id: `hl_npc_show_${owner.id}_${state.week}`,
          week: state.week,
          cityId: owner.cityId,
          severity: owner.rivalHostility >= 55 ? 'alerta' : 'info',
          text: favoredArtist
            ? `${owner.name} anunció a ${favoredArtist.name} (${genre}) en ${venue.name} para la semana próxima.`
            : `${owner.name} anunció una fecha fuerte de ${genre} en ${venue.name} para la semana próxima.`,
        });
      }
    }

    // Strategic autonomous artist signing for wealthy music-focused rivals (prefers favoredGenre)
    if (
      owner.goal === 'sign_artists' &&
      owner.cash >= 900_000 &&
      rng() < 0.08
    ) {
      const pool = state.artists.filter(
        (a) =>
          isArtistUnlocked(a) &&
          a.rosterOwnerId === null &&
          a.stage === 'emergente' &&
          a.homeCityId === owner.cityId &&
          a.cachet <= 320_000,
      );
      const candidate =
        pool.find((a) => a.primaryGenre === owner.favoredGenre) ?? pool[0];
      if (candidate) {
        candidate.rosterOwnerId = owner.id;
        candidate.contractWeeksLeft = ARTIST_ECOSYSTEM_CONFIG.defaultContractWeeks;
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
