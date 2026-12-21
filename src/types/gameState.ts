import type { Artist } from './artist';
import type { CityExclusiveEvent, CityId, MusicGenre, Season } from './city';
import type { NpcOwner } from './owner';
import type { AvailableLot, Venue } from './venue';

export type DeathReason = 'hit_rival' | null;

export type AmbushResponse = 'ignore' | 'reinforce_security' | 'pact' | 'flee_city';

export interface SpecializationScores {
  magnate: number;
  idolo: number;
  titiritero: number;
}

export interface CityPulseState {
  demandIndex: number;
  activeTrend: MusicGenre;
  summary: string;
}

export interface WeeklyHeadline {
  id: string;
  week: number;
  cityId: CityId;
  severity: 'info' | 'oportunidad' | 'alerta' | 'critico';
  text: string;
}

export interface ShowReport {
  week: number;
  venueId: string;
  venueName: string;
  cityId: CityId;
  artistId: string;
  artistName: string;
  genre: MusicGenre;
  capacity: number;
  attendance: number;
  occupancyRate: number;
  luckFactor: number;
  genreAffinity: number;
  ticketRevenue: number;
  barRevenue: number;
  rentCost: number;
  securityCost: number;
  artistCachet: number;
  upfrontCost: number;
  netProfit: number;
  venueHeatDelta: number;
}

export type TransactionCategory =
  | 'sueldo'
  | 'rebusque'
  | 'show_taquilla'
  | 'show_barra'
  | 'show_costos'
  | 'barra_concesion'
  | 'compra_activo'
  | 'habilitacion'
  | 'deuda'
  | 'estudio'
  | 'staff'
  | 'vida'
  | 'evento'
  | 'legal'
  | 'embargo'
  | 'seguridad';

export interface TransactionEntry {
  id: string;
  week: number;
  origin: string;
  destination: string;
  category: TransactionCategory;
  amount: number;
  currency: 'white' | 'black';
  cause: string;
}

export interface StudyCourse {
  id: string;
  title: string;
  weeks: number;
  cost: number;
  description: string;
  effects: {
    reputacion?: number;
    calle?: number;
    hype?: number;
    magnate?: number;
    idolo?: number;
    titiritero?: number;
  };
}

export interface GameState {
  schemaVersion: number;
  rngSeed: number;
  week: number;
  year: number;
  season: Season;
  activeCityId: CityId;

  // Finances
  whiteCash: number;
  blackCash: number;
  debt: number;
  barConcessions: number;

  // Player stats & progression
  escalafon: number;
  energy: number;
  maxEnergy: number;
  reputacion: number;
  calle: number;
  hype: number;
  streetTier: number;
  studiesCompleted: string[];
  activeStudyId: string | null;
  activeStudyWeeksLeft: number;
  careerHistory: string[];
  specialization: SpecializationScores;

  // Risk & Legal (strictly separated)
  playerHeat: number;
  rightHandLoyalty: number;
  frontmanLoyalty: number;
  prisonWeeksRemaining: number;
  timesArrested: number;
  hasLawyer: boolean;
  hasAccountant: boolean;
  securityLevel: number;

  // Ownership & Hard Game Over
  ownedVenueIds: string[];
  primaryVenueId: string | null;
  badLuckStreakMainVenue: number;
  ambushWarningActive: boolean;
  ambushSourceOwnerId: string | null;
  isDead: boolean;
  deathReason: DeathReason;

  // World entities
  owners: NpcOwner[];
  venues: Venue[];
  availableLots: AvailableLot[];
  artists: Artist[];
  cityPulse: Record<string, CityPulseState>;

  // Weekly outputs & audit log
  pendingEvent: CityExclusiveEvent | null;
  weeklyDigest: WeeklyHeadline[];
  lastShowReport: ShowReport | null;
  transactionLog: TransactionEntry[];
}

export interface ShowBookingDecision {
  venueId: string;
  artistId: string;
  ticketPriceFactor?: number;
}

export interface WeeklyDecisions {
  workBaseShift: boolean;
  restThisWeek?: boolean;
  extraGigId?: string | null;
  showBooking?: ShowBookingDecision | null;
  buyBarConcession?: boolean;
  purchaseVenueId?: string | null;
  purchaseLotId?: string | null;
  investPermitLotId?: string | null;
  payDebtAmount?: number;
  takeLoanAmount?: number;
  enrollStudyId?: string | null;
  toggleLawyer?: boolean;
  toggleAccountant?: boolean;
  securityLevelDelta?: -1 | 0 | 1;
  travelToCityId?: CityId | null;
  ambushResponse?: AmbushResponse;
  launderAmount?: number;
  sabotageOwnerId?: string | null;
  mendRelationOwnerId?: string | null;
  payBail?: boolean;
}
