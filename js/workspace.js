// Review page. One screenshot, findings measured from it, and a report. Everything stays in this tab.
import { $, $$, onLayout, relayout, rel, wires, elbow } from './guides.js';
import { contrast, formatRatio, fromHex, toHex, nearestPassing } from './colour.js';
import { PICK, openImage, picker, dropTarget } from './picker.js';
import { LABELS, ACTIONS, linkHover, summarise } from './review.js';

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

async function load(file) {
  if (!file) return;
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

form.addEventListener('submit', e => {
  e.preventDefault();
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
const draft = $('[data-draft]'), prompt = $('[data-prompt]'), measure = $('[data-measure]'), cancel = $('[data-cancel]');
const result = $('[data-result]'), list = $('[data-findings]'), notice = $('[data-notice]');
const [path] = wires(body);
let textAt = null, step = null, corner = null, box = null, press = null, dragged = false;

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
}

const between = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });
/** Boxes are placed in percentages of the screenshot, so they stay right at any size. */
function onShot(node, r) {
  Object.assign(node.style, { left: `${r.x / canvas.width * 100}%`, top: `${r.y / canvas.height * 100}%`, width: `${r.w / canvas.width * 100}%`, height: `${r.h / canvas.height * 100}%` });
}
function drawDraft(r) { onShot(draft, r); draft.hidden = false; }

/* Measuring: box the text, pick its colour, pick the background */
const say = text => { prompt.textContent = text; };

