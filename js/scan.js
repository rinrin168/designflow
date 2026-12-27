// Finds what looks like text in a screenshot and measures its contrast. It cannot read words, only shapes on a flat colour.
import { contrast } from './colour.js';

const SAME = 3;            // neighbouring pixels this close belong to one flat area
const MIN_AREA = 300;      // smallest flat area that can sit behind text, in pixels
const MIN_INK = 14;        // a pixel this far from its background is part of a mark
const MIN_H = 5, MAX_H = 170;
const LARGE = 17;          // a 24 px letter is about 17 px tall at normal zoom
const SURELY_LARGE = 70;   // large even in a screenshot from a 3x phone
const CLOSE = 0.9;         // small text reads low, so results just under the limit need a person

const gap = (a, b) => Math.max(Math.abs((a >> 16) - (b >> 16)), Math.abs((a >> 8 & 255) - (b >> 8 & 255)), Math.abs((a & 255) - (b & 255)));
const rgb = c => [c >> 16, c >> 8 & 255, c & 255];

/** Joins touching pixels of nearly the same colour into flat areas. */
function flatAreas(px, w, h) {
  const parent = new Int32Array(w * h);
  const root = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const join = (a, b) => { a = root(a); b = root(b); if (a < b) parent[b] = a; else parent[a] = b; };
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    parent[i] = i;
    if (x && gap(px[i], px[i - 1]) <= SAME) join(i, i - 1);
    if (y && gap(px[i], px[i - w]) <= SAME) join(i, i - w);
  }
  const areas = new Map();
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r = parent[i] = root(i);
    let a = areas.get(r);
    if (!a) areas.set(r, a = { id: r, n: 0, x0: x, y0: y, x1: x, y1: y });
    a.n++;
    if (x < a.x0) a.x0 = x; else if (x > a.x1) a.x1 = x;
    a.y1 = y;
  }
  return { label: parent, areas };
}

/** An outline runs along most of all four sides. */
function isFrame(seen, stamp, w, x0, y0, x1, y1) {
  let top = 0, bottom = 0, left = 0, right = 0;
  for (let x = x0; x <= x1; x++) { if (seen[y0 * w + x] === stamp) top++; if (seen[y1 * w + x] === stamp) bottom++; }
  for (let y = y0; y <= y1; y++) { if (seen[y * w + x0] === stamp) left++; if (seen[y * w + x1] === stamp) right++; }
  return Math.min(top, bottom) > (x1 - x0) * 0.7 && Math.min(left, right) > (y1 - y0) * 0.6;
}

/** Separate marks that sit on one flat area. */
function marksOn(area, label, areas, w, seen, stamp) {
  const { x0, y0, x1, y1, id } = area, marks = [], stack = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const start = y * w + x;
    if (label[start] === id || seen[start] === stamp) continue;
    let mx0 = x, mx1 = x, my0 = y, my1 = y, n = 0, edge = false, solid = 0;
    seen[start] = stamp;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop(), cx = i % w, cy = (i - cx) / w;
      n++;
      if (cx < mx0) mx0 = cx; if (cx > mx1) mx1 = cx;
      if (cy < my0) my0 = cy; if (cy > my1) my1 = cy;
      if (cx === x0 || cx === x1 || cy === y0 || cy === y1) edge = true;
      if (label[i] === i) solid = Math.max(solid, areas.get(i).n);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < x0 || nx > x1 || ny < y0 || ny > y1) continue;
        const j = ny * w + nx;
        if (label[j] !== id && seen[j] !== stamp) { seen[j] = stamp; stack.push(j); }
      }
    }
    const mw = mx1 - mx0 + 1, mh = my1 - my0 + 1;
    if (edge || mh > MAX_H || mw > 14 * MAX_H || n < 2) continue;
    if (mh <= 3 && mw > 12) continue;                                   // underline or rule
    if (Math.min(mw, mh) >= 14 && solid > mw * mh * 0.72) continue;      // button, bar or filled icon
    if (Math.min(mw, mh) >= 24 && isFrame(seen, stamp, w, mx0, my0, mx1, my1)) continue;   // field or button outline
    marks.push({ x0: mx0, y0: my0, x1: mx1, y1: my1 });
  }
  return marks.sort((a, b) => a.x0 - b.x0);
}

const height = m => m.y1 - m.y0 + 1;
function grow(a, b) {
  a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0);
  a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1);
}
/** Joins marks that sit side by side. reach: the widest gap, as a share of the height. */
function joinRow(items, reach, alike = () => true) {
  const done = [];
  let live = [];
  for (const m of items) {
    live = live.filter(l => l.x1 + MAX_H * reach >= m.x0 || !done.push(l));
    const near = live.find(l => {
      const over = Math.min(l.y1, m.y1) - Math.max(l.y0, m.y0) + 1, tall = Math.max(height(l), height(m));
      return over >= Math.min(height(l), height(m)) * 0.5 && m.x0 - l.x1 <= Math.max(3, tall * reach) && alike(l, m);
    });
    if (near) { near.parts.push(...(m.parts ?? [m])); grow(near, m); }
    else live.push({ ...m, parts: m.parts ?? [m] });
  }
  return [...done, ...live].sort((a, b) => a.x0 - b.x0);
}

