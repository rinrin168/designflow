// Serves the website next to the review service. Only the files listed here can ever be read.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const PAGES = { '/': 'index.html', '/index.html': 'index.html', '/review.html': 'review.html' };
const FILE = /^\/(?:css|js|assets)(?:\/[a-z0-9][a-z0-9-]*)*\/[a-z0-9][a-z0-9-]*\.(?:css|js|svg|png|woff2)$/;
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

// The one inline script on each page.
const inline = createHash('sha256').update("document.documentElement.classList.add('js')").digest('base64');
export const HEADERS = {
  'Content-Security-Policy': `default-src 'none'; script-src 'self' 'sha256-${inline}'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export async function siteFile(root, path) {
  const name = Object.hasOwn(PAGES, path) ? PAGES[path] : FILE.test(path) ? path.slice(1) : null;
  if (!name) return null;
  try { return { body: await readFile(join(root, name)), type: TYPES[extname(name)] }; }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
