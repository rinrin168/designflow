// Review page. One screenshot, findings measured from it, and a report. Everything stays in this tab.
import { $, $$, onLayout, relayout, rel, wires, elbow } from './guides.js';
import { contrast, formatRatio, fromHex, toHex, nearestPassing } from './colour.js';
import { PICK, openImage, picker, dropTarget } from './picker.js';
import { LABELS, ACTIONS, linkHover, summarise } from './review.js';
import { scan, groupByColour, problems } from './scan.js';
import { twoColours } from './measure.js';
import { aiReady, runAi } from './ai.js';
import { collect } from './handoff.js';

// Beyond this a browser may refuse or blur the canvas, and a blurred pixel is a wrong measurement.
const MAX_PIXELS = 16_777_216, MAX_SIDE = 8192;
const MIN_BOX = 4, NEAR = 3;
const SEVERITIES = { critical: 'Critical', major: 'Major', minor: 'Minor' };
const stacked = matchMedia('(max-width: 959px)'), touch = matchMedia('(pointer: coarse)');

const review = { name: '', users: '', file: '', findings: [] };
let image = null, open = null, editing = null, nextId = 1;

/** Element with properties and children. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children.filter(c => c != null));
  return node;
}
const button = (text, onclick, className = 'btn-quiet', more = {}) => el('button', { type: 'button', className, onclick, ...more }, text);

function setError(id, message, control) {
  const p = $(`#${id}`);
  p.textContent = message;
  p.hidden = !message;
  if (control) message ? control.setAttribute('aria-invalid', 'true') : control.removeAttribute('aria-invalid');
}

/* Setup */
const form = $('[data-form]'), fileInput = $('#file'), nameInput = $('#page-name');

let loading = null;
const load = file => { if (file) loading = readFile(file); };

async function readFile(file) {
  let next;
  try {
    next = await openImage(file);
    if (next.width * next.height > MAX_PIXELS || Math.max(next.width, next.height) > MAX_SIDE) {
      next.close();
      throw new Error('That screenshot is too large to measure exactly. Crop it to one screen and try again.');
    }
  } catch (e) { return setError('file-error', e.message); }
  setError('file-error', '');
  image?.close();
  image = next;
  review.file = file.name;
  const thumb = $('[data-thumb]'), k = Math.min(1, 400 / image.width, 320 / image.height);
  thumb.width = Math.max(1, Math.round(image.width * k));
  thumb.height = Math.max(1, Math.round(image.height * k));
  thumb.getContext('2d').drawImage(image, 0, 0, thumb.width, thumb.height);
  $('[data-file-name]').textContent = file.name;
  $('[data-file-size]').textContent = `${image.width} × ${image.height} px`;
  $('[data-file-label]').textContent = 'Choose another';
  $('[data-chosen]').hidden = false;
}
fileInput.addEventListener('change', () => { load(fileInput.files[0]); fileInput.value = ''; });
dropTarget($('[data-drop]'), $('[data-drop]'), load);
// A screenshot chosen on the home page is already here. The next question is its name.
collect().then(file => { if (file && !image) { load(file); nameInput.focus({ preventScroll: true }); } });

form.addEventListener('submit', async e => {
  e.preventDefault();
  // A large screenshot takes a moment to open.
  await loading;
  if ($('[data-setup]').hidden) return;
  const name = nameInput.value.trim(), users = $('[name="users"]:checked', form);
  if (!image) setError('file-error', $('#file-error').textContent || 'Choose a screenshot to review.');
  setError('name-error', name ? '' : 'Name the page, so the report says what was reviewed.', nameInput);
  setError('users-error', users ? '' : 'Choose who the page is for.');
  if (!image) return fileInput.focus();
  if (!name) return nameInput.focus();
  if (!users) return $('[name="users"]', form).focus();
  Object.assign(review, { name, users: users.value });
  start();
});

/* Workspace */
const ws = $('[data-workspace]'), body = $('.rv-body'), shot = $('[data-shot]'), canvas = $('[data-canvas]'), panel = $('[data-panel]');
const draft = $('[data-draft]'), prompt = $('[data-prompt]'), measure = $('[data-measure]'), ask = $('[data-ai]'), cancel = $('[data-cancel]');
const result = $('[data-result]'), list = $('[data-findings]'), notice = $('[data-notice]');
const [path] = wires(body);
let textAt = null, step = null, corner = null, box = null, press = null, dragged = false;
let redraw = null, check = null, checks = [];     // a box being moved, a text check in progress, checks still to do
let scanned = null, shown = null;                // what the automatic check found, and the passed group outlined now
let ai = 'off', running = null, accessCode = '';  // ai: off, ready or done. running: the way to cancel

