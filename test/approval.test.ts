import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import type { ApprovalAnswer } from '@tensorpass/aiconnect';
import { openShop } from './shop.ts';

let shop: Awaited<ReturnType<typeof openShop>>;
beforeEach(async () => {
  shop = await openShop();
});
afterEach(() => shop.close());

// Asks for a quote and then gives a name, answering each approval card with `answer`.
async function talk(answer: ApprovalAnswer, names = ['Ana Quispe']) {
  const visitor = shop.visit(answer);
  let last = '';
  for (const text of ['Necesito 10 sillas y 10 lámparas', ...names]) {
    last = await visitor.say(text);
  }
  return { visitor, last };
}

test('the quote is created once the visitor approves, and the reads ask nothing', async () => {
  const { visitor, last } = await talk('approve');
  assert.deepEqual(visitor.asked.map(({ name }) => name), ['create_quote']);
  assert.equal(visitor.asked[0]!.arguments.approved_total_bs, 9167.5);
  assert.deepEqual(visitor.heldAtCard, [0]);
  assert.equal(shop.store.size, 1);
  assert.match(last, /COT-0001/);
});

test('a declined card creates nothing', async () => {
  const { visitor, last } = await talk('decline');
  assert.equal(visitor.asked.length, 1);
  assert.equal(shop.store.size, 0);
  assert.match(last, /No creé la cotización/);
});

test('each quote needs its own approval', async () => {
  const { visitor } = await talk('approve', ['Ana Quispe', 'a nombre de Luis Mamani']);
  assert.deepEqual(visitor.heldAtCard, [0, 1]);
  assert.equal(shop.store.size, 2);
});

test('"always approve in this chat" is no valid answer to a quote', async () => {
  await talk('approveKind');
  assert.equal(shop.store.size, 0);
});
