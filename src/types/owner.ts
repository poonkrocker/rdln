import type { CityId } from './city';

export type OwnerArchetype =
  | 'vieja_guardia'
  | 'estructura_pesada'
  | 'operadora_media'
  | 'borde_callejero';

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
}
