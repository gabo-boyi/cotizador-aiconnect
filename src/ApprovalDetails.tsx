// What the visitor reads before approving. The lines and the total come from the shop's server, not from the model:
// the card shows what the quote will really hold, and says so when the model asks for another total.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ToolCall } from '@tensorpass/aiconnect';
import { formatBs } from '../shared/money.ts';
import { askPrice } from './usePrice.ts';
import type { Priced } from './usePrice.ts';

const UNREACHABLE = 'No se pudo calcular el detalle. Rechaza la acción e inténtalo de nuevo.';

// The chat scrolls down to the card while it is still short, so once the lines are in, its buttons would be out of sight.
function showButtons(details: HTMLElement | null) {
  const card = details?.closest('.aic-approval');
  const log = card?.closest('.aic-log');
  if (log && card?.querySelector('.aic-approval-button')) {
    log.scrollTop += Math.max(0, card.getBoundingClientRect().bottom - log.getBoundingClientRect().bottom + 12);
  }
}

export function ApprovalDetails({ call }: { call: ToolCall }) {
  const [priced, setPriced] = useState<Priced>(null);
  const details = useRef<HTMLDivElement>(null);
  // The chat may pass a new object for the same call at each piece of the answer.
  const items = JSON.stringify(call.arguments.items ?? []);

  useEffect(() => {
    const controller = new AbortController();
    askPrice(JSON.parse(items), controller.signal).then(setPriced, () => {
      if (!controller.signal.aborted) {
        setPriced({ status: 'failed', message: UNREACHABLE });
      }
    });
    return () => controller.abort();
  }, [items]);

  useLayoutEffect(() => showButtons(details.current), [priced]);

  if (!priced) {
    return <p className="paper-note" role="status">Calculando el detalle…</p>;
  }
  if (priced.status === 'failed') {
    return <p className="paper-note paper-warning" role="alert">{priced.message}</p>;
  }
  const { quote } = priced;
  const matches = Math.round(Number(call.arguments.approved_total_bs) * 100) === quote.totalCents;
  return (
    <div className="paper" ref={details}>
      <p>A nombre de <strong>{String(call.arguments.customer_name ?? '')}</strong></p>
      <ul>
        {quote.lines.map((line) => (
          <li key={line.sku}>
            <span>
              {line.quantity} × {line.name}
              {line.discountPercent > 0 && <small> −{line.discountPercent}%</small>}
            </span>
            <span>{formatBs(line.totalCents)}</span>
          </li>
        ))}
      </ul>
      <p className="paper-total"><span>Total</span><strong>{formatBs(quote.totalCents)}</strong></p>
      {!matches && (
        <p className="paper-note paper-warning" role="alert">
          La IA pidió otro total. Si apruebas, la tienda no creará la cotización.
        </p>
      )}
    </div>
  );
}
