// What the page allows a model that forgets the list, which the small free ones do.

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Quantities } from '../src/scene/layout.ts';
import { ShopTools } from '../src/shopTools.ts';
import { openShop } from './shop.ts';

let shop: Awaited<ReturnType<typeof openShop>>;
before(async () => {
  shop = await openShop();
});
after(() => shop.close());

const HELD: Quantities = { 'SIL-01': 11, 'ILU-01': 10 };
const priceOf = (quantities: Quantities) => ({
  items: Object.entries(quantities).map(([sku, quantity]) => ({ sku, quantity })),
});

// A page with a list on it, and one answer of the chat after another.
function page(list: Quantities) {
  const seen = { list, changes: 0 };
  const tools = new ShopTools({
    current: () => seen.list,
    onPriced: (next) => {
      seen.list = next;
      seen.changes += 1;
    },
    onCreated: () => {},
  }, shop.url);
  const answer = () => {
    const { signal } = new AbortController();
    return (name: string, args: Record<string, unknown> = {}) => tools.callTool(name, args, { signal }) as Promise<string>;
  };
  return { seen, answer };
}

test('a list the model has not read is shown to it, not replaced', async () => {
  const { seen, answer } = page(HELD);
  const call = answer();
  const told = await call('preview_quote', priceOf({ 'ESC-01': 9 }));
  assert.match(told, /Nothing was priced/);
  assert.match(told, /"sku":"SIL-01","name":"Silla Brisa","quantity":11/);
  assert.deepEqual(seen, { list: HELD, changes: 0 });

  const whole = { ...HELD, 'ESC-01': 9 };
  assert.equal(JSON.parse(await call('preview_quote', priceOf(whole))).total_bs, 18_548.5);
  assert.deepEqual(seen.list, whole);
});

test('the visitor may still drop products: the second call goes through', async () => {
  const { seen, answer } = page(HELD);
  const call = answer();
  await call('preview_quote', priceOf({ 'SIL-01': 4 }));
  await call('preview_quote', priceOf({ 'SIL-01': 4 }));
  assert.deepEqual(seen.list, { 'SIL-01': 4 });
});

test('what one answer read does not count for the next, nor after a change by hand', async () => {
  const { seen, answer } = page(HELD);
  const first = answer();
  await first('read_list');
  assert.match(await answer()('preview_quote', priceOf({ 'ESC-01': 9 })), /Nothing was priced/);

  const second = answer();
  await second('read_list');
  seen.list = { ...HELD, 'PAP-02': 1 };
  assert.match(await second('preview_quote', priceOf({ 'ESC-01': 9 })), /Nothing was priced/);
});

test('an empty page and the list already on it are priced at once', async () => {
  const empty = page({});
  await empty.answer()('preview_quote', priceOf(HELD));
  assert.deepEqual(empty.seen.list, HELD);
  await empty.answer()('preview_quote', priceOf(HELD));
  assert.equal(empty.seen.changes, 2);
});

test('a change keeps the rest of the list, and is priced whole', async () => {
  const { seen, answer } = page(HELD);
  const change = (sku: string, quantity: unknown) => answer()('change_list', { changes: [{ sku, quantity }] });
  assert.equal(JSON.parse(await change('esc-01', 9)).total_bs, 18_548.5);
  assert.deepEqual(seen.list, { ...HELD, 'ESC-01': 9 });
  await change('SIL-01', 40);
  assert.deepEqual(seen.list, { 'SIL-01': 40, 'ILU-01': 10, 'ESC-01': 9 });
  await change('SIL-01', 0);
  assert.deepEqual(seen.list, { 'ILU-01': 10, 'ESC-01': 9 });
});

test('a change the shop cannot serve leaves the list alone', async () => {
  const { seen, answer } = page(HELD);
  const change = (sku: string, quantity: unknown) => answer()('change_list', { changes: [{ sku, quantity }] });
  assert.match(await change('SIL-99', 1), /No product has the code/);
  assert.match(await change('SIL-01', 1.5), /whole number/);
  assert.match(await change('SIL-01', 50), /40/);
  assert.deepEqual(seen, { list: HELD, changes: 0 });
});

test('taking off the last product empties the list', async () => {
  const { seen, answer } = page({ 'SIL-01': 4 });
  await answer()('change_list', { changes: [{ sku: 'SIL-01', quantity: 0 }] });
  assert.deepEqual(seen.list, {});
});

test('emptying the list tells the model what it held', async () => {
  const { seen, answer } = page(HELD);
  assert.match(await answer()('clear_list'), /It held .*"quantity":11/);
  assert.deepEqual(seen.list, {});
});
