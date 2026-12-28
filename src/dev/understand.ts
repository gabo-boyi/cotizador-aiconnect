// Reads what a visitor writes in Spanish, with rules and a short vocabulary instead of a model. It covers what people
// say to build a list: add, remove, change, swap, ask, and give a name. The scripted model answers from its result.

import { PRODUCTS } from '../../shared/catalog.ts';
import type { Category } from '../../shared/catalog.ts';

type How = 'add' | 'remove' | 'set';

export interface Mention {
  family: string;
  // Set when the visitor named one product of the family, such as "silla cumbre".
  sku?: string;
  quantity?: number;
  how: How;
}

export type Request =
  | { kind: 'edit'; mentions: Mention[] }
  | { kind: 'swap'; from: Mention; to: Mention }
  | { kind: 'keep'; mentions: Mention[] }
  | { kind: 'browse'; mentions: Mention[]; words: string; maxPriceBs?: number; cheapest: boolean }
  | { kind: 'number'; quantity: number; how: How }
  | { kind: 'team'; quantity: number }
  | { kind: 'name'; name: string }
  | { kind: 'clear' | 'show' | 'discount' | 'greeting' | 'thanks' | 'yes' | 'no' | 'quote' | 'elsewhere' | 'unknown' };

interface Family {
  words: string[];
  category: Category;
  // The first product is the one meant by the family's bare name.
  products: Record<string, string[]>;
}

export const FAMILIES: Record<string, Family> = {
  silla: {
    words: ['silla', 'asiento', 'sillon'],
    category: 'sillas',
    products: {
      'SIL-01': ['brisa', 'operativa', 'malla', 'giratoria'],
      'SIL-02': ['cumbre', 'ergonomica', 'ejecutiva', 'gerencial'],
      'SIL-03': ['visita', 'apilable', 'reunion', 'fija', 'espera'],
    },
  },
  escritorio: {
    words: ['escritorio', 'mesa'],
    category: 'escritorios',
    products: { 'ESC-01': ['llano', 'recto', 'simple'], 'ESC-02': ['mirador', 'regulable', 'ajustable', 'electrico'] },
  },
  lampara: { words: ['lampara', 'luz', 'foco', 'velador'], category: 'iluminación', products: { 'ILU-01': ['faro'] } },
  cajonera: { words: ['cajonera', 'cajon', 'gaveta', 'gavetero'], category: 'organización', products: { 'ORG-01': ['nido'] } },
  estante: { words: ['estante', 'estanteria', 'repisa', 'librero'], category: 'organización', products: { 'ORG-02': ['terraza'] } },
  papel: { words: ['papel', 'resma'], category: 'papelería', products: { 'PAP-01': ['nieve'] } },
  cuaderno: { words: ['cuaderno', 'libreta'], category: 'papelería', products: { 'PAP-02': ['sendero'] } },
};

