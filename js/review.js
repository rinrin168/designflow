// Sample review: workspace, close-up finding and report preview share one state.
import { $, $$, onLayout, relayout, rel, place, wires, elbow } from './guides.js';
import { contrast, formatRatio, fromCss } from './colour.js';

export const LABELS = { open: 'Open', accepted: 'Accepted', dismissed: 'Dismissed', investigate: 'Investigate' };
export const ACTIONS = { accepted: 'Accept', dismissed: 'Dismiss', investigate: 'Investigate' };
const PAD = 5;
const state = { 1: 'open', 2: 'open', 3: 'open' };

/** Fill crops with parts of the one checkout screenshot, so they can never disagree. */
export function cloneParts() {
  const shop = $('[data-shop]');
  $$('[data-clone]').forEach(crop => crop.dataset.clone.split(' ').forEach(name => {
    const part = $(`[data-part="${name}"]`, shop).cloneNode(true);
    $$('[data-region]', part).concat(part).forEach(el => delete el.dataset.region);
    crop.append(part);
  }));
}

const ratioOf = note => contrast(fromCss(getComputedStyle(note).color), fromCss(getComputedStyle(note.closest('.shop')).backgroundColor));

/** Pointing at or focusing one element highlights its partner. */
export function linkHover(from, to) {
  ['pointerenter', 'focusin'].forEach(t => from.addEventListener(t, () => to.classList.add('hot')));
  ['pointerleave', 'focusout'].forEach(t => from.addEventListener(t, () => to.classList.remove('hot')));
}

export function workspace() {
  const ws = $('[data-workspace]'), body = $('.ws-body', ws), canvas = $('.ws-canvas', ws), panel = $('.ws-panel', ws);
  const findings = $$('.finding', ws);
  const [path] = wires(body);

  $$('[data-ratio="current"]').forEach(el => { el.textContent = formatRatio(ratioOf($('[data-shop] [data-part="note"]'))); });

  // Tab order follows finding order, not position on the screenshot.
  const boxes = findings.map(f => {
    const id = f.dataset.finding, box = document.createElement('button');
    box.type = 'button';
    box.className = 'region';
    box.innerHTML = `<i aria-hidden="true">${id}</i>`;
    box.setAttribute('aria-label', `Finding ${id}: ${$('.f-title', f).textContent}`);
    box.addEventListener('click', () => { f.open = true; });
    canvas.after(box);
    linkHover(f, box);
    linkHover(box, f);
    return box;
  });
  canvas.after(...boxes);

  function layout() {
    findings.forEach((f, i) => {
      const id = f.dataset.finding, target = $(`[data-shop] [data-region="${id}"]`), r = rel(target, body);
      place(boxes[i], { x: r.x - PAD, y: r.y - PAD, w: r.w + PAD * 2, h: r.h + PAD * 2 });
      boxes[i].setAttribute('aria-pressed', f.open);
      $$(`[data-region-size="${id}"]`).forEach(el => { el.textContent = `Region ${id}, ${Math.round(r.w)} × ${Math.round(r.h)} px`; });
    });
    const current = findings.find(f => f.open);
    if (!current) { path.removeAttribute('d'); return; }
    const from = rel(boxes[findings.indexOf(current)], body), to = rel($('.index', current), body);
    const p = rel(panel, body), stacked = p.y > rel(canvas, body).y + 1;
    const tag = rel($('i', boxes[findings.indexOf(current)]), body);
    path.setAttribute('d', stacked
      ? elbow(tag.x, tag.midY, 8, to.x, to.midY)
      : elbow(from.right, from.midY, p.x - 22, to.x, to.midY));
  }
  onLayout(layout);

  findings.forEach(f => f.addEventListener('toggle', () => {
    layout();
    if (!f.open || !ws.classList.contains('settled')) return;
    path.style.animation = 'none';
    path.getBoundingClientRect();
    path.style.animation = '';
  }));
}

export function decisions() {
  $$('[data-decide]').forEach(slot => {
    const id = slot.dataset.decide;
    slot.innerHTML = `<div class="decide-buttons" role="group" aria-label="Decision on finding ${id}">${
      Object.entries(ACTIONS).map(([k, v]) => `<button class="btn-quiet" type="button" aria-pressed="false" data-set="${k}">${v}</button>`).join('')
    }</div><label>Note <input type="text" maxlength="160" autocomplete="off"></label>`;
    slot.addEventListener('click', e => {
      const button = e.target.closest('[data-set]');
      if (!button) return;
      state[id] = state[id] === button.dataset.set ? 'open' : button.dataset.set;
      $$('[data-set]', slot).forEach(b => b.setAttribute('aria-pressed', b.dataset.set === state[id]));
      render();
    });
    $('input', slot).addEventListener('input', e => {
      const out = $(`[data-note-out="${id}"]`), text = e.target.value.trim();
      out.textContent = `Note: ${text}`;
      out.hidden = !text;
    });
  });
  render();
}

