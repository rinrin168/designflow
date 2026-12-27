// Live guides: every figure and line is read from the rendered page.
export const $ = (s, root = document) => root.querySelector(s);
export const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const jobs = new Set();
let queued = false;

/** Run now, and again whenever the layout changes. */
export function onLayout(fn) { jobs.add(fn); fn(); }
export function relayout() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; jobs.forEach(fn => fn()); });
}
new ResizeObserver(relayout).observe(document.body);
document.fonts?.ready.then(relayout);
document.fonts?.addEventListener('loadingdone', relayout);

/** Rectangle of el relative to root. */
export function rel(el, root) {
  const a = el.getBoundingClientRect(), b = root.getBoundingClientRect();
  const x = a.left - b.left - root.clientLeft, y = a.top - b.top - root.clientTop;
  return { x, y, w: a.width, h: a.height, right: x + a.width, bottom: y + a.height, midY: y + a.height / 2 };
}

export function place(el, { x, y, w, h }) {
  Object.assign(el.style, { left: `${x}px`, top: `${y}px` });
  if (w != null) el.style.width = `${w}px`;
  if (h != null) el.style.height = `${h}px`;
}

/** SVG layer holding connector paths for a positioned root. */
export function wires(root, count = 1) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'wires');
  svg.setAttribute('aria-hidden', 'true');
  const paths = Array.from({ length: count }, () => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('pathLength', '1');
    return svg.appendChild(p);
  });
  root.append(svg);
  return paths;
}

/** Right-angled route: across to a channel, along it, across to the target. */
export const elbow = (x1, y1, channel, x2, y2) => `M${x1} ${y1}H${channel}V${y2}H${x2}`;

/** Draw guides once, when their section arrives. */
export function drawOnView(els, onDrawn) {
  const seen = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    e.target.classList.add('drawn');
    onDrawn?.(e.target);
  }), { threshold: 0.2 });
  els.forEach(el => { el.dataset.draw = ''; seen.observe(el); });
}

/** Width guides under text, measured from the text itself. */
export function textWidthGuides() {
  $$('[data-dim]').forEach(guide => {
    const target = $(guide.dataset.dim), label = guide.appendChild(document.createElement('b'));
    onLayout(() => {
      const range = document.createRange();
      range.selectNodeContents(target);
      const width = Math.round(range.getBoundingClientRect().width);
      guide.style.width = `${width}px`;
      label.textContent = `${width} px`;
    });
  });
}
