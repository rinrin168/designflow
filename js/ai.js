// Sends one screenshot to the review service, only after the person agrees, and brings the regions back to its real size.
const MAX_EDGE = 2576, MAX_PATCHES = 4784, MAX_BYTES = 7 * 1024 * 1024;

export class AiError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

export async function aiReady() {
  try {
    const res = await fetch('api/status');
    return res.ok && (await res.json()).review === 'ready';
  } catch { return false; }
}

/** Largest size the AI reads without shrinking the image itself, which would move every region. */
function sizeFor(width, height) {
  const fits = k => {
    const w = Math.max(1, Math.round(width * k)), h = Math.max(1, Math.round(height * k));
    return Math.max(w, h) <= MAX_EDGE - 28 && Math.ceil(w / 28) * Math.ceil(h / 28) <= MAX_PATCHES;
  };
  if (fits(1)) return 1;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; fits(mid) ? lo = mid : hi = mid; }
  return lo;
}

async function shrink(canvas) {
  const k = sizeFor(canvas.width, canvas.height);
  if (k < 0.5) throw new AiError('This screenshot is too long or too large for the AI to read clearly. Crop it to one screen and start a new review.', 'image_large');
  const out = document.createElement('canvas');
  out.width = Math.round(canvas.width * k);
  out.height = Math.round(canvas.height * k);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  // JPEG has no transparency, and the measurements also assume white behind the image.
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  const blob = (...type) => new Promise(done => out.toBlob(done, ...type));
  let file = await blob('image/png');
  if (file.size > MAX_BYTES) file = await blob('image/jpeg', 0.92);
  return { file, width: out.width, height: out.height };
}

const base64 = file => new Promise((done, fail) => {
  const reader = new FileReader();
  reader.onload = () => done(reader.result.split(',')[1]);
  reader.onerror = () => fail(reader.error);
  reader.readAsDataURL(file);
});

export async function runAi({ canvas, page, users, code, signal }) {
  const small = await shrink(canvas);
  let res, data;
  try {
    res = await fetch('api/review', {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${code}` },
      body: JSON.stringify({ page, users, image: await base64(small.file) }),
    });
    data = await res.json();
  } catch (e) {
    if (signal.aborted) throw new AiError('The AI review was cancelled.', 'cancelled');
    throw new AiError('The review service could not be reached. Check your connection and try again.', 'offline');
  }
  if (!res.ok) throw new AiError(data.error.message, data.error.code);
  const kx = canvas.width / small.width, ky = canvas.height / small.height;
  const real = r => {
    const x = Math.floor(r.x * kx), y = Math.floor(r.y * ky);
    return { x, y, w: Math.min(canvas.width, Math.ceil((r.x + r.w) * kx)) - x, h: Math.min(canvas.height, Math.ceil((r.y + r.h) * ky)) - y };
  };
  return {
    findings: data.findings.map(f => ({ ...f, region: real(f.region) })),
    checks: data.checks.map(c => ({ ...c, region: real(c.region) })),
  };
}
