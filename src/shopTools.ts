// The tools of the chat: the three of the shop's MCP server and three of the page itself. Calls to the server pass on
// unchanged, and the page hears what came back, so the office in the scene shows the list the chat just priced. The
// page's own let the model see, change and empty that list, which the visitor also changes by hand.

import { McpToolSource } from '@tensorpass/aiconnect';
import type { ToolCallOptions, ToolDefinition, ToolListOptions, ToolResultPart } from '@tensorpass/aiconnect';
import { PRODUCTS } from '../shared/catalog.ts';
import type { Quantities } from './scene/layout.ts';
import { itemsOf } from './usePrice.ts';

export interface CreatedQuote {
  number: string;
  url: string;
}

export interface ShopEvents {
  current: () => Quantities;
  // `answer` tells the changes of one answer from those of the next. The chat makes a signal for each.
  onPriced: (quantities: Quantities, answer?: AbortSignal) => void;
  onCreated: (quote: CreatedQuote) => void;
}

const NO_ARGUMENTS = { type: 'object', properties: {}, additionalProperties: false };
const PAGE_TOOLS: ToolDefinition[] = [
  {
    name: 'read_list',
    description: 'Read the list the visitor sees on the page now, with code, name and quantity of each product. The '
      + 'visitor changes it by hand too, so read it before you add to it, change it or take from it.',
    annotations: { readOnlyHint: true },
    inputSchema: NO_ARGUMENTS,
  },
  {
    name: 'change_list',
    description: 'Add products to the list on the page, change how many there are or take them off, and get the new price. '
      + 'Send only the products that change: the rest of the list stays.',
    annotations: { readOnlyHint: false, destructiveHint: false },
    inputSchema: {
      type: 'object',
      properties: {
        changes: {
          type: 'array',
          minItems: 1,
          items: {
            type: 'object',
            properties: {
              sku: { type: 'string', description: 'Product code from search_products, such as SIL-01' },
              quantity: { type: 'integer', minimum: 0, description: 'Units the visitor ends up with, not the units to add. 0 takes the product off' },
            },
            required: ['sku', 'quantity'],
            additionalProperties: false,
          },
        },
      },
      required: ['changes'],
      additionalProperties: false,
    },
  },
  {
    name: 'clear_list',
    description: 'Empty the list on the page. Call it only when the visitor asks to start over or to remove everything, '
      + 'never to change a quantity. Returns what the list held.',
    annotations: { readOnlyHint: false, destructiveHint: false },
    inputSchema: NO_ARGUMENTS,
  },
];

const SKUS = new Set(PRODUCTS.map(({ sku }) => sku));

export function quantitiesOf(items: unknown): Quantities {
  const quantities: Record<string, number> = {};
  for (const item of Array.isArray(items) ? items : []) {
    const sku = String(item?.sku ?? '').trim().toUpperCase();
    if (SKUS.has(sku) && Number.isInteger(item.quantity) && item.quantity > 0) {
      quantities[sku] = (quantities[sku] ?? 0) + item.quantity;
    }
  }
  return quantities;
}

export const sameList = (one: Quantities, other: Quantities) => (
  PRODUCTS.every(({ sku }) => (one[sku] ?? 0) === (other[sku] ?? 0))
);

function written(list: Quantities): string {
  return JSON.stringify(PRODUCTS.filter(({ sku }) => list[sku]).map(({ sku, name }) => ({ sku, name, quantity: list[sku] })));
}

// The list after the changes a model sent, or what is wrong with them.
function changed(list: Quantities, changes: unknown): Quantities | string {
  const next: Record<string, number> = { ...list };
  for (const change of Array.isArray(changes) ? changes : []) {
    const sku = String(change?.sku ?? '').trim().toUpperCase();
    if (!SKUS.has(sku)) {
      return `Nothing changed. No product has the code "${sku}". Find it with search_products.`;
    }
    if (!Number.isInteger(change.quantity) || change.quantity < 0) {
      return `Nothing changed. The quantity of ${sku} must be a whole number, or 0 to take it off.`;
    }
    next[sku] = change.quantity;
  }
  return next;
}

// The shop answers a price or a quote as JSON, and a refusal as a sentence.
function accepted(result: unknown): boolean {
  return typeof result === 'string' && result.trimStart().startsWith('{');
}

export function createdQuote(result: unknown): CreatedQuote | null {
  try {
    const { number, url } = JSON.parse(String(result ?? ''));
    return typeof number === 'string' && /^\/cotizacion\/[\w-]+$/.test(url) ? { number, url } : null;
  } catch {
    // A call that failed or was declined answers in plain text.
    return null;
  }
}

export class ShopTools extends McpToolSource {
  readonly #events: ShopEvents;
  // The list as the model last saw it, and the answer it saw it in: a new conversation knows nothing of the old one.
  #seen: { list: Quantities; answer?: AbortSignal } | null = null;

  constructor(events: ShopEvents, url = '/api/mcp') {
    super(url, 'Nube Alta', { announce: url === '/api/mcp' });
    this.#events = events;
  }

  override async listTools(options?: ToolListOptions): Promise<ToolDefinition[]> {
    return [...await super.listTools(options), ...PAGE_TOOLS];
  }

  override async callTool(name: string, args: Record<string, unknown>, options?: ToolCallOptions): Promise<string | ToolResultPart[]> {
    const see = (list: Quantities) => {
      this.#seen = { list, answer: options?.signal };
    };
    const current = this.#events.current();
    if (name === 'read_list') {
      see(current);
      return written(current);
    }
    if (name === 'clear_list') {
      see({});
      this.#events.onPriced({}, options?.signal);
      return `The list is empty. It held ${written(current)}`;
    }
    if (name === 'change_list') {
      const next = changed(current, args.changes);
      if (typeof next === 'string') {
        return next;
      }
      if (!itemsOf(next).length) {
        return this.callTool('clear_list', {}, options);
      }
      see(current);
      return this.callTool('preview_quote', { items: itemsOf(next) }, options);
    }
    const wanted = quantitiesOf(args.items);
    // A small model prices only what changed and forgets the rest. It may not replace a list it has not seen.
    const seen = this.#seen?.answer === options?.signal && this.#seen;
    if (name === 'preview_quote' && !sameList(current, {}) && !sameList(current, wanted) && !(seen && sameList(current, seen.list))) {
      see(current);
      return `Nothing was priced yet: this would replace the list on the page, which holds ${written(current)}. To add or `
        + 'change products and keep the rest, call change_list. Only if the visitor asked to drop the rest, call preview_quote again.';
    }
    const result = await super.callTool(name, args, options);
    // A list the shop refused, for lack of stock, leaves the page as it was.
    if ((name === 'preview_quote' || name === 'create_quote') && accepted(result)) {
      see(wanted);
      this.#events.onPriced(wanted, options?.signal);
    }
    const created = name === 'create_quote' ? createdQuote(result) : null;
    if (created) {
      this.#events.onCreated(created);
    }
    return result;
  }
}
