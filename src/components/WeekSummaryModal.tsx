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

  const primaryShow = summary?.showReports?.[0] ?? summary?.showReport ?? null;
  const totalShowsProfit =
    summary?.showReports?.reduce((sum, r) => sum + r.netProfit, 0) ??
    primaryShow?.netProfit ??
    0;
  const isSuccessNight = primaryShow ? totalShowsProfit >= 0 : true;

  return (
    <dialog ref={dlgRef} aria-labelledby="week-summary-title" onClose={onDismiss}>
      {summary && primaryShow ? (
        /* Mockup #1 & #2 style: "Sábado – Noche de Éxito" with torn receipt, sponsor banner & cheering portrait */
        <div className="win95-window overflow-hidden">
          <div
            className="win95-titlebar"
            style={{
              background: isSuccessNight
                ? 'linear-gradient(90deg, #b31260 0%, #ff2e93 65%, #d91a78 100%)'
                : 'linear-gradient(90deg, #4c1d95 0%, #991b1b 100%)',
            }}
          >
            <span id="week-summary-title" className="font-pixel text-sm tracking-wide">
              {isSuccessNight ? 'Sábado – Noche de Éxito' : 'Sábado – Noche Complicada'}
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

          <div className="p-2.5 space-y-2 text-xs">
            {/* Sponsor Banner (Mockup #2) */}
            {primaryShow.sponsorName && (
              <div className="bg-[#7b1046] border-2 border-[#090e1d] px-2.5 py-1.5 flex items-center justify-between gap-2 text-white">
                <div className="min-w-0">
                  <div className="text-[9px] uppercase tracking-wider text-[#ffd23f] font-bold">
                    Noche auspiciada por
                  </div>
                  <div className="font-pixel text-xs truncate">{primaryShow.sponsorName}</div>
                </div>
                <span className="px-2 py-0.5 bg-[#ffd23f] text-[#090e1d] border border-[#090e1d] font-pixel font-bold text-[11px] shrink-0">
                  +{formatARS(primaryShow.sponsorBonus ?? 0)}
                </span>
              </div>
            )}

            {/* Reaction headline bubble */}
            <div className="win95-inset px-2.5 py-1.5 text-center font-bold text-[11px] leading-snug bg-[#fff8dc]">
              {isSuccessNight
                ? `¡SE PICÓ! ${primaryShow.artistName} explotó ${primaryShow.venueName} y la caja respondió.`
                : `Noche dura en ${primaryShow.venueName}. Tocó bancar costos con oficio y ajustar la próxima.`}
            </div>

            {/* Club scene + cheering portrait + torn receipt */}
            <div className="relative border-2 border-[#090e1d] bg-[#0b0f2a] overflow-hidden p-2">
              <img
                src="./art/scene_club.webp"
                alt=""
                aria-hidden="true"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
              <div className="relative z-10 flex items-end gap-2">
                {isSuccessNight && (
                  <img
                    src="./art/portrait_happy.webp"
                    alt="Protagonista festejando"
                    className="w-20 h-20 rounded-[3px] border-2 border-[#090e1d] object-cover shrink-0 shadow-[2px_2px_0_rgba(0,0,0,0.6)]"
                  />
                )}
                <div className="night-receipt flex-1 min-w-0 p-2 text-[#111624]">
                  <div className="font-pixel font-bold text-center text-xs border-b border-dashed border-[#475569] pb-1 mb-1">
                    RESUMEN DE LA NOCHE
                  </div>
                  <div className="space-y-0.5 font-mono-num text-[10px]">
                    <div className="flex justify-between">
                      <span>Convocatoria:</span>
                      <strong>
                        {primaryShow.attendance}/{primaryShow.capacity} p.
                      </strong>
                    </div>
                    {(primaryShow.presaleTickets ?? 0) > 0 && (
                      <div className="flex justify-between text-[9px] text-[#475569] pl-2">
                        <span>Preventa: {primaryShow.presaleTickets}</span>
                        <span>Puerta: {primaryShow.doorTickets ?? 0}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>Taquilla:</span>
                      <strong>{formatARS(primaryShow.ticketRevenue)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Barra:</span>
                      <strong>{formatARS(primaryShow.barRevenue)}</strong>
                    </div>
                    {primaryShow.sponsorBonus ? (
                      <div className="flex justify-between text-[#047857]">
                        <span>Auspicio:</span>
                        <strong>+{formatARS(primaryShow.sponsorBonus)}</strong>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-[#b91c1c] pt-0.5 border-t border-dashed border-[#94a3b8]">
                      <span>Gastos:</span>
                      <strong>
                        -
                        {formatARS(
                          primaryShow.rentCost +
                            primaryShow.securityCost +
                            primaryShow.artistCachet +
                            (primaryShow.promotionCost ?? 0),
                        )}
                      </strong>
                    </div>
                    <div className="flex justify-between text-[9px] text-[#475569] pl-2">
                      <span>Alq. {formatARS(primaryShow.rentCost)}</span>
                      <span>Caché {formatARS(primaryShow.artistCachet)}</span>
                    </div>
                    {(primaryShow.promotionCost ?? 0) > 0 && (
                      <div className="flex justify-between text-[9px] text-[#475569] pl-2">
                        <span>Promoción / RRPP:</span>
                        <span>{formatARS(primaryShow.promotionCost ?? 0)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-xs bg-[#ffd23f] px-1 py-0.5 mt-1 border border-[#090e1d]">
                      <span>Neto fecha:</span>
                      <span>{formatSignedARS(primaryShow.netProfit)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {primaryShow.highlights && primaryShow.highlights.length > 0 && (
              <div className="win95-inset px-2 py-1.5 text-[10px] space-y-0.5 bg-[#f8fafc]">
                <div className="font-bold uppercase text-[9px] text-[#424d66]">Por qué dio así</div>
                {primaryShow.highlights.slice(0, 3).map((line, i) => (
                  <div key={i} className="leading-snug text-[#1e293b]">
                    • {line}
                  </div>
                ))}
              </div>
            )}

            {summary.showReports.length > 1 && (
              <div className="win95-inset px-2 py-1 text-[10px] font-mono-num">
                <strong>+{summary.showReports.length - 1} fecha(s) extra</strong> esta semana — total fechas:{' '}
                <strong>{formatSignedARS(totalShowsProfit)}</strong>
              </div>
            )}

            <div className="grid grid-cols-3 gap-1 text-center text-[10px]">
              <div className="win95-inset py-1 px-1">
                <div className="text-[#424d66] font-bold">Total Sem.</div>
                <div
                  className={`font-mono-num font-bold ${
                    summary.whiteDelta >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                  }`}
                >
                  {formatSignedARS(summary.whiteDelta)}
                </div>
              </div>
              <div className="win95-inset py-1 px-1">
                <div className="text-[#424d66] font-bold">Energía</div>
                <div className="font-mono-num font-bold">{Math.round(summary.energyAfter / 10)}/10 ⚡</div>
              </div>
              <div className="win95-inset py-1 px-1">
                <div className="text-[#424d66] font-bold">Cobanímetro</div>
                <div
                  className={`font-mono-num font-bold ${
                    summary.heatDelta > 0 ? 'text-[#b91c1c]' : 'text-[#047857]'
                  }`}
                >
                  {summary.heatDelta > 0 ? `+${summary.heatDelta}` : summary.heatDelta}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              className="w-full py-2.5 font-pixel text-base font-bold text-[#090e1d] border-3 border-[#090e1d] cursor-pointer shadow-[0_3px_0_#04060f]"
              style={{ background: 'linear-gradient(180deg, #ffe57f 0%, #ffd23f 65%, #e6a800 100%)' }}
            >
              Continuar ▶
            </button>
          </div>
        </div>
      ) : summary ? (
        /* Standard weekly summary when no show ran */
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
            <div className="grid grid-cols-4 gap-1 text-center">
              <div className="win95-inset p-1.5">
                <div className="text-[9px] font-bold text-[#424d66]">Plata</div>
                <div
                  className={`font-mono-num font-bold text-[11px] ${
                    summary.whiteDelta >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                  }`}
                >
                  {formatSignedARS(summary.whiteDelta)}
                </div>
              </div>
              <div className="win95-inset p-1.5">
                <div className="text-[9px] font-bold text-[#424d66]">Efectivo</div>
                <div className="font-mono-num font-bold text-[11px] text-[#92400e]">
                  {formatSignedARS(summary.blackDelta)}
                </div>
              </div>
              <div className="win95-inset p-1.5">
                <div className="text-[9px] font-bold text-[#424d66]">Energía</div>
                <div className="font-mono-num font-bold text-[11px]">
                  {Math.round(summary.energyAfter / 10)}/10 ⚡
                </div>
              </div>
              <div className="win95-inset p-1.5">
                <div className="text-[9px] font-bold text-[#424d66]">Cobaním.</div>
                <div
                  className={`font-mono-num font-bold text-[11px] ${
                    summary.heatDelta > 0 ? 'text-[#b91c1c]' : 'text-[#047857]'
                  }`}
                >
                  {summary.heatDelta > 0 ? `+${summary.heatDelta}` : summary.heatDelta}
                </div>
              </div>
            </div>

            {summary.escalafonUp && (
              <div className="bg-[#dcfce7] border-2 border-[#15803d] px-2.5 py-1.5 font-bold text-[#14532d]">
                ¡Subiste al Escalafón {summary.newEscalafon}! Se destraban locales, misiones y más fechas.
              </div>
            )}

            {summary.arrested && (
              <div className="bg-[#fee2e2] border-2 border-[#991b1b] px-2.5 py-1.5 font-bold text-[#7f1d1d]">
                ¡Te cayó la gorra! Revisá tu situación en el panel principal.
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
      ) : null}
    </dialog>
  );
}
