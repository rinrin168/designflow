// WCAG 2.2 contrast maths. Colours are [r, g, b] with 0 to 255 channels.
const luminance = rgb => rgb
  .map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Round down, so 4.49 never reads as a pass.
export const formatRatio = r => `${(Math.floor(r * 10 + 1e-9) / 10).toFixed(1)}:1`;

export const fromCss = css => css.match(/[\d.]+/g).slice(0, 3).map(Number);
export const fromHex = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export const toHex = rgb => '#' + rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

// Smallest move towards black or white that reaches the target ratio.
export function nearestPassing(text, back, target = 4.5) {
  let best = null;
  for (const end of [[0, 0, 0], [255, 255, 255]]) {
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const c = text.map((v, i) => Math.round(v + (end[i] - v) * t));
      if (contrast(c, back) >= target) {
        if (!best || t < best.t) best = { t, c };
        break;
      }
    }
  }
  return best?.c ?? null;
}
