// Starts the DesignFlow server. Settings come from .env, see .env.example.
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createAnalyse } from './analyse.js';

const { ACCESS_CODES = '', REVIEWS_PER_PERSON = '10', REVIEWS_TOTAL = '50', HOST = '127.0.0.1', PORT = '4180', TRUST_PROXY = '0', ANTHROPIC_API_KEY = '', MODEL = 'claude-opus-5-6' } = process.env;
const fail = message => { console.error(message); process.exit(1); };
const count = (name, value) => /^\d{1,4}$/.test(value) ? Number(value) : fail(`${name} must be a whole number from 0 to 9999.`);

const codes = ACCESS_CODES.split(',').map(c => c.trim()).filter(Boolean);
if (codes.some(c => c.length < 16)) fail('Each access code needs at least 16 characters. See .env.example.');
if (!codes.length) console.log('No access codes are set, so nobody can run a review.');
if (!['claude-opus-5-6', 'claude-sonnet-5-6'].includes(MODEL)) fail('MODEL must be claude-opus-5-6 or claude-sonnet-5-6.');
if (!ANTHROPIC_API_KEY) console.log('No ANTHROPIC_API_KEY is set, so the AI review is not available.');

const here = path => fileURLToPath(new URL(path, import.meta.url));
try {
  createApp({
    root: here('../'), usageFile: here('data/usage.json'), codes, trustProxy: TRUST_PROXY === '1',
    perPerson: count('REVIEWS_PER_PERSON', REVIEWS_PER_PERSON), total: count('REVIEWS_TOTAL', REVIEWS_TOTAL),
    analyse: ANTHROPIC_API_KEY && codes.length ? createAnalyse({ apiKey: ANTHROPIC_API_KEY, model: MODEL }) : null,
  }).listen(Number(PORT), HOST, () => console.log(`DesignFlow is running at http://${HOST}:${PORT}`));
} catch (e) { fail(e.message); }
