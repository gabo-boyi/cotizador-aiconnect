// The shop's HTTP routes: the MCP server, the preview the approval card draws, the quote's document and the page.

import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { LOCAL_CONNECT_SOURCES } from '@tensorpass/aiconnect/local-connection';
import { z } from 'zod';
import { createMcpServer } from './mcpServer.ts';
import { MAX_LINES, priceQuote, QuoteError } from './pricing.ts';
import { quotePage } from './quotePage.ts';
import type { QuoteStore } from './quoteStore.ts';

const MAX_BODY_BYTES = 64 * 1024;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const PAGE_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  // The chat's components set inline styles.
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  `connect-src 'self' https://openrouter.ai https://plan.tensorpass.app ${LOCAL_CONNECT_SOURCES.join(' ')}`,
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
].join('; ');

const PreviewBody = z.object({
  items: z.array(z.object({ sku: z.string().max(20), quantity: z.number().int().min(1) })).min(1).max(MAX_LINES),
});

export interface AppOptions {
  store: QuoteStore;
  // The folder `vite build` writes. Left out in development, where Vite serves the page.
  dist?: string;
  page?: (request: IncomingMessage, response: ServerResponse) => void;
}

class BodyTooLarge extends Error {}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new BodyTooLarge();
    }
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' }).end(JSON.stringify(body));
}

// The page and the server share one origin, so a request from any other site is refused, as the MCP specification
// asks. A client that is not a browser sends no Origin header. Behind a proxy the Host may differ, hence Sec-Fetch-Site.
function fromAnotherSite({ headers }: IncomingMessage): boolean {
  if (!headers.origin || headers['sec-fetch-site'] === 'same-origin') {
    return false;
  }
  try {
    return new URL(headers.origin).host !== headers.host;
  } catch {
    return true;
  }
}

async function handleMcp(request: IncomingMessage, response: ServerResponse, store: QuoteStore): Promise<void> {
  const body = await readJson(request);
  // Stateless: one server and one transport for each request.
  const server = createMcpServer(store);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  response.on('close', () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(request, response, body);
}

async function handlePreview(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const parsed = PreviewBody.safeParse(await readJson(request));
  if (!parsed.success) {
    sendJson(response, 400, { error: 'La lista de productos no es válida.' });
    return;
  }
  try {
    sendJson(response, 200, priceQuote(parsed.data.items));
  } catch (error) {
    if (!(error instanceof QuoteError)) {
      throw error;
    }
    sendJson(response, 422, { error: error.message });
  }
}

function handleQuote(response: ServerResponse, store: QuoteStore, id: string): void {
  const quote = store.get(id);
  if (!quote) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Esta cotización no existe o ya no está disponible.');
    return;
  }
  const nonce = randomBytes(16).toString('base64');
  response.writeHead(200, {
    'content-type': TYPES['.html'],
    'content-security-policy': `default-src 'none'; style-src 'nonce-${nonce}'; font-src 'self'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`,
    'referrer-policy': 'no-referrer',
    'cache-control': 'no-store',
  }).end(quotePage(quote, nonce));
}

async function handleFile(response: ServerResponse, dist: string, pathname: string): Promise<void> {
  const file = join(dist, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(dist + sep)) {
    response.writeHead(404).end();
    return;
  }
  try {
    const content = await readFile(file);
    const type = TYPES[extname(file)] ?? 'application/octet-stream';
    response.writeHead(200, { 'content-type': type, 'content-security-policy': PAGE_POLICY }).end(content);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('No encontrado');
  }
}

async function route(request: IncomingMessage, response: ServerResponse, options: AppOptions): Promise<void> {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
  } catch {
    response.writeHead(400).end();
    return;
  }
  if (pathname === '/api/mcp' || pathname === '/api/preview') {
    if (fromAnotherSite(request)) {
      response.writeHead(403).end();
    } else if (request.method !== 'POST') {
      response.writeHead(405, { allow: 'POST' }).end();
    } else {
      await (pathname === '/api/mcp' ? handleMcp(request, response, options.store) : handlePreview(request, response));
    }
    return;
  }
  if (pathname.startsWith('/cotizacion/')) {
    handleQuote(response, options.store, pathname.slice('/cotizacion/'.length));
    return;
  }
  if (options.page) {
    options.page(request, response);
    return;
  }
  await handleFile(response, options.dist!, pathname);
}

export function createApp(options: AppOptions) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    response.setHeader('x-content-type-options', 'nosniff');
    route(request, response, options).catch((error: unknown) => {
      const status = error instanceof BodyTooLarge ? 413 : error instanceof SyntaxError ? 400 : 500;
      if (status === 500) {
        console.error(error);
      }
      if (response.headersSent) {
        response.end();
      } else {
        // A body left half read cannot share its connection with a next request.
        response.writeHead(status, { connection: 'close' }).end();
      }
    });
  };
}
