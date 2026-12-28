// The server over real HTTP, called by the same MCP client the page uses.

import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { McpToolSource } from '@tensorpass/aiconnect';
import { createApp } from '../server/app.ts';
import { QuoteStore } from '../server/quoteStore.ts';

const store = new QuoteStore();
let folder: string;
let origin: string;
const server = createServer();

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'cotizador-'));
  await writeFile(join(folder, 'index.html'), '<title>Nube Alta</title>');
  server.on('request', createApp({ store, dist: folder }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  server.close();
  await rm(folder, { recursive: true });
});

const tools = () => new McpToolSource(`${origin}/api/mcp`, 'test', { announce: false });
const post = (path: string, body: string, headers: Record<string, string> = {}) => (
  fetch(origin + path, { method: 'POST', body, headers: { 'content-type': 'application/json', ...headers } })
);

test('only create_quote is offered as a tool that writes', async () => {
  const offered = await tools().listTools();
  assert.deepEqual(
    offered.map(({ name, annotations }) => [name, annotations?.readOnlyHint]),
    [['search_products', true], ['preview_quote', true], ['create_quote', false]],
  );
});

test('a category works with and without its accent, and the model still sees the list of them', async () => {
  const source = tools();
  const offered = (await source.listTools()).find(({ name }) => name === 'search_products');
  assert.match(JSON.stringify(offered), /"enum":\["sillas","escritorios","iluminación"/);
  for (const category of ['iluminación', 'iluminacion', 'iluminación'.normalize('NFD'), 'Iluminación']) {
    const found = JSON.parse(await source.callTool('search_products', { category }) as string);
    assert.deepEqual(found.map(({ sku }: { sku: string }) => sku), ['ILU-01'], category);
  }
});

test('a priced list carries its summary written out, with the discount already taken off', async () => {
  const items = [{ sku: 'SIL-01', quantity: 10 }, { sku: 'ILU-01', quantity: 10 }, { sku: 'ESC-01', quantity: 9 }];
  const preview = JSON.parse(await tools().callTool('preview_quote', { items }) as string);
  assert.equal(preview.summary_es.replaceAll('\u00a0', ' '), [
    '- 10 × Silla Brisa: Bs 7.410,00 (con 5% de descuento)',
    '- 10 × Lámpara Faro: Bs 1.757,50 (con 5% de descuento)',
    '- 9 × Escritorio Llano: Bs 8.640,00',
    '',
    '**Total: Bs 17.807,50**, con Bs 482,50 de descuento ya restado.',
  ].join('\n'));
});

test('a quote created over MCP opens as a document, with its text escaped', async () => {
  const source = tools();
  const items = [{ sku: 'SIL-01', quantity: 10 }];
  const preview = JSON.parse(await source.callTool('preview_quote', { items }) as string);
  assert.equal(preview.total_bs, 7410);
  const created = JSON.parse(await source.callTool('create_quote', {
    customer_name: '<img src=x onerror=alert(1)>', items, approved_total_bs: preview.total_bs,
  }) as string);
  const response = await fetch(origin + created.url);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /Bs\s7\.410,00/);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(html, /<img/);
  assert.match(response.headers.get('content-security-policy')!, /default-src 'none'/);
  assert.ok(html.includes(created.valid_until), 'the chat and the document name the same last day');
});

test('a call the shop refuses reaches the model as an error and writes nothing', async () => {
  const size = store.size;
  const source = tools();
  const items = [{ sku: 'SIL-01', quantity: 10 }];
  const read = async (name: string, args: Record<string, unknown>) => {
    try {
      return String(await source.callTool(name, args));
    } catch (error) {
      return String(error);
    }
  };
  assert.match(await read('create_quote', { customer_name: 'Ana', items, approved_total_bs: 1 }), /No se creó/);
  assert.match(await read('preview_quote', { items: [{ sku: 'ESC-02', quantity: 6 }] }), /Solo hay 5 unidades/);
  assert.match(await read('preview_quote', { items: [{ sku: 'SIL-01', quantity: 'diez' }] }), /quantity|number/i);
  assert.equal(store.size, size);
});

test('the preview answers the card with the lines, or with the reason it cannot', async () => {
  const good = await post('/api/preview', JSON.stringify({ items: [{ sku: 'ILU-01', quantity: 10 }] }));
  assert.equal((await good.json()).totalCents, 175_750);
  const missing = await post('/api/preview', JSON.stringify({ items: [{ sku: 'NO-99', quantity: 1 }] }));
  assert.equal(missing.status, 422);
  assert.match((await missing.json()).error, /No existe/);
  assert.equal((await post('/api/preview', '{"items":[]}')).status, 400);
  assert.equal((await post('/api/preview', 'not json')).status, 400);
  assert.equal((await post('/api/preview', JSON.stringify({ items: 'x'.repeat(70_000) }))).status, 413);
});

test('another site cannot call the server from a browser', async () => {
  for (const path of ['/api/mcp', '/api/preview']) {
    assert.equal((await post(path, '{}', { origin: 'https://otro.example' })).status, 403);
    assert.equal((await fetch(origin + path)).status, 405);
  }
});

test('the page is served and no file outside its folder is', async () => {
  assert.match(await (await fetch(origin)).text(), /Nube Alta/);
  // fetch resolves `..` before it sends the address, so this request is written by hand.
  for (const path of ['/../package.json', '/..%2fpackage.json', '/..%5cpackage.json', '/%2e%2e/package.json', '/nada.js']) {
    const status = await new Promise((resolve, reject) => {
      httpRequest(origin, { path }, (response) => resolve(response.resume().statusCode)).on('error', reject).end();
    });
    assert.equal(status, 404, path);
  }
  assert.equal((await fetch(`${origin}/cotizacion/COT-0001`)).status, 404);
});
