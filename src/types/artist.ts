import type { CityId, MusicGenre } from './city';

export type ArtistLifecycleStage =
  | 'emergente'
  | 'pico'
  | 'meseta'
  | 'desgaste'
  | 'retirado';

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
}