function setStep(next) {
  step = next;
  ws.classList.toggle('measuring', step !== null);
  measure.hidden = step !== null;
  cancel.hidden = step === null;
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

function begin() {
  result.hidden = true;
  notice.replaceChildren();
  corner = box = null;
  draft.hidden = true;
  picking.reset();
  // Start from the part of the screenshot that is on screen.
  const r = canvas.getBoundingClientRect(), top = Math.max(r.top, 0), bottom = Math.min(r.bottom, innerHeight);
  if (bottom > top) picking.move({ x: canvas.width >> 1, y: Math.min(canvas.height - 1, Math.round(((top + bottom) / 2 - r.top) / r.height * canvas.height)) });
  setStep('box');
  say(touch.matches ? '1 of 3. Tap one corner of the text.' : '1 of 3. Drag a box around the text, or choose one corner.');
  canvas.focus({ preventScroll: true });
}

function stop() {
  setStep(null);
  say('');
  corner = box = null;
  draft.hidden = true;
  result.hidden = true;
  relayout();
}
const leave = () => { stop(); measure.focus({ preventScroll: true }); };

function finishBox(r) {
  corner = null;
  if (r.w < MIN_BOX || r.h < MIN_BOX) {
    draft.hidden = true;
    return say('1 of 3. That box is too small to be evidence. Choose a corner and try again.');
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
    say('1 of 3. Now choose the opposite corner.');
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

measure.addEventListener('click', begin);
cancel.addEventListener('click', leave);
addEventListener('keydown', e => { if (e.key === 'Escape' && (step || !result.hidden)) leave(); });

/* Result */
const colours = { text: $('[data-colour="text"]'), back: $('[data-colour="back"]') }, title = $('#new-title');
const need = () => Number($('[name="size"]:checked', result).value);
const measured = () => contrast(fromHex(colours.text.value), fromHex(colours.back.value));

function showResult() {
  $('[name="size"][value="4.5"]').checked = true;
  title.value = '';
  setError('new-title-error', '', title);
  updateResult();
  result.hidden = false;
  // One primary button at a time.
  measure.hidden = true;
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
$('[data-again]').addEventListener('click', begin);
$('[data-discard]').addEventListener('click', leave);

result.addEventListener('submit', e => {
  e.preventDefault();
  const ratio = measured(), min = need();
  if (ratio >= min) return;
  const name = title.value.trim();
  setError('new-title-error', name ? '' : 'Name the finding, for example: Delivery note is hard to read.', title);
  if (!name) return title.focus();
  const text = colours.text.value, back = colours.back.value, better = nearestPassing(fromHex(text), fromHex(back), min);
  const finding = {
    id: nextId++, title: name, severity: ratio < min / 1.5 ? 'major' : 'minor', status: 'open', note: '', region: box, text, back, ratio, need: min,
    explanation: `The text measures ${formatRatio(ratio)} against its background. WCAG AA asks for at least ${min}:1 for text this size.`,
    suggestion: better ? `Change the text to ${toHex(better)}, which measures ${formatRatio(contrast(better, fromHex(back)))} on the same background.` : '',
  };
  finding.crop = cropOf(finding.region);
  review.findings.push(finding);
  open = finding.id;
  stop();
  render();
  focusFinding(finding.id);
});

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
  $$('.region', shot).forEach(node => node.remove());
  review.findings.forEach((f, i) => {
    const node = el('button', { type: 'button', className: 'region', 'data-box': f.id, 'aria-label': `Finding ${i + 1}: ${f.title}`, onclick: () => {
      card(f.id).open = true;
      const r = $('summary', card(f.id)).getBoundingClientRect();
      if (r.top < 0 || r.bottom > innerHeight) card(f.id).scrollIntoView({ block: 'center' });
    } }, el('i', { 'aria-hidden': 'true' }, String(i + 1)));
    onShot(node, f.region);
    shot.append(node);
    linkHover(card(f.id), node);
    linkHover(node, card(f.id));
  });
  const n = review.findings.length;
  $('[data-count]').textContent = n ? `${n} finding${n > 1 ? 's' : ''}` : 'No findings yet';
  $('[data-empty]').hidden = n > 0;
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
    el('p', { className: 'value' }, el('span', {}, formatRatio(f.ratio)), ' ', el('small', {}, `needs ${f.need}:1`)),
    el('dl', { className: 'facts' },
      fact('Category', 'Accessibility'),
      fact('Source', 'Measured check'),
      fact('Evidence', `Region ${i + 1}, ${f.region.w} × ${f.region.h} px`),
      fact('Colours', `${f.text} on ${f.back}`)),
    f.explanation ? el('p', {}, f.explanation) : null,
    f.suggestion ? el('p', {}, el('strong', {}, 'Suggested improvement:'), ` ${f.suggestion}`) : null,
    el('div', { className: 'decide' },
      el('div', { className: 'decide-buttons', role: 'group', 'aria-label': `Decision on finding ${i + 1}` }, ...choices),
      el('label', {}, 'Note', el('input', { type: 'text', maxLength: 160, autocomplete: 'off', value: f.note, oninput: e => { f.note = e.target.value.trim(); report(); } }))),
    button('Edit finding', () => { editing = f.id; render(); $('input', card(f.id)).focus(); }, 'btn-quiet', { 'data-edit': '' }));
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
    Object.assign(f, { title: value, severity: severity.value, explanation: why.value.trim(), suggestion: next.value.trim() });
    done();
  } },
    titleField,
    field('severity', 'Severity', severity),
    field('why', 'Explanation', why),
    field('next', 'Suggested improvement', next),
    el('p', { className: 'field-help' }, `The measured ${formatRatio(f.ratio)}, its colours and its region cannot be edited.`),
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
  $('[data-report]').hidden = !review.findings.length;
  $('[data-summary]').textContent = summarise(review.findings.map(f => f.status));
  $('[data-sheet-findings]').replaceChildren(...review.findings.map((f, i) => {
    const c = f.crop, mark = el('span'), pc = v => `${v * 100}%`;
    Object.assign(mark.style, { left: pc(c.left), top: pc(c.top), width: pc(c.width), height: pc(c.height) });
    return el('li', { className: f.status === 'dismissed' ? 'dismissed' : '' },
      el('div', { className: 'crop' }, el('img', { src: c.src, width: c.w, height: c.h, alt: `Evidence for finding ${i + 1}`, style: 'height: auto' }), mark),
      el('div', {},
        el('h4', {}, `${i + 1}. ${f.title}`),
        el('p', { className: 'sheet-meta' }, el('span', { className: `sev sev-${f.severity}` }, SEVERITIES[f.severity]), el('span', { className: 'status', 'data-state': f.status }, LABELS[f.status])),
        el('p', { className: 'sheet-measure' }, `Measured ${formatRatio(f.ratio)}, needs ${f.need}:1. ${f.text} on ${f.back}`),
        f.explanation ? el('p', {}, f.explanation) : null,
        f.suggestion ? el('p', {}, el('strong', {}, 'Suggested improvement:'), ` ${f.suggestion}`) : null,
        f.note ? el('p', { className: 'sheet-note' }, `Note: ${f.note}`) : null));
  }));
}

$('[data-print]').addEventListener('click', () => print());
const pageTitle = document.title;
addEventListener('beforeprint', () => { if (review.findings.length) document.title = `DesignFlow review, ${review.name}`; });
addEventListener('afterprint', () => { document.title = pageTitle; });

// The review exists only here, so ask before it is lost.
addEventListener('beforeunload', e => { if (review.findings.length) e.preventDefault(); });
