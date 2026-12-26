import { readFileSync } from 'node:fs';
import type { FastifyInstance } from 'fastify';

const DARK_BLUE_PAGE = '#0b1220';

const ICONS = [
  { file: 'app-icon-192.png', sizes: '192x192', purpose: 'any' },
  { file: 'app-icon-512.png', sizes: '512x512', purpose: 'any' },
  { file: 'app-icon-maskable-512.png', sizes: '512x512', purpose: 'maskable' },
];

const MANIFEST_ROUTE = '/manifest.webmanifest';
// Relative addresses: the port of the router is not known.
const MANIFEST = JSON.stringify({
  name: 'Vexel for Claude',
  short_name: 'Vexel',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: DARK_BLUE_PAGE,
  theme_color: DARK_BLUE_PAGE,
  icons: ICONS.map(({ file, sizes, purpose }) => ({ src: file, sizes, type: 'image/png', purpose })),
});

export const INSTALL_OPEN_ROUTES: ReadonlySet<string> = new Set([`GET ${MANIFEST_ROUTE}`, ...ICONS.map(({ file }) => `GET /${file}`)]);

export function registerInstallRoutes(app: FastifyInstance): void {
  app.get(MANIFEST_ROUTE, async (_request, reply) => reply.type('application/manifest+json; charset=utf-8').send(MANIFEST));
  for (const { file } of ICONS) {
    const content = readFileSync(new URL(`./app-icons/${file}`, import.meta.url));
    app.get(`/${file}`, async (_request, reply) => reply.type('image/png').send(content));
  }
}
