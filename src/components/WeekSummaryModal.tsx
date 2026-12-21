import { useEffect, useRef } from 'react';
import type { WeekSummary } from '../store/useGameStore';
import { formatARS, formatSignedARS } from '../utils/format';

interface WeekSummaryModalProps {
  summary: WeekSummary | null;
  blockedByOtherModal: boolean;
  onDismiss: () => void;
}

export function WeekSummaryModal({
  summary,
  blockedByOtherModal,
  onDismiss,
}: WeekSummaryModalProps) {
  const dlgRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (summary && !blockedByOtherModal && !dlg.open) {
      dlg.showModal();
    } else if ((!summary || blockedByOtherModal) && dlg.open) {
      dlg.close();
    }
  }, [summary, blockedByOtherModal]);

  return (
    <dialog ref={dlgRef} aria-labelledby="week-summary-title" onClose={onDismiss}>
      {summary && (
        <div className="win95-window overflow-hidden">
          <div className="win95-titlebar">
            <span id="week-summary-title" className="font-pixel text-sm tracking-wide">
              Cierre de Semana {summary.previousWeek}
            </span>
            <button
              type="button"
              onClick={onDismiss}
              className="win95-ctrl cursor-pointer"
              aria-label="Cerrar resumen"
            >
              ×
            </button>
          </div>

          <div className="p-3 space-y-2.5 text-xs">
            <div className="grid grid-cols-3 gap-1.5 text-center">
              <div className="win95-inset p-1.5">
                <div className="text-[10px] font-bold text-[#424d66]">Plata</div>
                <div
                  className={`font-mono-num font-bold text-xs ${
                    summary.whiteDelta >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                  }`}
                >
                  {formatSignedARS(summary.whiteDelta)}
                </div>
              </div>
              <div className="win95-inset p-1.5">
                <div className="text-[10px] font-bold text-[#424d66]">En negro</div>
                <div className="font-mono-num font-bold text-xs text-[#92400e]">
                  {formatSignedARS(summary.blackDelta)}
                </div>
              </div>
              <div className="win95-inset p-1.5">
                <div className="text-[10px] font-bold text-[#424d66]">Cobanímetro</div>
                <div
                  className={`font-mono-num font-bold text-xs ${
                    summary.heatDelta > 0 ? 'text-[#b91c1c]' : 'text-[#047857]'
                  }`}
                >
                  {summary.heatDelta > 0 ? `+${summary.heatDelta}` : summary.heatDelta}
                </div>
              </div>
            </div>

            {summary.escalafonUp && (
              <div className="bg-[#dcfce7] border-2 border-[#15803d] px-2.5 py-1.5 font-bold text-[#14532d]">
                ¡Subiste al Escalafón {summary.newEscalafon}! Se destraban mejores contratos.
              </div>
            )}

            {summary.arrested && (
              <div className="bg-[#fee2e2] border-2 border-[#991b1b] px-2.5 py-1.5 font-bold text-[#7f1d1d]">
                ¡Te cayó la gorra! Revisá tu situación en el panel principal.
              </div>
            )}

            {summary.showReport && (
              <div className="win95-inset p-2 space-y-1">
                <div className="flex justify-between font-bold">
                  <span>Fecha: {summary.showReport.artistName}</span>
                  <span
                    className={`font-mono-num ${
                      summary.showReport.netProfit >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                    }`}
                  >
                    {formatSignedARS(summary.showReport.netProfit)}
                  </span>
                </div>
                <div className="text-[11px] text-[#424d66] font-mono-num">
                  {summary.showReport.attendance}/{summary.showReport.capacity} pers. (
                  {Math.round(summary.showReport.occupancyRate * 100)}%) · Suerte{' '}
                  {summary.showReport.luckFactor.toFixed(2)}x · Taquilla+Barra{' '}
                  {formatARS(summary.showReport.ticketRevenue + summary.showReport.barRevenue)}
                </div>
              </div>
            )}

            <div className="space-y-1">
              <div className="font-bold text-[11px] uppercase text-[#424d66]">
                Titulares de la semana
              </div>
              {summary.headlines.slice(0, 3).map((hl) => (
                <div
                  key={hl.id}
                  className="win95-inset px-2 py-1.5 text-[11px] leading-snug"
                  style={{
                    borderLeftWidth: '4px',
                    borderLeftColor:
                      hl.severity === 'critico'
                        ? '#b91c1c'
                        : hl.severity === 'alerta'
                          ? '#b45309'
                          : hl.severity === 'oportunidad'
                            ? '#047857'
                            : '#424d66',
                  }}
                >
                  {hl.text}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onDismiss}
              className="cta-close-week w-full py-2.5 font-pixel text-base font-bold tracking-wide"
            >
              Seguir a Semana {summary.nextWeek} »
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
