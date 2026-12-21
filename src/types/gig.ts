export type ExtraGigCategory =
  | 'legal_hustle'
  | 'narcotics_ladder'
  | 'border_hustle'
  | 'mafia_sabotage'
  | 'negative_trap';

export interface GigDeltas {
  calle?: number;
  reputacion?: number;
  playerHeat?: number;
  hype?: number;
}

export interface ExtraGig {
  id: string;
  category: ExtraGigCategory;
  streetTierRequired: number;
  streetTierGain: number;
  minEscalafon: number;
  isTrapGig: boolean;
  title: string;
  description: string;
  energyCost: number;
  payout: { min: number; max: number };
  deltas: GigDeltas;
  bustRisk: { chance: number; heatSpike: number; prisonTier: 1 | 2 | 3 | 4 };
}

export interface ExtraGigsDataset {
  meta: {
    version: string;
    currency: 'ARS';
    notes: string;
  };
  gigs: ExtraGig[];
}
