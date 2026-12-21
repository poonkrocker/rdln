import type { CityId, MusicGenre } from './city';
import type { NpcOwner } from './owner';

export type VenueTier = 'micro' | 'small' | 'medium' | 'large';
export type VenueStatus = 'open' | 'struggling' | 'contested' | 'closed';
export type PermitStatus = 'approved' | 'conditional' | 'revoked';

export interface Venue {
  id: string;
  cityId: CityId;
  name: string;
  neighborhood: string;
  tier: VenueTier;
  capacity: number;
  ownerId: string;
  status: VenueStatus;
  permitStatus: PermitStatus;
  priceMultiplier: number;
  rentIndex: number;
  neighborFriction: number;
  condition: number;
  heat: number;
  preferredGenres: MusicGenre[];
  salePrice: number;
}

export interface AvailableLot {
  id: string;
  cityId: CityId;
  name: string;
  neighborhood: string;
  tier: VenueTier;
  capacity: number;
  status: 'available_lot';
  permitProgress: number;
  soundproofing: number;
  neighborFriction: number;
  heat: number;
  priceMultiplier: number;
  salePrice: number;
}

export interface CityVenuesDataset {
  cityId: CityId;
  owners: NpcOwner[];
  venues: Venue[];
  availableLots: AvailableLot[];
}

export interface WorldVenuesDataset {
  cities: CityVenuesDataset[];
}
