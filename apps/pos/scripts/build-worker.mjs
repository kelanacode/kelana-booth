// Packs the built site (dist/) into a single Worker, files included, so a
// deploy is one plain script upload. Cloudflare's separate asset upload needs
// its own login header, which does not pass through every deploy environment.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative, extname, sep } from 'node:path';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.webmanifest': 'application/manifest+json',
};
const OUT = 'dist-worker';
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, 'files'), { recursive: true });

const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/'))
  .filter((path) => TYPES[extname(path)]);
files.forEach((path, i) => cpSync(join('dist', path), join(OUT, 'files', `${i}.bin`)));

writeFileSync(
  join(OUT, 'index.mjs'),
  `${files.map((_, i) => `import f${i} from './files/${i}.bin';`).join('\n')}
const FILES = {
${files.map((path, i) => `  ${JSON.stringify(`/${path}`)}: [f${i}, ${JSON.stringify(TYPES[extname(path)])}],`).join('\n')}
};
export default {
  fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    const { pathname } = new URL(request.url);
    const isAsset = pathname.startsWith('/assets/');
    const file = FILES[pathname] ?? (isAsset ? null : FILES['/index.html']);
    if (!file) return new Response('Not found', { status: 404 });
    return new Response(request.method === 'HEAD' ? null : file[0], {
      headers: {
        'Content-Type': file[1],
        // Built files have a hash in their name; everything else is checked again each visit.
        'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
        'X-Frame-Options': 'DENY',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Robots-Tag': 'noindex',
      },
    });
  },
};
`,
);
