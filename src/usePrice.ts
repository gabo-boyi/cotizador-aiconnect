// The price of the pieces on the salt, asked of the same server that writes the quotes.

import { useEffect, useState } from 'react';
import type { PricedQuote, QuoteItem } from '../server/pricing.ts';
import type { Quantities } from './scene/layout.ts';

export function itemsOf(quantities: Quantities): QuoteItem[] {
  return Object.entries(quantities).filter(([, quantity]) => quantity > 0).map(([sku, quantity]) => ({ sku, quantity }));
}

export type Priced = { status: 'ready'; quote: PricedQuote } | { status: 'failed'; message: string } | null;

const UNREACHABLE = 'No se pudo calcular el total. Revisa tu conexión.';

export async function askPrice(items: unknown, signal: AbortSignal): Promise<NonNullable<Priced>> {
  const response = await fetch('/api/preview', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ items }),
    signal,
  });
  const body = await response.json();
  return response.ok ? { status: 'ready', quote: body } : { status: 'failed', message: body.error ?? UNREACHABLE };
}

export function usePrice(quantities: Quantities): Priced {
  const [priced, setPriced] = useState<Priced>(null);
  const items = JSON.stringify(itemsOf(quantities));

  useEffect(() => {
    if (items === '[]') {
      setPriced(null);
      return undefined;
    }
    const controller = new AbortController();
    // A quick run on the + button asks once.
    const timer = setTimeout(() => {
      askPrice(JSON.parse(items), controller.signal).then(setPriced, () => {
        if (!controller.signal.aborted) {
          setPriced({ status: 'failed', message: UNREACHABLE });
        }
      });
    }, 90);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [items]);

  return priced;
}