/** "2 open, 1 accepted" */
export const summarise = states => Object.keys(LABELS)
  .map(k => [states.filter(s => s === k).length, k === 'investigate' ? 'to investigate' : LABELS[k].toLowerCase()])
  .filter(([n]) => n).map(([n, label]) => `${n} ${label}`).join(', ');

function render() {
  Object.entries(state).forEach(([id, s]) => {
    $$(`[data-status="${id}"]`).forEach(el => { el.textContent = LABELS[s]; el.dataset.state = s; });
    $(`[data-report-item="${id}"]`).classList.toggle('dismissed', s === 'dismissed');
  });
  const summary = summarise(Object.values(state));
  $$('[data-summary]').forEach(el => { el.textContent = summary; });
  relayout();
}

export function closeup() {
  const root = $('[data-closeup]'), note = $('.shop-note', root), text = note.firstElementChild;
  const value = $('[data-closeup-ratio]', root), verdict = $('[data-closeup-verdict]', root);
  const box = document.createElement('span'), [path] = wires(root);
  box.className = 'region';
  box.setAttribute('aria-hidden', 'true');
  root.append(box);

  onLayout(() => {
    const r = rel(text, root), v = rel(value, root), shot = rel($('.closeup-shot', root), root);
    place(box, { x: r.x - PAD, y: r.y - PAD, w: r.w + PAD * 2, h: r.h + PAD * 2 });
    const stacked = v.y > shot.bottom, shop = rel($('.shop', root), root);
    path.setAttribute('d', stacked
      ? elbow(r.right + PAD, r.midY, (shop.right + shot.right) / 2, v.right + 10, v.midY)
      : elbow(r.right + PAD, r.midY, shot.right + 44, v.x - 12, v.midY));
  });

  $$('[data-tone]', root).forEach(b => b.addEventListener('click', () => {
    const fixed = b.dataset.tone === 'suggested';
    $$('[data-tone]', root).forEach(x => x.setAttribute('aria-pressed', x === b));
    note.classList.toggle('fixed', fixed);
    const ratio = ratioOf(note), pass = ratio >= 4.5;
    value.textContent = formatRatio(ratio);
    verdict.textContent = pass ? 'meets AA, needs 4.5:1' : 'below AA, needs 4.5:1';
    verdict.classList.toggle('verdict-pass', pass);
    relayout();
  }));
}

/** Real gaps above and below the total, for the visual review example. */
export function gaps() {
  const root = $('[data-gaps]');
  const [lines, total, code] = ['lines', 'total', 'code'].map(n => $(`[data-part="${n}"]`, root));
  const guides = [[lines, total], [total, code]].map(([a, b]) => {
    const el = document.createElement('span');
    el.className = 'gap';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<b></b>';
    root.append(el);
    return { el, a, b };
  });
  onLayout(() => guides.forEach(({ el, a, b }, i) => {
    const top = rel(a, root).bottom, bottom = rel(b, root).y, shop = rel(a.parentElement, root);
    place(el, { x: shop.right + 12, y: top, h: bottom - top });
    el.firstChild.textContent = `${Math.round(bottom - top)} px`;
    $$(`[data-gap="${i}"]`).forEach(text => { text.textContent = el.firstChild.textContent; });
  }));
}

/** Five steps, one open at a time, each beside its own piece of product. */
export function steps() {
  const root = $('[data-steps]'), wide = matchMedia('(min-width: 960px)');
  // Beside the list there is always one panel, so the open step cannot be closed there.
  $$('summary', root).forEach(s => s.addEventListener('click', e => { if (wide.matches && s.parentElement.open) e.preventDefault(); }));
  wide.addEventListener('change', () => { if (wide.matches && !$('details[open]', root)) $('details', root).open = true; });
  $$('[data-pair]', root).forEach(swatch => {
    const { color, backgroundColor } = getComputedStyle(swatch), ratio = contrast(fromCss(color), fromCss(backgroundColor));
    $('[data-pair-ratio]', swatch.parentElement).textContent = formatRatio(ratio);
    $('[data-pair-verdict]', swatch.parentElement).textContent = ratio >= 4.5 ? 'Meets AA' : 'Falls short';
  });
}