/** Colour of the marks and of what is behind them, or null when this does not look like text. */
function readWord(word, area, px, label, w) {
  const { x0, y0, x1, y1 } = word, width = x1 - x0 + 1, tall = height(word);
  const backs = new Map(), inks = new Map(), left = Math.max(area.x0, x0 - 2), right = Math.min(area.x1, x1 + 2);
  let ink = 0;
  for (let y = y0; y <= y1; y++) for (let x = left; x <= right; x++) {
    const i = y * w + x, on = label[i] !== area.id, into = on ? inks : backs;
    into.set(px[i], (into.get(px[i]) ?? 0) + 1);
    if (on) ink++;
  }
  if (!backs.size || ink < 6) return null;
  let back = 0, most = 0, all = 0, far = 0;
  for (const [c, n] of backs) if (n > most) { most = n; back = c; }
  // Compression leaves a few odd pixels. A gradient or photo leaves many.
  for (const [c, n] of backs) { all += n; if (gap(c, back) > 12) far += n; }
  const strong = [...inks].filter(([c]) => gap(c, back) >= MIN_INK).map(([c, n]) => ({ c, n, r: contrast(rgb(c), rgb(back)) })).sort((a, b) => b.r - a.r);
  if (!strong.length) return null;
  // The strongest colour, once it is more than a stray pixel.
  const enough = Math.max(2, ink * 0.03);
  let sum = 0;
  const best = strong.find(s => (sum += s.n) >= enough) ?? strong.at(-1);
  // Count strokes by their strong pixels. Blurred edges run together in small text.
  const half = gap(best.c, back) / 2;
  let turns = 0, core = 0;
  for (let y = y0; y <= y1; y++) for (let x = left, was = false; x <= right; x++) {
    const on = gap(px[y * w + x], back) >= half;
    if (on) core++;
    if (on !== was) { turns++; was = on; }
  }
  return { ...word, area, text: best.c, back, ratio: best.r, turns: turns / tall, fill: core / (width * tall), uneven: far > all * 0.12 };
}

/** Text has many strokes for its width. Icons, bars and pictures do not. */
const looksLikeText = l => {
  const wide = (l.x1 - l.x0 + 1) / height(l);
  return height(l) >= MIN_H && wide >= 1.2 && l.turns >= Math.max(2.6, 1.6 * wide) && l.fill > 0.05 && l.fill < 0.7;
};

/**
 * image: { data, width, height } as from getImageData.
 * Returns one entry per piece of text: region, text and back colours, ratio and result.
 * result: pass, fail, size (depends on the text size), close (just under the limit) or uneven (no single background).
 */
export function scan({ data, width: w, height: h }) {
  const px = new Int32Array(w * h);
  for (let i = 0, p = 0; i < px.length; i++, p += 4) {
    const a = data[p + 3] / 255, over = v => a === 1 ? v : Math.round(v * a + 255 * (1 - a));
    px[i] = over(data[p]) << 16 | over(data[p + 1]) << 8 | over(data[p + 2]);
  }
  const { label, areas } = flatAreas(px, w, h), seen = new Int32Array(w * h), lines = [];
  let stamp = 0;
  for (const area of areas.values()) {
    const box = (area.x1 - area.x0 + 1) * (area.y1 - area.y0 + 1);
    if (area.n < MIN_AREA || area.y1 - area.y0 < 8 || area.n < box * 0.12) continue;
    const words = joinRow(marksOn(area, label, areas, w, seen, ++stamp), 0.32).map(m => readWord(m, area, px, label, w)).filter(Boolean);
    const alike = (a, b) => gap(a.text, b.text) <= 48 && Math.max(a.ratio, b.ratio) / Math.min(a.ratio, b.ratio) < 1.35;
    for (const row of joinRow(words, 0.9, alike)) {
      const line = readWord(row, area, px, label, w);
      if (line && looksLikeText(line)) lines.push(line);
    }
  }
  return lines.map(l => {
    const tall = height(l), need = tall >= SURELY_LARGE ? 3 : 4.5;
    const result = l.uneven ? 'uneven' : l.ratio >= need ? 'pass' : tall >= LARGE && l.ratio >= 3 ? 'size' : l.ratio >= need * CLOSE ? 'close' : 'fail';
    return { region: { x: l.x0, y: l.y0, w: l.x1 - l.x0 + 1, h: tall }, text: rgb(l.text), back: rgb(l.back), ratio: l.ratio, need, result };
  }).sort((a, b) => a.region.y - b.region.y || a.region.x - b.region.x);
}

const apart = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

/** Gathers results of one kind that share their colours, so one weak colour used ten times is one problem. The strongest reading comes first. */
export function groupByColour(items, near = 10) {
  const groups = [];
  for (const item of [...items].sort((a, b) => b.ratio - a.ratio)) {
    const g = groups.find(([first]) => first.result === item.result && first.need === item.need && apart(first.text, item.text) <= near && apart(first.back, item.back) <= 10);
    g ? g.push(item) : groups.push([item]);
  }
  return groups;
}

/**
 * Everything that did not pass, in groups. In small blurred text one colour can read just under the limit here and lower there.
 * Those go together for a person to check. A failure beside text that may be large always stays a failure.
 */
export function problems(lines) {
  const close = groupByColour(lines.filter(l => l.result === 'close'), 24), rest = [];
  for (const l of lines) {
    if (l.result === 'pass' || l.result === 'close') continue;
    const same = l.result === 'fail' && l.region.h < LARGE && close.find(([first]) => apart(first.text, l.text) <= 32 && apart(first.back, l.back) <= 10);
    same ? same.push(l) : rest.push(l);
  }
  return [...groupByColour(rest), ...close];
}