const NUMBERS = [
  'cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece',
  'catorce', 'quince', 'dieciseis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidos',
  'veintitres', 'veinticuatro', 'veinticinco', 'veintiseis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const TENS: Record<string, number> = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100 };

const ADD = /^(agreg|anad|sum[ae]|aument|inclu|met[ea]|otr[oa]s?$|tambien$|ademas$|mas$)/;
const REMOVE = /^(quit|sac[ao]|saqu|elimin|borr|retir|rest[ae]|descart|sin$|menos$)/;
const SET = /^(cambi|modific|corrig|dej[ae]|pon|mejor$|solo$|solamente$|sean?$|necesit|quier|quisier|dame$|deme$|cotiz)/;
const FILLER = new Set((
  'a al con de del el ella en es esa esas ese eso esos esta estas este esto favor la las le les lo los me mi mis nos para '
  + 'pero por porfa porfavor que se si su sus te tu tus un una unas unidad unidades unos y ya x total ahora entonces oficina '
  + 'cotizacion lista modelo modelos tipo bs bolivianos cada'
).split(' '));

export function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

// One slip of the finger, or two in a long word, still count as the word.
function resembles(typed: string, word: string): boolean {
  if (typed === word) {
    return true;
  }
  const allowed = word.length >= 9 ? 2 : word.length >= 5 ? 1 : 0;
  if (!allowed || typed[0] !== word[0] || Math.abs(typed.length - word.length) > allowed) {
    return false;
  }
  let row = Array.from({ length: word.length + 1 }, (_, index) => index);
  for (let i = 1; i <= typed.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= word.length; j += 1) {
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (typed[i - 1] === word[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row.at(-1)! <= allowed;
}

const singular = (token: string) => (/(luces|voces)$/.test(token) ? token.replace(/ces$/, 'z') : token.replace(/(?<=[^aeiou])es$|s$/, ''));
const named = (token: string, words: readonly string[]) => words.some((word) => resembles(token, word) || resembles(singular(token), word));
const familyOf = (token: string) => Object.keys(FAMILIES).find((family) => named(token, FAMILIES[family]!.words));

function productOf(token: string, family?: string): { family: string; sku: string } | undefined {
  for (const [name, { products }] of Object.entries(FAMILIES)) {
    // The first word is the product's own name. The others, such as "regulable", say something only next to its family.
    const sku = Object.keys(products).find((key) => named(token, name === family ? products[key]! : products[key]!.slice(0, 1)));
    if (sku) {
      return { family: name, sku };
    }
  }
  return undefined;
}

function numberOf(token: string): number | undefined {
  const digits = token.match(/^x?(\d{1,4})x?$/);
  if (digits) {
    return Number(digits[1]);
  }
  if (token === 'un' || token === 'una') {
    return 1;
  }
  const index = NUMBERS.indexOf(token);
  return index >= 0 ? index : TENS[token];
}

interface Reading {
  mentions: Mention[];
  // A number that belongs to no product.
  loose?: number;
  // Words that are neither product, number, verb nor filler.
  unknown: string[];
  verb: boolean;
  how: How;
}

// `context` is the family of the product the assistant just asked about, so "la ergonómica" says which chair.
function read(text: string, context?: string): Reading {
  const mentions: Mention[] = [];
  const unknown: string[] = [];
  let how = 'set' as How;
  let verb = false;
  let pending: number | undefined;
  // "una cotización" counts nothing, unlike "una silla".
  let article = false;
  let last: Mention | undefined;
  // "las sillas a 12": a number no product claimed belongs to the product before it.
  const settle = () => {
    if (pending !== undefined && last && last.quantity === undefined) {
      last.quantity = pending;
      pending = undefined;
    }
  };
  const tokens = plain(text).replace(/\d+\s*%/g, ' ').split(/([,;.\n])|[^\p{Letter}\p{Number}]+/u).filter(Boolean);
  tokens.forEach((token, index) => {
    if (/^[,;.\n]$/.test(token)) {
      settle();
      return;
    }
    const number = numberOf(token);
    if (number !== undefined) {
      article = token === 'un' || token === 'una';
      const [tens, and] = [numberOf(tokens[index - 2] ?? ''), tokens[index - 1]];
      pending = and === 'y' && tens !== undefined && tens >= 30 && tens % 10 === 0 && number < 10 && tokens[index - 2]! in TENS
        ? tens + number
        : number;
      return;
    }
    if (named(token, ['docena'])) {
      pending = tokens[index - 1] === 'media' ? 6 : (pending ?? 1) * 12;
      return;
    }
    if (token === 'par') {
      pending = 2;
      return;
    }
    const family = familyOf(token);
    const product = family ? undefined : productOf(token, last?.family ?? context);
    if (product && last?.family === product.family && !last.sku && pending === undefined) {
      last.sku = product.sku;
      return;
    }
    if (family || product) {
      last = { family: family ?? product!.family, how, ...(product && { sku: product.sku }), ...(pending !== undefined && { quantity: pending }) };
      mentions.push(last);
      pending = undefined;
      return;
    }
    if (ADD.test(token) || REMOVE.test(token)) {
      verb = true;
      const next: How = ADD.test(token) ? 'add' : 'remove';
      // "3 sillas más" and "3 sillas menos" say it at the end. Everywhere else the verb rules what follows.
      if (last && /^(mas|menos)$/.test(token)) {
        last.how = next;
      } else {
        settle();
        how = next;
        // "otra lámpara" is one more.
        if (/^otr[oa]$/.test(token)) {
          pending ??= 1;
        }
      }
      return;
    }
    if (SET.test(token)) {
      verb = true;
      how = /^(necesit|quier|quisier|dame|deme|cotiz)/.test(token) && how === 'add' ? how : 'set';
      return;
    }
    if (!FILLER.has(token) && token !== 'media') {
      unknown.push(token);
    }
  });
  settle();
  return { mentions, unknown, verb, how, ...(pending !== undefined && (!article || how === 'add') && { loose: pending }) };
}

const QUESTION = /\?|^\W*(que|cuales?|cuantos?|cuantas?|como|cuando|donde|tienen|tienes|hay|venden|vendes|muestra|muestrame|ensena|busco|ver|quisiera ver|precios?|opciones|recomienda|recomiendame|me recomiendas|catalogo|productos)\b|\b(opciones|modelos|precios?)\b/;
const NAME_LEAD = /^\s*(s[ií],?\s+)?((que\s+)?(sea|est[eé]|va(ya)?|ponl[ao]|ponga|haz(la|lo)?|cr[eé]al[ao]|prep[aá]ral[ao])\s+)*(a\s+nombre\s+de(l)?|mi\s+nombre\s+es|me\s+llamo|soy|es\s+para|para)\s+/i;
const NAME_TAIL = /[\s,.]*(por\s*favor|porfa|gracias)?[\s.!]*$/i;

function nameIn(text: string): string {
  return text.replace(NAME_LEAD, '').replace(NAME_TAIL, '').trim().slice(0, 80);
}

function priceLimit(text: string): number | undefined {
  const found = text.match(/(?:menos de|hasta|maximo|no mas de|debajo de|menor(?:es)? a)\s+(bs\.?\s*)?([\d.,]+)\s*(bs|bolivianos)?/);
  if (!found) {
    return undefined;
  }
  const amount = Number(found[2]!.replace(/\.(?=\d{3})/g, '').replace(',', '.').replace(/\.$/, ''));
  return amount >= 50 || found[1] || found[3] ? amount : undefined;
}

// A name can hold a product, as in "Librería Luz", but then it is written like a name.
function looksLikeName(text: string, mentions: readonly Mention[]): boolean {
  const words = text.split(/\s+/).filter(Boolean);
  return words.length > 0 && words.length <= 8 && (!mentions.length || words.every((word) => word.length < 4 || /^\p{Lu}/u.test(word)));
}

interface Before {
  // The assistant's last message asked for a name: then "Estudio Quinua" is an answer.
  askedName?: boolean;
  family?: string | undefined;
}

export function understand(text: string, { askedName = false, family }: Before = {}): Request {
  const flat = plain(text).trim().replace(/\b(ya )?no (quiero|necesito|me gustan?|hacen falta)\b/, 'quita');
  const maxPriceBs = priceLimit(flat);
  const rest = maxPriceBs === undefined ? flat : flat.replace(/(menos de|hasta|maximo|no mas de|debajo de|menor(es)? a)\s+(bs\.?\s*)?[\d.,]+/, ' ');

  if (/\ba nombre de|mi nombre es|me llamo\b/.test(flat) && nameIn(text)) {
    return { kind: 'name', name: nameIn(text) };
  }
  if (/\b(descuento|rebaja|oferta|promocion)/.test(flat)) {
    return { kind: 'discount' };
  }
  const kept = flat.match(/\b(?:todo|todos|todas)\s+(?:menos|excepto|salvo)\s+(.+)/) ?? flat.match(/\b(?:solo|solamente)\s+(?:deja|quiero|dejame)\s+(.+)/);
  const keeps = kept ? read(kept[1]!).mentions : [];
  if (keeps.length && keeps.every(({ quantity }) => quantity === undefined)) {
    return { kind: 'keep', mentions: keeps };
  }
  if (/\b(mi|la|tu) (lista|cotizacion|pedido)\b.*\?|\b(que|cuanto) (llevo|tengo)\b|\b(cual|cuanto) (es|seria|sale|suma) (el |en )?(total|todo)\b|^(el )?total\W*$|^cuanto (es|sale|seria|cuesta todo)\W*$/.test(flat)) {
    return { kind: 'show' };
  }
  if (/\b(vacia|vaciar|empez\w* de (nuevo|cero)|empecemos de|borra\w* todo|quita\w* todo|elimina\w* todo|nueva lista)/.test(flat)) {
    return { kind: 'clear' };
  }

  const swap = flat.match(/\b(?:cambi|reemplaz|sustitu|remplaz)\w*\s+(.+?)\s+por\s+(.+)/);
  const instead = flat.match(/(.+?)\s+en (?:vez|lugar) de\s+(.+)/);
  const [from, to] = swap ? [read(swap[1]!).mentions[0], read(swap[2]!).mentions[0]]
    : instead ? [read(instead[2]!).mentions[0], read(instead[1]!).mentions[0]] : [];
  if (from && to) {
    return { kind: 'swap', from, to };
  }

  const { mentions, unknown, verb, how, loose } = read(rest, family);
  const counted = mentions.some(({ quantity }) => quantity !== undefined);
  const removes = mentions.some(({ how }) => how === 'remove');
  const cheapest = /barat|economic|menor precio/.test(flat);
  if (mentions.length && (counted || removes) && maxPriceBs === undefined) {
    return { kind: 'edit', mentions };
  }
  const people = flat.match(/\b(?:somos|para)\s+(\w+)\b|\b(\w+)\s+(?:personas|empleados|trabajadores|puestos|puesto)\b/);
  const quantity = people && numberOf(people[1] ?? people[2] ?? '');
  if (quantity && !mentions.length) {
    return { kind: 'team', quantity };
  }
  if (/\b(entreg|envi[oa]|delivery|garantia|pag[oa]|tarjeta|qr\b|factur|horario|direccion|ubicad|telefono)/.test(flat)) {
    return { kind: 'elsewhere' };
  }
  if (QUESTION.test(flat) || maxPriceBs !== undefined || cheapest) {
    const words = unknown.filter((word) => !QUESTION.test(word) && !/^(cual|barat|economic|cuest|val|precio|buen|algun|muestr|dispon|recomiend)/.test(word)).join(' ');
    return { kind: 'browse', mentions, words, cheapest, ...(maxPriceBs !== undefined && { maxPriceBs }) };
  }
  if (loose !== undefined && !unknown.length && !mentions.length) {
    return { kind: 'number', quantity: loose, how };
  }
  if (/^(si|sip|claro|dale|ok|okay|okey|ya|bueno|perfecto|correcto|de acuerdo|esta bien|listo|la misma|el mismo|esa misma)\b[\s,.!]*(por favor|porfa|gracias|esta bien|perfecto|dale)?[\s.!]*$/.test(flat)) {
    return { kind: 'yes' };
  }
  if (/^(eso es todo|nada mas|solo eso|es todo|asi esta bien|no,? (eso es todo|nada mas|asi esta bien))/.test(flat) || (/\bcotiza/.test(flat) && !mentions.length)) {
    return { kind: 'quote' };
  }
  if (/^no\b/.test(flat)) {
    return { kind: 'no' };
  }
  if (/^(muchas )?gracias/.test(flat)) {
    return { kind: 'thanks' };
  }
  if (/^(hola|buen[oa]s|que tal|saludos)\b/.test(flat)) {
    return { kind: 'greeting' };
  }
  if ((askedName || /^\s*[Pp]ara\s+(el\s+|la\s+)?\p{Lu}/u.test(text)) && !verb && unknown.length && looksLikeName(nameIn(text), mentions)) {
    return { kind: 'name', name: nameIn(text) };
  }
  // "agrega escritorios": the product is clear, how many is not.
  return mentions.length ? { kind: 'edit', mentions } : { kind: 'unknown' };
}

const nameOf = (sku: string) => PRODUCTS.find((product) => product.sku === sku)!.name;

export type List = Record<string, number>;

// The product a mention means. "las sillas" are the ones already on the list, if any are.
export function productFor({ family, sku }: Mention, list: List): string {
  const products = Object.keys(FAMILIES[family]!.products);
  return sku ?? products.find((candidate) => list[candidate]) ?? products[0]!;
}

// Applies what the visitor asked to the list. `missing` names what they want to take away and never had.
export function edited(list: List, mentions: readonly Mention[]): { list: List; missing: string[] } {
  const next = { ...list };
  const missing: string[] = [];
  for (const mention of mentions) {
    const { family, sku, quantity, how } = mention;
    const product = productFor(mention, next);
    if (how !== 'remove') {
      next[product] = (how === 'add' ? next[product] ?? 0 : 0) + quantity!;
    } else if (quantity === undefined) {
      const all = (sku ? [sku] : Object.keys(FAMILIES[family]!.products)).filter((candidate) => next[candidate]);
      all.forEach((candidate) => delete next[candidate]);
      if (!all.length) {
        missing.push(nameOf(product));
      }
    } else if (next[product]) {
      next[product] = Math.max(0, next[product]! - quantity);
    } else {
      missing.push(nameOf(product));
    }
  }
  return { list: Object.fromEntries(Object.entries(next).filter(([, quantity]) => quantity > 0)), missing };
}
