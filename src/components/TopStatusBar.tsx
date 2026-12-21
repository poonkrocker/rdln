import { AlertTriangle, Crown, Flame, MapPin, RotateCcw, ShieldAlert } from 'lucide-react';
import { computePowerIndex, getCityById, getEscalafonLabel, getMonthForWeek } from '../engine';
import type { GameState } from '../types';
import { formatARS, seasonLabel } from '../utils/format';

interface TopStatusBarProps {
  game: GameState;
  onOpenNewGame: () => void;
  onOpenAmbushModal: () => void;
}

export function TopStatusBar({
  game,
  onOpenNewGame,
  onOpenAmbushModal,
}: TopStatusBarProps) {
  const city = getCityById(game.activeCityId);
  const esc = getEscalafonLabel(game.escalafon);
  const powerIndex = computePowerIndex(game);
  const month = getMonthForWeek(game.week);

  return (
    <header className="tycoon-window overflow-hidden">
      <div
        className="tycoon-titlebar"
        style={{
          background: city
            ? `linear-gradient(180deg, #27374d 0%, #182433 100%)`
            : undefined,
          borderBottomColor: city?.ui.color_acento ?? '#182433',
          borderBottomWidth: '3px',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Crown className="w-4 h-4 shrink-0 text-amber-400" aria-hidden="true" />
          <h1 className="text-sm sm:text-base font-bold tracking-wide truncate m-0">
            El Rey de la Noche
          </h1>
          <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono-num bg-white/10 px-2 py-0.5 rounded-sm">
            <MapPin className="w-3 h-3" aria-hidden="true" />
            {city?.nombre ?? game.activeCityId}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono-num text-[11px] text-amber-200">
            Año {game.year} · Mes {month} · Sem. {game.week} ({seasonLabel(game.season)})
          </span>
          <button
            type="button"
            onClick={onOpenNewGame}
            className="tycoon-btn text-[11px] px-2 py-1 flex items-center gap-1"
            title="Nueva partida / Semilla"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span className="hidden sm:inline">Partida</span>
          </button>
        </div>
      </div>

      {game.ambushWarningActive && !game.isDead && (
        <div className="bg-[#991b1b] text-[#fdf2f2] px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b-2 border-[#450a0a]">
          <div className="flex items-center gap-2 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              ALERTA DE EMBOSCADA: Te queda 1 semana para responder o corrés riesgo de ajuste fatal.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenAmbushModal}
            className="tycoon-btn text-xs px-2.5 py-1 text-[#991b1b] font-bold"
          >
            Responder ahora
          </button>
        </div>
      )}

      {game.prisonWeeksRemaining > 0 && !game.isDead && (
        <div className="bg-[#92400e] text-[#fffbeb] px-3 py-1.5 flex items-center gap-2 text-xs font-semibold border-b-2 border-[#451a03]">
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            Detenido — {game.prisonWeeksRemaining} semana(s) restante(s). Podés avanzar el turno o pagar fianza en el planificador.
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 p-2.5 bg-[#f7f2e7]">
        <StatCell
          label="Caja Blanca"
          value={formatARS(game.whiteCash)}
          tone={game.whiteCash < 0 ? 'danger' : 'good'}
        />
        <StatCell
          label="Caja Negra"
          value={formatARS(game.blackCash)}
          tone={game.blackCash > 0 ? 'amber' : 'neutral'}
        />
        <StatCell
          label="Deuda (4%/sem)"
          value={formatARS(game.debt)}
          tone={game.debt > 0 ? 'danger' : 'neutral'}
        />
        <StatCell
          label={`Esc. ${game.escalafon} · ${esc.stage}`}
          value={esc.title}
          compact
        />
        <StatCell
          label="Poder / Rep / Calle"
          value={`${powerIndex} / ${game.reputacion} / ${game.calle}`}
          tone="neutral"
        />
        <div className="tycoon-inset px-2.5 py-1.5 flex flex-col justify-between">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-bold text-[#525d6b]">
            <span className="flex items-center gap-1">
              <Flame className="w-3 h-3 text-[#b45309]" aria-hidden="true" />
              Heat Jugador
            </span>
            <span className="font-mono-num text-[#1a222d]">{game.playerHeat}/100</span>
          </div>
          <div className="meter-track mt-1">
            <div
              className="meter-fill"
              style={{
                width: `${game.playerHeat}%`,
                background:
                  game.playerHeat >= 80
                    ? '#991b1b'
                    : game.playerHeat >= 50
                      ? '#d97706'
                      : '#0f766e',
              }}
            />
          </div>
        </div>
      </div>
    </header>
  );
}

function StatCell({
  label,
  value,
  tone = 'neutral',
  compact = false,
}: {
  label: string;
  value: string;
  tone?: 'neutral' | 'good' | 'amber' | 'danger';
  compact?: boolean;
}) {
  const colorClass =
    tone === 'good'
      ? 'text-[#0f766e]'
      : tone === 'amber'
        ? 'text-[#92400e]'
        : tone === 'danger'
          ? 'text-[#991b1b]'
          : 'text-[#1a222d]';

  return (
    <div className="tycoon-inset px-2.5 py-1.5 min-w-0">
      <div className="text-[10px] uppercase tracking-wider font-bold text-[#525d6b] truncate">
        {label}
      </div>
      <div
        className={`${compact ? 'text-xs leading-tight mt-0.5 font-semibold' : 'font-mono-num text-sm font-bold'} ${colorClass} truncate`}
      >
        {value}
      </div>
    </div>
  );
}
