import type { TransactionEntry } from '../types';
import { formatSignedARS } from '../utils/format';

interface LedgerTableProps {
  entries: TransactionEntry[];
}

export function LedgerTable({ entries }: LedgerTableProps) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby="ledger-caption"
      className="ledger-table-wrapper p-1"
    >
      <table className="ledger-table">
        <caption id="ledger-caption" className="text-left text-[11px] text-[#424d66] px-1 pb-1.5">
          {entries.length} movimientos registrados por el motor.
        </caption>
        <thead>
          <tr>
            <th scope="col">Sem.</th>
            <th scope="col">Categoría</th>
            <th scope="col">Detalle</th>
            <th scope="col">Caja</th>
            <th scope="col">Monto</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((tx) => (
            <tr key={tx.id}>
              <th scope="row" className="font-mono-num whitespace-nowrap">
                S{tx.week}
              </th>
              <td className="uppercase text-[10px] font-bold text-[#424d66] whitespace-nowrap">
                {tx.category}
              </td>
              <td>{tx.cause}</td>
              <td className="whitespace-nowrap text-[10px] font-bold">
                {tx.currency === 'black' ? 'Negra' : 'Blanca'}
              </td>
              <td
                className={`font-mono-num font-bold whitespace-nowrap ${
                  tx.amount >= 0 ? 'text-[#047857]' : 'text-[#b91c1c]'
                }`}
              >
                {formatSignedARS(tx.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
