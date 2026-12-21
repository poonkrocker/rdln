import { AlertTriangle, ShieldAlert } from 'lucide-react';
import type { GameState } from '../types';
import { formatARS } from '../utils/format';
import {
  BoltIcon,
  BusinessIcon,
  CalleIcon,
  CashIcon,
  CitySkylineSvg,
  CopAvatarIcon,
  HypeIcon,
  PatrolCarIcon,
  ReputationIcon,
  TalentoIcon,
} from './PixelIcons';

interface GameHudProps {
  game: GameState;
  energyAvailable: number;
  energyCommitted: number;
  onOpenAmbushModal: () => void;
}

export function GameHud({
  game,
  energyAvailable,
  energyCommitted,
  onOpenAmbushModal,
}: GameHudProps) {
  const heatPercent = Math.max(0, Math.min(100, game.playerHeat));

  return (
    <header className="p-2 pb-1.5 space-y-1.5 bg-[#0d1226]">
      {/* Row 1: Cash + Energy segments + City skyline */}
      <div className="flex items-stretch gap-1.5">
        <div className="hud-box px-2 py-1 flex items-center gap-1.5 min-w-0 flex-[1.15]">
          <CashIcon className="w-7 h-5 shrink-0" />
          <div className="min-w-0">
            <div className="font-pixel text-[10px] leading-none text-[#cbd8ff]">Plata</div>
            <div
              className={`font-mono-num font-bold text-sm leading-tight truncate ${
                game.whiteCash < 0 ? 'text-[#ff8585]' : 'text-white'
              }`}
            >
              {formatARS(game.whiteCash)}
            </div>
          </div>
        </div>

        <div className="hud-box px-2 py-1 flex flex-col justify-between flex-[1.35] min-w-0">
          <div className="flex items-center gap-1">
            <BoltIcon className="w-3.5 h-4 shrink-0" />
            <span className="font-pixel text-[11px] leading-none text-white">Energía</span>
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <div className="flex gap-[2px] flex-1" aria-label={`Energía disponible ${energyAvailable} de 10`}>
              {Array.from({ length: 10 }, (_, idx) => {
                const isRemaining = idx < energyAvailable;
                const isCommitted = !isRemaining && idx < energyAvailable + energyCommitted;
                return (
                  <span
                    key={idx}
                    className={`energy-seg ${
                      isRemaining ? 'energy-seg-active' : isCommitted ? 'energy-seg-used' : ''
                    }`}
                  />
                );
              })}
            </div>
            <span className="font-mono-num font-bold text-[11px] text-white shrink-0">
              {energyAvailable}/10
            </span>
          </div>
        </div>

        <div className="hidden xs:flex sm:flex items-end justify-center shrink-0">
          <CitySkylineSvg className="w-14 h-10" />
        </div>
      </div>

      {/* Row 2: 5 Stat Boxes */}
      <div className="grid grid-cols-5 gap-1">
        <HudStat icon={<CalleIcon className="w-4 h-4" />} label="Calle" value={game.calle} />
        <HudStat
          icon={<TalentoIcon className="w-4 h-4" />}
          label="Talento"
          value={game.specialization.idolo}
        />
        <HudStat
          icon={<BusinessIcon className="w-4 h-4" />}
          label="Negocios"
          value={game.specialization.magnate}
        />
        <HudStat
          icon={<ReputationIcon className="w-4 h-4" />}
          label="Reput."
          value={game.reputacion}
        />
        <HudStat icon={<HypeIcon className="w-4 h-4" />} label="Hype" value={game.hype} />
      </div>

      {/* Row 3: Cobanímetro */}
      <div className="hud-box px-2 py-1 flex items-center gap-2">
        <CopAvatarIcon className="w-10 h-10 shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2 mb-0.5">
            <span className="font-pixel text-sm leading-none text-white tracking-wide">
              Cobanímetro
            </span>
            <span className="font-mono-num text-[10px] text-[#cbd8ff]">{heatPercent}/100</span>
          </div>
          <div
            className="cobanimetro-track"
            role="meter"
            aria-label="Cobanímetro (exposición policial)"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={heatPercent}
          >
            <div className="cobanimetro-pointer" style={{ left: `${heatPercent}%` }} />
          </div>
          <div className="flex justify-between text-[10px] font-bold leading-none mt-1">
            <span className="text-[#5eead4]">Tranquilo</span>
            <span className="text-[#f472b6]">Complicado</span>
          </div>
        </div>
        <PatrolCarIcon className="w-12 h-8 shrink-0" />
      </div>

      {/* Optional compact alert strips only when relevant */}
      {(game.blackCash > 0 || game.debt > 0) && (
        <div className="flex flex-wrap gap-1.5 px-0.5 text-[10px] font-mono-num font-bold">
          {game.blackCash > 0 && (
            <span className="px-2 py-0.5 bg-[#2d1f05] text-[#fcd34d] border border-[#b45309] rounded-sm">
              En negro: {formatARS(game.blackCash)}
            </span>
          )}
          {game.debt > 0 && (
            <span className="px-2 py-0.5 bg-[#2d0b0b] text-[#fca5a5] border border-[#991b1b] rounded-sm">
              Deuda: {formatARS(game.debt)} (4%/sem)
            </span>
          )}
        </div>
      )}

      {game.ambushWarningActive && !game.isDead && (
        <button
          type="button"
          onClick={onOpenAmbushModal}
          className="w-full px-2.5 py-1.5 bg-[#991b1b] hover:bg-[#b91c1c] text-white border-2 border-[#04060f] text-xs font-bold flex items-center justify-between gap-2 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
            EMBOSCADA: te queda 1 semana
          </span>
          <span className="underline text-amber-200 shrink-0">Responder »</span>
        </button>
      )}

      {game.prisonWeeksRemaining > 0 && !game.isDead && (
        <div className="w-full px-2.5 py-1 bg-[#92400e] text-[#fffbeb] border-2 border-[#04060f] text-[11px] font-bold flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Detenido: {game.prisonWeeksRemaining} sem. restante(s) — podés pagar fianza en Laburar.
        </div>
      )}
    </header>
  );
}

function HudStat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="hud-box px-1 py-1 flex flex-col items-center justify-center text-center min-w-0">
      <div className="flex items-center justify-center gap-0.5 leading-none">
        {icon}
        <span className="font-mono-num font-bold text-xs text-white">{value}</span>
      </div>
      <span className="text-[9px] font-bold text-[#cbd8ff] leading-tight mt-0.5 truncate w-full">
        {label}
      </span>
    </div>
  );
}