const picking = picker({ canvas, cross: $('[data-cross]'), loupe: $('[data-loupe]'), pick, active: () => step !== null, moved: at => { if (corner) drawDraft(between(corner, at)); } });

function start() {
  canvas.width = image.width;
  canvas.height = image.height;
  picking.ctx.drawImage(image, 0, 0);
  const size = `${image.width} × ${image.height} px`;
  $('#review-title').textContent = review.name;
  $('[data-source]').textContent = `For ${review.users}. ${review.file}, ${size}`;
  $('[data-sheet-title]').textContent = `UX review: ${review.name}`;
  $('[data-sheet-context]').textContent = `${review.name}, ${review.users}`;
  $('[data-sheet-source]').textContent = `${review.file}, ${size}`;
  $('[data-sheet-date]').textContent = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  $('[data-setup]').hidden = true;
  $('[data-review]').hidden = $('[data-new]').hidden = false;
  scrollTo(0, 0);
  $('#review-title').focus({ preventScroll: true });
  onLayout(connect);
  $('[data-count]').textContent = 'Checking the text';
  measure.disabled = true;
  // Let the page draw first. The check can take a second on a large screenshot.
  requestAnimationFrame(() => setTimeout(autoCheck));
}

/* Automatic check */
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const WHY = {
  size: 'It passes only if it counts as large text: at least 24 px, or 18.7 px and bold.',
  close: 'It reads just under the limit. Blurred letter edges can cause that, so check the real colour.',
  uneven: 'The background of this text is not one flat colour, so it could not be measured automatically.',
};

function placeOf({ x, y, w, h }) {
  const third = v => Math.min(2, Math.floor(v * 3)), row = third((y + h / 2) / canvas.height), col = third((x + w / 2) / canvas.width);
  return row === 1 && col === 1 ? 'centre' : [['top', 'middle', 'bottom'][row], ['left', 'centre', 'right'][col]].join(' ');
}

/** A little room, so an outline never cuts through the letters. */
function roomAround({ x, y, w, h }) {
  const room = Math.max(3, Math.round(h * 0.2)), left = Math.max(0, x - room), top = Math.max(0, y - room);
  return { x: left, y: top, w: Math.min(canvas.width, x + w + room) - left, h: Math.min(canvas.height, y + h + room) - top };
}

function autoCheck() {
  const lines = scan(picking.ctx.getImageData(0, 0, canvas.width, canvas.height));
  const count = result => lines.filter(l => l.result === result).length;
  scanned = { total: lines.length, passed: groupByColour(lines.filter(l => l.result === 'pass'), 24), pass: count('pass'), fail: 0, person: 0 };
  const found = [];
  for (const group of problems(lines)) {
    const [first, ...rest] = group, pair = { text: toHex(first.text), back: toHex(first.back) }, region = roomAround(first.region), also = rest.map(r => roomAround(r.region));
    const where = also.length ? `in ${also.length + 1} places` : placeOf(first.region);
    if (first.result === 'fail') {
      scanned.fail += group.length;
      found.push(measuredFinding({ title: `Low contrast text${also.length ? ' ' : ', '}${where}`, region, also, ...pair, min: first.need, by: 'automatic' }));
    } else {
      scanned.person += group.length;
      checks.push({ title: `Text${also.length ? ' ' : ', '}${where}`, region, also, large: false, why: WHY[first.result], pair: first.result === 'uneven' ? null : pair, ratio: first.ratio });
    }
  }
  found.sort((a, b) => a.ratio - b.ratio);
  review.findings.push(...found);
  open = found[0]?.id ?? null;
  measure.disabled = false;
  render();
}

function scanSummary() {
  const { total, pass, fail, person } = scanned;
  if (!total) return 'No text was found on a flat background, so nothing was measured automatically.';
  const parts = [pass && `${pass} meet${pass === 1 ? 's' : ''} WCAG AA`, fail && `${fail} fall${fail === 1 ? 's' : ''} short`, person && `${person} need${person === 1 ? 's' : ''} a person to check`].filter(Boolean);
  return `${plural(total, 'piece')} of text measured. ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.`;
}

