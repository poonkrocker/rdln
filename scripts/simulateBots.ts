import { runAllBotSimulations } from '../src/engine';

const SEEDS = 50;
const WEEKS = 52;

console.log(
  `=== El Rey de la Noche — Simulación de Economía (${SEEDS} semillas x ${WEEKS} semanas) ===`,
);

const summaries = runAllBotSimulations(SEEDS, WEEKS);
let totalSoftLocks = 0;

for (const s of summaries) {
  totalSoftLocks += s.softLocks;
  console.log(
    `[${s.profile.padEnd(20)}] prom: $${s.avgNetWorth.toLocaleString('es-AR').padStart(11)} | máx: $${s.maxNetWorth.toLocaleString('es-AR').padStart(11)} | esc: ${s.avgEscalafon.toFixed(2)} | arrestos: ${s.avgArrests.toFixed(2)} | muertes: ${s.deaths} | softLocks: ${s.softLocks}/${SEEDS}`,
  );
}

if (totalSoftLocks > 0) {
  throw new Error(`Se detectaron ${totalSoftLocks} soft-locks.`);
}
