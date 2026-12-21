import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  createInitialGameState,
  migrateGameState,
  resolveEventChoice,
  resolveWeek,
} from '../engine';
import type { AmbushResponse, CityId, GameState, WeeklyDecisions } from '../types';
import { tycoonStorageAdapter } from './storageAdapter';

export interface StagedDecisions extends WeeklyDecisions {
  workBaseShift: boolean;
}

const DEFAULT_STAGED: StagedDecisions = {
  workBaseShift: true,
  extraGigId: 'gig_legal_volanteo',
  showBooking: null,
  buyBarConcession: false,
  purchaseVenueId: null,
  purchaseLotId: null,
  investPermitLotId: null,
  payDebtAmount: 0,
  takeLoanAmount: 0,
  enrollStudyId: null,
  toggleLawyer: false,
  toggleAccountant: false,
  securityLevelDelta: 0,
  travelToCityId: null,
  ambushResponse: 'ignore',
  launderAmount: 0,
  sabotageOwnerId: null,
  mendRelationOwnerId: null,
  payBail: false,
};

interface GameStoreState {
  game: GameState;
  staged: StagedDecisions;
  updateStaged: (patch: Partial<StagedDecisions>) => void;
  clearStaged: () => void;
  advanceWeek: (override?: Partial<WeeklyDecisions>) => void;
  chooseEventOption: (optionId: string) => void;
  resolveAmbush: (response: AmbushResponse) => void;
  quickBuyConcession: () => void;
  quickBuyVenue: (venueId: string) => void;
  quickBuyLot: (lotId: string) => void;
  quickInvestPermit: (venueId: string) => void;
  quickTravelToCity: (cityId: CityId) => void;
  quickStartStudy: (studyId: string) => void;
  quickSabotageOwner: (ownerId: string) => void;
  quickMendOwner: (ownerId: string) => void;
  resetGame: (seed?: number, cityId?: CityId) => void;
}

export const useGameStore = create<GameStoreState>()(
  persist(
    (set, get) => ({
      game: createInitialGameState(20260401, 'cordoba'),
      staged: { ...DEFAULT_STAGED },

      updateStaged: (patch) =>
        set((state) => ({
          staged: { ...state.staged, ...patch },
        })),

      clearStaged: () =>
        set({
          staged: { ...DEFAULT_STAGED },
        }),

      advanceWeek: (override) => {
        const { game, staged } = get();
        const merged: WeeklyDecisions = { ...staged, ...override };
        const nextGame = resolveWeek(game, merged);
        set({
          game: nextGame,
          staged: {
            ...DEFAULT_STAGED,
            workBaseShift: true,
            extraGigId: nextGame.prisonWeeksRemaining > 0 ? null : 'gig_legal_volanteo',
          },
        });
      },

      chooseEventOption: (optionId) => {
        const { game } = get();
        const nextGame = resolveEventChoice(game, optionId);
        set({ game: nextGame });
      },

      resolveAmbush: (response) => {
        const { game } = get();
        const nextGame = resolveWeek(game, {
          workBaseShift: true,
          extraGigId: 'gig_legal_volanteo',
          ambushResponse: response,
        });
        set({
          game: nextGame,
          staged: { ...DEFAULT_STAGED },
        });
      },

      quickBuyConcession: () => {
        const { staged } = get();
        set({ staged: { ...staged, buyBarConcession: !staged.buyBarConcession } });
      },

      quickBuyVenue: (venueId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            purchaseVenueId: staged.purchaseVenueId === venueId ? null : venueId,
            purchaseLotId: null,
          },
        });
      },

      quickBuyLot: (lotId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            purchaseLotId: staged.purchaseLotId === lotId ? null : lotId,
            purchaseVenueId: null,
          },
        });
      },

      quickInvestPermit: (venueId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            investPermitLotId: staged.investPermitLotId === venueId ? null : venueId,
          },
        });
      },

      quickTravelToCity: (cityId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            travelToCityId: staged.travelToCityId === cityId ? null : cityId,
          },
        });
      },

      quickStartStudy: (studyId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            enrollStudyId: staged.enrollStudyId === studyId ? null : studyId,
          },
        });
      },

      quickSabotageOwner: (ownerId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            sabotageOwnerId: staged.sabotageOwnerId === ownerId ? null : ownerId,
            mendRelationOwnerId: null,
          },
        });
      },

      quickMendOwner: (ownerId) => {
        const { staged } = get();
        set({
          staged: {
            ...staged,
            mendRelationOwnerId: staged.mendRelationOwnerId === ownerId ? null : ownerId,
            sabotageOwnerId: null,
          },
        });
      },

      resetGame: (seed, cityId) => {
        const nextSeed =
          typeof seed === 'number' && Number.isFinite(seed)
            ? Math.floor(Math.abs(seed))
            : Math.floor(Math.random() * 999_999) + 1;
        set({
          game: createInitialGameState(nextSeed, cityId ?? 'cordoba'),
          staged: { ...DEFAULT_STAGED },
        });
      },
    }),
    {
      name: 'rdln-save-v1',
      storage: createJSONStorage(() => tycoonStorageAdapter),
      partialize: (state) => ({ game: state.game }),
      merge: (persisted, current) => {
        const saved = persisted as { game?: unknown } | undefined;
        return {
          ...current,
          game: saved?.game ? migrateGameState(saved.game) : current.game,
        };
      },
    },
  ),
);