/** One row per pair of colours that passed. The weakest reading speaks for the group. */
function pairRow(group, extra = null) {
  const weak = group.at(-1), swatch = el('span', { className: 'pair-swatch', 'aria-hidden': 'true' }, 'Aa');
  Object.assign(swatch.style, { color: toHex(weak.text), background: toHex(weak.back) });
  return el('li', { className: 'pair-row' }, swatch,
    el('span', {}, `${formatRatio(weak.ratio)}, meets ${weak.ratio >= (weak.need === 3 ? 4.5 : 7) ? 'AA and AAA' : 'AA'}`, el('small', {}, `${toHex(weak.text)} on ${toHex(weak.back)}, ${plural(group.length, 'place')}`)), extra);
}

function outline(regions, className) {
  return regions.map(r => { const node = el('span', { className, 'aria-hidden': 'true' }); onShot(node, r); shot.append(node); return node; });
}

function renderScan() {
  if (!scanned) return;
  $('[data-scan]').textContent = scanSummary();
  const root = $('[data-passed]'), list = $('ul', root);
  root.hidden = !scanned.passed.length;
  if (list.children.length) return;
  list.replaceChildren(...scanned.passed.map(group => pairRow(group, button('Show', e => {
    const on = shown !== group;
    $$('.place.passed', shot).forEach(node => node.remove());
    $$('button', list).forEach(b => b.setAttribute('aria-pressed', 'false'));
    shown = on ? group : null;
    if (!on) return;
    e.target.setAttribute('aria-pressed', 'true');
    const nodes = outline(group.map(g => roomAround(g.region)), 'place passed'), seen = nodes.some(n => { const r = n.getBoundingClientRect(); return r.top > 70 && r.bottom < innerHeight; });
    if (!seen) nodes[0].scrollIntoView({ block: 'center' });
  }, 'btn-quiet', { 'aria-pressed': 'false', 'aria-label': `Show the text measuring ${formatRatio(group.at(-1).ratio)}` }))));
}

const between = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });
/** Boxes are placed in percentages of the screenshot, so they stay right at any size. */
function onShot(node, r) {
  Object.assign(node.style, { left: `${r.x / canvas.width * 100}%`, top: `${r.y / canvas.height * 100}%`, width: `${r.w / canvas.width * 100}%`, height: `${r.h / canvas.height * 100}%` });
}
function drawDraft(r) { onShot(draft, r); draft.hidden = false; }

/* Measuring: box the text, pick its colour, pick the background */
const say = text => { prompt.textContent = text; };
const stage = (n, text) => say(redraw ? text : `${n} of 3. ${text}`);

/** Which buttons the bar shows. One job at a time. */
function updateBar() {
  const idle = step === null && result.hidden && !running;
  measure.hidden = !idle;
  ask.hidden = !idle || ai !== 'ready';
  cancel.hidden = step === null && !running;
}

function setStep(next) {
  step = next;
  ws.classList.toggle('measuring', step !== null);
  updateBar();
  if (step) {
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Your screenshot. Use the arrow keys to move, Shift to move faster and Enter to choose a point.');
    canvas.tabIndex = 0;
  } else {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'Your screenshot');
    canvas.removeAttribute('tabindex');
    picking.hide();
  }
}

function begin(moving = null) {
  if (running) return;
  redraw = moving;
  check = null;
  result.hidden = true;
  notice.replaceChildren();
  corner = box = null;
  draft.hidden = true;
  picking.reset();
  // Start from the part of the screenshot that is on screen.
  const r = canvas.getBoundingClientRect(), top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
  if (bottom > top) picking.move({ x: canvas.width >> 1, y: Math.min(canvas.height - 1, Math.round(((top + bottom) / 2 - r.top) / r.height * canvas.height)) });
  setStep('box');
  const what = redraw ? 'evidence' : 'text';
  stage(1, touch.matches ? `Tap one corner of the ${what}.` : `Drag a box around the ${what}, or choose one corner.`);
  canvas.focus({ preventScroll: true });
}

function stop() {
  setStep(null);
  say('');
  corner = box = redraw = check = null;
  draft.hidden = true;
  result.hidden = true;
  updateBar();
  relayout();
}
const leave = () => { stop(); measure.focus({ preventScroll: true }); };

function finishBox(r) {
  corner = null;
  if (r.w < MIN_BOX || r.h < MIN_BOX) {
    draft.hidden = true;
    return stage(1, 'That box is too small to be evidence. Choose a corner and try again.');
  }
  if (redraw) {
    const f = redraw;
    Object.assign(f, { region: r, crop: cropOf(r) });
    open = f.id;
    stop();
    render();
    return focusFinding(f.id);
  }
  box = r;
  drawDraft(box);
  setStep('text');
  say(`2 of 3. ${PICK.text}`);
}

