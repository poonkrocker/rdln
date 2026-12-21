import { useState } from 'react';
import { Building2, Check, Flame, LandPlot, MapPin, ShieldCheck } from 'lucide-react';
import { ECONOMY_CONFIG, getCityById } from '../engine';
import type { AvailableLot, GameState, Venue } from '../types';
import { formatARS, genreLabel, permitLabel, venueStatusLabel } from '../utils/format';

interface CityMapPanelProps {
  game: GameState;
  stagedVenueId: string | null | undefined;
  stagedLotId: string | null | undefined;
  stagedPermitId: string | null | undefined;
  onToggleBuyVenue: (venueId: string) => void;
  onToggleBuyLot: (lotId: string) => void;
  onToggleInvestPermit: (venueId: string) => void;
  onSelectVenueForShow: (venueId: string) => void;
}

const NODE_POSITIONS: Array<{ x: number; y: number }> = [
  { x: 18, y: 24 },
  { x: 46, y: 18 },
  { x: 74, y: 26 },
  { x: 24, y: 56 },
  { x: 52, y: 48 },
  { x: 80, y: 54 },
  { x: 30, y: 80 },
  { x: 60, y: 78 },
  { x: 84, y: 80 },
  { x: 14, y: 74 },
  { x: 36, y: 36 },
  { x: 64, y: 38 },
  { x: 44, y: 66 },
  { x: 72, y: 66 },
];

