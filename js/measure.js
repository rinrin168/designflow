// Finds the text colour and the background inside a box, or says it cannot.
import { contrast, toHex } from './colour.js';

const gap = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));

export function twoColours(ctx, { x, y, w, h }) {
  const { data } = ctx.getImageData(x, y, w, h), counts = new Map(), total = w * h;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255, over = v => Math.round(v * a + 255 * (1 - a));
    const key = over(data[i]) << 16 | over(data[i + 1]) << 8 | over(data[i + 2]);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const colours = [...counts].map(([k, n]) => ({ rgb: [k >> 16, k >> 8 & 255, k & 255], n }));
  const back = colours.reduce((a, b) => b.n > a.n ? b : a).rgb;
  const sum = list => list.reduce((n, c) => n + c.n, 0);
  // A photo or gradient has no single background, so no single ratio would be true.
  if (sum(colours.filter(c => gap(c.rgb, back) <= 12)) < total / 2) return null;
  const marks = colours.filter(c => gap(c.rgb, back) > 24);
  if (sum(marks) < Math.max(6, total * 0.005)) return null;
  // Letter edges are blended. Take the strongest colour that is more than a stray pixel.
  marks.sort((a, b) => contrast(b.rgb, back) - contrast(a.rgb, back));
  const enough = Math.max(3, total * 0.002);
  let seen = 0;
  const text = marks.find(c => (seen += c.n) >= enough).rgb;
  return { text: toHex(text), back: toHex(back) };
}
