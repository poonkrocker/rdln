import { Briefcase, CalendarCheck, DollarSign, Music2, Shield, Sparkles } from 'lucide-react';
import {
  CONCESSION_CONFIG,
  ECONOMY_CONFIG,
  LEGAL_AND_ARREST_CONFIG,
  estimateConcessionNetProfit,
  getCityById,
  getExtraGigs,
  resolveShow,
} from '../engine';
import type { StagedDecisions } from '../store/useGameStore';
import type { GameState } from '../types';
import { formatARS, formatSignedARS, genreLabel } from '../utils/format';

interface ActionPlannerPanelProps {
  game: GameState;
  staged: StagedDecisions;
  onUpdateStaged: (patch: Partial<StagedDecisions>) => void;
  onAdvanceWeek: () => void;
}

export function ActionPlannerPanel({
  game,
  staged,
  onUpdateStaged,
  onAdvanceWeek,
}: ActionPlannerPanelProps) {
  const gigs = getExtraGigs();
  const cityVenues = game.venues.filter(
    (v) => v.cityId === game.activeCityId && v.status !== 'closed',
  );
  const availableArtists = game.artists.filter((a) => a.stage !== 'retirado');
  const city = getCityById(game.activeCityId);

  const selectedVenue = cityVenues.find((v) => v.id === staged.showBooking?.venueId);
  const selectedArtist = availableArtists.find((a) => a.id === staged.showBooking?.artistId);

  const showPreview =
    selectedVenue && selectedArtist && city
      ? resolveShow({
          rngSeed: game.rngSeed,
          week: game.week,
          season: game.season,
          city,
          venue: selectedVenue,
          artist: selectedArtist,
          playerHype: game.hype,
          playerReputation: game.reputacion,
          isOwnedByPlayer: game.ownedVenueIds.includes(selectedVenue.id),
          ticketPriceFactor: staged.showBooking?.ticketPriceFactor ?? 1,
        })
      : null;

  const estConcession = estimateConcessionNetProfit(game.reputacion, game.barConcessions);
  const bailCost = LEGAL_AND_ARREST_CONFIG.bailBaseCost * Math.max(1, game.prisonWeeksRemaining);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Left: Work & Rebusques */}
      <section className="tycoon-window lg:col-span-6">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <Briefcase className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Agenda Semanal: Laburo y Rebusques
          </span>
          <span className="text-[11px] font-mono-num">Energía: {game.energy}/{game.maxEnergy}</span>
        </div>

        <div className="p-3 space-y-3">
          {game.prisonWeeksRemaining > 0 ? (
            <div className="tycoon-inset p-3 space-y-2">
              <p className="text-sm font-semibold m-0">
                Estás cumpliendo detención ({game.prisonWeeksRemaining} sem. restante(s)).
              </p>
              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(staged.payBail)}
                  disabled={game.whiteCash < bailCost}
                  onChange={(e) => onUpdateStaged({ payBail: e.target.checked })}
                />
                <span>
                  Pagar fianza para salir ya ({formatARS(bailCost)})
                </span>
              </label>
            </div>
          ) : (
            <>
              <label className="tycoon-inset p-2.5 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={staged.workBaseShift}
                  onChange={(e) => onUpdateStaged({ workBaseShift: e.target.checked })}
                  className="mt-1"
                />
                <div className="text-xs">
                  <div className="font-bold">
                    Turno base legal (Escalafón {game.escalafon})
                  </div>
                  <div className="text-[#525d6b]">
                    Asegura ingreso en blanco (~{formatARS(ECONOMY_CONFIG.wageByEscalafon[game.escalafon] ?? 145_000)}) para cubrir vida semanal ({formatARS(ECONOMY_CONFIG.baseWeeklyLivingCost)}).
                  </div>
                </div>
              </label>

              <div>
                <label htmlFor="extra-gig-select" className="block text-[11px] font-bold uppercase text-[#525d6b] mb-1">
                  Extra gig / Rebusque de la semana
                </label>
                <select
                  id="extra-gig-select"
                  className="w-full tycoon-inset px-2.5 py-2 text-xs font-medium"
                  value={staged.extraGigId ?? ''}
                  onChange={(e) => onUpdateStaged({ extraGigId: e.target.value || null })}
                >
                  <option value="">Ninguno (descansar y bajar heat)</option>
                  {gigs.map((gig) => {
                    const locked =
                      game.escalafon < gig.minEscalafon ||
                      game.streetTier < gig.streetTierRequired;
                    const tag =
                      gig.category === 'legal_hustle'
                        ? '[Legal]'
                        : gig.isTrapGig
                          ? '[Trampa]'
                          : `[Riesgo ${Math.round(gig.bustRisk.chance * 100)}%]`;
                    return (
                      <option key={gig.id} value={gig.id} disabled={locked}>
                        {tag} {gig.title} ({formatARS(gig.payout.min)}–{formatARS(gig.payout.max)})
                        {locked ? ` — Req. Esc.${gig.minEscalafon}/Tier ${gig.streetTierRequired}` : ''}
                      </option>
                    );
                  })}
                </select>
                {staged.extraGigId && (
                  <p className="text-[11px] text-[#525d6b] mt-1 m-0">
                    {gigs.find((g) => g.id === staged.extraGigId)?.description}
                  </p>
                )}
              </div>

              {/* Show Booking */}
              <div className="border-t-2 border-[#d4c9b2] pt-3 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-[#182433]">
                  <Music2 className="w-3.5 h-3.5 text-[#2563eb]" aria-hidden="true" />
                  Producir una fecha / baile
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="show-venue" className="block text-[10px] font-bold uppercase text-[#525d6b] mb-0.5">
                      Local
                    </label>
                    <select
                      id="show-venue"
                      className="w-full tycoon-inset px-2 py-1.5 text-xs"
                      value={staged.showBooking?.venueId ?? ''}
                      onChange={(e) => {
                        const venueId = e.target.value;
                        if (!venueId) {
                          onUpdateStaged({ showBooking: null });
                        } else {
                          onUpdateStaged({
                            showBooking: {
                              venueId,
                              artistId:
                                staged.showBooking?.artistId ?? availableArtists[0]?.id ?? '',
                              ticketPriceFactor: staged.showBooking?.ticketPriceFactor ?? 1,
                            },
                          });
                        }
                      }}
                    >
                      <option value="">Sin fecha programada</option>
                      {cityVenues.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.name} ({v.capacity}p){game.ownedVenueIds.includes(v.id) ? ' ★' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="show-artist" className="block text-[10px] font-bold uppercase text-[#525d6b] mb-0.5">
                      Artista
                    </label>
                    <select
                      id="show-artist"
                      className="w-full tycoon-inset px-2 py-1.5 text-xs"
                      disabled={!staged.showBooking?.venueId}
                      value={staged.showBooking?.artistId ?? ''}
                      onChange={(e) => {
                        if (!staged.showBooking?.venueId) return;
                        onUpdateStaged({
                          showBooking: {
                            ...staged.showBooking,
                            artistId: e.target.value,
                          },
                        });
                      }}
                    >
                      {availableArtists.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} · {genreLabel(a.primaryGenre)} ({formatARS(a.cachet)})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {showPreview && (
                  <div className="tycoon-inset p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between font-bold">
                      <span className="flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#b45309]" aria-hidden="true" />
                        Proyección (suerte {showPreview.luckFactor.toFixed(2)}x)
                      </span>
                      <span
                        className={`font-mono-num ${
                          showPreview.netProfit >= 0 ? 'text-[#0f766e]' : 'text-[#991b1b]'
                        }`}
                      >
                        {formatSignedARS(showPreview.netProfit)}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#525d6b] font-mono-num">
                      Convocatoria: {showPreview.attendance}/{showPreview.capacity} ({Math.round(showPreview.occupancyRate * 100)}%) · Afinidad: {Math.round(showPreview.genreAffinity * 100)}%
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Right: Capital, Retainers & Advance CTA */}
      <section className="tycoon-window lg:col-span-6 flex flex-col">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <DollarSign className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Finanzas, Barras y Equipo
          </span>
        </div>

        <div className="p-3 space-y-3 flex-1">
          {/* Bar Concessions */}
          <div className="tycoon-inset p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-bold">Concesiones de barra: {game.barConcessions}</div>
              <div className="text-[#525d6b]">
                Renta semanal est.: <span className="font-mono-num font-semibold">{formatSignedARS(estConcession)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onUpdateStaged({ buyBarConcession: !staged.buyBarConcession })}
              disabled={game.whiteCash < CONCESSION_CONFIG.acquisitionCost || game.prisonWeeksRemaining > 0}
              className={`tycoon-btn px-2.5 py-1.5 text-[11px] ${
                staged.buyBarConcession ? 'tycoon-btn-primary' : ''
              }`}
            >
              {staged.buyBarConcession
                ? 'Sumar barra ✓'
                : `Comprar barra (${formatARS(CONCESSION_CONFIG.acquisitionCost)})`}
            </button>
          </div>

          {/* Debt & Launder */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="tycoon-inset p-2.5 space-y-1.5">
              <div className="font-bold">Préstamo / Deuda</div>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateStaged({
                      takeLoanAmount: staged.takeLoanAmount ? 0 : 400_000,
                      payDebtAmount: 0,
                    })
                  }
                  className={`tycoon-btn px-2 py-1 text-[11px] flex-1 ${
                    staged.takeLoanAmount ? 'tycoon-btn-primary' : ''
                  }`}
                >
                  +$400k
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
                  className={`tycoon-btn px-2 py-1 text-[11px] flex-1 ${
                    staged.payDebtAmount ? 'tycoon-btn-primary' : ''
                  }`}
                >
                  Pagar $200k
                </button>
              </div>
            </div>

            <div className="tycoon-inset p-2.5 space-y-1.5">
              <div className="font-bold">Blanqueo de caja negra</div>
              <button
                type="button"
                disabled={game.blackCash < 100_000}
                onClick={() =>
                  onUpdateStaged({
                    launderAmount: staged.launderAmount ? 0 : Math.round(game.blackCash * 0.5),
                  })
                }
                className={`tycoon-btn w-full px-2 py-1 text-[11px] ${
                  staged.launderAmount ? 'tycoon-btn-primary' : ''
                }`}
              >
                {staged.launderAmount
                  ? `Blanquear ${formatARS(staged.launderAmount)} ✓`
                  : `Blanquear 50% (${formatARS(Math.round(game.blackCash * 0.5))})`}
              </button>
            </div>
          </div>

          {/* Retainers */}
          <div className="tycoon-inset p-2.5 space-y-2 text-xs">
            <div className="font-bold flex items-center gap-1">
              <Shield className="w-3.5 h-3.5 text-[#182433]" aria-hidden="true" />
              Equipo de resguardo semanal
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={staged.toggleLawyer ? !game.hasLawyer : game.hasLawyer}
                  onChange={() => onUpdateStaged({ toggleLawyer: !staged.toggleLawyer })}
                />
                <span>
                  Abogado ({formatARS(ECONOMY_CONFIG.lawyerWeeklyRetainer)}/sem)
                </span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={staged.toggleAccountant ? !game.hasAccountant : game.hasAccountant}
                  onChange={() => onUpdateStaged({ toggleAccountant: !staged.toggleAccountant })}
                />
                <span>
                  Contador ({formatARS(ECONOMY_CONFIG.accountantWeeklyRetainer)}/sem)
                </span>
              </label>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span>Seguridad privada: nivel <strong>{game.securityLevel}/3</strong> ({formatARS(game.securityLevel * ECONOMY_CONFIG.securityWeeklyCostPerLevel)}/sem)</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  disabled={game.securityLevel <= 0}
                  onClick={() => onUpdateStaged({ securityLevelDelta: -1 })}
                  className="tycoon-btn px-2 py-0.5 text-[11px]"
                >
                  −
                </button>
                <button
                  type="button"
                  disabled={game.securityLevel >= 3}
                  onClick={() => onUpdateStaged({ securityLevelDelta: 1 })}
                  className="tycoon-btn px-2 py-0.5 text-[11px]"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 mt-auto">
            <button
              type="button"
              disabled={game.isDead}
              onClick={onAdvanceWeek}
              className="tycoon-btn tycoon-btn-primary w-full py-3 text-sm font-bold flex items-center justify-center gap-2"
            >
              <CalendarCheck className="w-4 h-4" aria-hidden="true" />
              Avanzar a Semana {game.week + 1}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
