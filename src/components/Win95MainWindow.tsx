import { useState } from 'react';
import { ArrowLeft, CheckSquare, Plus, Square, Trash2, X } from 'lucide-react';
import {
  ARTIST_ECOSYSTEM_CONFIG,
  CONCESSION_CONFIG,
  ECONOMY_CONFIG,
  LEGAL_AND_ARREST_CONFIG,
  NPC_ALLIANCE_CONFIG,
  PRESALE_STRATEGIES,
  PROMOTION_TIERS,
  SHOW_DAY_DEMAND_MULT,
  SHOW_DAY_LABELS,
  SHOW_DAY_ORDER,
  SHOW_MIN_ESCALAFON_BY_TIER,
  SPONSOR_CATALOG,
  STUDY_CATALOG,
  canBookShow,
  canEnrollStudy,
  computeLaunderNet,
  computeRivalPressurePct,
  checkEscalafonCriteria,
  estimateConcessionNetProfit,
  estimateShowRange,
  formatArtistUnlockHint,
  getArtistCityPopularity,
  getArtistSigningCost,
  getCities,
  getCityById,
  getCollabCost,
  getDominantSpecialization,
  getExtraGigs,
  getMaxBarConcessions,
  getMaxWeeklyShows,
  getOwnerGoalLabel,
  getTourCost,
  isArtistUnlocked,
  isArtistVisibleToPlayer,
  pickNextFreeShowDay,
  runAllBotSimulations,
  type BotProfileSummary,
} from '../engine';
import type { StagedDecisions } from '../store/useGameStore';
import type { GameState, PresaleStrategy, PromotionTier, ShowDay, StudyTrack } from '../types';
import {
  archetypeLabel,
  formatARS,
  formatSignedARS,
  genreLabel,
  permitLabel,
  venueStatusLabel,
} from '../utils/format';
import { CordobaMapView } from './CordobaMapView';
import { LedgerTable } from './LedgerTable';
import {
  BarraIcon,
  BoltIcon,
  CapacitarseIcon,
  ContactosIcon,
  DescansarIcon,
  FechaIcon,
  LaburarIcon,
} from './PixelIcons';

export type WindowView =
  | 'home'
  | 'laburar'
  | 'capacitarse'
  | 'contactos'
  | 'fecha'
  | 'barra'
  | 'mapa'
  | 'diario'
  | 'libro'
  | 'bots';

interface Win95MainWindowProps {
  game: GameState;
  staged: StagedDecisions;
  view: WindowView;
  energyAvailable: number;
  onChangeView: (view: WindowView) => void;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
}

const VIEW_TITLES: Record<WindowView, string> = {
  home: 'Lunes a Jueves',
  laburar: 'Laburar y Rebusques',
  capacitarse: 'Capacitación y Carreras',
  contactos: 'Contactos, Auspicios y Roster',
  fecha: 'Organizar fecha(s)',
  barra: 'Barra, Locales y Efectivo',
  mapa: 'Mapa de Plaza',
  diario: 'La Noche Hoy',
  libro: 'Libro Contable',
  bots: 'Lab de Bots (Economía)',
};

