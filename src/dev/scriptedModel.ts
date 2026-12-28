// A stand-in for the visitor's model, for the tests and for `npm run scripted`. It reads each message with rules
// (understand.ts) and works through the same tools a real model gets. Its Spanish is narrow, and it says nothing about
// how a real model behaves.

import type { AssistantMessage, ChatMessage, ToolCall } from '@tensorpass/aiconnect';
import { PRODUCTS } from '../../shared/catalog.ts';
import { formatBs } from '../../shared/money.ts';
import { edited, FAMILIES, productFor, understand } from './understand.ts';
import type { List, Mention, Request } from './understand.ts';

type Items = { sku: string; quantity: number }[];

const HELP = 'Puedes decirme, por ejemplo, «agrega 4 escritorios», «quita las lámparas» o «cambia las sillas a 12».';
const FAMILY_NAMES = 'sillas, escritorios, lámparas, cajoneras, estantes y papelería';

function textOf(message: ChatMessage | undefined): string {
  if (!message) {
    return '';
  }
  return typeof message.content === 'string'
    ? message.content
    : message.content.map((part) => (part.type === 'text' ? part.text : '')).join('');
}

// The chat wraps what a visitor or a tool wrote in tags that mark it as data.
function unwrapped(text: string): string {
  return text.replace(/<[^>]*>/g, '').trim();
}

// The JSON a tool answered, or null when it answered in plain text.
function resultOf(message: ChatMessage | undefined): any {
  const found = unwrapped(textOf(message)).match(/[[{][\s\S]*[\]}]/);
  try {
    return found && JSON.parse(found[0]);
  } catch {
    return null;
  }
}

const say = (content: string): AssistantMessage => ({ role: 'assistant', content });
const price = (bolivianos: number) => formatBs(Math.round(bolivianos * 100));
const count = (quantity: number, name: string) => `${quantity}\u00a0×\u00a0${name}`;
const nameOf = (sku: string) => PRODUCTS.find((product) => product.sku === sku)?.name ?? sku;
const itemsOf = (list: List): Items => Object.entries(list).map(([sku, quantity]) => ({ sku, quantity }));
const listOf = (items: Items | null): List => Object.fromEntries((items ?? []).map(({ sku, quantity }) => [sku, quantity]));

// What changed between two lists, in the words of a shop assistant.
function changes(before: List, after: List): string {
  const skus = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((sku) => before[sku] !== after[sku]);
  const added = skus.filter((sku) => !before[sku]).map((sku) => count(after[sku]!, nameOf(sku)));
  const removed = skus.filter((sku) => !after[sku]).map(nameOf);
  const moved = skus.filter((sku) => before[sku] && after[sku]).map((sku) => `${nameOf(sku)} pasa de ${before[sku]} a ${after[sku]}`);
  return [
    added.length && `Agregué ${added.join(', ')}.`,
    removed.length && `Quité ${removed.join(', ')}.`,
    moved.length && `${moved.join(', ')}.`,
  ].filter(Boolean).join(' ');
}

class Turn {
  readonly #messages: ChatMessage[];
  readonly #steps: ChatMessage[];
  readonly #before: string;
  readonly #text: string;
  readonly #request: Request;