export function CityMapPanel({
  game,
  stagedVenueId,
  stagedLotId,
  stagedPermitId,
  onToggleBuyVenue,
  onToggleBuyLot,
  onToggleInvestPermit,
  onSelectVenueForShow,
}: CityMapPanelProps) {
  const city = getCityById(game.activeCityId);
  const cityVenues = game.venues.filter((v) => v.cityId === game.activeCityId);
  const cityLots = game.availableLots.filter((l) => l.cityId === game.activeCityId);
  const [selectedId, setSelectedId] = useState<string>(cityVenues[0]?.id ?? cityLots[0]?.id ?? '');

  const selectedVenue: Venue | undefined = cityVenues.find((v) => v.id === selectedId) ?? cityVenues[0];
  const selectedLot: AvailableLot | undefined = cityLots.find((l) => l.id === selectedId);
  const isShowingLot = Boolean(selectedLot);

  const ownerName = (ownerId: string): string => {
    if (ownerId === 'player') return 'Vos (Propio)';
    return game.owners.find((o) => o.id === ownerId)?.name ?? 'NPC';
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Interactive Stylized Map */}
      <section className="tycoon-window lg:col-span-7 flex flex-col">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Mapa de {city?.nombre ?? game.activeCityId}
          </span>
          <span className="text-[11px] font-normal text-amber-100">
            {cityVenues.length} locales · {cityLots.length} lotes
          </span>
        </div>

        <div className="p-3 flex-1 flex flex-col gap-2">
          <p className="text-xs text-[#525d6b] m-0">
            {city?.tagline} — Hacé clic en un local o lote para inspeccionarlo, comprarlo o programar una fecha.
          </p>

          <div className="relative w-full aspect-[16/10] bg-[#e9dfca] border-2 border-[#182433] overflow-hidden">
            {/* Stylized avenue & river SVG backdrop */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
              aria-hidden="true"
            >
              <path d="M0 32 Q 35 28, 52 50 T 100 44" stroke="#9db9c7" strokeWidth="3.5" fill="none" opacity="0.65" />
              <path d="M12 0 L 22 100" stroke="#c8bda6" strokeWidth="1.2" strokeDasharray="3 2" />
              <path d="M50 0 L 48 100" stroke="#bfb49d" strokeWidth="1.8" />
              <path d="M0 52 L 100 48" stroke="#bfb49d" strokeWidth="1.8" />
              <path d="M0 78 L 100 72" stroke="#c8bda6" strokeWidth="1.2" strokeDasharray="3 2" />
              <rect x="6" y="8" width="88" height="84" fill="none" stroke="#a69a81" strokeWidth="0.6" strokeDasharray="2 2" />
            </svg>

            {cityVenues.map((venue, idx) => {
              const pos = NODE_POSITIONS[idx % NODE_POSITIONS.length]!;
              const isOwned = game.ownedVenueIds.includes(venue.id);
              const isSelected = !isShowingLot && selectedVenue?.id === venue.id;
              const badgeColor = isOwned
                ? '#0f766e'
                : venue.status === 'closed'
                  ? '#991b1b'
                  : venue.status === 'contested'
                    ? '#b45309'
                    : city?.ui.color_acento ?? '#2563eb';

              return (
                <button
                  key={venue.id}
                  type="button"
                  onClick={() => setSelectedId(venue.id)}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 text-[10px] font-bold border-2 border-[#182433] shadow-[2px_2px_0_rgba(24,36,51,0.3)] cursor-pointer transition-transform ${
                    isSelected ? 'scale-110 z-20 ring-2 ring-amber-400' : 'hover:scale-105 z-10'
                  }`}
                  title={`${venue.name} (${venue.neighborhood})`}
                >
                  <span
                    className="inline-block w-2 h-2 mr-1 border border-[#182433]"
                    style={{ background: badgeColor }}
                  />
                  <span className="bg-[#f7f2e7] text-[#1a222d] px-0.5">
                    {venue.neighborhood}
                  </span>
                </button>
              );
            })}

            {cityLots.map((lot, idx) => {
              const pos = NODE_POSITIONS[(cityVenues.length + idx) % NODE_POSITIONS.length]!;
              const isSelected = selectedLot?.id === lot.id;
              return (
                <button
                  key={lot.id}
                  type="button"
                  onClick={() => setSelectedId(lot.id)}
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-bold border-2 border-dashed border-[#182433] bg-[#fef3c7] text-[#78350f] shadow-[2px_2px_0_rgba(24,36,51,0.25)] cursor-pointer ${
                    isSelected ? 'scale-110 z-20 ring-2 ring-amber-500' : 'hover:scale-105 z-10'
                  }`}
                  title={`${lot.name} (Lote)`}
                >
                  Lote: {lot.neighborhood}
                </button>
              );
            })}
          </div>

          {/* Quick Legend */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#525d6b]">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-[#182433]" style={{ background: '#0f766e' }} />
              Propio
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-[#182433]" style={{ background: city?.ui.color_acento ?? '#2563eb' }} />
              NPC abierto
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-[#182433] bg-[#b45309]" />
              En disputa
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-[#182433] bg-[#991b1b]" />
              Clausurado
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 inline-block border border-dashed border-[#182433] bg-[#fef3c7]" />
              Lote disponible
            </span>
          </div>
        </div>
      </section>

      {/* Inspector Card */}
      <aside className="tycoon-window lg:col-span-5 flex flex-col">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            {isShowingLot ? (
              <LandPlot className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            ) : (
              <Building2 className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            )}
            {isShowingLot ? 'Inspector de Lote' : 'Inspector de Local'}
          </span>
        </div>

        <div className="p-3 space-y-3 flex-1">
          {!isShowingLot && selectedVenue ? (
            <>
              <div>
                <h2 className="font-editorial text-xl font-bold m-0 text-[#182433]">
                  {selectedVenue.name}
                </h2>
                <p className="text-xs text-[#525d6b] m-0 mt-0.5">
                  {selectedVenue.neighborhood} · Dueño: <strong>{ownerName(selectedVenue.ownerId)}</strong>
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Capacidad</div>
                  <div className="font-mono-num font-bold text-sm">{selectedVenue.capacity.toLocaleString('es-AR')} pers.</div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Estado / Permiso</div>
                  <div className="font-semibold">
                    {venueStatusLabel(selectedVenue.status)} · {permitLabel(selectedVenue.permitStatus)}
                  </div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Precio venta</div>
                  <div className="font-mono-num font-bold text-sm">{formatARS(selectedVenue.salePrice)}</div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Condición / Heat local</div>
                  <div className="font-mono-num font-bold text-sm flex items-center gap-1.5">
                    <span>{selectedVenue.condition}%</span>
                    <span className="text-[#991b1b] flex items-center gap-0.5">
                      <Flame className="w-3 h-3" aria-hidden="true" />
                      {selectedVenue.heat}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-xs">
                <span className="font-bold text-[#525d6b] uppercase text-[10px] block mb-1">
                  Géneros fuertes
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {selectedVenue.preferredGenres.map((g) => (
                    <span
                      key={g}
                      className="px-2 py-0.5 text-[11px] font-semibold border border-[#182433] bg-[#ebe2ce]"
                    >
                      {genreLabel(g)}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onSelectVenueForShow(selectedVenue.id)}
                  className="tycoon-btn tycoon-btn-primary py-2 px-3 text-xs"
                  disabled={selectedVenue.status === 'closed'}
                >
                  {selectedVenue.status === 'closed'
                    ? 'Local clausurado (no se puede programar)'
                    : 'Programar fecha aquí esta semana'}
                </button>

                {game.ownedVenueIds.includes(selectedVenue.id) ? (
                  selectedVenue.permitStatus !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => onToggleInvestPermit(selectedVenue.id)}
                      className="tycoon-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5"
                      disabled={game.whiteCash < ECONOMY_CONFIG.permitInvestmentCost}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      {stagedPermitId === selectedVenue.id
                        ? 'Habilitación marcada para esta semana ✓'
                        : `Tramitar habilitación (${formatARS(ECONOMY_CONFIG.permitInvestmentCost)})`}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={() => onToggleBuyVenue(selectedVenue.id)}
                    className="tycoon-btn py-2 px-3 text-xs flex items-center justify-center gap-1.5"
                    disabled={game.whiteCash < selectedVenue.salePrice}
                  >
                    {stagedVenueId === selectedVenue.id && <Check className="w-3.5 h-3.5 text-[#0f766e]" aria-hidden="true" />}
                    {stagedVenueId === selectedVenue.id
                      ? 'Compra marcada para este turno'
                      : `Comprar local (${formatARS(selectedVenue.salePrice)})`}
                  </button>
                )}
              </div>
            </>
          ) : selectedLot ? (
            <>
              <div>
                <h2 className="font-editorial text-xl font-bold m-0 text-[#182433]">
                  {selectedLot.name}
                </h2>
                <p className="text-xs text-[#525d6b] m-0 mt-0.5">
                  Lote en {selectedLot.neighborhood} · Tier {selectedLot.tier}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Capacidad estimada</div>
                  <div className="font-mono-num font-bold text-sm">{selectedLot.capacity.toLocaleString('es-AR')} pers.</div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Precio lote</div>
                  <div className="font-mono-num font-bold text-sm">{formatARS(selectedLot.salePrice)}</div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Avance permiso</div>
                  <div className="font-mono-num font-bold text-sm">{selectedLot.permitProgress}%</div>
                </div>
                <div className="tycoon-inset p-2">
                  <div className="text-[10px] uppercase font-bold text-[#525d6b]">Acústica / Fricción</div>
                  <div className="font-mono-num font-bold text-sm">
                    {selectedLot.soundproofing}% / {Math.round(selectedLot.neighborFriction * 100)}%
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onToggleBuyLot(selectedLot.id)}
                className="tycoon-btn tycoon-btn-primary w-full py-2 px-3 text-xs"
                disabled={game.whiteCash < selectedLot.salePrice}
              >
                {stagedLotId === selectedLot.id
                  ? 'Compra de lote marcada para este turno ✓'
                  : `Comprar lote (${formatARS(selectedLot.salePrice)})`}
              </button>
            </>
          ) : (
            <p className="text-sm text-[#525d6b]">Seleccioná un local o lote en el mapa.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