function pick() {
  if (dragged) { dragged = false; return; }
  if (step === 'box') {
    if (corner) return finishBox(between(corner, picking.at()));
    corner = picking.at();
    drawDraft(between(corner, corner));
    stage(1, 'Now choose the opposite corner.');
  } else if (step === 'text') {
    textAt = picking.at();
    setStep('back');
    say(`3 of 3. ${PICK.back}`);
  } else if (step === 'back') {
    colours.back.value = picking.colour();
    colours.text.value = strongest(textAt, fromHex(colours.back.value));
    setStep(null);
    showResult();
  }
}

/** Letter edges are blended with the background, which understates contrast. Use the strongest pixel close to the pick, inside the box. */
function strongest(p, back) {
  let best = picking.colour(p.x, p.y);
  for (let y = Math.max(box.y, p.y - NEAR); y <= Math.min(box.y + box.h - 1, p.y + NEAR); y++)
    for (let x = Math.max(box.x, p.x - NEAR); x <= Math.min(box.x + box.w - 1, p.x + NEAR); x++) {
      const c = picking.colour(x, y);
      if (contrast(fromHex(c), back) > contrast(fromHex(best), back)) best = c;
    }
  return best;
}

// Dragging is a shortcut for choosing two corners. A finger scrolls the page, so touch uses taps.
canvas.addEventListener('pointerdown', e => {
  dragged = false;
  if (step !== 'box' || corner || e.pointerType === 'touch' || e.button) return;
  picking.aim(e);
  press = picking.at();
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', () => {
  if (press && !corner && Math.hypot(picking.at().x - press.x, picking.at().y - press.y) >= MIN_BOX) corner = press;
});
canvas.addEventListener('pointerup', e => {
  if (press && corner === press) {
    picking.aim(e);
    dragged = true;
    finishBox(between(press, picking.at()));
  }
  press = null;
});
canvas.addEventListener('pointercancel', () => { press = null; });

measure.addEventListener('click', () => begin());
cancel.addEventListener('click', () => running ? running.abort() : leave());
addEventListener('keydown', e => { if (e.key === 'Escape' && (step || !result.hidden)) leave(); });

/* Result */
const colours = { text: $('[data-colour="text"]'), back: $('[data-colour="back"]') }, title = $('#new-title');
const need = () => Number($('[name="size"]:checked', result).value);
const measured = () => contrast(fromHex(colours.text.value), fromHex(colours.back.value));

function showResult() {
  $(`[name="size"][value="${check?.large ? 3 : 4.5}"]`).checked = true;
  title.value = !check ? '' : check.why ? check.title.replace('Text', 'Low contrast text') : lowContrast(check);
  setError('new-title-error', '', title);
  updateResult();
  result.hidden = false;
  updateBar();
  say('Measured. The result is in the findings panel.');
  panel.scrollTop = 0;
  const heading = $('[data-result-title]');
  heading.focus({ preventScroll: true });
  if (stacked.matches) result.scrollIntoView({ block: 'start' });
  relayout();
}

function updateResult() {
  const ratio = measured(), min = need(), pass = ratio >= min;
  $('[data-ratio]', result).textContent = formatRatio(ratio);
  $('[data-need]').textContent = `needs ${min}:1`;
  const verdict = $('[data-verdict]');
  verdict.className = pass ? 'pass' : 'fail';
  verdict.textContent = pass
    ? 'This pair meets WCAG AA, so there is no finding to save.'
    : 'This pair falls short of WCAG AA.';
  $$('[data-save-only]').forEach(node => { node.hidden = pass; });
}
result.addEventListener('input', e => { if (e.target !== title) updateResult(); });
$('[data-again]').addEventListener('click', () => begin());
$('[data-discard]').addEventListener('click', () => {
  // Text that measured well needs nothing more, so it leaves the list.
  if (check && measured() >= need()) { checks = checks.filter(c => c !== check); renderChecks(); }
  leave();
});

result.addEventListener('submit', e => {
  e.preventDefault();
  const ratio = measured(), min = need();
  if (ratio >= min) return;
  const name = title.value.trim();
  setError('new-title-error', name ? '' : 'Name the finding, for example: Delivery note is hard to read.', title);
  if (!name) return title.focus();
  const finding = measuredFinding({ title: name, region: box, text: colours.text.value, back: colours.back.value, min, also: check?.also, by: check ? (check.why ? 'automatic' : 'ai') : 'hand' });
  checks = checks.filter(c => c !== check);
  review.findings.push(finding);
  open = finding.id;
  stop();
  render();
  focusFinding(finding.id);
});

