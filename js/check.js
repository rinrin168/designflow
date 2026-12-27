// Contrast check on the visitor's own screenshot. Runs in this tab. Nothing is sent anywhere.
import { $ } from './guides.js';
import { contrast, formatRatio, fromHex, toHex, nearestPassing } from './colour.js';
import { PICK, openImage, picker, dropTarget } from './picker.js';

const MAX_SIDE = 4096;

export function contrastCheck() {
  const tool = $('[data-tool]'), drop = $('[data-drop]'), input = $('#file'), error = $('#file-error');
  const panel = $('[data-picker]'), canvas = $('[data-canvas]');
  const picking = picker({ canvas, cross: $('[data-cross]'), loupe: $('[data-loupe]'), pick });
  const fields = { text: $('[data-colour="text"]'), back: $('[data-colour="back"]') };
  let next = 'text';

  // The prompt is a live region, so it also announces the result to screen readers.
  const say = message => { $('[data-prompt]').textContent = message; };
  const setNext = step => { next = step; say(PICK[step]); };
  const fail = message => { error.textContent = message; error.hidden = false; };

  async function load(file) {
    error.hidden = true;
    if (!file) return;
    let image;
    try { image = await openImage(file); }
    catch (e) { return fail(e.message); }
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    picking.ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    picking.reset();
    drop.hidden = true;
    panel.hidden = false;
    $('[data-result]').hidden = true;
    setNext('text');
    canvas.focus({ preventScroll: true });
  }

  function pick() {
    const target = next === 'back' ? 'back' : 'text';
    fields[target].value = picking.colour();
    if (target === 'text') { setNext('back'); $('[data-result]').hidden = true; }
    else result();
  }

  function result() {
    const text = fromHex(fields.text.value), back = fromHex(fields.back.value), ratio = contrast(text, back);
    next = 'text';
    say(`Contrast is ${formatRatio(ratio)}, ${ratio >= 4.5 ? 'which meets' : 'below'} WCAG AA for body text. Pick again to check another pair.`);
    $('[data-result-ratio]').textContent = formatRatio(ratio);
    $('[data-result-list]').innerHTML = [['AA, body text', 4.5], ['AA, large text', 3], ['AAA, body text', 7]]
      .map(([name, min]) => `<li><span>${name}, needs ${min}:1</span><b class="${ratio >= min ? 'pass' : 'fail'}">${ratio >= min ? 'Meets it' : 'Falls short'}</b></li>`).join('');
    const better = ratio < 4.5 && nearestPassing(text, back);
    $('[data-result-hint]').textContent = better ? `Suggested improvement: ${toHex(better)} is a close text colour that measures ${formatRatio(contrast(better, back))}.` : '';
    $('[data-result]').hidden = false;
  }

  input.addEventListener('change', () => { load(input.files[0]); input.value = ''; });
  dropTarget(tool, drop, load);
  Object.values(fields).forEach(f => f.addEventListener('input', result));
  $('[data-reset]').addEventListener('click', () => { panel.hidden = true; drop.hidden = false; input.focus(); });
}
