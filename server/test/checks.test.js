import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readImage } from '../image.js';
import { usableAnswer } from '../findings.js';
import { finding } from './answers.js';

const file = name => readFileSync(new URL(`files/${name}`, import.meta.url));
const code = c => e => e.code === c;
const screen = { width: 400, height: 800 };
const usableFindings = (a, s) => usableAnswer(a && typeof a === 'object' ? { faint_text: [], ...a } : a, s).findings;
const one = more => usableFindings({ findings: [finding(more)] }, screen);

for (const [name, type] of [['screen.png', 'image/png'], ['screen.jpg', 'image/jpeg'], ['screen.webp', 'image/webp'], ['screen-lossy.webp', 'image/webp']]) {
  test(`reads ${name}`, () => assert.deepEqual(readImage(file(name)), { type, ...screen }));
  test(`refuses ${name} cut short`, () => assert.throws(() => readImage(file(name).subarray(0, -20)), code('image_broken')));
}
const sized = (w, h) => { const b = Buffer.from(file('screen.png')); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
test('refuses other files', () => { for (const b of [Buffer.from('GIF89a' + 'x'.repeat(60)), Buffer.from('<svg/>'), Buffer.alloc(0)]) assert.throws(() => readImage(b), code('image_type')); });
test('refuses images past the size limits', () => {
  assert.throws(() => readImage(sized(2577, 300)), code('image_large'));
  assert.throws(() => readImage(sized(2500, 2500)), code('image_large'));
  assert.throws(() => readImage(sized(100, 800)), code('image_small'));
  assert.throws(() => readImage(sized(0, 800)), code('image_broken'));
});

test('keeps a good finding, marked as an AI observation', () => {
  const [f] = one();
  assert.equal(f.source, 'ai');
  assert.deepEqual(f.region, { x: 20, y: 300, w: 300, h: 40 });
});
test('an empty review is a valid result', () => assert.deepEqual(usableFindings({ findings: [] }, screen), []));
test('drops findings without usable evidence', () => {
  for (const region of [undefined, {}, { x: 0, y: 0, width: 400, height: 800 }, { x: 390, y: 10, width: 300, height: 40 }, { x: 900, y: 10, width: 30, height: 40 }, { x: 10, y: 10, width: 0, height: 5 }, { x: '1', y: 1, width: 50, height: 50 }, { x: NaN, y: 1, width: 50, height: 50 }])
    assert.throws(() => one({ region }), code('ai_unusable'), JSON.stringify(region));
});
test('trims a region that runs slightly over the edge', () => assert.deepEqual(one({ region: { x: 350, y: 10, width: 60, height: 40 } })[0].region, { x: 350, y: 10, w: 50, h: 40 }));
test('drops invented measurements and claims a screenshot cannot support', () => {
  for (const explanation of ['Contrast is 2.8:1.', 'The gap is 12 px.', 'About 40% of people miss it.', 'This fails WCAG.', 'Screen readers will skip it.', 'The alt text is missing.'])
    assert.throws(() => one({ explanation }), code('ai_unusable'), explanation);
});
test('ordinary wording with numbers survives', () => assert.equal(one({ explanation: 'The 3 to 5 working days note sits below 2 buttons.' }).length, 1));
test('drops unknown values, empty text and very long text', () => {
  for (const more of [{ category: 'SEO' }, { confidence: 'certain' }, { severity: 'fatal' }, { title: ' ' }, { title: 'x'.repeat(81) }, { suggestion: null }]) assert.throws(() => one(more), code('ai_unusable'));
});
test('only a person sets Critical', () => assert.equal(one({ severity: 'critical' })[0].severity, 'major'));
test('returns at most 8, and keeps the good ones among bad', () => {
  assert.equal(usableFindings({ findings: Array.from({ length: 12 }, () => finding()) }, screen).length, 8);
  assert.equal(usableFindings({ findings: [finding(), null, finding({ region: null })] }, screen).length, 1);
});
test('refuses answers in the wrong shape', () => { for (const a of [null, 'text', {}, { findings: 'none' }]) assert.throws(() => usableFindings(a, screen), code('ai_unusable')); });
test('passes on faint text to measure, without any figure from the AI', () => {
  const faint = more => ({ title: 'Delivery note', region: { x: 20, y: 500, width: 200, height: 20 }, large: false, ...more });
  assert.deepEqual(usableAnswer({ findings: [], faint_text: [faint(), faint({ region: null }), faint({ title: 'Note at 2.8:1' })] }, screen),
    { findings: [], checks: [{ title: 'Delivery note', region: { x: 20, y: 500, w: 200, h: 20 }, large: false }] });
  assert.throws(() => usableAnswer({ findings: [], faint_text: [faint({ region: null })] }, screen), code('ai_unusable'));
});