export function Win95MainWindow({
  game,
  staged,
  view,
  energyAvailable,
  onChangeView,
  onUpdateStaged,
}: Win95MainWindowProps) {
  const gigs = getExtraGigs();
  const activeCity = getCityById(game.activeCityId);
  const maxShows = getMaxWeeklyShows(game.escalafon, game.studiesCompleted);
  const bookings = staged.showBookings ?? [];

  const selectedGig = staged.extraGigId
    ? gigs.find((g) => g.id === staged.extraGigId)
    : undefined;

  const estimatedIncome =
    (staged.workBaseShift ? ECONOMY_CONFIG.wageByEscalafon[game.escalafon] ?? 145_000 : 0) +
    (selectedGig ? selectedGig.payout.min : 0) +
    estimateConcessionNetProfit(game.reputacion, game.barConcessions, game.studiesCompleted);
  const goalCoverExpenses = estimatedIncome >= ECONOMY_CONFIG.baseWeeklyLivingCost;
  const goalAdvance = Boolean(
    bookings.length > 0 ||
      staged.extraGigId ||
      staged.enrollStudyId ||
      game.activeStudyId ||
      staged.buyBarConcession ||
      staged.purchaseVenueId ||
      staged.purchaseLotId ||
      staged.investPermitLotId ||
      staged.maintainVenueId ||
      staged.signArtistId ||
      staged.unlockSponsorId ||
      staged.inviteOwnerId ||
      staged.sabotageOwnerId ||
      staged.mendRelationOwnerId ||
      staged.allyOwnerId ||
      staged.tourArtistId ||
      staged.collabArtistIds ||
      staged.scoutArtist,
  );
  const goalSaveEnergy = energyAvailable >= 2 || staged.restThisWeek;

  const queuedChips: Array<{ label: string; onClear: () => void }> = [];
  if (staged.workBaseShift) {
    queuedChips.push({
      label: 'Turno base',
      onClear: () => onUpdateStaged({ workBaseShift: false }),
    });
  }
  if (staged.restThisWeek) {
    queuedChips.push({
      label: 'Descansar',
      onClear: () => onUpdateStaged({ restThisWeek: false }),
    });
  }
  if (selectedGig) {
    const cleanTitle = selectedGig.title.split(/\s+(?:y|de|en|del|con|o)\s+/i)[0] ?? selectedGig.title;
    queuedChips.push({
      label: cleanTitle,
      onClear: () => onUpdateStaged({ extraGigId: null }),
    });
  }
  if (bookings.length > 0) {
    queuedChips.push({
      label: `${bookings.length} fecha(s)`,
      onClear: () => onUpdateStaged({ showBookings: [], showBooking: null }),
    });
  }
  if (staged.enrollStudyId) {
    queuedChips.push({
      label: 'Nuevo estudio',
      onClear: () => onUpdateStaged({ enrollStudyId: null }),
    });
  }
  if (staged.inviteOwnerId) {
    queuedChips.push({
      label: 'Previa contacto',
      onClear: () => onUpdateStaged({ inviteOwnerId: null }),
    });
  }
  if (staged.mendRelationOwnerId) {
    queuedChips.push({
      label: 'Tregua',
      onClear: () => onUpdateStaged({ mendRelationOwnerId: null }),
    });
  }
  if (staged.sabotageOwnerId) {
    queuedChips.push({
      label: 'Apretar rival',
      onClear: () => onUpdateStaged({ sabotageOwnerId: null }),
    });
  }
  if (staged.allyOwnerId) {
    queuedChips.push({
      label: 'Alianza',
      onClear: () => onUpdateStaged({ allyOwnerId: null }),
    });
  }
  if (staged.signArtistId) {
    queuedChips.push({
      label: 'Firmar artista',
      onClear: () => onUpdateStaged({ signArtistId: null }),
    });
  }
  if (staged.tourArtistId && staged.tourTargetCityId) {
    const tc = getCityById(staged.tourTargetCityId);
    queuedChips.push({
      label: `Gira: ${tc?.nombre ?? staged.tourTargetCityId}`,
      onClear: () => onUpdateStaged({ tourArtistId: null, tourTargetCityId: null }),
    });
  }
  if (staged.collabArtistIds) {
    queuedChips.push({
      label: 'Colaboración',
      onClear: () => onUpdateStaged({ collabArtistIds: null }),
    });
  }
  if (staged.scoutArtist) {
    queuedChips.push({
      label: 'Scouting',
      onClear: () => onUpdateStaged({ scoutArtist: false }),
    });
  }
  if (staged.unlockSponsorId) {
    queuedChips.push({
      label: 'Nuevo auspicio',
      onClear: () => onUpdateStaged({ unlockSponsorId: null }),
    });
  }
  if (staged.buyBarConcession) {
    queuedChips.push({
      label: 'Comprar barra',
      onClear: () => onUpdateStaged({ buyBarConcession: false }),
    });
  }
  if (staged.purchaseVenueId || staged.purchaseLotId) {
    queuedChips.push({
      label: 'Comprar local/lote',
      onClear: () => onUpdateStaged({ purchaseVenueId: null, purchaseLotId: null }),
    });
  }
  if (staged.investPermitLotId) {
    queuedChips.push({
      label: 'Habilitar local',
      onClear: () => onUpdateStaged({ investPermitLotId: null }),
    });
  }
  if (staged.maintainVenueId) {
    queuedChips.push({
      label: 'Mantener local',
      onClear: () => onUpdateStaged({ maintainVenueId: null }),
    });
  }
  if (staged.travelToCityId) {
    const c = getCityById(staged.travelToCityId);
    queuedChips.push({
      label: `Viaje: ${c?.nombre ?? staged.travelToCityId}`,
      onClear: () => onUpdateStaged({ travelToCityId: null }),
    });
  }

  return (
    <section className="win95-window mx-2 -mt-5 relative z-10 flex flex-col">
      <div className="win95-titlebar">
        <div className="flex items-center gap-1.5 min-w-0">
          {view !== 'home' && (
            <button
              type="button"
              onClick={() => onChangeView('home')}
              className="win95-btn px-1.5 py-0.5 text-[10px] font-bold flex items-center gap-0.5 shrink-0"
              aria-label="Volver al menú principal"
            >
              <ArrowLeft className="w-3 h-3" aria-hidden="true" />
              Volver
            </button>
          )}
          <h1 className="font-pixel text-[15px] leading-none font-bold m-0 truncate">
            {view === 'home'
              ? `Semana ${game.week} – ${VIEW_TITLES.home}`
              : view === 'mapa'
                ? `${activeCity?.nombre ?? 'Mapa'}`
                : VIEW_TITLES[view]}
          </h1>
        </div>
        <div className="flex items-center gap-[3px] shrink-0" aria-hidden="true">
          <span className="win95-ctrl">_</span>
          <span className="win95-ctrl">□</span>
          <span className="win95-ctrl">×</span>
        </div>
      </div>

      <div className="p-2.5 flex-1">
        {view === 'home' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-12 gap-2 items-start">
              <div className="col-span-8 grid grid-cols-2 gap-1.5">
                <ActionTile
                  icon={<LaburarIcon className="w-9 h-9 shrink-0" />}
                  label="Laburar"
                  active={staged.workBaseShift || Boolean(staged.extraGigId)}
                  onClick={() => onChangeView('laburar')}
                />
                <ActionTile
                  icon={<CapacitarseIcon className="w-9 h-9 shrink-0" />}
                  label="Capacitarse"
                  active={Boolean(staged.enrollStudyId) || Boolean(game.activeStudyId)}
                  onClick={() => onChangeView('capacitarse')}
                />
                <ActionTile
                  icon={<ContactosIcon className="w-10 h-9 shrink-0" />}
                  label="Hacer contactos"
                  active={Boolean(
                    staged.inviteOwnerId ||
                      staged.mendRelationOwnerId ||
                      staged.sabotageOwnerId ||
                      staged.allyOwnerId ||
                      staged.unlockSponsorId ||
                      staged.signArtistId ||
                      staged.tourArtistId ||
                      staged.collabArtistIds ||
                      staged.scoutArtist ||
                      staged.travelToCityId ||
                      staged.toggleLawyer ||
                      staged.toggleAccountant,
                  )}
                  onClick={() => onChangeView('contactos')}
                />
                <ActionTile
                  icon={<DescansarIcon className="w-9 h-9 shrink-0" />}
                  label="Descansar"
                  active={staged.restThisWeek}
                  onClick={() =>
                    onUpdateStaged({
                      restThisWeek: !staged.restThisWeek,
                      ...(!staged.restThisWeek ? { extraGigId: null } : {}),
                    })
                  }
                />
                <ActionTile
                  icon={<FechaIcon className="w-9 h-9 shrink-0" />}
                  label={maxShows > 1 ? `Fechas (${bookings.length}/${maxShows})` : 'Organizar fecha'}
                  active={bookings.length > 0}
                  onClick={() => onChangeView('fecha')}
                />
                <ActionTile
                  icon={<BarraIcon className="w-10 h-9 shrink-0" />}
                  label="Gestionar barra"
                  active={Boolean(
                    staged.buyBarConcession ||
                      staged.purchaseVenueId ||
                      staged.purchaseLotId ||
                      staged.investPermitLotId ||
                      staged.maintainVenueId ||
                      staged.launderAmount ||
                      staged.takeLoanAmount ||
                      staged.payDebtAmount,
                  )}
                  onClick={() => onChangeView('barra')}
                />
              </div>

              <div className="col-span-4 flex flex-col gap-2.5">
                <div className="win95-dark-box px-2 py-2 text-center">
                  <div className="font-pixel text-[11px] leading-tight text-[#d9e4ff]">
                    Energía disponible
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <BoltIcon className="w-4 h-5 shrink-0" />
                    <span className="font-mono-num font-bold text-base text-white">
                      {energyAvailable}/10
                    </span>
                  </div>
                </div>

                <div className="postit-note p-2 pt-2.5">
                  <span className="postit-tape" aria-hidden="true" />
                  <div className="font-hand font-bold text-[15px] leading-none mb-1.5">
                    Esta semana:
                  </div>
                  <ul className="list-none p-0 m-0 space-y-1 font-hand text-[13px] font-semibold leading-tight">
                    <GoalItem done={goalCoverExpenses} text="Cubrir gastos" />
                    <GoalItem done={goalAdvance} text="Avanzar con la fecha" />
                    <GoalItem done={goalSaveEnergy} text="No quemarme toda la energía" />
                  </ul>
                </div>
              </div>
            </div>

            <div className="win95-inset px-2 py-1.5 flex flex-wrap items-center gap-1 text-[11px]">
              <span className="font-bold text-[#424d66] mr-0.5">Plan:</span>
              {queuedChips.length === 0 ? (
                <span className="text-[#5a657d]">Sin acciones elegidas todavía.</span>
              ) : (
                queuedChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.onClear}
                    className="inline-flex items-center gap-0.5 bg-[#ffffff] border border-[#090e1d] px-1.5 py-0.5 text-[10px] font-bold text-[#111624] cursor-pointer hover:bg-[#fee2e2]"
                    title="Quitar acción"
                  >
                    {chip.label}
                    <X className="w-2.5 h-2.5" aria-hidden="true" />
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {view === 'laburar' && (
          <LaburarView game={game} staged={staged} onUpdateStaged={onUpdateStaged} />
        )}

        {view === 'capacitarse' && (
          <CapacitarseView game={game} staged={staged} onUpdateStaged={onUpdateStaged} />
        )}

        {view === 'contactos' && (
          <ContactosView game={game} staged={staged} onUpdateStaged={onUpdateStaged} />
        )}

        {view === 'fecha' && (
          <FechaView
            game={game}
            staged={staged}
            cityName={activeCity?.nombre ?? game.activeCityId}
            energyAvailable={energyAvailable}
            onUpdateStaged={onUpdateStaged}
            onDone={() => onChangeView('home')}
          />
        )}

        {view === 'barra' && (
          <BarraView game={game} staged={staged} onUpdateStaged={onUpdateStaged} />
        )}

        {view === 'mapa' && (
          <CordobaMapView
            game={game}
            onSelectVenueForShow={(venueId) => {
              const firstArtist =
                game.artists.find(
                  (a) =>
                    isArtistUnlocked(a) &&
                    a.stage !== 'retirado' &&
                    a.homeCityId === game.activeCityId,
                ) ?? game.artists.find((a) => isArtistUnlocked(a) && a.stage !== 'retirado');
              if (firstArtist) {
                const prev = staged.showBookings ?? [];
                const next = prev.length > 0 ? [...prev] : [];
                if (next.length < maxShows) {
                  next.push({ venueId, artistId: firstArtist.id });
                } else {
                  next[0] = { venueId, artistId: firstArtist.id };
                }
                onUpdateStaged({ showBookings: next, showBooking: next[0] ?? null });
              }
              onChangeView('fecha');
            }}
            onSelectVenueToBuy={(venueId) => {
              onUpdateStaged({ purchaseVenueId: venueId, purchaseLotId: null });
              onChangeView('barra');
            }}
          />
        )}

        {view === 'diario' && <DiarioView game={game} />}

        {view === 'libro' && <LedgerTable entries={game.transactionLog} />}

        {view === 'bots' && <BotsLabView />}
      </div>
    </section>
  );
}

function ActionTile({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`win95-btn relative px-1.5 py-2 sm:px-2 flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-1.5 text-center sm:text-left min-h-[64px] sm:min-h-[58px] min-w-0 ${
        active ? 'win95-btn-active' : ''
      }`}
    >
      {icon}
      <span className="font-bold text-[11px] sm:text-[12px] leading-[1.12] text-[#111624] break-words w-full sm:w-auto">
        {label}
      </span>
      {active && (
        <span
          className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#15803d] border border-[#052e16]"
          aria-label="Acción elegida"
        />
      )}
    </button>
  );
}

function GoalItem({ done, text }: { done: boolean; text: string }) {
  return (
    <li className={`flex items-start gap-1 ${done ? 'line-through opacity-75' : ''}`}>
      {done ? (
        <CheckSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#15803d]" aria-hidden="true" />
      ) : (
        <Square className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#4a3b0b]" aria-hidden="true" />
      )}
      <span>{text}</span>
    </li>
  );
}

/* ---------- SUB-VIEWS ---------- */

function LaburarView({
  game,
  staged,
  onUpdateStaged,
}: {
  game: GameState;
  staged: StagedDecisions;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
}) {
  const gigs = getExtraGigs();
  const bailCost = LEGAL_AND_ARREST_CONFIG.bailBaseCost * Math.max(1, game.prisonWeeksRemaining);

  if (game.prisonWeeksRemaining > 0) {
    return (
      <div className="win95-inset p-3 space-y-2 text-xs">
        <p className="font-bold m-0 text-[#7f1d1d]">
          Estás detenido ({game.prisonWeeksRemaining} semana(s) restante(s)).
        </p>
        <p className="m-0 text-[#424d66]">
          Tus estudios, experiencia y piso de calle se mantienen intactos.
        </p>
        <label className="flex items-center gap-2 font-bold cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={Boolean(staged.payBail)}
            disabled={game.whiteCash < bailCost}
            onChange={(e) => onUpdateStaged({ payBail: e.target.checked })}
          />
          Pagar fianza para salir ya ({formatARS(bailCost)})
        </label>
      </div>
    );
  }

  return (
    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5 text-xs">
      <button
        type="button"
        onClick={() => onUpdateStaged({ workBaseShift: !staged.workBaseShift })}
        className={`win95-btn w-full p-2 text-left flex justify-between items-center gap-2 ${
          staged.workBaseShift ? 'win95-btn-active' : ''
        }`}
      >
        <div>
          <div className="font-bold">Turno base legal (Esc. {game.escalafon})</div>
          <div className="text-[11px] text-[#424d66]">
            Cubre gastos ({formatARS(ECONOMY_CONFIG.baseWeeklyLivingCost)}) sin riesgo policial.
          </div>
        </div>
        <div className="text-right font-mono-num shrink-0">
          <div className="font-bold text-[#047857]">
            ~{formatARS(ECONOMY_CONFIG.wageByEscalafon[game.escalafon] ?? 145_000)}
          </div>
          <div className="text-[10px]">3 ⚡</div>
        </div>
      </button>

      <div className="text-[11px] font-bold uppercase text-[#424d66] pt-1">
        Rebusques / Misiones ({gigs.length} — escalan con tu escalafón)
      </div>

      {gigs.map((gig) => {
        const locked =
          game.escalafon < gig.minEscalafon || game.streetTier < gig.streetTierRequired;
        const selected = staged.extraGigId === gig.id;
        const energyPts = Math.max(1, Math.round(gig.energyCost / 10));
        const tagColor =
          gig.category === 'legal_hustle'
            ? 'text-[#047857]'
            : gig.isTrapGig
              ? 'text-[#b91c1c]'
              : gig.category === 'narcotics_ladder'
                ? 'text-[#7e22ce]'
                : 'text-[#b45309]';
        const tagText =
          gig.category === 'legal_hustle'
            ? 'Legal'
            : gig.isTrapGig
              ? 'Trampa'
              : gig.category === 'narcotics_ladder'
                ? `Calle T${gig.streetTierRequired + 1} · ${Math.round(gig.bustRisk.chance * 100)}%`
                : `Gris ${Math.round(gig.bustRisk.chance * 100)}%`;

        return (
          <button
            key={gig.id}
            type="button"
            disabled={locked}
            onClick={() =>
              onUpdateStaged({
                extraGigId: selected ? null : gig.id,
                ...(!selected ? { restThisWeek: false } : {}),
              })
            }
            className={`win95-btn w-full p-2 text-left flex justify-between items-start gap-2 ${
              selected ? 'win95-btn-active' : ''
            }`}
          >
            <div className="min-w-0">
              <div className="font-bold">
                <span className={`mr-1 text-[10px] uppercase ${tagColor}`}>[{tagText}]</span>
                {gig.title}
              </div>
              <div className="text-[10px] text-[#424d66] leading-snug">{gig.description}</div>
              {locked && (
                <div className="text-[10px] text-[#991b1b] font-bold mt-0.5">
                  Req. Esc. {gig.minEscalafon} / Tier calle {gig.streetTierRequired}
                </div>
              )}
            </div>
            <div className="text-right font-mono-num shrink-0">
              <div className="font-bold">
                {formatARS(gig.payout.min)}–{formatARS(gig.payout.max)}
              </div>
              <div className="text-[10px] text-[#424d66]">
                {energyPts} ⚡
                {gig.deltas.playerHeat
                  ? ` · ${gig.deltas.playerHeat > 0 ? '+' : ''}${gig.deltas.playerHeat} cob.`
                  : ''}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function CapacitarseView({
  game,
  staged,
  onUpdateStaged,
}: {
  game: GameState;
  staged: StagedDecisions;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
}) {
  const [track, setTrack] = useState<StudyTrack>('oficio');
  const nextCriteria =
    game.escalafon < 10 ? checkEscalafonCriteria(game, game.escalafon + 1) : null;
  const filtered = STUDY_CATALOG.filter((c) => c.track === track);

  return (
    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5 text-xs">
      {nextCriteria && (
        <div className="win95-inset p-2">
          <div className="font-bold mb-1">
            Próximo nivel: Esc. {game.escalafon + 1} (cumplir 2 de 3)
          </div>
          <div className="flex flex-wrap gap-1 text-[10px] font-bold">
            <span className={`px-1.5 py-0.5 border border-[#090e1d] ${nextCriteria.assetsOk ? 'bg-[#86efac]' : 'bg-white'}`}>
              {nextCriteria.assetsOk ? '✓' : '○'} Activos
            </span>
            <span className={`px-1.5 py-0.5 border border-[#090e1d] ${nextCriteria.fameOk ? 'bg-[#86efac]' : 'bg-white'}`}>
              {nextCriteria.fameOk ? '✓' : '○'} Fama/Hype
            </span>
            <span className={`px-1.5 py-0.5 border border-[#090e1d] ${nextCriteria.networkOk ? 'bg-[#86efac]' : 'bg-white'}`}>
              {nextCriteria.networkOk ? '✓' : '○'} Red/Calle
            </span>
          </div>
        </div>
      )}

      {/* 3 Track Filter Buttons */}
      <div className="grid grid-cols-3 gap-1">
        {(
          [
            { id: 'oficio', label: 'Oficios (4)' },
            { id: 'instrumento', label: 'Música (5)' },
            { id: 'carrera', label: 'Carreras (3)' },
          ] as Array<{ id: StudyTrack; label: string }>
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTrack(t.id)}
            className={`win95-btn py-1.5 text-[10px] font-bold ${
              track === t.id ? 'win95-btn-active' : ''
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {filtered.map((course) => {
        const done = game.studiesCompleted.includes(course.id);
        const active = game.activeStudyId === course.id;
        const queued = staged.enrollStudyId === course.id;
        const check = canEnrollStudy(course, game);

        return (
          <div key={course.id} className="win95-inset p-2 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold">{course.title}</div>
                <div className="text-[10px] text-[#424d66] font-mono-num">
                  {course.weeks} sem. · {formatARS(course.cost)} · {Math.round(course.weeklyEnergyCost / 10)} ⚡/sem
                </div>
              </div>
              {done ? (
                <span className="px-2 py-0.5 bg-[#047857] text-white font-bold text-[10px] shrink-0">
                  Listo
                </span>
              ) : active ? (
                <span className="px-2 py-0.5 bg-[#b45309] text-white font-bold text-[10px] shrink-0">
                  {game.activeStudyWeeksLeft} sem.
                </span>
              ) : (
                <button
                  type="button"
                  disabled={!check.ok}
                  onClick={() => onUpdateStaged({ enrollStudyId: queued ? null : course.id })}
                  className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                    queued ? 'win95-btn-active' : ''
                  }`}
                >
                  {queued ? 'Anotado ✓' : 'Cursar'}
                </button>
              )}
            </div>
            <div className="text-[10px] text-[#15803d] font-bold">★ {course.perkSummary}</div>
            {!done && !active && !check.ok && check.reason && (
              <div className="text-[10px] text-[#991b1b] font-semibold">{check.reason}</div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ContactosView({
  game,
  staged,
  onUpdateStaged,
}: {
  game: GameState;
  staged: StagedDecisions;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
}) {
  const owners = game.owners.filter((o) => o.cityId === game.activeCityId);
  const cities = getCities();
  const sponsors = SPONSOR_CATALOG.filter(
    (s) => s.cityId === 'all' || s.cityId === game.activeCityId,
  );
  const freeAgents = game.artists
    .filter((a) => isArtistUnlocked(a) && a.rosterOwnerId === null && a.stage !== 'retirado')
    .sort((a, b) => {
      const aLocal = a.homeCityId === game.activeCityId ? 0 : 1;
      const bLocal = b.homeCityId === game.activeCityId ? 0 : 1;
      if (aLocal !== bLocal) return aLocal - bLocal;
      return (b.unlockedAtWeek ?? 0) - (a.unlockedAtWeek ?? 0);
    });
  const myRoster = game.artists.filter((a) => game.signedArtistIds.includes(a.id));

  return (
    <div className="space-y-2.5 max-h-[330px] overflow-y-auto pr-0.5 text-xs">
      {/* Explanation banner */}
      <div className="win95-inset p-2 bg-[#fff8dc] text-[10px] leading-snug text-[#263047]">
        <strong>¿Para qué sirven?</strong> Con <strong>40+ Confianza</strong> un dueño te baja <strong>-15% el alquiler</strong>. Con <strong>65+</strong> te habilita locales <strong>1 escalafón antes</strong>.
      </div>

      {/* NPC Owners */}
      <div className="text-[11px] font-bold uppercase text-[#424d66]">Dueños de la plaza</div>
      {owners.map((o) => {
        const mem = o.relationshipMemory;
        const canAlly =
          o.playerTrust >= NPC_ALLIANCE_CONFIG.minTrust &&
          !mem?.allianceActive &&
          game.whiteCash >= NPC_ALLIANCE_CONFIG.cost;
        return (
          <div key={o.id} className="win95-inset p-2 space-y-1.5">
            <div className="flex justify-between items-baseline gap-1">
              <span className="font-bold">
                {o.name}
                {mem?.allianceActive && (
                  <span className="ml-1 px-1 bg-[#bfdbfe] border border-[#1d4ed8] text-[9px] text-[#1e3a8a]">
                    Aliado
                  </span>
                )}
                {!mem?.allianceActive && o.playerTrust >= 65 && (
                  <span className="ml-1 px-1 bg-[#86efac] border border-[#14532d] text-[9px]">-1 Esc.</span>
                )}
                {!mem?.allianceActive && o.playerTrust >= 40 && o.playerTrust < 65 && (
                  <span className="ml-1 px-1 bg-[#fde68a] border border-[#78350f] text-[9px]">-15% alq.</span>
                )}
              </span>
              <span className="text-[10px] text-[#424d66]">{archetypeLabel(o.archetype)}</span>
            </div>
            <div className="flex justify-between text-[10px] font-mono-num">
              <span>Confianza: <strong>{o.playerTrust}</strong></span>
              <span>Hostilidad: <strong>{o.rivalHostility}</strong></span>
              <span>Legal: <strong>{o.legalTrouble}</strong></span>
            </div>
            <div className="flex justify-between text-[9px] text-[#475569] font-mono-num">
              <span>Objetivo: <strong>{getOwnerGoalLabel(o.goal)}</strong></span>
              <span>
                Fav:{mem?.favors ?? 0} · Trai:{mem?.betrayals ?? 0}
                {mem?.truceActive ? ' · Tregua' : ''}
              </span>
            </div>
            {o.scheduledShow && o.scheduledShow.week >= game.week && (
              <div className="text-[9px] bg-[#fef3c7] border border-[#b45309] px-1.5 py-0.5 text-[#78350f] font-semibold">
                Compite Sem.{o.scheduledShow.week}: {genreLabel(o.scheduledShow.genre)} en {o.scheduledShow.venueName}
              </div>
            )}
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                disabled={game.whiteCash < ECONOMY_CONFIG.contactInviteCost}
                onClick={() =>
                  onUpdateStaged({
                    inviteOwnerId: staged.inviteOwnerId === o.id ? null : o.id,
                    mendRelationOwnerId: null,
                    sabotageOwnerId: null,
                    allyOwnerId: null,
                  })
                }
                className={`win95-btn py-1 px-1 text-[9px] font-bold ${
                  staged.inviteOwnerId === o.id ? 'win95-btn-active' : ''
                }`}
                title="Sumar +12 Confianza, -10 Hostilidad y +3 Calle"
              >
                Previa $45k · 2⚡
              </button>
              <button
                type="button"
                disabled={game.whiteCash < ECONOMY_CONFIG.mendRelationCost}
                onClick={() =>
                  onUpdateStaged({
                    mendRelationOwnerId: staged.mendRelationOwnerId === o.id ? null : o.id,
                    inviteOwnerId: null,
                    sabotageOwnerId: null,
                    allyOwnerId: null,
                  })
                }
                className={`win95-btn py-1 px-1 text-[9px] font-bold ${
                  staged.mendRelationOwnerId === o.id ? 'win95-btn-active' : ''
                }`}
              >
                Tregua $140k
              </button>
              <button
                type="button"
                disabled={game.whiteCash < ECONOMY_CONFIG.sabotageCost}
                onClick={() =>
                  onUpdateStaged({
                    sabotageOwnerId: staged.sabotageOwnerId === o.id ? null : o.id,
                    inviteOwnerId: null,
                    mendRelationOwnerId: null,
                    allyOwnerId: null,
                  })
                }
                className={`win95-btn py-1 px-1 text-[9px] font-bold ${
                  staged.sabotageOwnerId === o.id ? 'win95-btn-danger' : ''
                }`}
              >
                Apretar $95k
              </button>
            </div>
            {o.playerTrust >= NPC_ALLIANCE_CONFIG.minTrust && !mem?.allianceActive && (
              <button
                type="button"
                disabled={!canAlly}
                onClick={() =>
                  onUpdateStaged({
                    allyOwnerId: staged.allyOwnerId === o.id ? null : o.id,
                    inviteOwnerId: null,
                    mendRelationOwnerId: null,
                    sabotageOwnerId: null,
                  })
                }
                className={`win95-btn w-full py-1 text-[9px] font-bold ${
                  staged.allyOwnerId === o.id ? 'win95-btn-active' : ''
                }`}
              >
                {staged.allyOwnerId === o.id
                  ? 'Alianza lista ✓'
                  : `Cerrar alianza (${formatARS(NPC_ALLIANCE_CONFIG.cost)} · 1⚡)`}
              </button>
            )}
          </div>
        );
      })}

      {/* Sponsors */}
      <div className="text-[11px] font-bold uppercase text-[#424d66]">Auspiciantes barriales</div>
      {sponsors.map((sp) => {
        const unlocked = game.unlockedSponsorIds.includes(sp.id);
        const queued = staged.unlockSponsorId === sp.id;
        const canUnlock =
          game.whiteCash >= sp.unlockCost &&
          game.calle >= sp.minCalle &&
          game.reputacion >= sp.minReputacion &&
          game.escalafon >= (sp.minEscalafon ?? 1);
        return (
          <div key={sp.id} className="win95-inset p-2 flex justify-between items-center gap-2">
            <div className="min-w-0">
              <div className="font-bold truncate">{sp.name}</div>
              <div className="text-[10px] text-[#424d66]">
                +{formatARS(sp.bonusCash)} y +{sp.hypeBonusPct}% Hype en tus fechas
              </div>
            </div>
            {unlocked ? (
              <span className="px-1.5 py-0.5 bg-[#047857] text-white font-bold text-[10px] shrink-0">
                Activo
              </span>
            ) : (
              <button
                type="button"
                disabled={!canUnlock}
                onClick={() => onUpdateStaged({ unlockSponsorId: queued ? null : sp.id })}
                className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                  queued ? 'win95-btn-active' : ''
                }`}
              >
                {queued ? 'Elegido ✓' : formatARS(sp.unlockCost)}
              </button>
            )}
          </div>
        );
      })}

      {/* Artist Roster */}
      <div className="flex items-center justify-between">
        <div className="text-[11px] font-bold uppercase text-[#424d66]">
          Tu Roster ({myRoster.length} firmado{myRoster.length === 1 ? '' : 's'})
        </div>
        <button
          type="button"
          disabled={game.whiteCash < ARTIST_ECOSYSTEM_CONFIG.scoutCost}
          onClick={() => onUpdateStaged({ scoutArtist: !staged.scoutArtist })}
          className={`win95-btn px-1.5 py-0.5 text-[9px] font-bold ${
            staged.scoutArtist ? 'win95-btn-active' : ''
          }`}
          title="Adelanta la aparición de la próxima banda oculta en el under o sube el potencial de un emergente local"
        >
          {staged.scoutArtist ? 'Scouting ✓' : `Scouting ${formatARS(ARTIST_ECOSYSTEM_CONFIG.scoutCost)} · 1⚡`}
        </button>
      </div>
      {myRoster.length > 0 && (() => {
        const otherCities = cities.filter((c) => c.id !== game.activeCityId);
        const defaultTourCity = otherCities[0] ?? cities[0]!;
        const chosenTourCityId =
          staged.tourTargetCityId && staged.tourTargetCityId !== game.activeCityId
            ? staged.tourTargetCityId
            : defaultTourCity.id;
        const primaryArtist = myRoster[0]!;
        const partnerArtist =
          myRoster[1] ??
          game.artists.find(
            (a) =>
              a.id !== primaryArtist.id &&
              isArtistUnlocked(a) &&
              a.stage !== 'retirado' &&
              a.homeCityId === game.activeCityId,
          );
        const collabCost = partnerArtist
          ? getCollabCost(primaryArtist, partnerArtist, game.signedArtistIds)
          : 0;
        const collabOnCooldown = partnerArtist
          ? (typeof primaryArtist.lastCollabWeek === 'number' &&
              game.week - primaryArtist.lastCollabWeek < ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks) ||
            (typeof partnerArtist.lastCollabWeek === 'number' &&
              game.week - partnerArtist.lastCollabWeek < ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks)
          : false;
        const collabQueued = Boolean(
          partnerArtist &&
            staged.collabArtistIds?.[0] === primaryArtist.id &&
            staged.collabArtistIds?.[1] === partnerArtist.id,
        );

        return (
          <div className="win95-inset p-2 space-y-1.5 bg-[#dcfce7]">
            {otherCities.length > 1 && (
              <div className="flex items-center justify-between gap-1 text-[9px]">
                <span className="font-bold text-[#14532d]">Destino gira:</span>
                <select
                  aria-label="Ciudad destino de gira"
                  className="win95-inset px-1 py-0.5 text-[9px] font-bold bg-white"
                  value={chosenTourCityId}
                  onChange={(e) => {
                    const nextCityId = e.target.value as GameState['activeCityId'];
                    onUpdateStaged(
                      staged.tourArtistId
                        ? { tourTargetCityId: nextCityId }
                        : { tourTargetCityId: nextCityId },
                    );
                  }}
                >
                  {otherCities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre} ({game.cityPulse[c.id]?.demandIndex.toFixed(2) ?? '1.00'}x)
                    </option>
                  ))}
                </select>
              </div>
            )}
            {myRoster.map((a) => {
              const localPop = getArtistCityPopularity(a, game.activeCityId);
              const targetCity = cities.find((c) => c.id === chosenTourCityId) ?? defaultTourCity;
              const onTourCooldown =
                typeof a.lastTourWeek === 'number' &&
                game.week - a.lastTourWeek < ARTIST_ECOSYSTEM_CONFIG.tourCooldownWeeks;
              const tourTired = (a.energy ?? 100) < ARTIST_ECOSYSTEM_CONFIG.minEnergyToBook;
              const tourCost = getTourCost(a);
              const tourQueued = staged.tourArtistId === a.id;
              return (
                <div key={a.id} className="space-y-0.5 border-b border-dashed border-[#86efac] last:border-b-0 pb-1 last:pb-0">
                  <div className="flex justify-between text-[10px] font-bold">
                    <span>★ {a.name} ({genreLabel(a.primaryGenre)})</span>
                    <span className="font-mono-num">Regalía {formatARS(Math.round(a.cachet * 0.12))}/s</span>
                  </div>
                  <div className="flex justify-between items-center text-[9px] text-[#14532d] font-mono-num gap-1">
                    <span>
                      Pop. {localPop}% · Leal {a.fanLoyalty ?? 50}% · ⚡{a.energy ?? 100}%
                      {typeof a.contractWeeksLeft === 'number' ? ` · ${a.contractWeeksLeft}s` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={onTourCooldown || tourTired || game.whiteCash < tourCost}
                      onClick={() =>
                        onUpdateStaged({
                          tourArtistId: tourQueued ? null : a.id,
                          tourTargetCityId: tourQueued ? null : targetCity.id,
                        })
                      }
                      className={`win95-btn px-1.5 py-0.5 text-[9px] font-bold ${
                        tourQueued ? 'win95-btn-active' : ''
                      }`}
                    >
                      {onTourCooldown
                        ? 'En descanso'
                        : tourTired
                          ? 'Sin energ.'
                          : tourQueued
                            ? `Gira ${targetCity.nombre.slice(0, 5)} ✓`
                            : `Gira ${targetCity.nombre.slice(0, 6)} · 1⚡`}
                    </button>
                  </div>
                </div>
              );
            })}
            {partnerArtist && (
              <button
                type="button"
                disabled={collabOnCooldown || game.whiteCash < collabCost}
                onClick={() => {
                  const pair: [string, string] = [primaryArtist.id, partnerArtist.id];
                  onUpdateStaged({ collabArtistIds: collabQueued ? null : pair });
                }}
                className={`win95-btn w-full py-1 text-[9px] font-bold ${
                  collabQueued ? 'win95-btn-active' : ''
                }`}
              >
                {collabOnCooldown
                  ? `Colab en cooldown (${ARTIST_ECOSYSTEM_CONFIG.collabCooldownWeeks} sem.)`
                  : collabQueued
                    ? `Colab lista ✓ (${primaryArtist.name} × ${partnerArtist.name})`
                    : `Lanzar colab: ${primaryArtist.name} × ${partnerArtist.name} (${formatARS(collabCost)}) · 1⚡`}
              </button>
            )}
          </div>
        );
      })()}
      {freeAgents.map((a) => {
        const signCost = getArtistSigningCost(a, game.studiesCompleted);
        const queued = staged.signArtistId === a.id;
        return (
          <div key={a.id} className="win95-inset p-2 flex justify-between items-center gap-2">
            <div className="min-w-0">
              <div className="font-bold truncate">{a.name}</div>
              <div className="text-[10px] text-[#424d66]">
                {genreLabel(a.primaryGenre)} · -40% caché + regalías
              </div>
            </div>
            <button
              type="button"
              disabled={game.whiteCash < signCost}
              onClick={() => onUpdateStaged({ signArtistId: queued ? null : a.id })}
              className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                queued ? 'win95-btn-active' : ''
              }`}
            >
              {queued ? 'Firma ✓' : `Firmar ${formatARS(signCost)}`}
            </button>
          </div>
        );
      })}

      {/* Staff */}
      <div className="win95-inset p-2 space-y-1.5">
        <div className="font-bold text-[11px] uppercase text-[#424d66]">Tu equipo fijo</div>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>
            <input
              type="checkbox"
              className="mr-1.5"
              checked={staged.toggleLawyer ? !game.hasLawyer : game.hasLawyer}
              onChange={() => onUpdateStaged({ toggleLawyer: !staged.toggleLawyer })}
            />
            Abogado penalista
          </span>
          <span className="font-mono-num text-[11px]">{formatARS(ECONOMY_CONFIG.lawyerWeeklyRetainer)}/s</span>
        </label>
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span>
            <input
              type="checkbox"
              className="mr-1.5"
              checked={staged.toggleAccountant ? !game.hasAccountant : game.hasAccountant}
              onChange={() => onUpdateStaged({ toggleAccountant: !staged.toggleAccountant })}
            />
            Contador (comisión baja a 6%)
          </span>
          <span className="font-mono-num text-[11px]">{formatARS(ECONOMY_CONFIG.accountantWeeklyRetainer)}/s</span>
        </label>
      </div>

      {/* Travel */}
      <div className="text-[11px] font-bold uppercase text-[#424d66]">Viajar a otra plaza</div>
      <div className="grid grid-cols-2 gap-1.5">
        {cities.map((c) => {
          const current = c.id === game.activeCityId;
          const queued = staged.travelToCityId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              disabled={current || game.whiteCash < ECONOMY_CONFIG.travelCost}
              onClick={() => onUpdateStaged({ travelToCityId: queued ? null : c.id })}
              className={`win95-btn p-1.5 text-[11px] font-bold ${
                queued ? 'win95-btn-active' : ''
              }`}
            >
              {current ? `${c.nombre} (actual)` : `${c.nombre} ($85k)`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FechaView({
  game,
  staged,
  cityName,
  energyAvailable,
  onUpdateStaged,
  onDone,
}: {
  game: GameState;
  staged: StagedDecisions;
  cityName: string;
  energyAvailable: number;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
  onDone: () => void;
}) {
  const city = getCityById(game.activeCityId);
  const venues = game.venues.filter((v) => v.cityId === game.activeCityId && v.status !== 'closed');
  const artists = game.artists
    .filter((a) => isArtistVisibleToPlayer(a) && a.stage !== 'retirado')
    .sort((a, b) => {
      const aUnlocked = isArtistUnlocked(a) ? 0 : 1;
      const bUnlocked = isArtistUnlocked(b) ? 0 : 1;
      if (aUnlocked !== bUnlocked) return aUnlocked - bUnlocked;
      const aLocal = a.homeCityId === game.activeCityId ? 0 : 1;
      const bLocal = b.homeCityId === game.activeCityId ? 0 : 1;
      return aLocal - bLocal;
    });
  const firstUnlockedArtist = artists.find((a) => isArtistUnlocked(a)) ?? artists[0];
  const maxShows = getMaxWeeklyShows(game.escalafon, game.studiesCompleted);
  const bookings = staged.showBookings ?? [];
  const unlockedSponsors = SPONSOR_CATALOG.filter((s) => game.unlockedSponsorIds.includes(s.id));

  const [draftVenueId, setDraftVenueId] = useState<string>(venues[0]?.id ?? '');
  const [draftArtistId, setDraftArtistId] = useState<string>(firstUnlockedArtist?.id ?? '');
  const [draftDay, setDraftDay] = useState<ShowDay>(() => pickNextFreeShowDay(bookings));
  const [draftPromotion, setDraftPromotion] = useState<PromotionTier>('none');
  const [draftPresale, setDraftPresale] = useState<PresaleStrategy>('none');
  const [draftPriceFactor, setDraftPriceFactor] = useState<number>(1.0);

  const selectedVenue = venues.find((v) => v.id === draftVenueId) ?? venues[0];
  const selectedArtist = artists.find((a) => a.id === draftArtistId) ?? artists[0];
  const isOwned = selectedVenue ? game.ownedVenueIds.includes(selectedVenue.id) : false;
  const owner =
    selectedVenue && !isOwned ? game.owners.find((o) => o.id === selectedVenue.ownerId) : undefined;
  const isSignedArtist = selectedArtist ? game.signedArtistIds.includes(selectedArtist.id) : false;
  const rosterOwner =
    selectedArtist && selectedArtist.rosterOwnerId && selectedArtist.rosterOwnerId !== 'player'
      ? game.owners.find((o) => o.id === selectedArtist.rosterOwnerId)
      : undefined;
  const externalAgencyFee = Boolean(
    rosterOwner && !rosterOwner.relationshipMemory?.allianceActive,
  );
  const domSpec = getDominantSpecialization(game);
  const activeSpecPerk = domSpec.active ? domSpec.key : null;
  const secondarySpecPerk = domSpec.secondaryActive ? domSpec.secondaryKey : null;
  const activeSponsor = staged.sponsorId
    ? unlockedSponsors.find((s) => s.id === staged.sponsorId) ?? null
    : null;

  const sameCityShowsCount =
    bookings.filter((b) => game.venues.find((v) => v.id === b.venueId)?.cityId === game.activeCityId)
      .length + 1;
  const rivalPressurePct = computeRivalPressurePct(
    game,
    game.activeCityId,
    selectedArtist?.primaryGenre,
  );

  // Project prior shows for selected artist including already-queued bookings this week
  const projectedPriorArtistShows = selectedArtist
    ? [
        ...(selectedArtist.recentShows ?? []),
        ...bookings
          .filter((b) => b.artistId === selectedArtist.id)
          .map((b) => {
            const bv = game.venues.find((v) => v.id === b.venueId);
            return {
              week: game.week,
              cityId: bv?.cityId ?? game.activeCityId,
              venueId: b.venueId,
              attendance: bv?.capacity ?? 0,
              capacity: bv?.capacity ?? 1,
              soldOut: false,
            };
          }),
      ]
    : undefined;

  const bookCheck =
    selectedVenue && selectedArtist
      ? canBookShow(game, selectedVenue, selectedArtist, {
          promotionTier: draftPromotion,
          day: draftDay,
          existingBookings: bookings,
          activeSpecPerk,
          secondarySpecPerk,
        })
      : null;

  const forecast =
    city && selectedVenue && selectedArtist
      ? estimateShowRange({
          rngSeed: game.rngSeed,
          week: game.week,
          season: game.season,
          city,
          venue: selectedVenue,
          artist: selectedArtist,
          playerHype: game.hype,
          playerReputation: game.reputacion,
          isOwnedByPlayer: isOwned,
          ticketPriceFactor: draftPriceFactor,
          isSignedArtist,
          ownerTrust: owner?.playerTrust ?? 0,
          studiesCompleted: game.studiesCompleted,
          sponsor: bookings.length === 0 ? activeSponsor : null,
          isExhausted: energyAvailable * 10 < 20,
          promotionTier: draftPromotion,
          presaleStrategy: draftPresale,
          cityPulse: game.cityPulse[city.id] ?? null,
          rivalPressurePct,
          sameCityShowsThisWeek: sameCityShowsCount,
          activeSpecPerk,
          secondarySpecPerk,
          day: draftDay,
          priorArtistShows: projectedPriorArtistShows,
          externalAgencyFee,
        })
      : null;

  const handleAddBooking = () => {
    if (!selectedVenue || !selectedArtist || !bookCheck?.ok || bookings.length >= maxShows) return;
    const next = [
      ...bookings,
      {
        venueId: selectedVenue.id,
        artistId: selectedArtist.id,
        day: draftDay,
        ticketPriceFactor: draftPriceFactor,
        promotionTier: draftPromotion,
        presaleStrategy: draftPresale,
      },
    ];
    onUpdateStaged({ showBookings: next, showBooking: next[0] ?? null });
    setDraftDay(pickNextFreeShowDay(next));
    if (next.length >= maxShows) onDone();
  };

  return (
    <div className="space-y-2 text-xs max-h-[330px] overflow-y-auto pr-0.5">
      <div className="flex items-center justify-between text-[11px] text-[#424d66]">
        <span>
          Fechas en <strong>{cityName}</strong> (<strong>3 ⚡</strong> c/u)
        </span>
        <span className="font-mono-num font-bold text-[#111624]">
          Cupo: {bookings.length}/{maxShows}
        </span>
      </div>

      {/* Already queued bookings */}
      {bookings.length > 0 && (
        <div className="space-y-1">
          {bookings.map((b, i) => {
            const v = game.venues.find((x) => x.id === b.venueId);
            const a = game.artists.find((x) => x.id === b.artistId);
            const tags: string[] = [];
            if (b.day) tags.push(SHOW_DAY_LABELS[b.day]);
            if (b.promotionTier && b.promotionTier !== 'none') {
              tags.push(PROMOTION_TIERS[b.promotionTier]?.label ?? b.promotionTier);
            }
            if (b.presaleStrategy && b.presaleStrategy !== 'none') {
              tags.push(PRESALE_STRATEGIES[b.presaleStrategy]?.label ?? b.presaleStrategy);
            }
            if (typeof b.ticketPriceFactor === 'number' && Math.abs(b.ticketPriceFactor - 1) >= 0.01) {
              tags.push(`${Math.round(b.ticketPriceFactor * 100)}%`);
            }
            return (
              <div key={`${b.venueId}-${b.day ?? i}-${i}`} className="win95-inset px-2 py-1 bg-[#dcfce7] flex justify-between items-center text-[10px]">
                <span className="font-bold truncate">
                  #{i + 1} {a?.name ?? b.artistId} @ {v?.name ?? b.venueId}
                  {tags.length > 0 ? ` (${tags.join(' · ')})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = bookings.filter((_, idx) => idx !== i);
                    onUpdateStaged({ showBookings: next, showBooking: next[0] ?? null });
                  }}
                  className="text-[#991b1b] font-bold cursor-pointer pl-2"
                  aria-label="Quitar fecha"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {bookings.length < maxShows && (
        <>
          <div>
            <label htmlFor="v-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
              1. Local
            </label>
            <select
              id="v-select"
              className="w-full win95-inset px-2 py-1.5 text-xs font-semibold"
              value={selectedVenue?.id ?? ''}
              onChange={(e) => setDraftVenueId(e.target.value)}
            >
              {venues.map((v) => {
                const owned = game.ownedVenueIds.includes(v.id);
                const ow = !owned ? game.owners.find((o) => o.id === v.ownerId) : undefined;
                const minEsc =
                  !owned && ow && ow.playerTrust >= 65
                    ? Math.max(1, SHOW_MIN_ESCALAFON_BY_TIER[v.tier] - 1)
                    : SHOW_MIN_ESCALAFON_BY_TIER[v.tier];
                const lockTag = !owned && game.escalafon < minEsc ? ` · Req. Esc.${minEsc}` : '';
                return (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.capacity}p){owned ? ' ★ Propio' : lockTag}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="a-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
              2. Artista
            </label>
            <select
              id="a-select"
              className="w-full win95-inset px-2 py-1.5 text-xs font-semibold"
              value={selectedArtist?.id ?? ''}
              onChange={(e) => setDraftArtistId(e.target.value)}
            >
              {artists.map((a) => {
                const signed = game.signedArtistIds.includes(a.id);
                const unlocked = isArtistUnlocked(a);
                const lockHint = !unlocked ? ` · [Bloq: ${formatArtistUnlockHint(a, game.owners)}]` : '';
                const energyTag = unlocked ? ` · ⚡${a.energy ?? 100}%` : '';
                return (
                  <option key={a.id} value={a.id}>
                    {signed ? '★ ' : ''}
                    {!unlocked ? '🔒 ' : ''}
                    {a.name} · {genreLabel(a.primaryGenre)} ({formatARS(a.cachet)}){energyTag}
                    {lockHint}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <span className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
              3. Día de la fecha
            </span>
            <div className="grid grid-cols-3 gap-1">
              {SHOW_DAY_ORDER.map((day) => {
                const multPct = Math.round((SHOW_DAY_DEMAND_MULT[day] - 1) * 100);
                const tag = multPct === 0 ? '' : multPct > 0 ? ` (+${multPct}%)` : ` (${multPct}%)`;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDraftDay(day)}
                    className={`win95-btn py-1 text-[10px] font-bold ${
                      draftDay === day ? 'win95-btn-active' : ''
                    }`}
                  >
                    {SHOW_DAY_LABELS[day]}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div>
              <label htmlFor="promo-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
                Promoción / RRPP
              </label>
              <select
                id="promo-select"
                className="w-full win95-inset px-1.5 py-1 text-[10px] font-semibold"
                value={draftPromotion}
                onChange={(e) => setDraftPromotion(e.target.value as PromotionTier)}
              >
                {(Object.keys(PROMOTION_TIERS) as PromotionTier[]).map((tier) => (
                  <option key={tier} value={tier}>
                    {PROMOTION_TIERS[tier].label}
                    {PROMOTION_TIERS[tier].cost > 0
                      ? ` (${formatARS(PROMOTION_TIERS[tier].cost)})`
                      : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="presale-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
                Preventa
              </label>
              <select
                id="presale-select"
                className="w-full win95-inset px-1.5 py-1 text-[10px] font-semibold"
                value={draftPresale}
                onChange={(e) => setDraftPresale(e.target.value as PresaleStrategy)}
              >
                {(Object.keys(PRESALE_STRATEGIES) as PresaleStrategy[]).map((strat) => (
                  <option key={strat} value={strat}>
                    {PRESALE_STRATEGIES[strat].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[10px]">
            <label htmlFor="price-range" className="font-bold uppercase text-[#424d66] shrink-0">
              Precio entrada
            </label>
            <input
              id="price-range"
              type="range"
              min={0.8}
              max={1.35}
              step={0.05}
              value={draftPriceFactor}
              onChange={(e) => setDraftPriceFactor(Number(e.target.value))}
              className="flex-1"
            />
            <span className="font-mono-num font-bold w-10 text-right">
              {Math.round(draftPriceFactor * 100)}%
            </span>
          </div>

          {unlockedSponsors.length > 0 && bookings.length === 0 && (
            <div>
              <label htmlFor="s-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
                Auspiciante (opcional)
              </label>
              <select
                id="s-select"
                className="w-full win95-inset px-2 py-1.5 text-xs font-semibold"
                value={staged.sponsorId ?? ''}
                onChange={(e) => onUpdateStaged({ sponsorId: e.target.value || null })}
              >
                <option value="">Sin auspicio</option>
                {unlockedSponsors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (+{formatARS(s.bonusCash)} · +{s.hypeBonusPct}% Hype)
                  </option>
                ))}
              </select>
            </div>
          )}

          {forecast && (
            <div className="win95-inset p-2 space-y-1.5">
              <div className="flex justify-between font-bold text-[11px]">
                <span>Inversión previa</span>
                <span className="font-mono-num text-[#111624]">
                  {formatARS(forecast.upfrontCost)}
                  {(bookCheck?.priorCommittedCost ?? 0) > 0
                    ? ` (acum. ${formatARS((bookCheck?.priorCommittedCost ?? 0) + forecast.upfrontCost)})`
                    : ''}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-center font-mono-num text-[9px]">
                <div className="bg-[#f1f5f9] border border-[#94a3b8] px-1 py-0.5">
                  <div className="text-[#475569] font-bold">Conserv.</div>
                  <div className={forecast.scenarios.conservative.netProfit >= 0 ? 'text-[#047857] font-bold' : 'text-[#b91c1c] font-bold'}>
                    {formatSignedARS(forecast.scenarios.conservative.netProfit)}
                  </div>
                  <div className="text-[#475569]">{forecast.scenarios.conservative.attendance}p</div>
                </div>
                <div className="bg-[#fef3c7] border border-[#b45309] px-1 py-0.5">
                  <div className="text-[#92400e] font-bold">Probable</div>
                  <div className={forecast.scenarios.probable.netProfit >= 0 ? 'text-[#047857] font-bold' : 'text-[#b91c1c] font-bold'}>
                    {formatSignedARS(forecast.scenarios.probable.netProfit)}
                  </div>
                  <div className="text-[#78350f]">{forecast.scenarios.probable.attendance}p</div>
                </div>
                <div className="bg-[#dcfce7] border border-[#15803d] px-1 py-0.5">
                  <div className="text-[#166534] font-bold">Favorable</div>
                  <div className={forecast.scenarios.favorable.netProfit >= 0 ? 'text-[#047857] font-bold' : 'text-[#b91c1c] font-bold'}>
                    {formatSignedARS(forecast.scenarios.favorable.netProfit)}
                  </div>
                  <div className="text-[#14532d]">{forecast.scenarios.favorable.attendance}p</div>
                </div>
              </div>
              <div className="font-mono-num text-[9px] text-[#424d66]">
                Demanda plaza {Math.round(forecast.cityDemandIndex * 100)}%
                {forecast.trendBonusApplied ? ' (tendencia +10%)' : ''} · Pop. local{' '}
                {forecast.territorialPopularity}% · Alcance {Math.round(forecast.reachRate * 100)}% · Rival -
                {forecast.rivalPressurePct}% · Afinidad {Math.round(forecast.genreAffinity * 100)}%
                {forecast.repeatPenaltyPct > 0 ? ` · Desgaste rep. -${forecast.repeatPenaltyPct}%` : ''}
                {forecast.artistFatiguePct > 0 ? ` · Fatiga art. -${forecast.artistFatiguePct}%` : ''}
                {forecast.rentDiscountPct > 0 ? ` · Alq -${forecast.rentDiscountPct}%` : ''}
                {forecast.cachetDiscountPct > 0 ? ` · Caché -${forecast.cachetDiscountPct}%` : ''}
              </div>
            </div>
          )}

          {bookCheck && !bookCheck.ok && (
            <div className="bg-[#fee2e2] border-2 border-[#991b1b] px-2 py-1.5 text-[11px] font-bold text-[#7f1d1d]">
              No habilitado: {bookCheck.reason}
            </div>
          )}

          <button
            type="button"
            disabled={!bookCheck?.ok}
            onClick={handleAddBooking}
            className="win95-btn win95-btn-active w-full py-2 text-xs font-bold flex items-center justify-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Sumar fecha ({bookings.length + 1}/{maxShows})
          </button>
        </>
      )}

      {bookings.length >= maxShows && (
        <button
          type="button"
          onClick={onDone}
          className="win95-btn w-full py-1.5 text-xs font-bold"
        >
          Listo, volver al menú ✓
        </button>
      )}
    </div>
  );
}

function BarraView({
  game,
  staged,
  onUpdateStaged,
}: {
  game: GameState;
  staged: StagedDecisions;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
}) {
  const estConcession = estimateConcessionNetProfit(
    game.reputacion,
    game.barConcessions,
    game.studiesCompleted,
  );
  const maxBars = getMaxBarConcessions(game.escalafon);
  const atBarCap = game.barConcessions >= maxBars;
  const venues = game.venues.filter((v) => v.cityId === game.activeCityId);
  const lots = game.availableLots.filter((l) => l.cityId === game.activeCityId);
  const launderPreview =
    game.blackCash > 0
      ? computeLaunderNet(Math.min(game.blackCash, Math.max(400_000, Math.round(game.blackCash * 0.5))), game.hasAccountant)
      : null;

  return (
    <div className="space-y-2 max-h-[320px] overflow-y-auto pr-0.5 text-xs">
      <div className="win95-inset p-2 flex items-center justify-between gap-2">
        <div>
          <div className="font-bold">
            Barras concesionadas: {game.barConcessions}/{maxBars}
          </div>
          <div className="text-[11px] text-[#424d66] font-mono-num">
            Renta est.: {formatSignedARS(estConcession)}/sem
          </div>
        </div>
        <button
          type="button"
          disabled={atBarCap || game.whiteCash < CONCESSION_CONFIG.acquisitionCost}
          onClick={() => onUpdateStaged({ buyBarConcession: !staged.buyBarConcession })}
          className={`win95-btn px-2 py-1 text-[10px] font-bold ${
            staged.buyBarConcession ? 'win95-btn-active' : ''
          }`}
        >
          {atBarCap
            ? 'Tope esc.'
            : staged.buyBarConcession
              ? 'Sumar ✓'
              : `+1 Barra (${formatARS(CONCESSION_CONFIG.acquisitionCost)})`}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            onUpdateStaged({ takeLoanAmount: staged.takeLoanAmount ? 0 : 400_000, payDebtAmount: 0 })
          }
          className={`win95-btn p-1.5 text-[11px] font-bold ${
            staged.takeLoanAmount ? 'win95-btn-active' : ''
          }`}
        >
          Pedir $400k
        </button>
        <button
          type="button"
          disabled={game.debt <= 0 || game.whiteCash < 200_000}
          onClick={() =>
            onUpdateStaged({
              payDebtAmount: staged.payDebtAmount ? 0 : Math.min(game.debt, 200_000),
              takeLoanAmount: 0,
            })
          }
          className={`win95-btn p-1.5 text-[11px] font-bold ${
            staged.payDebtAmount ? 'win95-btn-active' : ''
          }`}
        >
          Pagar deuda $200k
        </button>
      </div>

      {/* Realistic informal cash note */}
      <div className="win95-inset p-2 bg-[#fff8dc] text-[10px] space-y-1">
        <div className="text-[#263047] leading-snug">
          Tus gastos diarios se cubren primero en efectivo. Pasar hasta{' '}
          <strong>{formatARS(ECONOMY_CONFIG.freeInformalLaunderWeeklyCap)}/sem</strong> a caja es{' '}
          <strong>0% comisión</strong>; el excedente paga {game.hasAccountant ? '6% (contador)' : '12%'}.
        </div>
        {game.blackCash > 0 && launderPreview && (
          <button
            type="button"
            onClick={() =>
              onUpdateStaged({
                launderAmount: staged.launderAmount
                  ? 0
                  : Math.min(game.blackCash, Math.max(400_000, Math.round(game.blackCash * 0.5))),
              })
            }
            className={`win95-btn w-full p-1.5 text-[10px] font-bold ${
              staged.launderAmount ? 'win95-btn-active' : ''
            }`}
          >
            {staged.launderAmount
              ? `Pasar ${formatARS(staged.launderAmount)} ✓`
              : `Pasar ${formatARS(launderPreview.netClean + launderPreview.feePaid)} (com. ${formatARS(launderPreview.feePaid)})`}
          </button>
        )}
      </div>

      <div className="text-[11px] font-bold uppercase text-[#424d66] pt-1">
        Locales y lotes en tu plaza
      </div>
      {lots.map((lot) => {
        const minLotEsc = Math.max(1, SHOW_MIN_ESCALAFON_BY_TIER[lot.tier] - 1);
        const escLocked = game.escalafon < minLotEsc;
        return (
          <div key={lot.id} className="win95-inset p-2 flex justify-between items-center gap-2">
            <div className="min-w-0">
              <div className="font-bold truncate">Lote: {lot.name}</div>
              <div className="text-[10px] text-[#424d66]">
                {lot.neighborhood} · {lot.capacity}p · {formatARS(lot.salePrice)}
              </div>
            </div>
            <button
              type="button"
              disabled={escLocked || game.whiteCash < lot.salePrice}
              onClick={() =>
                onUpdateStaged({
                  purchaseLotId: staged.purchaseLotId === lot.id ? null : lot.id,
                  purchaseVenueId: null,
                })
              }
              className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                staged.purchaseLotId === lot.id ? 'win95-btn-active' : ''
              }`}
            >
              {escLocked
                ? `Req. Esc.${minLotEsc}`
                : staged.purchaseLotId === lot.id
                  ? 'Elegido ✓'
                  : 'Comprar'}
            </button>
          </div>
        );
      })}

      {venues.map((v) => {
        const owned = game.ownedVenueIds.includes(v.id);
        const owner = !owned ? game.owners.find((o) => o.id === v.ownerId) : undefined;
        const baseMinEsc = SHOW_MIN_ESCALAFON_BY_TIER[v.tier];
        const minEsc = owner && owner.playerTrust >= 65 ? Math.max(1, baseMinEsc - 1) : baseMinEsc;
        const escLocked = !owned && game.escalafon < minEsc;
        const maintainQueued = staged.maintainVenueId === v.id;
        const permitQueued = staged.investPermitLotId === v.id;
        return (
          <div key={v.id} className="win95-inset p-2 flex flex-col gap-1.5">
            <div className="flex justify-between items-center gap-2">
              <div className="min-w-0">
                <div className="font-bold truncate">
                  {owned ? '★ ' : ''}
                  {v.name}
                </div>
                <div className="text-[10px] text-[#424d66]">
                  {v.neighborhood} · {venueStatusLabel(v.status)} · {permitLabel(v.permitStatus)}
                  {owned ? ` · Cond. ${v.condition}%` : ` · ${formatARS(v.salePrice)}`}
                </div>
              </div>
              {!owned && (
                <button
                  type="button"
                  disabled={escLocked || game.whiteCash < v.salePrice}
                  onClick={() =>
                    onUpdateStaged({
                      purchaseVenueId: staged.purchaseVenueId === v.id ? null : v.id,
                      purchaseLotId: null,
                    })
                  }
                  className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                    staged.purchaseVenueId === v.id ? 'win95-btn-active' : ''
                  }`}
                >
                  {escLocked
                    ? `Req. Esc.${minEsc}`
                    : staged.purchaseVenueId === v.id
                      ? 'Elegido ✓'
                      : 'Comprar'}
                </button>
              )}
            </div>
            {owned && (v.condition < 90 || v.permitStatus !== 'approved') && (
              <div className="flex gap-1">
                {v.condition < 90 && (
                  <button
                    type="button"
                    disabled={game.whiteCash < ECONOMY_CONFIG.venueMaintenanceCost}
                    onClick={() =>
                      onUpdateStaged({
                        maintainVenueId: maintainQueued ? null : v.id,
                      })
                    }
                    className={`win95-btn flex-1 py-1 text-[9px] font-bold ${
                      maintainQueued ? 'win95-btn-active' : ''
                    }`}
                  >
                    {maintainQueued
                      ? 'Mantenimiento ✓'
                      : `Mantener (${formatARS(ECONOMY_CONFIG.venueMaintenanceCost)})`}
                  </button>
                )}
                {v.permitStatus !== 'approved' && (
                  <button
                    type="button"
                    disabled={game.whiteCash < ECONOMY_CONFIG.permitInvestmentCost}
                    onClick={() =>
                      onUpdateStaged({
                        investPermitLotId: permitQueued ? null : v.id,
                      })
                    }
                    className={`win95-btn flex-1 py-1 text-[9px] font-bold ${
                      permitQueued ? 'win95-btn-active' : ''
                    }`}
                  >
                    {permitQueued
                      ? 'Habilitación ✓'
                      : `Habilitar (${formatARS(ECONOMY_CONFIG.permitInvestmentCost)})`}
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DiarioView({ game }: { game: GameState }) {
  const cities = getCities();
  return (
    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 text-xs">
      <div className="text-[11px] font-bold uppercase text-[#424d66]">Titulares Semana {game.week}</div>
      {game.weeklyDigest.map((hl) => (
        <div
          key={hl.id}
          className="win95-inset px-2 py-1.5 text-[11px]"
          style={{
            borderLeftWidth: '4px',
            borderLeftColor:
              hl.severity === 'critico'
                ? '#b91c1c'
                : hl.severity === 'alerta'
                  ? '#b45309'
                  : hl.severity === 'oportunidad'
                    ? '#047857'
                    : '#424d66',
          }}
        >
          {hl.text}
        </div>
      ))}

      <div className="text-[11px] font-bold uppercase text-[#424d66] pt-1">Tu perfil y equipo</div>
      {(() => {
        const spec = getDominantSpecialization(game);
        const activeChains = (game.narrativeChains ?? []).filter((c) => c.status === 'active');
        const staff: string[] = [`Mano der. (${game.rightHandLoyalty}%)`];
        if (game.hasLawyer) staff.push('Abogado');
        if (game.hasAccountant) staff.push('Contador');
        if (game.securityLevel > 0) staff.push(`Custodia N${game.securityLevel}`);
        return (
          <>
            <div className="win95-inset p-2 space-y-1 bg-[#f8fafc] text-[10px]">
              <div className="flex justify-between font-bold">
                <span>
                  Perfil: {spec.label} ({spec.score}/100)
                </span>
                <span className={spec.active ? 'text-[#047857]' : 'text-[#64748b]'}>
                  {spec.active ? 'Perk activo' : 'En desarrollo'}
                </span>
              </div>
              <div className="text-[#475569]">{spec.perkSummary}</div>
              <div className="grid grid-cols-3 gap-1 font-mono-num text-[9px] pt-0.5">
                <div className="bg-white border border-[#cbd5e1] px-1 py-0.5 text-center">
                  <div className="text-[#475569]">Magnate</div>
                  <strong>{game.specialization.magnate}</strong>
                </div>
                <div className="bg-white border border-[#cbd5e1] px-1 py-0.5 text-center">
                  <div className="text-[#475569]">Ídolo</div>
                  <strong>{game.specialization.idolo}</strong>
                </div>
                <div className="bg-white border border-[#cbd5e1] px-1 py-0.5 text-center">
                  <div className="text-[#475569]">Titiritero</div>
                  <strong>{game.specialization.titiritero}</strong>
                </div>
              </div>
              {spec.secondaryActive && spec.secondaryLabel && (
                <div className="text-[#0369a1] font-bold">
                  + Secundario activo: {spec.secondaryLabel} ({spec.secondaryScore}/100)
                </div>
              )}
              <div className="text-[#334155]">Equipo: {staff.join(' · ')}</div>
            </div>
            {activeChains.length > 0 && (
              <div className="win95-inset p-2 space-y-1 bg-[#fef3c7] text-[10px]">
                <div className="font-bold uppercase text-[9px] text-[#92400e]">
                  Historias en curso ({activeChains.length})
                </div>
                {activeChains.map((c) => (
                  <div key={c.id} className="flex justify-between text-[#78350f]">
                    <span className="truncate font-semibold">{c.title}</span>
                    <span className="font-mono-num shrink-0 pl-2">
                      Cap. {c.stage}/2 · Sem.{c.nextChapterWeek}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        );
      })()}

      <div className="text-[11px] font-bold uppercase text-[#424d66] pt-1">Pulso de las 4 plazas</div>
      <div className="grid grid-cols-1 gap-1.5">
        {cities.map((c) => {
          const pulse = game.cityPulse[c.id];
          return (
            <div key={c.id} className="win95-inset p-2">
              <div className="flex justify-between font-bold">
                <span>{c.nombre}</span>
                <span className="font-mono-num text-[11px]">
                  {pulse ? `${pulse.demandIndex.toFixed(2)}x · ${genreLabel(pulse.activeTrend)}` : '—'}
                </span>
              </div>
              {pulse && <div className="text-[10px] text-[#424d66]">{pulse.summary}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BotsLabView() {
  const [seeds, setSeeds] = useState<number>(20);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<BotProfileSummary[] | null>(null);

  const handleRun = () => {
    setRunning(true);
    setTimeout(() => {
      try {
        setResults(runAllBotSimulations(seeds, 52));
      } finally {
        setRunning(false);
      }
    }, 20);
  };

  return (
    <div className="space-y-2 max-h-[310px] overflow-y-auto pr-0.5 text-xs">
      <div className="win95-inset p-2 space-y-1.5">
        <div className="font-bold">Laboratorio de Economía (motor real)</div>
        <p className="text-[11px] text-[#424d66] m-0 leading-snug">
          Simula 5 perfiles de jugador durante 52 semanas (1 año) para detectar exploits, inflación o soft-locks.
        </p>
        <div className="flex items-center gap-1.5 pt-1">
          <select
            aria-label="Cantidad de semillas por perfil"
            value={seeds}
            onChange={(e) => setSeeds(Number(e.target.value))}
            className="win95-inset px-2 py-1 text-xs font-mono-num font-bold"
          >
            <option value={10}>10 semillas</option>
            <option value={20}>20 semillas</option>
            <option value={50}>50 semillas</option>
          </select>
          <button
            type="button"
            disabled={running}
            onClick={handleRun}
            className="win95-btn win95-btn-active flex-1 py-1.5 text-xs font-bold"
          >
            {running ? 'Simulando...' : 'Correr simulación »'}
          </button>
        </div>
      </div>

      {results && (
        <div className="space-y-1.5">
          {results.map((r) => (
            <div key={r.profile} className="win95-inset p-2 space-y-0.5">
              <div className="flex justify-between font-bold">
                <span>{r.label}</span>
                <span
                  className={`font-mono-num ${
                    r.avgNetWorth >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                  }`}
                >
                  {formatARS(r.avgNetWorth)}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 text-[10px] font-mono-num text-[#424d66]">
                <span>Máx: {formatARS(r.maxNetWorth)}</span>
                <span>Esc: {r.avgEscalafon.toFixed(1)}</span>
                <span>Arrest: {r.avgArrests.toFixed(1)}</span>
                <span className={r.softLocks > 0 ? 'text-[#b91c1c] font-bold' : 'text-[#047857] font-bold'}>
                  Soft-locks: {r.softLocks}/{r.seeds}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