const lowContrast = c => `${c.title.replace(/[.\s]+$/, '').slice(0, 65)}: low contrast`;

/** A finding from two colours. by: who found the text, and the page measured it. also: other places with the same colours. */
function measuredFinding({ title, region, also = [], text, back, min, by = 'hand' }) {
  const ratio = contrast(fromHex(text), fromHex(back)), better = nearestPassing(fromHex(text), fromHex(back), min);
  return {
    id: nextId++, source: 'measured', by, also, category: 'Accessibility', title, severity: ratio < min / 1.5 ? 'major' : 'minor', status: 'open', note: '',
    region, crop: cropOf(region), text, back, ratio, need: min,
    explanation: `The text measures ${formatRatio(ratio)} against its background. WCAG AA asks for at least ${min}:1 for text this size.`,
    suggestion: better ? `Change the text to ${toHex(better)}, which measures ${formatRatio(contrast(better, fromHex(back)))} on the same background.` : '',
  };
}
const sourceOf = f => f.source === 'ai'
  ? `AI observation, ${f.confidence} confidence${f.edited ? ', edited' : ''}`
  : `Measured check${{ ai: ', text found by AI', automatic: ', automatic' }[f.by] ?? ''}`;
const placesOf = f => [f.region, ...(f.also ?? [])];

/* Findings */
const card = id => $(`[data-finding="${id}"]`, list);
const region = id => $(`[data-box="${id}"]`, shot);
function focusFinding(id) {
  const summary = $('summary', card(id));
  summary.focus({ preventScroll: true });
  summary.scrollIntoView({ block: 'nearest' });
  // The panel is sticky, so check where the finding really ended up.
  requestAnimationFrame(() => {
    const { top } = summary.getBoundingClientRect();
    if (top < 16) scrollBy({ top: top - 16, behavior: 'instant' });
  });
}

function render() {
  list.replaceChildren(...review.findings.map(findingCard));
  $$('.region, .place:not(.passed)', shot).forEach(node => node.remove());
  review.findings.forEach((f, i) => {
    const node = el('button', { type: 'button', className: 'region', 'data-box': f.id, 'aria-label': `Finding ${i + 1}: ${f.title}`, onclick: () => {
      card(f.id).open = true;
      const r = $('summary', card(f.id)).getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) card(f.id).scrollIntoView({ block: 'center' });
    } }, el('i', { 'aria-hidden': 'true' }, String(i + 1)));
    onShot(node, f.region);
    outline(f.also ?? [], 'place');
    shot.append(node);
    linkHover(card(f.id), node);
    linkHover(node, card(f.id));
  });
  const n = review.findings.length;
  $('[data-count]').textContent = n ? `${n} finding${n > 1 ? 's' : ''}` : scanned?.total ? 'No findings' : 'No findings yet';
  const empty = $('[data-empty]');
  empty.hidden = n > 0 || !scanned;
  empty.textContent = !scanned?.total ? 'Select “Measure by hand” and box some text.'
    : scanned.pass === scanned.total ? 'All the text it could measure has enough contrast. This does not prove the page is accessible.' : 'Nothing is saved as a finding.';
  renderScan();
  renderChecks();
  report();
  relayout();
}

function findingCard(f, i) {
  const node = el('details', { className: 'finding', 'data-finding': f.id, open: f.id === open },
    el('summary', {},
      el('span', { className: 'index' }, String(i + 1)),
      el('span', { className: 'f-title' }, f.title),
      el('span', { className: 'f-meta' }, el('span', { className: `sev sev-${f.severity}` }, SEVERITIES[f.severity]), el('span', { className: 'status', 'data-state': f.status }, LABELS[f.status]))),
    f.id === editing ? editForm(f) : findingBody(f, i));
  node.setAttribute('name', 'finding');
  node.addEventListener('toggle', () => {
    if (node.open) {
      open = f.id;
      // Keep the evidence in view beside its finding.
      const r = region(f.id)?.getBoundingClientRect();
      if (r && !stacked.matches && (r.bottom < 80 || r.top > innerHeight)) region(f.id).scrollIntoView({ block: 'center' });
    } else if (open === f.id) open = null;
    relayout();
  });
  return node;
}

const fact = (name, value) => el('div', {}, el('dt', {}, name), el('dd', {}, value));

