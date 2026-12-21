import { GraduationCap, Handshake, Swords, Users } from 'lucide-react';
import {
  ECONOMY_CONFIG,
  STUDY_CATALOG,
  checkEscalafonCriteria,
  computePowerIndex,
  getCityById,
} from '../engine';
import type { GameState } from '../types';
import { archetypeLabel, formatARS } from '../utils/format';

interface RivalsAndStatsPanelProps {
  game: GameState;
  stagedStudyId: string | null | undefined;
  stagedSabotageId: string | null | undefined;
  stagedMendId: string | null | undefined;
  onToggleStudy: (studyId: string) => void;
  onToggleSabotage: (ownerId: string) => void;
  onToggleMend: (ownerId: string) => void;
}

export function RivalsAndStatsPanel({
  game,
  stagedStudyId,
  stagedSabotageId,
  stagedMendId,
  onToggleStudy,
  onToggleSabotage,
  onToggleMend,
}: RivalsAndStatsPanelProps) {
  const cityOwners = game.owners.filter((o) => o.cityId === game.activeCityId);
  const city = getCityById(game.activeCityId);
  const nextCriteria =
    game.escalafon < 10 ? checkEscalafonCriteria(game, game.escalafon + 1) : null;
  const powerIndex = computePowerIndex(game);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* NPC Owners */}
      <section className="tycoon-window lg:col-span-7">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Dueños y Rivales en {city?.nombre ?? game.activeCityId}
          </span>
        </div>

        <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {cityOwners.map((owner) => (
            <article key={owner.id} className="tycoon-inset p-2.5 space-y-2">
              <div>
                <h3 className="font-editorial text-base font-bold m-0 text-[#182433]">
                  {owner.name}
                </h3>
                <div className="text-[11px] text-[#525d6b]">
                  {archetypeLabel(owner.archetype)} · Caja: <span className="font-mono-num">{formatARS(owner.cash)}</span>
                </div>
                {owner.bio && (
                  <p className="text-[11px] text-[#525d6b] m-0 mt-1 leading-snug">{owner.bio}</p>
                )}
              </div>

              <div className="space-y-1 text-[10px]">
                <MeterRow label="Hostilidad" value={owner.rivalHostility} color="#991b1b" />
                <MeterRow label="Confianza" value={owner.playerTrust} color="#0f766e" />
                <MeterRow label="Líos legales" value={owner.legalTrouble} color="#b45309" />
              </div>

              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={game.whiteCash < ECONOMY_CONFIG.mendRelationCost || game.prisonWeeksRemaining > 0}
                  onClick={() => onToggleMend(owner.id)}
                  className={`tycoon-btn flex-1 px-2 py-1 text-[10px] flex items-center justify-center gap-1 ${
                    stagedMendId === owner.id ? 'tycoon-btn-primary' : ''
                  }`}
                >
                  <Handshake className="w-3 h-3" aria-hidden="true" />
                  {stagedMendId === owner.id ? 'Tregua ✓' : `Pactar ($${ECONOMY_CONFIG.mendRelationCost / 1000}k)`}
                </button>
                <button
                  type="button"
                  disabled={game.whiteCash < ECONOMY_CONFIG.sabotageCost || game.prisonWeeksRemaining > 0}
                  onClick={() => onToggleSabotage(owner.id)}
                  className={`tycoon-btn flex-1 px-2 py-1 text-[10px] flex items-center justify-center gap-1 ${
                    stagedSabotageId === owner.id ? 'tycoon-btn-danger' : ''
                  }`}
                >
                  <Swords className="w-3 h-3" aria-hidden="true" />
                  {stagedSabotageId === owner.id ? 'Sabotaje ✓' : `Apretar ($${ECONOMY_CONFIG.sabotageCost / 1000}k)`}
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Specializations & Studies */}
      <section className="tycoon-window lg:col-span-5 space-y-3 p-0 flex flex-col">
        <div className="tycoon-titlebar">
          <span className="flex items-center gap-1.5">
            <GraduationCap className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            Especializaciones y Carrera
          </span>
          <span className="font-mono-num text-[11px]">Poder: {powerIndex}</span>
        </div>

        <div className="px-3 space-y-2">
          <MeterRow label="Magnate (capital y locales)" value={game.specialization.magnate} color="#182433" />
          <MeterRow label="Ídolo (hype y convocatoria)" value={game.specialization.idolo} color="#2563eb" />
          <MeterRow label="Titiritero (calle y rosca)" value={game.specialization.titiritero} color="#b45309" />

          <div className="tycoon-inset p-2 text-[11px] flex justify-between gap-2 font-mono-num">
            <span>Mano derecha: <strong>{game.rightHandLoyalty}%</strong></span>
            <span>Testaferro: <strong>{game.frontmanLoyalty}%</strong></span>
            <span>Racha mala: <strong>{game.badLuckStreakMainVenue}/3</strong></span>
          </div>

          {nextCriteria && (
            <div className="tycoon-inset p-2 text-[11px] space-y-1">
              <div className="font-bold">Próximo escalafón ({game.escalafon + 1}) — cumplir 2 de 3:</div>
              <div className="flex flex-wrap gap-2">
                <CriteriaBadge label="Activos" ok={nextCriteria.assetsOk} />
                <CriteriaBadge label="Fama/Hype" ok={nextCriteria.fameOk} />
                <CriteriaBadge label="Red/Calle" ok={nextCriteria.networkOk} />
              </div>
            </div>
          )}
        </div>

        <div className="px-3 pb-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase text-[#525d6b]">
            Formación y Estudios (se conservan tras caída)
          </div>
          {STUDY_CATALOG.map((course) => {
            const done = game.studiesCompleted.includes(course.id);
            const inProgress = game.activeStudyId === course.id;
            const queued = stagedStudyId === course.id;
            return (
              <div key={course.id} className="tycoon-inset p-2 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold truncate">{course.title}</div>
                  <div className="text-[11px] text-[#525d6b]">
                    {course.weeks} sem. · {formatARS(course.cost)}
                  </div>
                </div>
                {done ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-[#0f766e] text-white shrink-0">
                    Hecho
                  </span>
                ) : inProgress ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 bg-[#b45309] text-white shrink-0">
                    {game.activeStudyWeeksLeft} sem.
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(game.activeStudyId) || game.whiteCash < course.cost || game.prisonWeeksRemaining > 0}
                    onClick={() => onToggleStudy(course.id)}
                    className={`tycoon-btn px-2 py-1 text-[10px] shrink-0 ${queued ? 'tycoon-btn-primary' : ''}`}
                  >
                    {queued ? 'Anotado ✓' : 'Inscribirse'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function MeterRow({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between font-semibold text-[11px] mb-0.5">
        <span>{label}</span>
        <span className="font-mono-num">{value}/100</span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
      </div>
    </div>
  );
}

function CriteriaBadge({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`px-1.5 py-0.5 text-[10px] font-bold border border-[#182433] ${
        ok ? 'bg-[#0f766e] text-white' : 'bg-[#ebe2ce] text-[#525d6b]'
      }`}
    >
      {ok ? '✓' : '○'} {label}
    </span>
  );
}
