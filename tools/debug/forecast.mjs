import { readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FILE = join(tmpdir(), 'dpoint-debug-times.json'), LONG_S = 100;
const read = () => { try { return JSON.parse(readFileSync(FILE, 'utf8')); } catch { return {}; } };
const word = (line, k, d) => Number(new RegExp(`\\b${k}=([\\d.]+)`).exec(line)?.[1] ?? d), fine = (line) => /q=(high|ultra)/.test(line);

/** Seconds an order takes: the kind it is remembered under, how many of that kind it is, and a first guess for one. */
export function kindOf(line) {
  const [verb, first] = line.split(/\s+/);
  if (verb === 'map') return { key: `map ${fine(line) ? 'fine' : 'plain'}`, n: 1, guess: fine(line) ? 10 : 6 };
  if (verb === 'film') return { key: 'film second', n: word(line, 's', 5) * word(line, 'fps', 30) / 30, guess: 5 };
  if (verb === 'strip') return { key: 'strip picture', n: word(line, 'n', 6), guess: 0.7 };
  if (verb === 'live') return { key: 'live', n: 1, guess: Number(first) + 5 };
  if (verb === 'run') return { key: 'run second', n: Number(first) || 1, guess: 0.15 };
  if (verb === 'cost') return / s=/.test(line) ? { key: 'cost second', n: word(line, 's', 1), guess: 2 } : { key: 'cost', n: 1, guess: 2 };
  if (verb === 'scene' || verb === 'load') return { key: `${verb} ${first}`, n: 1, guess: 9 };
  if (verb === 'eval') return { key: 'eval', n: 0, guess: 0 };
  if (verb === 'wait') return { key: 'wait', n: Number(first) || 1, guess: 1 };
  if (verb === 'online') return { key: 'online player', n: word(line, 'players', 2), guess: 10 };
  return { key: verb, n: 1, guess: verb === 'page' ? 3 : 0.6 };
}
export class Forecast {
  constructor() { this.known = read(); }
  seconds({ key, n, guess }) { return n * (this.known[key] ?? guess); }
  learn({ key, n }, secs) {
    if (!(n > 0)) return;
    this.known = { ...read() };
    this.known[key] = Math.round(((this.known[key] ?? secs / n) * 0.6 + (secs / n) * 0.4) * 1000) / 1000;
    try { writeFileSync(FILE, JSON.stringify(this.known)); } catch { }
  }
  /** What to say before a long call, or null. */
  warn(kinds, pages = 1) {
    const all = kinds.reduce((sum, k) => sum + this.seconds(k), 0) * pages;
    return all > LONG_S ? `about ${Math.round(all / 10) * 10} s for ${kinds.length} ${kinds.length === 1 ? 'part' : 'parts'}; a line comes with each one that is done, fewer in one call are quicker` : null;
  }
}