function findingBody(f, i) {
  const choices = Object.entries(ACTIONS).map(([k, v]) => button(v, () => {
    f.status = f.status === k ? 'open' : k;
    choices.forEach(b => b.setAttribute('aria-pressed', b.dataset.set === f.status));
    const status = $('.status', card(f.id));
    status.textContent = LABELS[f.status];
    status.dataset.state = f.status;
    report();
  }, 'btn-quiet', { 'data-set': k, 'aria-pressed': String(f.status === k) }));
  return el('div', { className: 'f-body' },
    f.ratio ? el('p', { className: 'value' }, el('span', {}, formatRatio(f.ratio)), ' ', el('small', {}, `needs ${f.need}:1`)) : null,
    el('dl', { className: 'facts' },
      fact('Category', f.category),
      fact('Source', sourceOf(f)),
      fact('Evidence', `Region ${i + 1}, ${f.region.w} × ${f.region.h} px${f.also?.length ? `, and ${plural(f.also.length, 'more place', 'more places')}` : ''}`),
      f.ratio ? fact('Colours', `${f.text} on ${f.back}`) : null),
    f.explanation ? el('p', {}, f.explanation) : null,
    f.suggestion ? el('p', {}, el('strong', {}, 'Suggested improvement:'), ` ${f.suggestion}`) : null,
    el('div', { className: 'decide' },
      el('div', { className: 'decide-buttons', role: 'group', 'aria-label': `Decision on finding ${i + 1}` }, ...choices),
      el('label', {}, 'Note', el('input', { type: 'text', maxLength: 160, autocomplete: 'off', value: f.note, oninput: e => { f.note = e.target.value.trim(); report(); } }))),
    el('div', { className: 'row' },
      button('Edit finding', () => { editing = f.id; render(); $('input', card(f.id)).focus(); }, 'btn-quiet', { 'data-edit': '' }),
      f.source === 'ai' ? button('Redraw box', () => begin(f), 'btn-quiet', { 'data-redraw': '' }) : null));
}

function editForm(f) {
  const id = n => `edit-${n}-${f.id}`;
  const field = (name, text, control) => el('div', { className: 'field' }, el('label', { htmlFor: id(name) }, text), control);
  const name = el('input', { type: 'text', id: id('title'), maxLength: 80, value: f.title, autocomplete: 'off', 'aria-describedby': id('error') });
  const severity = el('select', { id: id('severity') }, ...Object.entries(SEVERITIES).map(([k, v]) => el('option', { value: k, selected: k === f.severity }, v)));
  const why = el('textarea', { id: id('why'), maxLength: 600, value: f.explanation });
  const next = el('textarea', { id: id('next'), maxLength: 600, value: f.suggestion });
  const done = () => { editing = null; render(); $('[data-edit]', card(f.id)).focus(); };
  const titleField = field('title', 'Finding', name);
  titleField.append(el('p', { className: 'field-error', id: id('error'), role: 'alert', hidden: true }));
  return el('form', { className: 'f-body f-edit', noValidate: true, onsubmit: e => {
    e.preventDefault();
    const value = name.value.trim();
    setError(id('error'), value ? '' : 'Name the finding.', name);
    if (!value) return name.focus();
    const words = { title: value, severity: severity.value, explanation: why.value.trim(), suggestion: next.value.trim() };
    if (Object.entries(words).some(([k, v]) => f[k] !== v)) f.edited = true;
    Object.assign(f, words);
    done();
  } },
    titleField,
    field('severity', 'Severity', severity),
    field('why', 'Explanation', why),
    field('next', 'Suggested improvement', next),
    f.ratio ? el('p', { className: 'field-help' }, `The measured ${formatRatio(f.ratio)}, its colours and its region cannot be edited.`) : null,
    el('div', { className: 'row' },
      el('button', { type: 'submit', className: 'btn btn-secondary btn-small' }, 'Save changes'),
      button('Cancel', done),
      button('Delete', () => remove(f), 'btn-quiet btn-danger')));
}

function remove(f) {
  const at = review.findings.indexOf(f);
  review.findings.splice(at, 1);
  editing = open = null;
  render();
  const undo = button('Undo', () => {
    review.findings.splice(at, 0, f);
    open = f.id;
    notice.replaceChildren();
    render();
    focusFinding(f.id);
  });
  notice.replaceChildren(el('span', {}, 'Finding deleted.'), undo);
  undo.focus();
}

/* AI review */
const consent = $('[data-consent]'), codeInput = $('#access-code');

aiReady().then(ready => {
  if (!ready) return;
  ai = 'ready';
  $('[data-ai-status]').textContent = 'Works here with an access code';
  $('[data-privacy]').textContent = 'Your image stays in this browser tab while you measure contrast. It leaves only if you choose the AI review and agree to send it.';
  updateBar();
});

