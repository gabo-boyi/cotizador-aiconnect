// The office of the scene: where each piece stands, and which list the chat's calls put in it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PRODUCTS } from '../shared/catalog.ts';
import { MODELLED } from '../src/scene/furniture.ts';
import { placeOffice, reachOf } from '../src/scene/layout.ts';
import { createdQuote, quantitiesOf } from '../src/shopTools.ts';

const EVERYTHING = Object.fromEntries(PRODUCTS.map(({ sku }) => [sku, 6]));

test('every product has a model, and every unit gets its own place', () => {
  assert.deepEqual([...MODELLED].sort(), PRODUCTS.map(({ sku }) => sku).sort());
  const placed = placeOffice(EVERYTHING);
  assert.equal(placed.length, PRODUCTS.length * 6);
  assert.equal(new Set(placed.map(({ key }) => key)).size, placed.length);
  assert.ok(placed.every(({ x, y, z, turn }) => [x, y, z, turn].every(Number.isFinite) && y >= 0));
  const reach = reachOf(placed);
  assert.ok(placed.every(({ x, z }) => Math.abs(x) <= reach.x && Math.abs(z) <= reach.z));
});

test('no two pieces stand in the same spot, in small and in crowded offices', () => {
  const offices = [EVERYTHING, { 'ESC-01': 18, 'SIL-01': 24 }, { 'SIL-01': 10, 'ILU-01': 10 }, { 'SIL-03': 24, 'ORG-02': 9 }, { 'ORG-01': 14 }, { 'PAP-01': 40, 'PAP-02': 40 }];
  for (const office of offices) {
    const placed = placeOffice(office);
    placed.forEach((one, index) => {
      for (const other of placed.slice(index + 1)) {
        const apart = Math.hypot(one.x - other.x, one.y - other.y, one.z - other.z);
        assert.ok(apart > 0.015, `${one.key} and ${other.key} in ${JSON.stringify(office)}`);
      }
    });
  }
});

test('a piece keeps its identity while the list grows, and a huge order stays drawable', () => {
  const keys = (quantity: number) => placeOffice({ 'SIL-01': quantity }).map(({ key }) => key);
  assert.deepEqual(keys(5).filter((key) => keys(3).includes(key)), keys(3));
  assert.deepEqual(placeOffice({}), []);
  assert.ok(placeOffice(Object.fromEntries(PRODUCTS.map(({ sku, stock }) => [sku, stock]))).length <= 260);
});

test('the scene takes only known products and whole quantities from what the model wrote', () => {
  assert.deepEqual(
    quantitiesOf([{ sku: ' sil-01', quantity: 2 }, { sku: 'SIL-01', quantity: 3 }, { sku: 'NO-99', quantity: 1 }, { sku: 'ESC-01', quantity: -4 }, { sku: 'ILU-01', quantity: 1.5 }, null]),
    { 'SIL-01': 5 },
  );
  assert.deepEqual(quantitiesOf('10 sillas'), {});
});

test('the ticket opens only a quote of this shop', () => {
  assert.deepEqual(createdQuote('{"number":"COT-0001","url":"/cotizacion/abc-123"}'), { number: 'COT-0001', url: '/cotizacion/abc-123' });
  assert.equal(createdQuote('{"number":"COT-0001","url":"https://example.com/cotizacion/abc"}'), null);
  assert.equal(createdQuote('{"number":"COT-0001","url":"//example.com"}'), null);
  assert.equal(createdQuote('The visitor declined.'), null);
});
