import type { CityId, MusicGenre } from './city';

export type OwnerArchetype =
  | 'vieja_guardia'
  | 'estructura_pesada'
  | 'operadora_media'
  | 'borde_callejero';

export type OwnerGoal =
  | 'protect_turf'
  | 'expand_venues'
  | 'sign_artists'
  | 'recover_legal';

export interface OwnerMemory {
  favors: number;
  betrayals: number;
  truceActive: boolean;
  truceUntilWeek?: number;
  allianceActive: boolean;
  lastInteractionWeek?: number;
}

export interface OwnerScheduledShow {
  week: number;
  genre: MusicGenre;
  strength: number;
  venueName: string;
  artistId?: string;
  venueId?: string;
}

export interface NpcOwner {
  id: string;
  cityId: CityId;
  name: string;
  archetype: OwnerArchetype;
  cash: number;
  heat: number;
  rivalHostility: number;
  health: number;
  loyaltyOfRightHand: number;
  legalTrouble: number;
  playerTrust: number;
  bio?: string;
  // Phase 3 — Autonomous NPCs & competition
  goal?: OwnerGoal;
  favoredGenre?: MusicGenre;
  relationshipMemory?: OwnerMemory;
  scheduledShow?: OwnerScheduledShow | null;
}