function askConsent(message = '') {
  codeInput.value = accessCode;
  setError('code-error', message, codeInput);
  consent.showModal();
  codeInput.focus();
}
ask.addEventListener('click', () => askConsent());
$('[data-consent-close]').addEventListener('click', () => consent.close());
$('form', consent).addEventListener('submit', e => {
  e.preventDefault();
  accessCode = codeInput.value.trim();
  setError('code-error', accessCode ? '' : 'Enter the access code you were given.', codeInput);
  if (!accessCode) return codeInput.focus();
  consent.close();
  aiReview();
});

async function aiReview() {
  running = new AbortController();
  notice.replaceChildren();
  updateBar();
  say('The AI is reviewing your screenshot. This can take up to three minutes.');
  cancel.focus({ preventScroll: true });
  let message, failure = null;
  try { message = addFromAi(await runAi({ canvas, page: review.name, users: review.users, code: accessCode, signal: running.signal })); }
  catch (e) {
    failure = e;
    // Only our own messages are written for people.
    message = e.code ? e.message : 'The AI review did not work this time. Try again in a few minutes.';
    if (!e.code) console.error(e);
  }
  running = null;
  if (failure?.code === 'unavailable') ai = 'off';
  say('');
  updateBar();
  if (failure?.code === 'wrong_code') return askConsent(message);
  notice.replaceChildren(el('span', {}, message));
  (ask.hidden ? measure : ask).focus({ preventScroll: true });
  if (stacked.matches) notice.scrollIntoView({ block: 'center' });
}

const overlap = (a, b) => {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h / Math.min(a.w * a.h, b.w * b.h) : 0;
};

/** Adds what the AI saw, measures the text it pointed at, and says what happened. */
function addFromAi(answer) {
  const found = answer.findings.map(f => ({ ...f, id: nextId++, status: 'open', note: '', crop: cropOf(f.region) }));
  let passed = 0, short = 0, pick = 0;
  for (const c of answer.checks) {
    if (review.findings.some(f => f.source === 'measured' && placesOf(f).some(r => overlap(r, c.region) > 0.5)) || checks.some(k => placesOf(k).some(r => overlap(r, c.region) > 0.5))) continue;
    const pair = twoColours(picking.ctx, c.region), min = c.large ? 3 : 4.5;
    if (!pair) { checks.push(c); pick++; }
    else if (contrast(fromHex(pair.text), fromHex(pair.back)) >= min) passed++;
    else { found.push(measuredFinding({ title: lowContrast(c), region: c.region, ...pair, min, by: 'ai' })); short++; }
  }
  ai = 'done';
  review.findings.push(...found);
  if (found.length) open = found[0].id;
  render();
  const s = n => n === 1 ? '' : 's', parts = [];
  if (answer.findings.length) parts.push(`${answer.findings.length} AI observation${s(answer.findings.length)} added. Check each one against the screenshot.`);
  if (short) parts.push(`${short} piece${s(short)} of faint text measured and added.`);
  if (passed) parts.push(`${passed} piece${s(passed)} of text looked faint but measured well enough.`);
  if (pick) parts.push(`${pick} need${pick === 1 ? 's' : ''} you to pick the colours.`);
  if (!found.length && !pick) parts.unshift('The AI found nothing significant. That does not prove the page has no problems.');
  return parts.join(' ');
}

/** Text the page could not measure alone, usually because it sits on a photo or gradient. */
function renderChecks() {
  const root = $('[data-checks]');
  root.hidden = !checks.length;
  root.replaceChildren(el('p', {}, el('strong', {}, 'Check these yourself')),
    el('ul', {}, ...checks.map(c => el('li', {}, c.ratio && c.pair ? `${c.title}, ${formatRatio(c.ratio)}` : c.title, el('p', { className: 'field-help' }, c.why ?? WHY.uneven), el('div', { className: 'row' },
      button('Measure', () => {
        if (running) return;
        begin();
        check = c;
        finishBox(c.region);
        if (c.pair) {
          // Both colours are known already, so go straight to the result.
          colours.text.value = c.pair.text;
          colours.back.value = c.pair.back;
          setStep(null);
          showResult();
          if (!stacked.matches) draft.scrollIntoView({ block: 'nearest' });
          return;
        }
        const r = canvas.getBoundingClientRect(), k = r.height / canvas.height;
        picking.move({ x: c.region.x + (c.region.w >> 1), y: c.region.y + (c.region.h >> 1) });
        if (r.top + c.region.y * k < 80 || r.top + (c.region.y + c.region.h) * k > innerHeight) draft.scrollIntoView({ block: 'center' });
      }, 'btn-quiet', { 'aria-label': `Measure ${c.title}` }),
      button('Skip', () => { checks = checks.filter(x => x !== c); renderChecks(); relayout(); measure.focus({ preventScroll: true }); }, 'btn-quiet', { 'aria-label': `Skip ${c.title}` }))))));
}

