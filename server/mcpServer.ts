// The shop's three MCP tools. Two only read. create_quote writes, so the chat holds it until the visitor approves
// (src/approval.ts), and the store checks the approved total again before it writes.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { formatDay } from '../shared/day.ts';
import { CATEGORIES, categoryNamed, searchProducts } from '../shared/catalog.ts';
import { formatBs } from '../shared/money.ts';
import { MAX_LINES, priceQuote, QuoteError } from './pricing.ts';
import type { PricedQuote } from './pricing.ts';
import type { QuoteStore } from './quoteStore.ts';

// Where AI Connect puts a key that is the same for every copy of one call. Its main branch sends it and 0.1.27, the
// release this demo was written on, does not yet, so the name is written here and the key may be missing.
const IDEMPOTENCY_KEY_META = 'app.tensorpass/idempotencyKey';

const items = z.array(z.object({
  sku: z.string().max(20).describe('Product code from search_products, such as SIL-01'),
  quantity: z.number().int().min(1).describe('Units of the product'),
})).min(1).max(MAX_LINES).describe('The products and how many units of each');

const bolivianos = (cents: number) => cents / 100;

// The prices in words, for the model to copy. Left to write them from the numbers, a small model took the discount off
// the total a second time.
function summarized(quote: PricedQuote): string {
  const lines = quote.lines.map(({ quantity, name, discountPercent, totalCents }) => (
    `- ${quantity} × ${name}: ${formatBs(totalCents)}${discountPercent ? ` (con ${discountPercent}% de descuento)` : ''}`
  ));
  const saved = quote.discountCents ? `, con ${formatBs(quote.discountCents)} de descuento ya restado` : '';
  return `${lines.join('\n')}\n\n**Total: ${formatBs(quote.totalCents)}**${saved}.`;
}

function described(quote: PricedQuote) {
  return {
    lines: quote.lines.map((line) => ({
      sku: line.sku,
      name: line.name,
      quantity: line.quantity,
      unit_price_bs: bolivianos(line.unitCents),
      discount_percent: line.discountPercent,
      line_total_bs: bolivianos(line.totalCents),
    })),
    before_discount_bs: bolivianos(quote.subtotalCents),
    discount_bs: bolivianos(quote.discountCents),
    total_bs: bolivianos(quote.totalCents),
    summary_es: summarized(quote),
  };
}

// A QuoteError goes to the model, which can correct the request. Anything else stays in the server's log.
function answer(work: () => unknown) {
  try {
    return { content: [{ type: 'text' as const, text: JSON.stringify(work()) }] };
  } catch (error) {
    if (!(error instanceof QuoteError)) {
      console.error(error);
    }
    const text = error instanceof QuoteError ? error.message : 'La tienda no pudo completar la operación.';
    return { isError: true, content: [{ type: 'text' as const, text }] };
  }
}

export function createMcpServer(store: QuoteStore): McpServer {
  const server = new McpServer({ name: 'nube-alta', version: '0.1.0' });

  server.registerTool('search_products', {
    title: 'Buscar productos',
    description: 'Find products of the shop by words, category or highest unit price. With no arguments it lists the '
      + 'whole catalog. Returns code, name, price in bolivianos (Bs) and units in stock.',
    inputSchema: {
      query: z.string().max(100).optional().describe('Words in Spanish, such as "silla ergonómica"'),
      category: z.preprocess(categoryNamed, z.enum(CATEGORIES)).optional(),
      max_price_bs: z.number().positive().optional().describe('Highest price of one unit, in bolivianos'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ query, category, max_price_bs }) => answer(() => (
    searchProducts({ query, category, maxPriceBs: max_price_bs }).map((product) => ({
      sku: product.sku,
      name: product.name,
      category: product.category,
      description: product.description,
      price_bs: bolivianos(product.priceCents),
      stock: product.stock,
    }))
  )));

  server.registerTool('preview_quote', {
    title: 'Calcular total',
    description: 'Price a list of products with the volume discount (5% from 10 units of a product, 10% from 25) '
      + 'and check the stock. It saves nothing. summary_es is the text to show the visitor, word for word.',
    inputSchema: { items },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, (args) => answer(() => described(priceQuote(args.items))));

  server.registerTool('create_quote', {
    title: 'Crear cotización',
    description: 'Create the formal quote, with a number and 7 days of validity. Call preview_quote first and pass its '
      + 'total_bs as approved_total_bs. If the total differs, nothing is created.',
    inputSchema: {
      customer_name: z.string().min(1).max(200).describe('Name of the person or company the quote is for'),
      items,
      approved_total_bs: z.number().positive().describe('The total_bs that preview_quote returned for these items'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, (args, extra) => answer(() => {
    const key = extra._meta?.[IDEMPOTENCY_KEY_META];
    const quote = store.create({
      customerName: args.customer_name,
      items: args.items,
      approvedTotalBs: args.approved_total_bs,
      idempotencyKey: typeof key === 'string' ? key : undefined,
    });
    return {
      number: quote.number,
      total_bs: bolivianos(quote.totalCents),
      valid_until: formatDay(quote.validUntil),
      url: `/cotizacion/${quote.id}`,
    };
  }));

  return server;
}
