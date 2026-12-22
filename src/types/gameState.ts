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

export type PromotionTier = 'none' | 'callejera' | 'redes' | 'pauta_fuerte';
export type PresaleStrategy = 'none' | 'anticipada' | 'agresiva';
export type ShowDay = 'jueves' | 'viernes' | 'sabado';

export interface ShowFunnelBreakdown {
  potentialMarket: number;
  reach: number;
  reachRate: number;
  intent: number;
  rivalPressurePct: number;
  demandAfterCompetition: number;
  presaleTickets: number;
  doorTickets: number;
  lostToCapacity: number;
  barOperationalCap: number;
  barOverflowLoss: number;
  cityDemandIndex: number;
  trendBonusApplied: boolean;
  territorialPopularity?: number;
  territorialMult?: number;
  repeatMultiplier?: number;
  dayMultiplier?: number;
}

export interface ShowReport {
  week: number;
  day?: ShowDay;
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
  barGross?: number;
  rentCost: number;
  securityCost: number;
  artistCachet: number;
  promotionCost?: number;
  promotionTier?: PromotionTier;
  presaleStrategy?: PresaleStrategy;
  presaleTickets?: number;
  doorTickets?: number;
  lostToCapacity?: number;
  rivalPressurePct?: number;
  repeatPenaltyPct?: number;
  artistFatiguePct?: number;
  upfrontCost: number;
  netProfit: number;
  venueHeatDelta: number;
  sponsorName?: string;
  sponsorBonus?: number;
  exhaustedPenalty?: boolean;
  funnel?: ShowFunnelBreakdown;
  highlights?: string[];
}

export interface Sponsor {
  id: string;
  name: string;
  cityId: CityId | 'all';
  minCalle: number;
  minReputacion: number;
  minEscalafon?: number;
  unlockCost: number;
  bonusCash: number;
  hypeBonusPct: number;
  tagline: string;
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
  | 'seguridad'
  | 'auspicio'
  | 'regalias'
  | 'contacto';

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

export type StudyTrack = 'oficio' | 'instrumento' | 'carrera';

export interface StudyCourse {
  id: string;
  track: StudyTrack;
  title: string;
  weeks: number;
  cost: number;
  weeklyEnergyCost: number;
  minEscalafon?: number;
  requiresStudyIds?: string[];
  requiresAnyTrack?: 'instrumento';
  description: string;
  perkSummary: string;
  effects: {
    reputacion?: number;
    calle?: number;
    hype?: number;
    magnate?: number;
    idolo?: number;
    titiritero?: number;
  };
}

export type NarrativeChainTemplateId = 'artist_rising' | 'friday_war' | 'troubled_venue';
export type NarrativeChainStatus = 'active' | 'completed' | 'failed';

export interface NarrativeChain {
  id: string;
  templateId: NarrativeChainTemplateId;
  title: string;
  stage: number;
  status: NarrativeChainStatus;
  startedWeek: number;
  lastUpdatedWeek: number;
  nextChapterWeek: number;
  entities: {
    artistId?: string;
    ownerId?: string;
    venueId?: string;
  };
  vars: Record<string, string | number | boolean>;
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

  // Ownership, Roster, Sponsors & Hard Game Over
  ownedVenueIds: string[];
  primaryVenueId: string | null;
  signedArtistIds: string[];
  unlockedSponsorIds: string[];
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
  narrativeChains?: NarrativeChain[];
  weeklyDigest: WeeklyHeadline[];
  lastShowReport: ShowReport | null;
  lastWeekShowReports: ShowReport[];
  transactionLog: TransactionEntry[];
}

export interface ShowBookingDecision {
  venueId: string;
  artistId: string;
  day?: ShowDay;
  ticketPriceFactor?: number;
  promotionTier?: PromotionTier;
  presaleStrategy?: PresaleStrategy;
}

export interface WeeklyDecisions {
  workBaseShift: boolean;
  restThisWeek?: boolean;
  extraGigId?: string | null;
  showBooking?: ShowBookingDecision | null;
  showBookings?: ShowBookingDecision[];
  sponsorId?: string | null;
  signArtistId?: string | null;
  unlockSponsorId?: string | null;
  buyBarConcession?: boolean;
  purchaseVenueId?: string | null;
  purchaseLotId?: string | null;
  investPermitLotId?: string | null;
  maintainVenueId?: string | null;
  payDebtAmount?: number;
  takeLoanAmount?: number;
  enrollStudyId?: string | null;
  toggleLawyer?: boolean;
  toggleAccountant?: boolean;
  securityLevelDelta?: -1 | 0 | 1;
  travelToCityId?: CityId | null;
  ambushResponse?: AmbushResponse;
  launderAmount?: number;
  inviteOwnerId?: string | null;
  sabotageOwnerId?: string | null;
  mendRelationOwnerId?: string | null;
  allyOwnerId?: string | null;
  payBail?: boolean;
  // Phase 2 — Musical ecosystem
  tourArtistId?: string | null;
  tourTargetCityId?: CityId | null;
  collabArtistIds?: [string, string] | null;
  scoutArtist?: boolean;
}
