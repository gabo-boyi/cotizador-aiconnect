// node server/main.ts            serves the built page
// node server/main.ts --dev      serves the page through Vite, with reload on save
// node server/main.ts --scripted the same, with a scripted model in place of an AI account

import { createServer } from 'node:http';
import { join } from 'node:path';
import { createApp } from './app.ts';
import { QuoteStore } from './quoteStore.ts';

const PORT = Number(process.env.PORT ?? 4310);
const root = join(import.meta.dirname, '..');
const scripted = process.argv.includes('--scripted');
const development = scripted || process.argv.includes('--dev');
const store = new QuoteStore();
const server = createServer();

if (development) {
  const { createServer: createVite } = await import('vite');
  const vite = await createVite({
    root,
    mode: scripted ? 'scripted' : 'development',
    server: { middlewareMode: true, hmr: { server } },
  });
  server.on('request', createApp({ store, page: (request, response) => vite.middlewares(request, response) }));
} else {
  server.on('request', createApp({ store, dist: join(root, 'dist') }));
}

// Vite's development server is for this computer only, while a host reaches the built page from outside.
server.listen(PORT, development ? 'localhost' : undefined, () => console.log(`Nube Alta en http://localhost:${PORT}`));
