import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Skull, Sparkles } from 'lucide-react';
import { LEGAL_AND_ARREST_CONFIG } from '../engine';
import type { AmbushResponse, CityId, GameState } from '../types';
import { formatARS } from '../utils/format';

interface EventModalProps {
  game: GameState;
  showNewGame: boolean;
  showAmbush: boolean;
  onCloseNewGame: () => void;
  onCloseAmbush: () => void;
  onChooseEventOption: (optionId: string) => void;
  onResolveAmbush: (response: AmbushResponse) => void;
  onResetGame: (seed?: number, cityId?: CityId) => void;
}

export function EventModal({
  game,
  showNewGame,
  showAmbush,
  onCloseNewGame,
  onCloseAmbush,
  onChooseEventOption,
  onResolveAmbush,
  onResetGame,
}: EventModalProps) {
  const eventDialogRef = useRef<HTMLDialogElement>(null);
  const ambushDialogRef = useRef<HTMLDialogElement>(null);
  const deadDialogRef = useRef<HTMLDialogElement>(null);
  const newGameDialogRef = useRef<HTMLDialogElement>(null);

  const [seedInput, setSeedInput] = useState(String(game.rngSeed));
  const [cityInput, setCityInput] = useState<CityId>(game.activeCityId);

  useEffect(() => {
    const dlg = eventDialogRef.current;
    if (!dlg) return;
    if (game.pendingEvent && !game.isDead && !dlg.open) {
      dlg.showModal();
    } else if ((!game.pendingEvent || game.isDead) && dlg.open) {
      dlg.close();
    }
  }, [game.pendingEvent, game.isDead]);

  useEffect(() => {
    const dlg = ambushDialogRef.current;
    if (!dlg) return;
    if (showAmbush && game.ambushWarningActive && !game.isDead && !dlg.open) {
      dlg.showModal();
    } else if ((!showAmbush || !game.ambushWarningActive || game.isDead) && dlg.open) {
      dlg.close();
    }
  }, [showAmbush, game.ambushWarningActive, game.isDead]);

  useEffect(() => {
    const dlg = deadDialogRef.current;
    if (!dlg) return;
    if (game.isDead && !dlg.open) {
      dlg.showModal();
    } else if (!game.isDead && dlg.open) {
      dlg.close();
    }
  }, [game.isDead]);

  useEffect(() => {
    const dlg = newGameDialogRef.current;
    if (!dlg) return;
    if (showNewGame && !dlg.open) {
      setSeedInput(String(game.rngSeed));
      setCityInput(game.activeCityId);
      dlg.showModal();
    } else if (!showNewGame && dlg.open) {
      dlg.close();
    }
  }, [showNewGame, game.rngSeed, game.activeCityId]);

  const checkRequirement = (req?: {
    calle?: number;
    reputacion?: number;
    escalafon?: number;
    whiteCash?: number;
  }): boolean => {
    if (!req) return true;
    if (typeof req.calle === 'number' && game.calle < req.calle) return false;
    if (typeof req.reputacion === 'number' && game.reputacion < req.reputacion) return false;
    if (typeof req.escalafon === 'number' && game.escalafon < req.escalafon) return false;
    if (typeof req.whiteCash === 'number' && game.whiteCash < req.whiteCash) return false;
    return true;
  };

  const cfg = LEGAL_AND_ARREST_CONFIG;

  return (
    <>
      {/* Exclusive City Event Dialog */}
      <dialog ref={eventDialogRef} aria-labelledby="city-event-title">
        {game.pendingEvent && (
          <div className="win95-window overflow-hidden">
            <div className="win95-titlebar">
              <span className="font-pixel text-sm flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                Evento de Plaza
              </span>
              <span className="win95-ctrl" aria-hidden="true">!</span>
            </div>
            <div className="p-3.5 space-y-2.5">
              <h2 id="city-event-title" className="font-pixel text-xl font-bold m-0 text-[#111624] leading-tight">
                {game.pendingEvent.titulo}
              </h2>
              <p className="text-xs text-[#263047] leading-relaxed m-0">
                {game.pendingEvent.situacion}
              </p>
              <div className="space-y-1.5 pt-1">
                {game.pendingEvent.opciones.map((opt) => {
                  const ok = checkRequirement(opt.requisito);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!ok}
                      onClick={() => onChooseEventOption(opt.id)}
                      className="win95-btn w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5"
                    >
                      <span className="font-bold">{opt.texto}</span>
                      {typeof opt.probabilidad_exito === 'number' && (
                        <span className="text-[11px] text-[#424d66]">
                          Suerte: {Math.round(opt.probabilidad_exito * 100)}% de éxito
                        </span>
                      )}
                      {!ok && opt.requisito && (
                        <span className="text-[11px] text-[#991b1b]">
                          Requisito no alcanzado (
                          {opt.requisito.calle ? `Calle ${opt.requisito.calle}` : ''}
                          {opt.requisito.reputacion ? `Rep ${opt.requisito.reputacion}` : ''}
                          {opt.requisito.whiteCash ? `Plata ${formatARS(opt.requisito.whiteCash)}` : ''}
                          )
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </dialog>

      {/* Ambush Warning Dialog */}
      <dialog ref={ambushDialogRef} aria-labelledby="ambush-title" onClose={onCloseAmbush}>
        <div className="win95-window overflow-hidden">
          <div className="win95-titlebar" style={{ background: 'linear-gradient(90deg,#7f1d1d,#dc2626)' }}>
            <span className="font-pixel text-sm flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
              Advertencia de Emboscada
            </span>
            <button type="button" onClick={onCloseAmbush} className="win95-ctrl cursor-pointer" aria-label="Cerrar">
              ×
            </button>
          </div>
          <div className="p-3.5 space-y-2.5">
            <h2 id="ambush-title" className="font-pixel text-xl font-bold m-0 text-[#991b1b]">
              Te marcaron el auto a la salida
            </h2>
            <p className="text-xs leading-relaxed m-0">
              Convergieron hostilidad rival crítica, mala racha y poca lealtad interna. Tenés <strong>esta semana</strong> para reaccionar.
            </p>
            <div className="space-y-1.5">
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushReinforceCost}
                onClick={() => {
                  onResolveAmbush('reinforce_security');
                  onCloseAmbush();
                }}
                className="win95-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Reforzar seguridad privada</strong> ({formatARS(cfg.ambushReinforceCost)})
              </button>
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushPactCost}
                onClick={() => {
                  onResolveAmbush('pact');
                  onCloseAmbush();
                }}
                className="win95-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Pactar tregua</strong> ({formatARS(cfg.ambushPactCost)})
              </button>
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushFleeCost}
                onClick={() => {
                  onResolveAmbush('flee_city');
                  onCloseAmbush();
                }}
                className="win95-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Salir de la ciudad</strong> ({formatARS(cfg.ambushFleeCost)})
              </button>
            </div>
          </div>
        </div>
      </dialog>

      {/* Hard Game Over Dialog */}
      <dialog ref={deadDialogRef} aria-labelledby="dead-title">
        <div className="win95-window overflow-hidden">
          <div className="win95-titlebar" style={{ background: 'linear-gradient(90deg,#450a0a,#991b1b)' }}>
            <span className="font-pixel text-sm flex items-center gap-1.5">
              <Skull className="w-4 h-4 text-red-200" aria-hidden="true" />
              Fin de la Partida
            </span>
          </div>
          <div className="p-4 space-y-3 text-center">
            <h2 id="dead-title" className="font-pixel text-2xl font-bold m-0 text-[#991b1b]">
              Ajuste de cuentas
            </h2>
            <p className="text-xs text-[#263047] m-0">
              No hubo escape tras la advertencia. Llegaste a la semana <strong>{game.week}</strong> con escalafón <strong>{game.escalafon}</strong>.
            </p>
            <button
              type="button"
              onClick={() => onResetGame()}
              className="cta-close-week w-full py-2.5 font-pixel text-base font-bold"
            >
              Empezar nueva partida »
            </button>
          </div>
        </div>
      </dialog>

      {/* New Game / Seed Dialog */}
      <dialog ref={newGameDialogRef} aria-labelledby="new-game-title" onClose={onCloseNewGame}>
        <div className="win95-window overflow-hidden">
          <div className="win95-titlebar">
            <span className="font-pixel text-sm">Configurar Partida</span>
            <button type="button" onClick={onCloseNewGame} className="win95-ctrl cursor-pointer" aria-label="Cerrar">
              ×
            </button>
          </div>
          <form
            method="dialog"
            className="p-3.5 space-y-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(seedInput);
              onResetGame(Number.isFinite(parsed) && parsed > 0 ? parsed : undefined, cityInput);
              onCloseNewGame();
            }}
          >
            <h2 id="new-game-title" className="font-pixel text-lg font-bold m-0">
              Nueva partida
            </h2>
            <div>
              <label htmlFor="seed-input" className="block text-[11px] font-bold uppercase text-[#424d66] mb-1">
                Semilla RNG
              </label>
              <input
                id="seed-input"
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-full win95-inset px-2 py-1.5 text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="city-start-select" className="block text-[11px] font-bold uppercase text-[#424d66] mb-1">
                Plaza inicial
              </label>
              <select
                id="city-start-select"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value as CityId)}
                className="w-full win95-inset px-2 py-1.5 text-sm"
              >
                <option value="cordoba">Córdoba (principal)</option>
                <option value="tucuman">Tucumán</option>
                <option value="santiago_del_estero">Santiago del Estero</option>
                <option value="moron">Morón</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onCloseNewGame} className="win95-btn px-3 py-1.5 text-xs font-bold">
                Cancelar
              </button>
              <button type="submit" className="cta-close-week px-4 py-1.5 font-pixel text-sm font-bold">
                Iniciar »
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
