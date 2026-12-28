// Prices a list of products. The server is the only place that does it: the model names products and quantities,
// never a price, and the approval card, the chat and the final document all read the result of this file.

import { PRODUCTS } from '../shared/catalog.ts';

export interface QuoteItem {
  sku: string;
  quantity: number;
}

export interface QuoteLine {
  sku: string;
  name: string;
  quantity: number;
  unitCents: number;
  discountPercent: number;
  totalCents: number;
}

export interface PricedQuote {
  lines: QuoteLine[];
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
}

export const MAX_LINES = 20;

// The discount depends on the units of one product. The first row that fits applies.
const DISCOUNTS = [
  { from: 25, percent: 10 },
  { from: 10, percent: 5 },
] as const;

// A mistake in the request, worded for the visitor. Any other error is a fault of the server.
export class QuoteError extends Error {}

function discountFor(quantity: number): number {
  return DISCOUNTS.find(({ from }) => quantity >= from)?.percent ?? 0;
}

// The same product on two lines counts as one, so neither the stock nor the discount can be sidestepped.
function merged(items: readonly QuoteItem[]): Map<string, number> {
  const quantities = new Map<string, number>();
  for (const { sku, quantity } of items) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      throw new QuoteError(`La cantidad de ${sku} debe ser un número entero mayor que cero.`);
    }
    const key = sku.trim().toUpperCase();
    quantities.set(key, (quantities.get(key) ?? 0) + quantity);
  }
  return quantities;
}

export function priceQuote(items: readonly QuoteItem[]): PricedQuote {
  if (items.length === 0) {
    throw new QuoteError('La cotización necesita al menos un producto.');
  }
  if (items.length > MAX_LINES) {
    throw new QuoteError(`Una cotización admite hasta ${MAX_LINES} productos.`);
  }
  let subtotalCents = 0;
  const lines = [...merged(items)].map(([sku, quantity]): QuoteLine => {
    const product = PRODUCTS.find((candidate) => candidate.sku === sku);
    if (!product) {
      throw new QuoteError(`No existe un producto con el código ${sku}.`);
    }
    if (quantity > product.stock) {
      throw new QuoteError(`Solo hay ${product.stock} unidades de ${product.name} y se pidieron ${quantity}.`);
    }
    const gross = product.priceCents * quantity;
    const discountPercent = discountFor(quantity);
    subtotalCents += gross;
    return {
      sku,
      name: product.name,
      quantity,
      unitCents: product.priceCents,
      discountPercent,
      totalCents: gross - Math.round((gross * discountPercent) / 100),
    };
  });
  const totalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
  return { lines, subtotalCents, discountCents: subtotalCents - totalCents, totalCents };
}
