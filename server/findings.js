// Checks the AI's answer before anyone sees it. A finding without usable evidence is dropped, never repaired.
import { ReviewError } from './errors.js';

export const CATEGORIES = ['Accessibility', 'Visual hierarchy', 'Spacing', 'Alignment', 'Density', 'Readability'];
export const CONFIDENCE = ['high', 'medium', 'low'];
export const MAX_FINDINGS = 8;
export const MAX_CHECKS = 6;
const MIN_BOX = 4;

// The AI observes, it does not measure. Figures come from our own checks.
const MEASUREMENT = /\d+(?:[.,]\d+)?\s*(?:(?::|to)\s*1\b|px\b|pixels?\b|pt\b|r?em\b|%)/i;
// A screenshot cannot show these.
const OUT_OF_REACH = /\b(?:wcag|screen[ -]?readers?|alt(?:ernative)?[ -]text|aria|semantic|html|accessible names?|heading levels?)\b/i;

const text = (value, max) => typeof value === 'string' && value.trim() && value.trim().length <= max ? value.trim() : null;

function regionIn(r, image) {
  if (!r || ![r.x, r.y, r.width, r.height].every(Number.isFinite) || r.width <= 0 || r.height <= 0) return null;
  const x = Math.max(0, Math.round(r.x)), y = Math.max(0, Math.round(r.y));
  const w = Math.min(image.width, Math.round(r.x + r.width)) - x, h = Math.min(image.height, Math.round(r.y + r.height)) - y;
  if (w < MIN_BOX || h < MIN_BOX) return null;
  if (w * h < r.width * r.height / 2) return null;             // mostly outside the screenshot
  if (w * h > image.width * image.height * 0.9) return null;   // the whole screen points at nothing
  return { x, y, w, h };
}

function check(f, image) {
  if (!f || typeof f !== 'object') return null;
  const title = text(f.title, 80), explanation = text(f.explanation, 600), suggestion = text(f.suggestion, 600), region = regionIn(f.region, image);
  if (!title || !explanation || !suggestion || !region) return null;
  if (!CATEGORIES.includes(f.category) || !CONFIDENCE.includes(f.confidence) || !['critical', 'major', 'minor'].includes(f.severity)) return null;
  const words = `${title} ${explanation} ${suggestion}`;
  if (MEASUREMENT.test(words) || OUT_OF_REACH.test(words)) return null;
  // Only a person sets Critical.
  return { title, category: f.category, severity: f.severity === 'minor' ? 'minor' : 'major', confidence: f.confidence, source: 'ai', region, explanation, suggestion };
}

/** Text for the page to measure. The AI only points at it. */
function checkText(c, image) {
  const title = text(c?.title, 80), region = regionIn(c?.region, image);
  return title && region && !MEASUREMENT.test(title) ? { title, region, large: c.large === true } : null;
}

/** An empty review is a real answer. An answer where nothing survives the checks is not. */
export function usableAnswer(answer, image) {
  if (!Array.isArray(answer?.findings) || !Array.isArray(answer.faint_text)) throw new ReviewError('ai_unusable');
  const findings = answer.findings.map(f => check(f, image)).filter(Boolean).slice(0, MAX_FINDINGS);
  const checks = answer.faint_text.map(c => checkText(c, image)).filter(Boolean).slice(0, MAX_CHECKS);
  if (answer.findings.length + answer.faint_text.length && !findings.length && !checks.length) throw new ReviewError('ai_unusable');
  return { findings, checks };
}
