import { useState } from 'react';
import { Building2, MapPin, X } from 'lucide-react';
import { SHOW_MIN_ESCALAFON_BY_TIER, getCityById } from '../engine';
import type { GameState, Venue } from '../types';
import { formatARS, permitLabel, venueStatusLabel } from '../utils/format';

interface CordobaMapViewProps {
  game: GameState;
  onSelectVenueForShow: (venueId: string) => void;
  onSelectVenueToBuy: (venueId: string) => void;
}

const VENUE_PINS: Record<string, { x: number; y: number; zone: string }> = {
  cba_bar_esquina_alberdi: { x: 24, y: 27, zone: 'Alberdi' },
  cba_patio_alberdi: { x: 37, y: 21, zone: 'Alberdi' },
  cba_sala_centro: { x: 52, y: 40, zone: 'Centro' },
  cba_terraza_nuevacba: { x: 79, y: 63, zone: 'Nueva Córdoba' },
  cba_galpon_gral_paz: { x: 85, y: 36, zone: 'Gral. Paz' },
  cba_club_sanvicente: { x: 77, y: 22, zone: 'San Vicente' },
  cba_salon_la_fragua: { x: 46, y: 18, zone: 'Alta Córdoba' },
  cba_monumental_sur: { x: 62, y: 82, zone: 'Zona Sur' },
  cba_arena_circunvalacion: { x: 84, y: 80, zone: 'Circunvalación' },
  cba_patio_del_piquete: { x: 18, y: 66, zone: 'Villa Retiro' },
  cba_club_las_flores: { x: 36, y: 80, zone: 'Las Flores' },
};

const FALLBACK_PINS = [
  { x: 25, y: 28 },
  { x: 55, y: 42 },
  { x: 76, y: 62 },
  { x: 30, y: 70 },
  { x: 72, y: 24 },
];

