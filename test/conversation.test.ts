// What the scripted assistant makes of a conversation: the list on the page after each message.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { openShop } from './shop.ts';
import type { Visitor } from './shop.ts';

let shop: Awaited<ReturnType<typeof openShop>>;
before(async () => {
  shop = await openShop();
});
after(() => shop.close());

// Each step: what the visitor writes, the list it leaves, and words the answer holds.
type Step = [text: string, list: Record<string, number>, answer?: RegExp];

async function follow(steps: Step[], visitor: Visitor = shop.visit()): Promise<Visitor> {
  for (const [text, list, answer] of steps) {
    const said = await visitor.say(text);
    assert.deepEqual(visitor.list, list, `${text} -> ${said}`);
    if (answer) {
      assert.match(said, answer, text);
    }
  }
  return visitor;
}

const TEN = { 'SIL-01': 10, 'ILU-01': 10 };

test('adding keeps what was on the list', async () => {
  await follow([
    ['Necesito 10 sillas y 10 lámparas para mi oficina', TEN, /Bs 9\.167,50/],
    ['agrega 9 escritorios', { ...TEN, 'ESC-01': 9 }, /Agregué 9 × Escritorio Llano.*Bs 17\.807,50/s],
    ['3 sillas más', { ...TEN, 'SIL-01': 13, 'ESC-01': 9 }, /Silla Brisa pasa de 10 a 13/],
  ]);
});

test('a product without a number gets asked about, and the bare number answers', async () => {
  await follow([
    ['Necesito 10 sillas y 10 lámparas', TEN],
    ['agrega escritorios', TEN, /Cuántas unidades de Escritorio Llano/],
    ['9', { ...TEN, 'ESC-01': 9 }],
  ]);
});

test('a number after a search counts the product found', async () => {
  await follow([
    ['Necesito 10 sillas y 10 lámparas', TEN],
    ['¿Qué escritorios tienen por menos de Bs\u00a01.500?', TEN, /Escritorio Llano/],
    ['9', { ...TEN, 'ESC-01': 9 }],
  ]);
});

test('removing, changing and swapping', async () => {
  await follow([
    ['10 sillas, 10 lámparas y 2 estantes', { ...TEN, 'ORG-02': 2 }],
    ['quita las lámparas', { 'SIL-01': 10, 'ORG-02': 2 }, /Quité Lámpara Faro/],
    ['cambia las sillas a 12', { 'SIL-01': 12, 'ORG-02': 2 }],
    ['quita 2 sillas', { 'SIL-01': 10, 'ORG-02': 2 }],
    ['cambia las sillas por sillas ergonómicas', { 'SIL-02': 10, 'ORG-02': 2 }],
    ['quita las cajoneras', { 'SIL-02': 10, 'ORG-02': 2 }, /No tienes Cajonera Nido/],
    ['borra todo', {}, /vacía/],
  ]);
});

test('the shelf and the chat share one list', async () => {
  const visitor = await follow([['Necesito 10 sillas', { 'SIL-01': 10 }]]);
  visitor.list = { 'SIL-01': 4, 'ORG-01': 2 };
  await follow([['agrega 9 escritorios', { 'SIL-01': 4, 'ORG-01': 2, 'ESC-01': 9 }]], visitor);
  visitor.list = { 'SIL-01': 4 };
  await follow([['Estudio Quinua', { 'SIL-01': 4 }, /COT-/]], visitor);
  assert.equal(visitor.asked[0]!.arguments.approved_total_bs, 3120);
});

test('too many units: the shop says how many there are and "sí" takes them', async () => {
  const visitor = await follow([
    ['Necesito 5 sillas', { 'SIL-01': 5 }],
    ['agrega 20 escritorios regulables', { 'SIL-01': 5 }, /Solo hay 5 unidades de Escritorio Mirador.*¿Pongo 5\?/],
    ['sí', { 'SIL-01': 5, 'ESC-02': 5 }],
  ]);
  assert.equal(visitor.asked.length, 0);
});

test('a team gets a desk, a chair and a lamp each', async () => {
  await follow([
    ['somos 6 personas', { 'ESC-01': 6, 'SIL-01': 6, 'ILU-01': 6 }],
  ]);
});

test('short answers refer to what was just said', async () => {
  await follow([
    ['quiero sillas', {}, /Cuántas unidades de Silla Brisa/],
    ['la ergonómica', {}, /Cuántas unidades de Silla Cumbre/],
    ['6', { 'SIL-02': 6 }],
    ['agrega 4 escritorios', { 'SIL-02': 6, 'ESC-01': 4 }],
    ['agrega una más', { 'SIL-02': 6, 'ESC-01': 4 }, /De cuál agrego 1/],
    ['la silla', { 'SIL-02': 7, 'ESC-01': 4 }],
    ['otra lámpara', { 'SIL-02': 7, 'ESC-01': 4, 'ILU-01': 1 }],
    ['quita todo menos las sillas', { 'SIL-02': 7 }],
    ['¿cuánto es el total?', { 'SIL-02': 7 }, /Bs 10\.150,00/],
  ]);
});

test('only a name becomes the name of a quote', async () => {
  const visitor = await follow([
    ['Necesito 2 sillas', { 'SIL-01': 2 }],
    ['duplica las sillas', { 'SIL-01': 2 }],
  ]);
  assert.equal(visitor.asked.length, 0);
  await follow([['2 sillas', { 'SIL-01': 2 }, /A nombre de quién/]], visitor);
  await follow([['Librería Luz', { 'SIL-01': 2 }, /COT-/]], visitor);
  assert.equal(visitor.asked[0]!.arguments.customer_name, 'Librería Luz');
});

test('questions change nothing', async () => {
  await follow([
    ['hola', {}, /Hola/],
    ['¿tienen impresoras?', {}, /No tenemos eso/],
    ['¿cuál es la silla más barata?', {}, /Silla Visita/],
    ['¿Desde cuántas unidades hay descuento?', {}, /5%.*10%/],
    ['¿hacen entregas?', {}, /demostración/],
    ['asdf qwer', {}, /No te entendí/],
    ['quiero una cotización', {}, /vacía/],
  ]);
});
