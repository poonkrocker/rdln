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
          <div className="tycoon-window overflow-hidden">
            <div className="tycoon-titlebar">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                Evento de Plaza
              </span>
            </div>
            <div className="p-4 space-y-3">
              <h2 id="city-event-title" className="font-editorial text-2xl font-bold m-0 text-[#182433]">
                {game.pendingEvent.titulo}
              </h2>
              <p className="text-sm text-[#1a222d] leading-relaxed m-0">
                {game.pendingEvent.situacion}
              </p>
              <div className="space-y-2 pt-1">
                {game.pendingEvent.opciones.map((opt) => {
                  const ok = checkRequirement(opt.requisito);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={!ok}
                      onClick={() => onChooseEventOption(opt.id)}
                      className="tycoon-btn w-full text-left px-3 py-2.5 text-xs flex flex-col gap-0.5"
                    >
                      <span className="font-bold">{opt.texto}</span>
                      {typeof opt.probabilidad_exito === 'number' && (
                        <span className="text-[11px] text-[#525d6b]">
                          Tirada de suerte: {Math.round(opt.probabilidad_exito * 100)}% de éxito
                        </span>
                      )}
                      {!ok && opt.requisito && (
                        <span className="text-[11px] text-[#991b1b]">
                          No cumplís el requisito (
                          {opt.requisito.calle ? `Calle ${opt.requisito.calle}` : ''}
                          {opt.requisito.reputacion ? `Rep ${opt.requisito.reputacion}` : ''}
                          {opt.requisito.whiteCash ? `Caja ${formatARS(opt.requisito.whiteCash)}` : ''}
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
      <dialog
        ref={ambushDialogRef}
        aria-labelledby="ambush-title"
        onClose={onCloseAmbush}
      >
        <div className="tycoon-window overflow-hidden border-[#450a0a]">
          <div className="tycoon-titlebar" style={{ background: '#991b1b' }}>
            <span className="flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-300" aria-hidden="true" />
              Advertencia de Emboscada
            </span>
          </div>
          <div className="p-4 space-y-3">
            <h2 id="ambush-title" className="font-editorial text-2xl font-bold m-0 text-[#991b1b]">
              Te marcaron el auto a la salida
            </h2>
            <p className="text-sm leading-relaxed m-0">
              Convergieron hostilidad rival crítica, mala racha en tu local principal y poca lealtad interna. Tenés <strong>esta semana</strong> para responder antes del ajuste de cuentas.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushReinforceCost}
                onClick={() => {
                  onResolveAmbush('reinforce_security');
                  onCloseAmbush();
                }}
                className="tycoon-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Reforzar seguridad privada</strong> ({formatARS(cfg.ambushReinforceCost)}) — frena el ataque y sube custodia.
              </button>
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushPactCost}
                onClick={() => {
                  onResolveAmbush('pact');
                  onCloseAmbush();
                }}
                className="tycoon-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Pactar tregua</strong> ({formatARS(cfg.ambushPactCost)}) — baja hostilidad rival y recupera lealtad.
              </button>
              <button
                type="button"
                disabled={game.whiteCash < cfg.ambushFleeCost}
                onClick={() => {
                  onResolveAmbush('flee_city');
                  onCloseAmbush();
                }}
                className="tycoon-btn w-full text-left px-3 py-2 text-xs"
              >
                <strong>Salir de la ciudad</strong> ({formatARS(cfg.ambushFleeCost)}) — te reubicás de emergencia y bajás heat.
              </button>
              <button
                type="button"
                onClick={onCloseAmbush}
                className="tycoon-btn w-full text-center px-3 py-1.5 text-xs text-[#525d6b]"
              >
                Cerrar por ahora (resuelve al avanzar semana)
              </button>
            </div>
          </div>
        </div>
      </dialog>

      {/* Hard Game Over Dialog */}
      <dialog ref={deadDialogRef} aria-labelledby="dead-title">
        <div className="tycoon-window overflow-hidden border-[#450a0a]">
          <div className="tycoon-titlebar" style={{ background: '#450a0a' }}>
            <span className="flex items-center gap-1.5">
              <Skull className="w-4 h-4 text-red-300" aria-hidden="true" />
              Fin de la Partida
            </span>
          </div>
          <div className="p-4 space-y-3 text-center">
            <h2 id="dead-title" className="font-editorial text-2xl font-bold m-0 text-[#991b1b]">
              Ajuste de cuentas en la noche
            </h2>
            <p className="text-sm text-[#1a222d] m-0">
              No hubo salida después de la advertencia. Llegaste hasta la semana <strong>{game.week}</strong> con escalafón <strong>{game.escalafon}</strong>.
            </p>
            <button
              type="button"
              onClick={() => onResetGame()}
              className="tycoon-btn tycoon-btn-danger px-4 py-2.5 text-sm font-bold"
            >
              Empezar una nueva partida
            </button>
          </div>
        </div>
      </dialog>

      {/* New Game / Seed Dialog */}
      <dialog
        ref={newGameDialogRef}
        aria-labelledby="new-game-title"
        onClose={onCloseNewGame}
      >
        <div className="tycoon-window overflow-hidden">
          <div className="tycoon-titlebar">
            <span>Configurar Partida</span>
          </div>
          <form
            method="dialog"
            className="p-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(seedInput);
              onResetGame(Number.isFinite(parsed) && parsed > 0 ? parsed : undefined, cityInput);
              onCloseNewGame();
            }}
          >
            <h2 id="new-game-title" className="font-editorial text-xl font-bold m-0">
              Nueva partida determinista
            </h2>
            <div>
              <label htmlFor="seed-input" className="block text-xs font-bold uppercase text-[#525d6b] mb-1">
                Semilla RNG
              </label>
              <input
                id="seed-input"
                type="number"
                value={seedInput}
                onChange={(e) => setSeedInput(e.target.value)}
                className="w-full tycoon-inset px-2.5 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label htmlFor="city-start-select" className="block text-xs font-bold uppercase text-[#525d6b] mb-1">
                Plaza inicial
              </label>
              <select
                id="city-start-select"
                value={cityInput}
                onChange={(e) => setCityInput(e.target.value as CityId)}
                className="w-full tycoon-inset px-2.5 py-2 text-sm"
              >
                <option value="cordoba">Córdoba (recomendada MVP)</option>
                <option value="tucuman">Tucumán</option>
                <option value="santiago_del_estero">Santiago del Estero</option>
                <option value="moron">Morón</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCloseNewGame}
                className="tycoon-btn px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
              <button type="submit" className="tycoon-btn tycoon-btn-primary px-4 py-1.5 text-xs">
                Iniciar partida
              </button>
            </div>
          </form>
        </div>
      </dialog>
    </>
  );
}
