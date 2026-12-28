import assert from 'node:assert/strict';
import { test } from 'node:test';
import { searchProducts } from '../shared/catalog.ts';
import { formatBs } from '../shared/money.ts';
import { priceQuote, QuoteError } from '../server/pricing.ts';

test('the discount starts at 10 units and grows at 25', () => {
  const total = (quantity: number) => priceQuote([{ sku: 'PAP-01', quantity }]).totalCents;
  assert.equal(total(9), 9 * 3_800);
  assert.equal(total(10), 38_000 - 1_900);
  assert.equal(total(24), 91_200 - 4_560);
  assert.equal(total(25), 95_000 - 9_500);
});

test('subtotal, discount and total add up, in whole centavos', () => {
  const quote = priceQuote([{ sku: 'PAP-02', quantity: 11 }, { sku: 'ESC-01', quantity: 1 }]);
  // 11 × 24.50 = 269.50, whose 5% is 13.475: the half centavo is rounded once.
  assert.equal(quote.discountCents, 1_348);
  assert.equal(quote.subtotalCents - quote.discountCents, quote.totalCents);
  assert.ok(quote.lines.every((line) => Number.isInteger(line.totalCents)));
});

test('one product on two lines counts as one, for the discount and for the stock', () => {
  const quote = priceQuote([{ sku: 'SIL-01', quantity: 6 }, { sku: 'sil-01', quantity: 6 }]);
  assert.equal(quote.lines.length, 1);
  assert.equal(quote.lines[0]!.discountPercent, 5);
  assert.throws(() => priceQuote([{ sku: 'ESC-02', quantity: 3 }, { sku: 'ESC-02', quantity: 3 }]), /Solo hay 5 unidades/);
});

test('a request that cannot be priced is refused with a reason', () => {
  assert.throws(() => priceQuote([]), QuoteError);
  assert.throws(() => priceQuote([{ sku: 'NO-99', quantity: 1 }]), /No existe un producto/);
  for (const quantity of [0, -5, 1.5, Number.NaN, Infinity]) {
    assert.throws(() => priceQuote([{ sku: 'SIL-01', quantity }]), /número entero/);
  }
});

test('the search ignores accents, plurals and filler words, and filters by price', () => {
  const skus = (search: Parameters<typeof searchProducts>[0]) => searchProducts(search).map(({ sku }) => sku);
  assert.deepEqual(skus({ query: 'lamparas' }), ['ILU-01']);
  assert.deepEqual(skus({ query: 'sillas para la oficina' }), ['SIL-01', 'SIL-02', 'SIL-03']);
  assert.deepEqual(skus({ category: 'escritorios', maxPriceBs: 1500 }), ['ESC-01']);
  assert.deepEqual(skus({ query: 'impresora' }), []);
  assert.deepEqual(skus({ query: 'silla ergonómica' }), ['SIL-02']);
  assert.deepEqual(skus({ query: 'sillas y lámparas' }), ['SIL-01', 'SIL-02', 'SIL-03', 'ILU-01']);
  assert.equal(skus({}).length, 10);
});

test('amounts are written the Bolivian way', () => {
  assert.equal(formatBs(123_456_750), 'Bs\u00a01.234.567,50');
  assert.equal(formatBs(5), 'Bs\u00a00,05');
  assert.equal(formatBs(-1_348), '-Bs\u00a013,48');
  assert.equal(formatBs(-0), 'Bs\u00a00,00');
});
