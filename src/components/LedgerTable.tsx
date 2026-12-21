import { ScrollText } from 'lucide-react';
import type { TransactionEntry } from '../types';
import { formatSignedARS } from '../utils/format';

interface LedgerTableProps {
  entries: TransactionEntry[];
}

export function LedgerTable({ entries }: LedgerTableProps) {
  return (
    <section className="tycoon-window">
      <div className="tycoon-titlebar">
        <span className="flex items-center gap-1.5">
          <ScrollText className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
          Libro Contable y Auditoría
        </span>
        <span className="text-[11px] font-mono-num">{entries.length} asientos</span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="ledger-caption"
        className="ledger-table-wrapper p-2"
      >
        <table className="ledger-table">
          <caption id="ledger-caption" className="text-left text-xs text-[#525d6b] px-1 pb-2">
            Movimientos semanales deterministas registrados por el motor (origen, categoría, caja y causa).
          </caption>
          <thead>
            <tr>
              <th scope="col">Semana</th>
              <th scope="col">Categoría</th>
              <th scope="col">Causa / Movimiento</th>
              <th scope="col">Caja</th>
              <th scope="col">Monto</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((tx) => (
              <tr key={tx.id}>
                <th scope="row" className="font-mono-num whitespace-nowrap">
                  Sem. {tx.week}
                </th>
                <td className="uppercase text-[11px] font-bold text-[#525d6b] whitespace-nowrap">
                  {tx.category}
                </td>
                <td>{tx.cause}</td>
                <td className="whitespace-nowrap">
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold border border-[#182433] ${
                      tx.currency === 'black'
                        ? 'bg-[#182433] text-[#f7f2e7]'
                        : 'bg-[#ebe2ce] text-[#182433]'
                    }`}
                  >
                    {tx.currency === 'black' ? 'Negra' : 'Blanca'}
                  </span>
                </td>
                <td
                  className={`font-mono-num font-bold whitespace-nowrap ${
                    tx.amount >= 0 ? 'text-[#0f766e]' : 'text-[#991b1b]'
                  }`}
                >
                  {formatSignedARS(tx.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