/** Connector from the open finding to its evidence. */
function connect() {
  const f = review.findings.find(x => x.id === open);
  if (!f || !region(f.id)) return path.removeAttribute('d');
  const from = rel(region(f.id), body), tag = rel($('i', region(f.id)), body), to = rel($('.index', card(f.id)), body), p = rel(panel, body);
  path.setAttribute('d', stacked.matches
    ? elbow(tag.x, tag.midY, 8, to.x, to.midY)
    : elbow(from.right, from.midY, p.x - 22, to.x, Math.min(p.bottom - 8, Math.max(p.y + 8, to.midY))));
}
addEventListener('scroll', relayout, { passive: true });
panel.addEventListener('scroll', relayout, { passive: true });

/* Report */
/** The region with some of its surroundings, copied from the screenshot. */
function cropOf(r) {
  const pad = Math.max(12, Math.round(Math.min(r.w, r.h) * 0.8)), padX = Math.max(pad, Math.round((160 - r.w) / 2));
  const x = Math.max(0, r.x - padX), y = Math.max(0, r.y - pad);
  const w = Math.min(canvas.width, r.x + r.w + padX) - x, h = Math.min(canvas.height, r.y + r.h + pad) - y;
  const out = el('canvas', { width: w, height: h });
  out.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return { src: out.toDataURL(), w, h, left: (r.x - x) / w, top: (r.y - y) / h, width: r.w / w, height: r.h / h };
}

function report() {
  $('[data-report]').hidden = !review.findings.length && !scanned?.total;
  $('[data-sheet-checked]').hidden = !scanned?.total;
  if (scanned?.total) {
    $('[data-sheet-scan]').textContent = scanSummary();
    $('[data-sheet-passed]').replaceChildren(...scanned.passed.map(group => pairRow(group)));
  }
  const byAi = review.findings.some(f => f.source === 'ai');
  $('[data-sheet-kind]').textContent = byAi ? 'Screenshot review' : 'Contrast review';
  $('[data-sheet-scope]').textContent = byAi
    ? 'This report covers one screenshot. AI observations are suggestions to check, not test results. It does not show that the page is accessible.'
    : 'This report covers text contrast measured on one screenshot. It does not show that the page is accessible.';
  $('[data-summary]').textContent = review.findings.length ? summarise(review.findings.map(f => f.status)) : 'None';
  $('[data-sheet-findings]').replaceChildren(...review.findings.map((f, i) => {
    const c = f.crop, mark = el('span'), pc = v => `${v * 100}%`;
    Object.assign(mark.style, { left: pc(c.left), top: pc(c.top), width: pc(c.width), height: pc(c.height) });
    return el('li', { className: f.status === 'dismissed' ? 'dismissed' : '' },
      el('div', { className: 'crop' }, el('img', { src: c.src, width: c.w, height: c.h, alt: `Evidence for finding ${i + 1}`, style: 'height: auto' }), mark),
      el('div', {},
        el('h4', {}, `${i + 1}. ${f.title}`),
        el('p', { className: 'sheet-meta' }, el('span', { className: `sev sev-${f.severity}` }, SEVERITIES[f.severity]), el('span', { className: 'status', 'data-state': f.status }, LABELS[f.status])),
        el('p', { className: 'sheet-measure' }, f.ratio ? `Measured ${formatRatio(f.ratio)}, needs ${f.need}:1. ${f.text} on ${f.back}${f.also?.length ? `. Found in ${f.also.length + 1} places` : ''}` : `${f.category}. ${sourceOf(f)}`),
        f.explanation ? el('p', {}, f.explanation) : null,
        f.suggestion ? el('p', {}, el('strong', {}, 'Suggested improvement:'), ` ${f.suggestion}`) : null,
        f.note ? el('p', { className: 'sheet-note' }, `Note: ${f.note}`) : null));
  }));
}

$('[data-print]').addEventListener('click', () => print());
const pageTitle = document.title;
addEventListener('beforeprint', () => { if (review.name) document.title = `DesignFlow review, ${review.name}`; });
addEventListener('afterprint', () => { document.title = pageTitle; });

// The review exists only here, so ask before it is lost.
addEventListener('beforeunload', e => { if (review.findings.length || running) e.preventDefault(); });
