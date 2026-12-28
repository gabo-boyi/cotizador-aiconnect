import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QuoteStore } from '../server/quoteStore.ts';

const request = { customerName: 'Ana', items: [{ sku: 'SIL-01', quantity: 2 }], approvedTotalBs: 1560 };
const at = (seconds: number) => new Date(Date.UTC(2027, 0, 1, 12, 0, seconds));

test('a total other than the approved one writes nothing', () => {
  const store = new QuoteStore();
  for (const approvedTotalBs of [1559.99, 1, Number.NaN]) {
    assert.throws(() => store.create({ ...request, approvedTotalBs }), /No se creó la cotización/);
  }
  assert.equal(store.size, 0);
});

test('a copy with the same key gets the first quote, however late it comes', () => {
  const store = new QuoteStore();
  const first = store.create({ ...request, idempotencyKey: 'k1' }, at(0));
  assert.equal(store.create({ ...request, idempotencyKey: 'k1' }, at(3600)), first);
  assert.notEqual(store.create({ ...request, idempotencyKey: 'k2' }, at(1)), first);
  assert.equal(store.size, 2);
});

test('with no key, an identical request within a minute counts as a copy', () => {
  const store = new QuoteStore();
  const first = store.create(request, at(0));
  assert.equal(store.create(request, at(59)), first);
  assert.notEqual(store.create({ ...request, customerName: 'Luis' }, at(1)), first);
  assert.equal(store.create(request, at(61)).number, 'COT-0003');
  // The same request with a wrong total is checked again, not answered with the earlier quote.
  assert.throws(() => store.create({ ...request, approvedTotalBs: 1 }, at(2)), /No se creó/);
});

test('the store drops the oldest quote at its limit', () => {
  const store = new QuoteStore(2);
  const [first, , last] = ['a', 'b', 'c'].map((customerName) => store.create({ ...request, customerName }));
  assert.equal(store.size, 2);
  assert.equal(store.get(first!.id), undefined);
  assert.equal(store.get(last!.id), last);
});

test('a name with no text, or too long, is refused', () => {
  const store = new QuoteStore();
  assert.throws(() => store.create({ ...request, customerName: '  \n ' }), /nombre del cliente/);
  assert.throws(() => store.create({ ...request, customerName: 'x'.repeat(81) }), /nombre del cliente/);
});
