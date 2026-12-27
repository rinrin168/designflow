// Who may run a review, and how many. Daily counts are kept in a small file, so a restart does not reset them.
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ReviewError } from './errors.js';

const hash = value => createHash('sha256').update(value).digest();
const WINDOW = 15 * 60 * 1000, ATTEMPTS = 10;

/** Returns a function that turns a code into a person's id, and slows down guessing. */
export function accessCodes(codes, now) {
  const known = codes.map(hash), wrong = new Map();
  return (code, address) => {
    for (const [key, entry] of wrong) if (now() - entry.since >= WINDOW) wrong.delete(key);
    const entry = wrong.get(address);
    if (entry?.count >= ATTEMPTS) throw new ReviewError('too_many_attempts');
    const given = hash(code);
    let person = null;
    for (const k of known) if (timingSafeEqual(k, given)) person = k.toString('hex').slice(0, 12);
    if (person) return person;
    wrong.set(address, { since: entry?.since ?? now(), count: (entry?.count ?? 0) + 1 });
    throw new ReviewError('wrong_code');
  };
}

export function dailyLimits({ file, perPerson, total, atOnce, now }) {
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const running = new Set();
  let usage = { day: today(), total: 0, people: {} };
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof saved.day !== 'string' || !Number.isInteger(saved.total) || typeof saved.people !== 'object' || !saved.people) throw new Error('unexpected contents');
    usage = saved;
  } catch (e) {
    // A missing file is a first start. A damaged one must not quietly remove the limit.
    if (e.code !== 'ENOENT') throw new Error(`The usage file ${file} cannot be read. Repair or remove it, then start again.`);
  }
  mkdirSync(dirname(file), { recursive: true });
  const save = next => {
    writeFileSync(`${file}.tmp`, JSON.stringify(next));
    renameSync(`${file}.tmp`, file);
    usage = next;
  };

  /** Counts a review before it starts. Call the result with true to give an unused review back. */
  return person => {
    if (usage.day !== today()) usage = { day: today(), total: 0, people: {} };
    if (running.has(person)) throw new ReviewError('already_running');
    if ((usage.people[person] ?? 0) >= perPerson) throw new ReviewError('person_limit');
    if (usage.total >= total) throw new ReviewError('day_limit');
    if (running.size >= atOnce) throw new ReviewError('busy');
    const change = by => save({ ...usage, total: usage.total + by, people: { ...usage.people, [person]: (usage.people[person] ?? 0) + by } });
    const day = usage.day;
    change(1);
    running.add(person);
    return giveBack => {
      running.delete(person);
      if (giveBack && usage.day === day) change(-1);
    };
  };
}
