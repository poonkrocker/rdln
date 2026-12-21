import { useState } from 'react';
import { ArrowLeft, CheckSquare, Square, X } from 'lucide-react';
import {
  CONCESSION_CONFIG,
  ECONOMY_CONFIG,
  LEGAL_AND_ARREST_CONFIG,
  SHOW_MIN_ESCALAFON_BY_TIER,
  STUDY_CATALOG,
  canBookShow,
  checkEscalafonCriteria,
  estimateConcessionNetProfit,
  estimateShowRange,
  getCities,
  getCityById,
  getExtraGigs,
  getMaxBarConcessions,
  runAllBotSimulations,
  type BotProfileSummary,
} from '../engine';
import type { StagedDecisions } from '../store/useGameStore';
import type { GameState } from '../types';
import {
  archetypeLabel,
  formatARS,
  formatSignedARS,
  genreLabel,
  permitLabel,
  venueStatusLabel,
} from '../utils/format';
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
  capacitarse: 'Capacitarse',
  contactos: 'Contactos y Plazas',
  fecha: 'Organizar fecha',
  barra: 'Barra y Locales',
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

  const selectedGig = staged.extraGigId
    ? gigs.find((g) => g.id === staged.extraGigId)
    : undefined;

  // Live goals for the yellow post-it note
  const estimatedIncome =
    (staged.workBaseShift ? ECONOMY_CONFIG.wageByEscalafon[game.escalafon] ?? 145_000 : 0) +
    (selectedGig ? selectedGig.payout.min : 0) +
    estimateConcessionNetProfit(game.reputacion, game.barConcessions);
  const goalCoverExpenses = estimatedIncome >= ECONOMY_CONFIG.baseWeeklyLivingCost;
  const goalAdvance = Boolean(
    staged.showBooking ||
      staged.extraGigId ||
      staged.enrollStudyId ||
      game.activeStudyId ||
      staged.buyBarConcession ||
      staged.purchaseVenueId ||
      staged.purchaseLotId,
  );
  const goalSaveEnergy = energyAvailable >= 2 || staged.restThisWeek;

  // Queued action chips so the player always sees what happens when pressing Cerrar semana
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
    const cleanTitle = selectedGig.title.split(/\s+(?:y|de|en|del|con)\s+/i)[0] ?? selectedGig.title;
    queuedChips.push({
      label: cleanTitle,
      onClear: () => onUpdateStaged({ extraGigId: null }),
    });
  }
  if (staged.showBooking) {
    const v = game.venues.find((x) => x.id === staged.showBooking?.venueId);
    queuedChips.push({
      label: `Fecha: ${v?.neighborhood ?? 'local'}`,
      onClear: () => onUpdateStaged({ showBooking: null }),
    });
  }
  if (staged.enrollStudyId) {
    queuedChips.push({
      label: 'Inscripción curso',
      onClear: () => onUpdateStaged({ enrollStudyId: null }),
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
  if (staged.travelToCityId) {
    const c = getCityById(staged.travelToCityId);
    queuedChips.push({
      label: `Viaje: ${c?.nombre ?? staged.travelToCityId}`,
      onClear: () => onUpdateStaged({ travelToCityId: null }),
    });
  }

  return (
    <section className="win95-window mx-2 -mt-5 relative z-10 flex flex-col">
      {/* Classic Royal Blue Win95 Titlebar */}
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
              : VIEW_TITLES[view]}
          </h1>
        </div>
        <div className="flex items-center gap-[3px] shrink-0" aria-hidden="true">
          <span className="win95-ctrl">_</span>
          <span className="win95-ctrl">□</span>
          <span className="win95-ctrl">×</span>
        </div>
      </div>

      {/* Body */}
      <div className="p-2.5 flex-1">
        {view === 'home' && (
          <div className="space-y-2.5">
            <div className="grid grid-cols-12 gap-2 items-start">
              {/* Left 2x3 Action Grid */}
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
                    staged.mendRelationOwnerId ||
                      staged.sabotageOwnerId ||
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
                      ...( !staged.restThisWeek ? { extraGigId: null } : {} ),
                    })
                  }
                />
                <ActionTile
                  icon={<FechaIcon className="w-9 h-9 shrink-0" />}
                  label="Organizar fecha"
                  active={Boolean(staged.showBooking)}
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
                      staged.launderAmount ||
                      staged.takeLoanAmount ||
                      staged.payDebtAmount,
                  )}
                  onClick={() => onChangeView('barra')}
                />
              </div>

              {/* Right Column: Energy box + Yellow sticky note */}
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

            {/* Queued summary bar */}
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
            onUpdateStaged={onUpdateStaged}
            onDone={() => onChangeView('home')}
          />
        )}

        {view === 'barra' && (
          <BarraView game={game} staged={staged} onUpdateStaged={onUpdateStaged} />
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
    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 text-xs">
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
        Rebusques / Extra gigs (elegí hasta 1)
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
              : 'text-[#b45309]';
        const tagText =
          gig.category === 'legal_hustle'
            ? 'Legal'
            : gig.isTrapGig
              ? 'Trampa'
              : `Riesgo ${Math.round(gig.bustRisk.chance * 100)}%`;

        return (
          <button
            key={gig.id}
            type="button"
            disabled={locked}
            onClick={() =>
              onUpdateStaged({
                extraGigId: selected ? null : gig.id,
                ...( !selected ? { restThisWeek: false } : {} ),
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
                {gig.deltas.playerHeat ? ` · ${gig.deltas.playerHeat > 0 ? '+' : ''}${gig.deltas.playerHeat} cob.` : ''}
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
  const nextCriteria =
    game.escalafon < 10 ? checkEscalafonCriteria(game, game.escalafon + 1) : null;

  return (
    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 text-xs">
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

      {STUDY_CATALOG.map((course) => {
        const done = game.studiesCompleted.includes(course.id);
        const active = game.activeStudyId === course.id;
        const queued = staged.enrollStudyId === course.id;

        return (
          <div key={course.id} className="win95-inset p-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-bold">{course.title}</div>
              <div className="text-[10px] text-[#424d66]">
                {course.weeks} sem. · {formatARS(course.cost)} · {course.description}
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
                disabled={Boolean(game.activeStudyId) || game.whiteCash < course.cost}
                onClick={() => onUpdateStaged({ enrollStudyId: queued ? null : course.id })}
                className={`win95-btn px-2 py-1 text-[10px] font-bold shrink-0 ${
                  queued ? 'win95-btn-active' : ''
                }`}
              >
                {queued ? 'Anotado ✓' : 'Cursar'}
              </button>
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

  return (
    <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-0.5 text-xs">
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
            Contador (blanquea mejor)
          </span>
          <span className="font-mono-num text-[11px]">{formatARS(ECONOMY_CONFIG.accountantWeeklyRetainer)}/s</span>
        </label>
      </div>

      {/* NPC Owners */}
      <div className="text-[11px] font-bold uppercase text-[#424d66]">Dueños de la plaza</div>
      {owners.map((o) => (
        <div key={o.id} className="win95-inset p-2 space-y-1.5">
          <div className="flex justify-between items-baseline">
            <span className="font-bold">{o.name}</span>
            <span className="text-[10px] text-[#424d66]">{archetypeLabel(o.archetype)}</span>
          </div>
          <div className="flex justify-between text-[10px] font-mono-num">
            <span>Hostilidad: <strong>{o.rivalHostility}</strong></span>
            <span>Confianza: <strong>{o.playerTrust}</strong></span>
            <span>Legal: <strong>{o.legalTrouble}</strong></span>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={game.whiteCash < ECONOMY_CONFIG.mendRelationCost}
              onClick={() =>
                onUpdateStaged({
                  mendRelationOwnerId: staged.mendRelationOwnerId === o.id ? null : o.id,
                  sabotageOwnerId: null,
                })
              }
              className={`win95-btn flex-1 py-1 text-[10px] font-bold ${
                staged.mendRelationOwnerId === o.id ? 'win95-btn-active' : ''
              }`}
            >
              Pactar ($140k)
            </button>
            <button
              type="button"
              disabled={game.whiteCash < ECONOMY_CONFIG.sabotageCost}
              onClick={() =>
                onUpdateStaged({
                  sabotageOwnerId: staged.sabotageOwnerId === o.id ? null : o.id,
                  mendRelationOwnerId: null,
                })
              }
              className={`win95-btn flex-1 py-1 text-[10px] font-bold ${
                staged.sabotageOwnerId === o.id ? 'win95-btn-danger' : ''
              }`}
            >
              Apretar ($120k)
            </button>
          </div>
        </div>
      ))}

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
  onUpdateStaged,
  onDone,
}: {
  game: GameState;
  staged: StagedDecisions;
  cityName: string;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
  onDone: () => void;
}) {
  const city = getCityById(game.activeCityId);
  const venues = game.venues.filter((v) => v.cityId === game.activeCityId && v.status !== 'closed');
  const artists = game.artists.filter((a) => a.stage !== 'retirado');

  const selectedVenue = venues.find((v) => v.id === staged.showBooking?.venueId) ?? venues[0];
  const selectedArtist = artists.find((a) => a.id === staged.showBooking?.artistId) ?? artists[0];

  const bookCheck =
    selectedVenue && selectedArtist ? canBookShow(game, selectedVenue, selectedArtist) : null;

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
          isOwnedByPlayer: game.ownedVenueIds.includes(selectedVenue.id),
        })
      : null;

  return (
    <div className="space-y-2 text-xs">
      <div className="text-[11px] text-[#424d66]">
        Elegí local y banda en <strong>{cityName}</strong> (costo: <strong>2 ⚡</strong>).
      </div>

      <div>
        <label htmlFor="v-select" className="block font-bold text-[10px] uppercase text-[#424d66] mb-0.5">
          1. Local
        </label>
        <select
          id="v-select"
          className="w-full win95-inset px-2 py-1.5 text-xs font-semibold"
          value={selectedVenue?.id ?? ''}
          onChange={(e) => {
            if (!selectedArtist) return;
            onUpdateStaged({
              showBooking: { venueId: e.target.value, artistId: selectedArtist.id },
            });
          }}
        >
          {venues.map((v) => {
            const owned = game.ownedVenueIds.includes(v.id);
            const minEsc = SHOW_MIN_ESCALAFON_BY_TIER[v.tier];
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
          onChange={(e) => {
            if (!selectedVenue) return;
            onUpdateStaged({
              showBooking: { venueId: selectedVenue.id, artistId: e.target.value },
            });
          }}
        >
          {artists.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} · {genreLabel(a.primaryGenre)} ({formatARS(a.cachet)})
            </option>
          ))}
        </select>
      </div>

      {forecast && (
        <div className="win95-inset p-2 space-y-1">
          <div className="flex justify-between font-bold text-[11px]">
            <span>Inversión previa</span>
            <span className="font-mono-num text-[#111624]">{formatARS(forecast.upfrontCost)}</span>
          </div>
          <div className="flex justify-between font-bold text-[11px]">
            <span>Rango estimado</span>
            <span
              className={`font-mono-num ${
                forecast.maxProfit < 0
                  ? 'text-[#b91c1c]'
                  : forecast.minProfit >= 0
                    ? 'text-[#047857]'
                    : 'text-[#b45309]'
              }`}
            >
              {formatSignedARS(forecast.minProfit)} a {formatSignedARS(forecast.maxProfit)}
            </span>
          </div>
          <div className="font-mono-num text-[10px] text-[#424d66]">
            Público est.: {forecast.minAttendance}–{forecast.maxAttendance}/{forecast.capacity} · Afinidad{' '}
            {Math.round(forecast.genreAffinity * 100)}%
          </div>
        </div>
      )}

      {bookCheck && !bookCheck.ok && (
        <div className="bg-[#fee2e2] border-2 border-[#991b1b] px-2 py-1.5 text-[11px] font-bold text-[#7f1d1d]">
          No habilitado: {bookCheck.reason}
        </div>
      )}

      <div className="flex gap-1.5 pt-1">
        {staged.showBooking && (
          <button
            type="button"
            onClick={() => onUpdateStaged({ showBooking: null })}
            className="win95-btn px-2.5 py-2 text-xs font-bold"
          >
            Quitar
          </button>
        )}
        <button
          type="button"
          disabled={!bookCheck?.ok}
          onClick={() => {
            if (selectedVenue && selectedArtist && bookCheck?.ok) {
              onUpdateStaged({
                showBooking: { venueId: selectedVenue.id, artistId: selectedArtist.id },
              });
              onDone();
            }
          }}
          className="win95-btn win95-btn-active flex-1 py-2 text-xs font-bold"
        >
          Confirmar fecha ✓
        </button>
      </div>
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
  const estConcession = estimateConcessionNetProfit(game.reputacion, game.barConcessions);
  const maxBars = getMaxBarConcessions(game.escalafon);
  const atBarCap = game.barConcessions >= maxBars;
  const venues = game.venues.filter((v) => v.cityId === game.activeCityId);
  const lots = game.availableLots.filter((l) => l.cityId === game.activeCityId);

  return (
    <div className="space-y-2 max-h-[300px] overflow-y-auto pr-0.5 text-xs">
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

      {game.blackCash >= 100_000 && (
        <button
          type="button"
          onClick={() =>
            onUpdateStaged({
              launderAmount: staged.launderAmount ? 0 : Math.round(game.blackCash * 0.5),
            })
          }
          className={`win95-btn w-full p-1.5 text-[11px] font-bold ${
            staged.launderAmount ? 'win95-btn-active' : ''
          }`}
        >
          {staged.launderAmount
            ? `Blanquear ${formatARS(staged.launderAmount)} ✓`
            : `Blanquear 50% en negro (${formatARS(Math.round(game.blackCash * 0.5))})`}
        </button>
      )}

      <div className="text-[11px] font-bold uppercase text-[#424d66] pt-1">
        Locales y lotes en tu plaza
      </div>
      {lots.map((lot) => (
        <div key={lot.id} className="win95-inset p-2 flex justify-between items-center gap-2">
          <div className="min-w-0">
            <div className="font-bold truncate">Lote: {lot.name}</div>
            <div className="text-[10px] text-[#424d66]">
              {lot.neighborhood} · {lot.capacity}p · {formatARS(lot.salePrice)}
            </div>
          </div>
          <button
            type="button"
            disabled={game.whiteCash < lot.salePrice}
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
            {staged.purchaseLotId === lot.id ? 'Elegido ✓' : 'Comprar'}
          </button>
        </div>
      ))}

      {venues.map((v) => {
        const owned = game.ownedVenueIds.includes(v.id);
        return (
          <div key={v.id} className="win95-inset p-2 flex justify-between items-center gap-2">
            <div className="min-w-0">
              <div className="font-bold truncate">
                {owned ? '★ ' : ''}
                {v.name}
              </div>
              <div className="text-[10px] text-[#424d66]">
                {v.neighborhood} · {venueStatusLabel(v.status)} · {permitLabel(v.permitStatus)} ·{' '}
                {formatARS(v.salePrice)}
              </div>
            </div>
            {!owned && (
              <button
                type="button"
                disabled={game.whiteCash < v.salePrice}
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
                {staged.purchaseVenueId === v.id ? 'Elegido ✓' : 'Comprar'}
              </button>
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
