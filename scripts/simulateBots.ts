import { runAllBotSimulations } from '../src/engine';

const argv = (globalThis as { process?: { argv?: string[] } }).process?.argv ?? [];
const WEEKS = Number(argv[2]) || 52;
const SEEDS = Number(argv[3]) || 50;

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * (p / 100);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  const loVal = sorted[lo] ?? 0;
  const hiVal = sorted[hi] ?? loVal;
  return Math.round(loVal + (hiVal - loVal) * (pos - lo));
}

console.log(
  `=== El Rey de la Noche — Simulación de Economía (${SEEDS} semillas x ${WEEKS} semanas) ===`,
);

const summaries = runAllBotSimulations(SEEDS, WEEKS);
let totalSoftLocks = 0;

for (const s of summaries) {
  totalSoftLocks += s.softLocks;
  const netWorths = s.runs.map((r) => r.netWorth);
  const p10 = percentile(netWorths, 10);
  const p50 = percentile(netWorths, 50);
  const p90 = percentile(netWorths, 90);
  console.log(
    `[${s.profile.padEnd(20)}] prom: $${s.avgNetWorth.toLocaleString('es-AR').padStart(11)} | p10: $${p10.toLocaleString('es-AR').padStart(11)} | p50: $${p50.toLocaleString('es-AR').padStart(11)} | p90: $${p90.toLocaleString('es-AR').padStart(11)} | esc: ${s.avgEscalafon.toFixed(2)} | arr: ${s.avgArrests.toFixed(2)} | soft: ${s.softLocks}/${SEEDS}`,
  );
}

if (totalSoftLocks > 0) {
  throw new Error(`Se detectaron ${totalSoftLocks} soft-locks.`);
}
