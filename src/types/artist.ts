import type { CityId, MusicGenre } from './city';

export type ArtistLifecycleStage =
  | 'emergente'
  | 'pico'
  | 'meseta'
  | 'desgaste'
  | 'retirado';

export type ArtistUnlockVisibility = 'visible_locked' | 'hidden_until_unlock';

export interface ArtistUnlockCondition {
  minWeek?: number;
  minEscalafon?: number;
  minReputation?: number;
  minOwnerTrust?: {
    ownerId: string;
    trust: number;
  };
  visibility: ArtistUnlockVisibility;
  formationHeadline?: string;
}

export interface ArtistRecentShow {
  week: number;
  cityId: CityId;
  venueId: string;
  attendance: number;
  capacity: number;
  soldOut: boolean;
  isForecast?: boolean;
}

export interface Artist {
  id: string;
  name: string;
  homeCityId: CityId;
  primaryGenre: MusicGenre;
  secondaryGenre?: MusicGenre;
  drawPower: number;
  cachet: number;
  stage: ArtistLifecycleStage;
  weeksInStage: number;
  rosterOwnerId: string | null;
  isUnlocked?: boolean;
  unlockedAtWeek?: number;
  unlock?: ArtistUnlockCondition;
  // Phase 2 — Musical ecosystem
  popularityByCity?: Partial<Record<CityId, number>>;
  fanLoyalty?: number;
  growthPotential?: number;
  showsPlayed?: number;
  lastTourWeek?: number;
  contractWeeksLeft?: number;
  // Audit fixes — energy, recency cannibalization, collab cooldown, retirement cycles
  energy?: number;
  recentShows?: ArtistRecentShow[];
  lastCollabWeek?: number;
  desgasteCycles?: number;
}
