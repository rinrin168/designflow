import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../app.js';
import { ReviewError } from '../errors.js';
import { finding } from './answers.js';

const ANA = 'ana-test-code-0001', BEN = 'ben-test-code-0002';
const root = fileURLToPath(new URL('../../', import.meta.url));
const image = readFileSync(new URL('files/screen.png', import.meta.url)).toString('base64');
const good = { page: 'Checkout page', users: 'mobile users', image };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function start(t, options = {}) {
  const logs = [], usageFile = options.usageFile ?? join(mkdtempSync(join(tmpdir(), 'designflow-')), 'usage.json');
  const app = createApp({ root, codes: [ANA, BEN], usageFile, perPerson: 10, total: 50, log: l => logs.push(l), analyse: async () => ({ findings: [finding()], faint_text: [] }), ...options });
  await new Promise(r => app.listen(0, '127.0.0.1', r));
  t.after(() => { app.closeAllConnections(); app.close(); });
  const base = `http://127.0.0.1:${app.address().port}`;
  const review = async (body = good, code = ANA, more = {}) => {
    const res = await fetch(`${base}/api/review`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}`, ...more.headers }, body: typeof body === 'string' ? body : JSON.stringify(body), signal: more.signal });
    const data = await res.json();
    return { status: res.status, code: data.error?.code, message: data.error?.message, findings: data.findings };
  };
  const used = () => JSON.parse(readFileSync(usageFile, 'utf8')).total;
  return { base, review, logs, used, usageFile, port: app.address().port };
}

test('a good request returns checked findings', async t => {
  let seen;
  const s = await start(t, { analyse: async input => { seen = input; return { findings: [finding(), finding({ region: null })], faint_text: [] }; } });
  const r = await s.review();
  assert.equal(r.status, 200);
  assert.equal(r.findings.length, 1);
  assert.equal(seen.image.width, 400);
  assert.equal(seen.page, 'Checkout page');
  assert.equal(s.used(), 1);
});
test('without the AI, a review is not available and nothing is invented', async t => {
  const s = await start(t, { analyse: null });
  assert.deepEqual(await (await fetch(`${s.base}/api/status`)).json(), { review: 'unavailable' });
  const r = await s.review();
  assert.deepEqual([r.status, r.code, r.findings], [503, 'unavailable', undefined]);
});
test('wrong codes are refused, then slowed down', async t => {
  let clock = Date.now();
  const s = await start(t, { now: () => clock });
  for (let i = 0; i < 10; i++) assert.equal((await s.review(good, `guess-${i}`)).code, 'wrong_code');
  assert.equal((await s.review(good, ANA)).code, 'too_many_attempts');
  clock += 15 * 60 * 1000;
  assert.equal((await s.review(good, ANA)).status, 200);
});
test('a made-up forwarded address is ignored unless a proxy is trusted', async t => {
  const s = await start(t);
  for (let i = 0; i < 10; i++) await s.review(good, 'guess', { headers: { 'X-Forwarded-For': `10.0.0.${i}` } });
  assert.equal((await s.review(good, 'guess')).code, 'too_many_attempts');
});
test('bad input gets a clear answer and is not counted', async t => {
  const s = await start(t);
  const cases = [
    ['{not json', 'bad_request'], ['null', 'context_missing'], [{ ...good, page: ' ' }, 'context_missing'], [{ ...good, page: 'x'.repeat(81) }, 'context_missing'],
    [{ ...good, users: 'robots' }, 'context_missing'], [{ ...good, image: 5 }, 'image_type'], [{ ...good, image: 'data:image/png;base64,xx' }, 'image_type'],
    [{ ...good, image: Buffer.from('hello there').toString('base64') }, 'image_type'], [{ ...good, image: image.slice(0, 200) }, 'image_broken'],
    [{ ...good, image: 'A'.repeat(11 * 1024 * 1024) }, 'image_large'],
  ];
  for (const [body, code] of cases) { const r = await s.review(body); assert.equal(r.code, code); assert.ok(r.message.length > 20); }
  assert.equal((await s.review(good, ANA, { headers: { 'Content-Type': 'text/plain' } })).code, 'bad_request');
  assert.equal((await fetch(`${s.base}/api/review`)).status, 405);
  assert.throws(() => s.used(), { code: 'ENOENT' });
});
test('an oversized upload without a declared size is stopped too', async t => {
  const s = await start(t);
  const code = await new Promise((resolve, reject) => {
    const req = request({ port: s.port, path: '/api/review', method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ANA}` } }, res => { let b = ''; res.on('data', c => b += c); res.on('end', () => resolve(JSON.parse(b).error.code)); });
    req.on('error', reject);
    for (let i = 0; i < 11; i++) req.write('A'.repeat(1024 * 1024));
    req.end();
  });
  assert.equal(code, 'image_large');
});
test('daily limits hold per person and in total, survive a restart, and reset the next day', async t => {
  let clock = Date.UTC(2026, 11, 27, 12);
  const options = { perPerson: 2, total: 3, now: () => clock }, s = await start(t, options);
  assert.equal((await s.review()).status, 200);
  assert.equal((await s.review()).status, 200);
  assert.equal((await s.review()).code, 'person_limit');
  assert.equal((await s.review(good, BEN)).status, 200);
  const again = await start(t, { ...options, usageFile: s.usageFile });
  assert.equal((await again.review(good, BEN)).code, 'day_limit');
  assert.equal((await again.review()).code, 'person_limit');
  clock += 24 * 3600 * 1000;
  assert.equal((await again.review()).status, 200);
});
test('a damaged usage file stops the start instead of removing the limit', () => {
  const usageFile = join(mkdtempSync(join(tmpdir(), 'designflow-')), 'usage.json');
  writeFileSync(usageFile, '{"day":');
  assert.throws(() => createApp({ root, codes: [ANA], usageFile, perPerson: 1, total: 1 }), /cannot be read/);
});
test('one review at a time per person, and a few at once overall', async t => {
  let finish; const wait = new Promise(r => { finish = r; });
  const s = await start(t, { atOnce: 1, analyse: async () => { await wait; return { findings: [], faint_text: [] }; } });
  const first = s.review();
  await sleep(100);
  assert.equal((await s.review()).code, 'already_running');
  assert.equal((await s.review(good, BEN)).code, 'busy');
  finish();
  assert.deepEqual((await first).findings, []);
  assert.equal((await s.review(good, BEN)).status, 200);
});
test('AI failures are plain, private and counted only when work was done', async t => {
  let next; const s = await start(t, { analyse: async () => { throw next; } });
  next = new Error('secret-key-in-message'); let r = await s.review();
  assert.deepEqual([r.status, r.code, s.used()], [502, 'ai_failed', 1]);
  next = new ReviewError('ai_refused'); assert.equal((await s.review()).code, 'ai_refused'); assert.equal(s.used(), 2);
  next = new ReviewError('ai_failed', { free: true }); assert.equal((await s.review()).code, 'ai_failed'); assert.equal(s.used(), 2);
  assert.ok(!JSON.stringify([r, s.logs]).includes('secret-key'));
});
test('a slow review is stopped', async t => {
  let stopped = false;
  const s = await start(t, { timeout: 100, analyse: ({ signal }) => new Promise(() => signal.addEventListener('abort', () => { stopped = true; })) });
  assert.equal((await s.review()).code, 'timeout');
  assert.ok(stopped);
});
test('cancelling in the browser stops the AI call', async t => {
  let stopped = false; const cancel = new AbortController();
  const s = await start(t, { analyse: ({ signal }) => new Promise((_, no) => signal.addEventListener('abort', () => { stopped = true; no(new Error('stopped')); })) });
  const going = s.review(good, ANA, { signal: cancel.signal }).catch(() => 'cancelled');
  await sleep(100); cancel.abort();
  assert.equal(await going, 'cancelled');
  await sleep(100);
  assert.ok(stopped);
});
test('the site is served, and nothing else in the folder is', async t => {
  const s = await start(t);
  for (const p of ['/', '/review.html', '/css/site.css', '/js/workspace.js', '/assets/fonts/archivo.woff2']) assert.equal((await fetch(s.base + p)).status, 200, p);
  const raw = path => new Promise(r => request({ port: s.port, path }, res => { res.resume(); r(res.statusCode); }).end());
  for (const p of ['/server/.env', '/server/index.js', '/.git/config', '/design.md', '/css/../server/.env', '/css/..%2fserver/.env.example', '/css/%2e%2e/design.md', '//etc/passwd', '/constructor', '/assets/', '/js/missing.js', '/server/data/usage.json']) assert.equal(await raw(p), 404, p);
});
test('logs hold no page name, code, address or screenshot', async t => {
  const s = await start(t); await s.review(); await s.review(good, 'wrong-code-here');
  const all = s.logs.join('\n');
  for (const secret of ['Checkout', ANA, 'wrong-code-here', '127.0.0.1', image.slice(0, 20)]) assert.ok(!all.includes(secret), secret);
  assert.ok(!readFileSync(s.usageFile, 'utf8').includes(ANA));
});