export function CordobaMapView({
  game,
  onSelectVenueForShow,
  onSelectVenueToBuy,
}: CordobaMapViewProps) {
  const city = getCityById(game.activeCityId);
  const venues = game.venues.filter((v) => v.cityId === game.activeCityId);
  const isCordoba = game.activeCityId === 'cordoba';
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selectedVenue: Venue | undefined = venues.find((v) => v.id === selectedId);
  const owner = selectedVenue
    ? game.owners.find((o) => o.id === selectedVenue.ownerId)
    : undefined;
  const isOwned = selectedVenue ? game.ownedVenueIds.includes(selectedVenue.id) : false;
  const trustDiscount = !isOwned && owner && owner.playerTrust >= 40;
  const minEsc = selectedVenue
    ? !isOwned && owner && owner.playerTrust >= 65
      ? Math.max(1, SHOW_MIN_ESCALAFON_BY_TIER[selectedVenue.tier] - 1)
      : SHOW_MIN_ESCALAFON_BY_TIER[selectedVenue.tier]
    : 1;

  return (
    <div className="space-y-2">
      <div className="relative w-full aspect-[4/4.3] bg-[#0b0f2a] border-2 border-[#090e1d] overflow-hidden rounded-[2px]">
        {isCordoba ? (
          <img
            src="./art/map_cordoba.webp"
            alt="Mapa isométrico nocturno de Córdoba con Alberdi, Centro y Nueva Córdoba"
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-[#cbd8ff]"
            style={{
              backgroundImage:
                'radial-gradient(rgba(25,227,255,0.2) 1px, transparent 1px), linear-gradient(180deg, #0b0f2a 0%, #192252 100%)',
              backgroundSize: '18px 18px, 100% 100%',
            }}
          >
            <MapPin className="w-8 h-8 text-[#ff2e93] mb-1" aria-hidden="true" />
            <div className="font-pixel text-base text-[#ffd23f]">{city?.nombre}</div>
            <div className="text-[11px] opacity-80">{city?.tagline}</div>
          </div>
        )}

        {/* Neighborhood labels on Córdoba map */}
        {isCordoba && (
          <>
            <span className="map-zone-tag" style={{ left: '19%', top: '11%' }}>
              ALBERDI
            </span>
            <span className="map-zone-tag" style={{ left: '47%', top: '53%' }}>
              CENTRO
            </span>
            <span className="map-zone-tag" style={{ left: '72%', top: '52%' }}>
              NVA. CBA
            </span>
          </>
        )}

        {/* Clickable Venue Pins */}
        {venues.map((v, idx) => {
          const pin = VENUE_PINS[v.id] ?? FALLBACK_PINS[idx % FALLBACK_PINS.length]!;
          const active = selectedId === v.id;
          const owned = game.ownedVenueIds.includes(v.id);
          const color = owned
            ? '#16d96f'
            : v.status === 'closed'
              ? '#ef4444'
              : v.tier === 'micro'
                ? '#ffd23f'
                : '#19e3ff';
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedId(v.id)}
              style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[9px] font-bold border-2 border-[#090e1d] shadow-[2px_2px_0_rgba(0,0,0,0.65)] cursor-pointer transition-transform ${
                active ? 'scale-115 z-20 ring-2 ring-[#ff2e93]' : 'hover:scale-105 z-10'
              }`}
              title={v.name}
            >
              <span
                className="inline-block w-2 h-2 mr-1 border border-[#090e1d]"
                style={{ background: color }}
              />
              <span className="bg-[#f8fafc] text-[#090e1d] px-0.5">
                {v.tier === 'micro' ? '🍺' : owned ? '★' : '♪'}
              </span>
            </button>
          );
        })}

        {/* Floating Win95 Venue Tooltip Card (inspired by Mockup #3 "Bar El Galpón") */}
        {selectedVenue && (
          <div className="absolute inset-x-2 bottom-2 z-30 win95-window text-[11px] overflow-hidden">
            <div className="win95-titlebar py-1 px-2">
              <span className="font-pixel text-xs flex items-center gap-1 truncate">
                <Building2 className="w-3.5 h-3.5 text-[#ffd23f] shrink-0" aria-hidden="true" />
                {selectedVenue.name}
              </span>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="win95-ctrl cursor-pointer"
                aria-label="Cerrar detalle del local"
              >
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </div>
            <div className="p-2 space-y-1.5 bg-[#e6eaf3]">
              <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 font-mono-num text-[10px]">
                <span>
                  Cap.: <strong>{selectedVenue.capacity} pers.</strong>
                </span>
                <span>
                  Estado: <strong>{venueStatusLabel(selectedVenue.status)}</strong>
                </span>
                <span>
                  Barrio: <strong>{selectedVenue.neighborhood}</strong>
                </span>
                <span>
                  Permiso: <strong>{permitLabel(selectedVenue.permitStatus)}</strong>
                </span>
              </div>
              <div className="text-[10px] text-[#334155]">
                {isOwned ? (
                  <strong className="text-[#047857]">★ Local propio</strong>
                ) : (
                  <>
                    Dueño: <strong>{owner?.name ?? 'NPC'}</strong> · Req. Esc.{minEsc}
                    {trustDiscount && (
                      <span className="ml-1 px-1 bg-[#86efac] border border-[#14532d] font-bold">
                        -15% alq.
                      </span>
                    )}
                  </>
                )}
              </div>
              <div className="flex gap-1.5 pt-0.5">
                <button
                  type="button"
                  disabled={selectedVenue.status === 'closed'}
                  onClick={() => onSelectVenueForShow(selectedVenue.id)}
                  className="win95-btn bg-[#ffd23f] flex-1 py-1 text-[10px] font-bold"
                  style={{ background: 'linear-gradient(180deg, #ffe57f 0%, #f5b700 100%)' }}
                >
                  PROGRAMAR FECHA
                </button>
                {!isOwned && (
                  <button
                    type="button"
                    disabled={game.escalafon < minEsc || game.whiteCash < selectedVenue.salePrice}
                    onClick={() => onSelectVenueToBuy(selectedVenue.id)}
                    className="win95-btn px-2 py-1 text-[10px] font-bold"
                  >
                    {game.escalafon < minEsc
                      ? `Req. Esc.${minEsc}`
                      : `Comprar (${formatARS(selectedVenue.salePrice)})`}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-[#334155] font-semibold px-0.5">
        <span>🟡 Micro (Esc.1)</span>
        <span>🔵 Local NPC</span>
        <span>🟢 Propio</span>
        <span>🔴 Clausurado</span>
      </div>
    </div>
  );
}
