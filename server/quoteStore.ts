// Keeps the quotes in memory, which is enough for a demo: a restart empties it.

import { randomUUID } from 'node:crypto';
import { priceQuote, QuoteError } from './pricing.ts';
import type { PricedQuote, QuoteItem } from './pricing.ts';
import { formatBs } from '../shared/money.ts';

export const VALID_DAYS = 7;
export const MAX_CUSTOMER_NAME = 80;
const DAY_MS = 24 * 60 * 60 * 1000;
// How long an identical request with no key counts as a copy of the first.
const COPY_WINDOW_MS = 60 * 1000;

export interface Quote extends PricedQuote {
  // Random, since whoever has the address of a quote can read it.
  id: string;
  number: string;
  customerName: string;
  createdAt: Date;
  validUntil: Date;
}

export interface QuoteRequest {
  customerName: string;
  items: QuoteItem[];
  // The total the visitor read on the approval card.
  approvedTotalBs: number;
  // The same for every copy of one call, when the client sends one.
  idempotencyKey?: string;
}

export class QuoteStore {
  readonly #quotes = new Map<string, Quote>();
  readonly #idByKey = new Map<string, string>();
  readonly #limit: number;
  #last = 0;

  constructor(limit = 1000) {
    this.#limit = limit;
  }

  create({ customerName, items, approvedTotalBs, idempotencyKey }: QuoteRequest, now = new Date()): Quote {
    const name = customerName.replace(/\s+/g, ' ').trim();
    if (!name || name.length > MAX_CUSTOMER_NAME) {
      throw new QuoteError(`El nombre del cliente debe tener entre 1 y ${MAX_CUSTOMER_NAME} caracteres.`);
    }
    // A browser may send one approved call twice when a connection drops. The copy gets the first quote.
    const key = idempotencyKey ? `key:${idempotencyKey}` : `content:${JSON.stringify([name, items, approvedTotalBs])}`;
    const earlier = this.get(this.#idByKey.get(key) ?? '');
    if (earlier && (idempotencyKey || now.getTime() - earlier.createdAt.getTime() < COPY_WINDOW_MS)) {
      return earlier;
    }
    const priced = priceQuote(items);
    // The approval happens in the page, where the server cannot see it. The total comes with the call, so a price that
    // moved since the preview, or a total the model got wrong, stops here instead of becoming a quote.
    if (Math.round(approvedTotalBs * 100) !== priced.totalCents) {
      throw new QuoteError(`El total aprobado (${formatBs(Math.round(approvedTotalBs * 100))}) no coincide con el `
        + `total actual (${formatBs(priced.totalCents)}). No se creó la cotización. Muestra el total actual y vuelve `
        + 'a pedir la aprobación.');
    }
    this.#last += 1;
    const quote: Quote = {
      ...priced,
      id: randomUUID(),
      number: `COT-${String(this.#last).padStart(4, '0')}`,
      customerName: name,
      createdAt: now,
      validUntil: new Date(now.getTime() + VALID_DAYS * DAY_MS),
    };
    this.#quotes.set(quote.id, quote);
    this.#idByKey.set(key, quote.id);
    this.#dropOldest();
    return quote;
  }

  get(id: string): Quote | undefined {
    return this.#quotes.get(id);
  }

  get size(): number {
    return this.#quotes.size;
  }

  // A public demo must not grow without end. Maps keep insertion order, so the first entry is the oldest.
  #dropOldest(): void {
    if (this.#quotes.size <= this.#limit) {
      return;
    }
    const [oldest] = this.#quotes.keys();
    this.#quotes.delete(oldest!);
    for (const [key, id] of this.#idByKey) {
      if (id === oldest) {
        this.#idByKey.delete(key);
      }
    }
  }
}
