import { BookOpen, FlaskConical, Newspaper, Settings } from 'lucide-react';
import { getCityById, getEscalafonLabel } from '../engine';
import type { GameState } from '../types';
import { seasonLabel } from '../utils/format';

interface SceneBannerProps {
  game: GameState;
  onOpenDiario: () => void;
  onOpenLibro: () => void;
  onOpenBots: () => void;
  onOpenNewGame: () => void;
}

export function SceneBanner({
  game,
  onOpenDiario,
  onOpenLibro,
  onOpenBots,
  onOpenNewGame,
}: SceneBannerProps) {
  const city = getCityById(game.activeCityId);
  const esc = getEscalafonLabel(game.escalafon);
  const useClubScene = game.escalafon >= 4 || game.ownedVenueIds.length > 0;
  const imgSrc = useClubScene ? './art/scene_club.webp' : './art/scene_cordoba.webp';

  return (
    <section className="scene-frame" aria-label="Escena actual">
      <img
        src={imgSrc}
        alt={
          useClubScene
            ? 'Interior de boliche y pista de baile nocturna'
            : 'Departamento nocturno en Córdoba con mate, termo y vista a la ciudad'
        }
      />

      {/* Subtle bottom vignette so overlapping Win95 window integrates crisply */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-14"
        style={{
          background: 'linear-gradient(180deg, rgba(13,18,38,0) 0%, rgba(13,18,38,0.88) 100%)',
        }}
      />

      {/* Top-left compact plaza/stage badge */}
      <div className="absolute top-2 left-2 bg-[#0d142ce0] border-2 border-[#04060f] px-2 py-1 rounded-[3px] shadow-[2px_2px_0_rgba(0,0,0,0.45)] max-w-[60%]">
        <div className="font-pixel text-[11px] leading-none text-[#ffd93b] truncate">
          {city?.nombre ?? game.activeCityId} · {seasonLabel(game.season)}
        </div>
        <div className="text-[10px] leading-tight text-[#d9e2ff] font-semibold truncate mt-0.5">
          Esc. {game.escalafon}: {esc.title}
        </div>
      </div>

      {/* Top-right compact utility icon buttons */}
      <div className="absolute top-2 right-2 flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenDiario}
          className="scene-pill-btn px-1.5 py-1 flex items-center gap-1 text-[10px] font-bold"
          title="Ver diario semanal y plazas"
        >
          <Newspaper className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          <span className="hidden sm:inline">Diario</span>
        </button>
        <button
          type="button"
          onClick={onOpenLibro}
          className="scene-pill-btn px-1.5 py-1 flex items-center gap-1 text-[10px] font-bold"
          title="Ver libro contable"
        >
          <BookOpen className="w-3.5 h-3.5 text-cyan-300" aria-hidden="true" />
          <span className="hidden sm:inline">Libro</span>
        </button>
        <button
          type="button"
          onClick={onOpenBots}
          className="scene-pill-btn p-1"
          title="Lab de Economía (simular bots)"
          aria-label="Abrir laboratorio de bots de economía"
        >
          <FlaskConical className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onOpenNewGame}
          className="scene-pill-btn p-1"
          title="Nueva partida / Semilla"
          aria-label="Configurar nueva partida"
        >
          <Settings className="w-3.5 h-3.5 text-slate-200" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