  constructor(messages: ChatMessage[]) {
    const asked = messages.findLastIndex(({ role }) => role === 'user');
    this.#messages = messages;
    this.#steps = messages.slice(asked + 1);
    this.#text = unwrapped(textOf(messages[asked]));
    // What the assistant said last, which a short answer such as "9" or "sí" refers to.
    this.#before = textOf(messages.slice(0, Math.max(0, asked)).findLast(({ role, content }) => role === 'assistant' && content));
    const discussed = PRODUCTS.find(({ name }) => this.#before.includes(name))?.sku;
    this.#request = understand(this.#text, {
      askedName: /a nombre de/i.test(this.#before),
      family: discussed && /\?\s*$/.test(this.#before)
        ? Object.keys(FAMILIES).find((family) => discussed in FAMILIES[family]!.products)
        : undefined,
    });
  }

  answer(): AssistantMessage {
    const last = this.#steps.at(-1);
    if (last?.role === 'tool') {
      return this.#afterTool(last);
    }
    // The page sends the visitor's list as "10 × Silla Brisa (SIL-01), 2 × ...".
    const listed = [...this.#text.matchAll(/(\d+)\s×\s[^(]+\(([A-Z]{3}-\d{2})\)/g)].map(([, quantity, sku]) => ({ sku: sku!, quantity: Number(quantity) }));
    if (listed.length) {
      return this.#call('preview_quote', { items: listed });
    }
    const request = this.#request;
    switch (request.kind) {
      case 'browse':
        return this.#call('search_products', this.#search(request));
      case 'clear':
        return this.#call('clear_list', {});
      case 'discount':
        return say('Desde 10 unidades de un mismo producto tienes 5% de descuento, y desde 25 tienes 10%. No puedo dar otros descuentos.');
      case 'greeting':
        return say(`¡Hola! Te ayudo a armar tu oficina. ${HELP}`);
      case 'thanks':
        return say('¡De nada! Si quieres cambiar algo de tu lista, dime.');
      case 'elsewhere':
        return say('Eso no te lo puedo decir: es una tienda de demostración. Te ayudo con los muebles, los precios y la cotización.');
      case 'no':
        return say('De acuerdo. ¿Qué cambio en tu lista?');
      case 'unknown':
        return say(`No te entendí. ${HELP}`);
      default:
        return this.#call('read_list', {});
    }
  }

  #afterTool(message: ChatMessage & { role: 'tool' }): AssistantMessage {
    const result = resultOf(message);
    switch (message.name) {
      case 'read_list':
        return this.#withList(listOf(result));
      case 'search_products':
        return this.#offer(result ?? []);
      case 'clear_list':
        return say('Listo, tu lista quedó vacía. ¿Qué necesitas?');
      case 'create_quote':
        return say(result
          ? `Listo, creé la cotización **${result.number}**, válida hasta el ${result.valid_until}.`
          : 'No creé la cotización. ¿Qué cambio en tu lista?');
      default:
        return result ? this.#priced(result) : this.#refused(unwrapped(textOf(message)).replace(/^Tool error:\s*/, ''));
    }
  }

  // The visitor's request, now that the list on the page is known.
  #withList(list: List): AssistantMessage {
    const request = this.#request;
    const empty = !Object.keys(list).length;
    switch (request.kind) {
      case 'edit':
        return this.#edit(list, request.mentions);
      case 'team':
        return this.#edit(list, ['escritorio', 'silla', 'lampara'].map((family): Mention => ({ family, how: 'set', quantity: request.quantity })));
      case 'keep': {
        const kept = request.mentions.flatMap(({ family, sku }) => (sku ? [sku] : Object.keys(FAMILIES[family]!.products)));
        const next = Object.fromEntries(Object.entries(list).filter(([sku]) => kept.includes(sku)));
        return Object.keys(next).length ? this.#preview(next) : say(`No tienes ${nameOf(productFor(request.mentions[0]!, list))} en tu lista. ¿Qué cambio?`);
      }
      case 'swap': {
        const { from, to } = request;
        const leaving = (from.sku ? [from.sku] : Object.keys(FAMILIES[from.family]!.products)).filter((sku) => list[sku]);
        if (!leaving.length) {
          return say(`No tienes ${nameOf(productFor(from, list))} en tu lista. ¿Qué cambio?`);
        }
        const quantity = to.quantity ?? leaving.reduce((sum, sku) => sum + list[sku]!, 0);
        const kept = Object.fromEntries(Object.entries(list).filter(([sku]) => !leaving.includes(sku)));
        const arriving = productFor(to, kept);
        return this.#preview({ ...kept, [arriving]: (kept[arriving] ?? 0) + quantity });
      }
      case 'number': {
        const { quantity } = request;
        const meant = PRODUCTS.filter(({ name }) => this.#before.includes(name)).map(({ sku }) => sku);
        const candidates = meant.length && /cuántas/i.test(this.#before) ? meant : Object.keys(list);
        if (candidates.length !== 1) {
          return say(candidates.length ? `¿De cuál ${request.how === 'add' ? 'agrego' : 'pongo'} ${quantity}: ${candidates.map(nameOf).join(', ')}?` : `¿${quantity} de qué? Tenemos ${FAMILY_NAMES}.`);
        }
        const [sku] = candidates as [string];
        const adds = request.how === 'add' || /agrego/.test(this.#before);
        return this.#preview({ ...list, [sku]: (adds ? list[sku] ?? 0 : 0) + quantity });
      }
      case 'yes': {
        const offered = this.#before.match(/¿Pongo (\d+)\?/);
        if (offered) {
          return this.#preview(this.#clipped(Number(offered[1])));
        }
        const known = this.#knownName();
        if (known && this.#before.includes(known) && !empty) {
          return this.#create(list, known);
        }
        return empty ? say(`¿Qué necesitas? ${HELP}`) : say(this.#askName());
      }
      case 'name':
        return empty ? say(`Primero armemos tu lista. ${HELP}`) : this.#create(list, request.name);
      default:
        return empty ? say(`Tu lista está vacía. ${HELP}`) : this.#preview(list);
    }
  }

  #edit(list: List, mentions: Mention[]): AssistantMessage {
    // "¿De cuál agrego 9: ...?" and then "la cumbre".
    const [, verb, number] = this.#before.match(/¿De cuál (agrego|pongo) (\d+)/) ?? [];
    const waiting = Number(number);
    const asHow = verb === 'agrego' ? { how: 'add' as const } : {};
    const counted = mentions.some(({ quantity }) => quantity !== undefined);
    const whole = mentions.map((mention) => (
      mention.how === 'remove' || mention.quantity !== undefined ? mention : { ...mention, ...asHow, quantity: waiting || (counted ? 1 : undefined) }
    )) as Mention[];
    const uncounted = whole.find(({ how, quantity }) => how !== 'remove' && quantity === undefined);
    if (uncounted) {
      const { how } = uncounted;
      return say(`¿Cuántas unidades de ${nameOf(productFor(uncounted, list))} ${how === 'add' ? 'agrego' : 'necesitas'}?`);
    }
    const { list: next, missing } = edited(list, whole);
    if (missing.length && JSON.stringify(next) === JSON.stringify(list)) {
      return say(`No tienes ${missing.join(' ni ')} en tu lista. ¿Qué cambio?`);
    }
    return Object.keys(next).length ? this.#preview(next) : this.#call('clear_list', {});
  }

  #priced(quote: any): AssistantMessage {
    const after = listOf(quote.lines);
    if (this.#request.kind === 'name' || (this.#request.kind === 'yes' && this.#before.includes(this.#knownName() ?? '\n'))) {
      return this.#create(after, this.#request.kind === 'name' ? this.#request.name : this.#knownName()!);
    }
    const read = this.#steps.find((step) => step.role === 'tool' && step.name === 'read_list');
    const before = read ? listOf(resultOf(read)) : {};
    const news = Object.keys(before).length ? changes(before, after) : '';
    const list = quote.lines.map(({ quantity, name }: any) => `- ${count(quantity, name)}`).join('\n');
    const saved = quote.discount_bs ? `, con ${price(quote.discount_bs)} de descuento por volumen` : '';
    return say(`${news} ${news ? 'Tu lista' : 'Esta es tu lista'}:\n\n${list}\n\nEl total es **${price(quote.total_bs)}**${saved}. ${this.#askName()}`.trim());
  }

  // The shop's own words, such as "Solo hay 5 unidades de Escritorio Mirador y se pidieron 20."
  #refused(reason: string): AssistantMessage {
    const stock = reason.match(/Solo hay (\d+) unidades/);
    return say(stock ? `${reason} ¿Pongo ${stock[1]}?` : `${reason} ¿Qué cambio?`);
  }

  // The list the shop refused, with the product that was short brought down to what there is.
  #clipped(stock: number): List {
    const failed = this.#messages.findLast((message) => message.role === 'assistant' && message.toolCalls?.[0]?.name === 'preview_quote');
    const items = (failed?.role === 'assistant' ? failed.toolCalls?.[0]?.arguments.items : []) as Items;
    return listOf(items.map(({ sku, quantity }) => ({ sku, quantity: this.#before.includes(nameOf(sku)) ? Math.min(stock, quantity) : quantity })));
  }

  #offer(products: { name: string; price_bs: number; stock: number }[]): AssistantMessage {
    if (!products.length) {
      return say(`No tenemos eso. Vendemos ${FAMILY_NAMES}.`);
    }
    const cheapest = this.#request.kind === 'browse' && this.#request.cheapest;
    const shown = cheapest ? [products.reduce((least, product) => (product.price_bs < least.price_bs ? product : least))] : products;
    if (shown.length === 1) {
      const { name, price_bs, stock } = shown[0]!;
      return say(`${cheapest ? 'Lo más económico es' : 'Tenemos'} **${name}** a ${price(price_bs)}, con ${stock} en stock. ¿Cuántas unidades agrego?`);
    }
    const list = shown.map(({ name, price_bs }) => `- **${name}** a ${price(price_bs)}`).join('\n');
    return say(`Tenemos:\n\n${list}\n\n¿Cuál agrego, y cuántas unidades?`);
  }

  #search({ mentions, words, maxPriceBs }: Request & { kind: 'browse' }): Record<string, unknown> {
    const limit = maxPriceBs === undefined ? {} : { max_price_bs: maxPriceBs };
    const [only] = mentions;
    const alone = ['silla', 'escritorio', 'lampara'];
    if (mentions.length === 1 && !only!.sku && alone.includes(only!.family)) {
      return { category: FAMILIES[only!.family]!.category, ...limit };
    }
    const query = mentions.map(({ family, sku }) => (sku ? nameOf(sku) : family)).join(' ') || words;
    return { ...(query && { query: query.slice(0, 100) }), ...limit };
  }

  // The name of the last quote of this chat, to offer it again.
  #knownName(): string | undefined {
    const call = this.#messages.flatMap((message) => (message.role === 'assistant' ? message.toolCalls ?? [] : [])).findLast(({ name }) => name === 'create_quote');
    return call && String(call.arguments.customer_name);
  }

  #askName(): string {
    const known = this.#knownName();
    return known ? `¿La preparo a nombre de ${known} o de alguien más?` : '¿A nombre de quién preparo la cotización?';
  }

  // The visitor may have changed the list by hand since the last price, so its total has to be of this very list.
  #create(list: List, name: string): AssistantMessage {
    const quote = resultOf(this.#messages.findLast((message) => message.role === 'tool' && message.name === 'preview_quote'));
    const priced = listOf(quote?.lines);
    const same = Object.keys(list).length === Object.keys(priced).length && Object.keys(list).every((sku) => list[sku] === priced[sku]);
    return same
      ? this.#call('create_quote', { customer_name: name, items: itemsOf(list), approved_total_bs: quote.total_bs })
      : this.#preview(list);
  }

  #preview(list: List): AssistantMessage {
    return this.#call('preview_quote', { items: itemsOf(list) });
  }

  #call(name: string, args: Record<string, unknown>): AssistantMessage {
    const toolCall: ToolCall = { id: `scripted_${this.#messages.length}`, name, arguments: args };
    return { role: 'assistant', content: '', toolCalls: [toolCall] };
  }
}

export function scriptedAnswer(messages: ChatMessage[]): AssistantMessage {
  return new Turn(messages).answer();
}
