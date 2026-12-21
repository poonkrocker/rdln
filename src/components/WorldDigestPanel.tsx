import { Compass, Newspaper, TrendingUp } from 'lucide-react';
import { ECONOMY_CONFIG, getCities } from '../engine';
import type { CityId, GameState } from '../types';
import { formatARS, formatSignedARS, genreLabel } from '../utils/format';

interface WorldDigestPanelProps {
  game: GameState;
  stagedTravelCityId: CityId | null | undefined;
  onToggleTravel: (cityId: CityId) => void;
}

export function WorldDigestPanel({
  game,
  stagedTravelCityId,
  onToggleTravel,
}: WorldDigestPanelProps) {
  const cities = getCities();
  const report = game.lastShowReport;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Newspaper Digest */}
      <section className="tycoon-window lg:col-span-7">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <Newspaper className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            La Noche Hoy — Boletín Semanal
          </span>
          <span className="text-[11px] font-mono-num">Sem. {game.week}</span>
        </div>

        <div className="p-3 space-y-2">
          {game.weeklyDigest.map((item) => {
            const borderColor =
              item.severity === 'critico'
                ? '#991b1b'
                : item.severity === 'alerta'
                  ? '#b45309'
                  : item.severity === 'oportunidad'
                    ? '#0f766e'
                    : '#525d6b';
            return (
              <article
                key={item.id}
                className="tycoon-inset px-3 py-2 text-sm flex items-start gap-2.5"
                style={{ borderLeftWidth: '4px', borderLeftColor: borderColor }}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider shrink-0 mt-0.5 text-[#525d6b]">
                  {item.severity}
                </span>
                <p className="m-0 leading-snug text-[#1a222d]">{item.text}</p>
              </article>
            );
          })}

          {report && (
            <div className="mt-3 tycoon-inset p-3 border-2 border-[#182433]">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="font-editorial text-lg font-bold m-0 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#0f766e]" aria-hidden="true" />
                  Última fecha: {report.artistName}
                </h3>
                <span
                  className={`font-mono-num font-bold text-sm ${
                    report.netProfit >= 0 ? 'text-[#0f766e]' : 'text-[#991b1b]'
                  }`}
                >
                  {formatSignedARS(report.netProfit)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono-num">
                <div>
                  <span className="block text-[10px] uppercase text-[#525d6b] font-sans font-bold">Convocatoria</span>
                  {report.attendance}/{report.capacity} ({Math.round(report.occupancyRate * 100)}%)
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-[#525d6b] font-sans font-bold">Suerte</span>
                  {report.luckFactor.toFixed(2)}x
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-[#525d6b] font-sans font-bold">Taquilla + Barra</span>
                  {formatARS(report.ticketRevenue + report.barRevenue)}
                </div>
                <div>
                  <span className="block text-[10px] uppercase text-[#525d6b] font-sans font-bold">Costos</span>
                  {formatARS(report.rentCost + report.securityCost + report.artistCachet)}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4-City Circuit */}
      <section className="tycoon-window lg:col-span-5">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Circuito de Plazas ({cities.length})
          </span>
        </div>

        <div className="p-3 space-y-2.5">
          {cities.map((city) => {
            const isActive = city.id === game.activeCityId;
            const pulse = game.cityPulse[city.id];
            const isTraveling = stagedTravelCityId === city.id;
            return (
              <div
                key={city.id}
                className={`tycoon-inset p-2.5 space-y-1.5 ${
                  isActive ? 'border-2 border-[#182433] bg-[#fefcf5]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 inline-block border border-[#182433]"
                      style={{ background: city.ui.color_acento }}
                    />
                    <span className="font-bold text-sm">{city.nombre}</span>
                    <span className="text-[11px] text-[#525d6b]">{city.region}</span>
                  </div>
                  {isActive ? (
                    <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 bg-[#182433] text-[#f7f2e7]">
                      Actual
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleTravel(city.id)}
                      disabled={game.whiteCash < ECONOMY_CONFIG.travelCost || game.prisonWeeksRemaining > 0}
                      className={`tycoon-btn px-2 py-0.5 text-[11px] ${
                        isTraveling ? 'tycoon-btn-primary' : ''
                      }`}
                    >
                      {isTraveling ? 'Viaje marcado ✓' : `Viajar (${formatARS(ECONOMY_CONFIG.travelCost)})`}
                    </button>
                  )}
                </div>
                {pulse && (
                  <p className="text-xs text-[#525d6b] m-0">
                    Demanda <strong className="font-mono-num">{pulse.demandIndex.toFixed(2)}x</strong> · Tendencia: <strong>{genreLabel(pulse.activeTrend)}</strong> — {pulse.summary}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
