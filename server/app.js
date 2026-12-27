// The review service. It checks a request, runs the AI, checks the answer and forgets the screenshot.
import { createServer } from 'node:http';
import { ReviewError } from './errors.js';
import { readImage, MAX_BYTES } from './image.js';
import { usableFindings } from './findings.js';
import { accessCodes, dailyLimits } from './limits.js';
import { siteFile, HEADERS } from './site.js';

const MAX_BODY = Math.ceil(MAX_BYTES * 4 / 3) + 4096;
const USERS = ['mobile users', 'desktop users', 'mobile and desktop users'];

/** analyse({ image, page, users, signal }) resolves to the AI's answer. Without it, reviews are unavailable. */
export function createApp({ root, codes, usageFile, perPerson, total, analyse = null, atOnce = 3, timeout = 120_000, trustProxy = false, now = Date.now, log = console.log }) {
  const personFor = accessCodes(codes, now);
  const reserve = dailyLimits({ file: usageFile, perPerson, total, atOnce, now });

  const addressOf = req => (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket.remoteAddress;

  async function readBody(req) {
    if (Number(req.headers['content-length']) > MAX_BODY) throw new ReviewError('image_large');
    const chunks = [];
    let size = 0;
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > MAX_BODY) throw new ReviewError('image_large');
      chunks.push(chunk);
    }
    try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw new ReviewError('bad_request'); }
  }

  async function review(req, res) {
    if (req.method !== 'POST') throw new ReviewError('bad_method');
    const code = /^Bearer (\S{1,200})$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
    const person = personFor(code, addressOf(req));
    if (!analyse) throw new ReviewError('unavailable');
    // A JSON type also stops other websites from sending requests through a visitor's browser.
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new ReviewError('bad_request');

    const body = await readBody(req);
    const page = typeof body?.page === 'string' ? body.page.trim() : '';
    if (!page || page.length > 80 || !USERS.includes(body.users)) throw new ReviewError('context_missing');
    if (typeof body.image !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.image)) throw new ReviewError('image_type');
    const bytes = Buffer.from(body.image, 'base64'), image = { ...readImage(bytes), bytes };

    const release = reserve(person), stop = new AbortController();
    const gone = () => { if (!res.writableFinished) stop.abort(); };
    res.on('close', gone);
    let timer, free = false;
    try {
      const late = new Promise((_, reject) => { timer = setTimeout(() => { stop.abort(); reject(new ReviewError('timeout')); }, timeout); });
      const answer = await Promise.race([analyse({ image, page, users: body.users, signal: stop.signal }), late]);
      return { findings: usableFindings(answer, image) };
    } catch (e) {
      free = e instanceof ReviewError && e.free;
      if (e instanceof ReviewError) throw e;
      log(`analyse failed: ${e?.name ?? 'unknown'} ${e?.status ?? ''}`.trim());
      throw new ReviewError('ai_failed');
    } finally {
      clearTimeout(timer);
      res.off('close', gone);
      release(free);
    }
  }

  const send = (res, status, type, body, extra = {}) => {
    if (res.destroyed) return;
    res.writeHead(status, { ...HEADERS, 'Content-Type': type, 'Content-Length': Buffer.byteLength(body), ...extra });
    res.end(res.req.method === 'HEAD' ? undefined : body);
  };
  const json = (res, status, value) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(value), { 'Cache-Control': 'no-store' });

  const server = createServer(async (req, res) => {
    const started = now(), path = req.url.split('?')[0];
    let note = '';
    try {
      if (path === '/api/status') json(res, 200, { review: analyse ? 'ready' : 'unavailable' });
      else if (path === '/api/review') json(res, 200, await review(req, res));
      else {
        if (!['GET', 'HEAD'].includes(req.method)) throw new ReviewError('bad_method');
        const file = await siteFile(root, path);
        if (!file) throw new ReviewError('not_found');
        send(res, 200, file.type, file.body, { 'Cache-Control': 'no-cache' });
      }
    } catch (e) {
      if (!(e instanceof ReviewError)) log(`error: ${e?.code ?? e?.name ?? 'unknown'}`);
      const error = e instanceof ReviewError ? e : new ReviewError('server_error');
      note = error.code;
      // Let the browser finish sending, so it can read the message. The request timeout bounds this.
      req.resume();
      json(res, error.status, { error: { code: error.code, message: error.message } });
    }
    // Never the page name, the screenshot, the code or the address.
    if (path.startsWith('/api/')) log(`${path} ${res.statusCode} ${note} ${now() - started}ms`);
  });
  server.requestTimeout = 60_000;
  return server;
}
