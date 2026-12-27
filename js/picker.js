// Opening a screenshot and picking pixels from it. Shared by the contrast check and the review page.
// Runs in this tab. Nothing is sent anywhere.
import { toHex } from './colour.js';

const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;

export const PICK = {
  text: 'Pick the text colour. Aim for the middle of a thick stroke.',
  back: 'Now pick the background right behind it.',
};

/** Decoded image, or an error whose message can be shown to the person. */
export async function openImage(file) {
  if (!TYPES.includes(file.type)) throw new Error('That file is not a PNG, JPEG or WebP image. Choose a screenshot in one of those formats.');
  if (file.size > MAX_BYTES) throw new Error('That image is larger than 10 MB. Choose a smaller screenshot.');
  try { return await createImageBitmap(file); }
  catch { throw new Error('That image could not be opened. Try exporting the screenshot again.'); }
}

/** Mouse, touch and keyboard aiming on a canvas, with a crosshair and a magnifier. */
export function picker({ canvas, cross, loupe, pick, moved, active = () => true }) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true }), lens = loupe.getContext('2d');
  let at = { x: 0, y: 0 };

  function show() {
    const k = canvas.clientWidth / canvas.width, x = canvas.offsetLeft + (at.x + 0.5) * k, y = canvas.offsetTop + (at.y + 0.5) * k;
    Object.assign(cross.style, { left: `${x}px`, top: `${y}px` });
    lens.imageSmoothingEnabled = false;
    lens.clearRect(0, 0, 88, 88);
    lens.drawImage(canvas, at.x - 5, at.y - 5, 11, 11, 0, 0, 88, 88);
    lens.strokeStyle = getComputedStyle(loupe).borderColor;
    lens.lineWidth = 2;
    lens.strokeRect(40, 40, 8, 8);
    const box = canvas.parentElement;
    loupe.style.left = `${x + 112 > box.clientWidth ? x - 108 : x + 20}px`;
    loupe.style.top = `${y + 112 > box.clientHeight ? y - 108 : y + 20}px`;
    cross.hidden = loupe.hidden = false;
    moved?.(at);
  }
  const hide = () => { cross.hidden = loupe.hidden = true; };

  function aim(e) {
    const r = canvas.getBoundingClientRect();
    const clamp = (v, max) => Math.min(max - 1, Math.max(0, Math.floor(v)));
    at = { x: clamp((e.clientX - r.left) / r.width * canvas.width, canvas.width), y: clamp((e.clientY - r.top) / r.height * canvas.height, canvas.height) };
    show();
  }

  canvas.addEventListener('pointermove', e => { if (active()) aim(e); });
  canvas.addEventListener('click', e => { if (!active()) return; if (e.detail) aim(e); pick(); });
  canvas.addEventListener('focus', () => { if (active() && canvas.matches(':focus-visible')) show(); });
  canvas.addEventListener('pointerleave', hide);
  canvas.addEventListener('keydown', e => {
    if (!active()) return;
    const step = e.shiftKey ? 20 : 1, move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (move) {
      at = { x: Math.min(canvas.width - 1, Math.max(0, at.x + move[0])), y: Math.min(canvas.height - 1, Math.max(0, at.y + move[1])) };
      show();
      cross.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter' || e.key === ' ') pick();
    else return;
    e.preventDefault();
  });

  return {
    ctx, aim, show, hide,
    at: () => at,
    move: to => { at = to; },
    reset() { at = { x: canvas.width >> 1, y: canvas.height >> 1 }; hide(); },
    colour(x = at.x, y = at.y) {
      const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
      return toHex([r, g, b].map(v => v * a / 255 + 255 * (1 - a / 255)));
    },
  };
}

export function dropTarget(area, highlight, load) {
  // A file dropped beside the target must not replace the page.
  ['dragover', 'drop'].forEach(t => addEventListener(t, e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }));
  area.addEventListener('dragenter', () => highlight.classList.add('over'));
  area.addEventListener('dragleave', e => { if (!area.contains(e.relatedTarget)) highlight.classList.remove('over'); });
  area.addEventListener('drop', e => { highlight.classList.remove('over'); load(e.dataTransfer.files[0]); });
}
