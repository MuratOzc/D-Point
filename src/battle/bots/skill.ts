import { clamp, lerp } from '../../core/math.ts';
import type { BotFill } from '../../core/types/lobby.ts';

export type Difficulty = 'cook' | 'recruit' | 'regular' | 'veteran';
const STEPS: readonly Difficulty[] = ['cook', 'recruit', 'regular', 'veteran'];

export const BOT_NAMES = ['Kestrel', 'Bram', 'Ossian', 'Vetka', 'Marlow', 'Dagny', 'Pike', 'Rourke', 'Sable', 'Tomas', 'Ilse', 'Corvin', 'Hale', 'Juno', 'Fenn', 'Ansel', 'Wren', 'Volk', 'Tarn', 'Greta', 'Ridley', 'Soren', 'Maeve', 'Knox',
  'Arlo', 'Birk', 'Calder', 'Dorrit', 'Edda', 'Falk', 'Gwen', 'Hobb', 'Ines', 'Jory', 'Kaja', 'Lorne', 'Moss', 'Nell', 'Odo', 'Petra', 'Quill', 'Roan', 'Signe', 'Thorn', 'Una', 'Vance',
  'Wick', 'Yara', 'Zeno', 'Alder', 'Brisa', 'Cato', 'Dunn', 'Elske', 'Flint', 'Gant', 'Hester', 'Ivo', 'Jarl', 'Keld', 'Linnet', 'Mabel', 'Nico', 'Orla'];

export interface Skill {
  reaction: [number, number];
  rangeErr: number;
  rangeLearn: number;
  aimStart: number;
  aimFloor: number;
  settleS: number;
  leadErr: number;
  flakErr: number;
  airErr: number;
  detect: number;
  weakpoint: number;
  focusHuman: number;
  focusBot: number;
  craft: number;
  flareDelay: number;
  slew: number;
  stray: number;
  careless: boolean;
}
const drilled = { slew: Infinity, stray: 0, careless: false };
export const SKILLS: Record<Difficulty, Skill> = {
  cook: {
    reaction: [2.5, 5], rangeErr: 0.45, rangeLearn: 0.95, aimStart: 30, aimFloor: 6.4, settleS: 2, leadErr: 0.8, flakErr: 70, airErr: 60,
    detect: 0.25, weakpoint: 0, focusHuman: 1, focusBot: 2, craft: 0, flareDelay: 8, slew: 0.4, stray: 35, careless: true,
  },
  recruit: {
    reaction: [1.3, 2.4], rangeErr: 0.23, rangeLearn: 0.72, aimStart: 13, aimFloor: 3.9, settleS: 1.7, leadErr: 0.3, flakErr: 11, airErr: 9,
    detect: 0.6, weakpoint: 0.15, focusHuman: 2, focusBot: 3, craft: 0.3, flareDelay: 2.4, ...drilled,
  },
  regular: {
    reaction: [0.7, 1.4], rangeErr: 0.15, rangeLearn: 0.5, aimStart: 7, aimFloor: 2.5, settleS: 1.2, leadErr: 0.15, flakErr: 7.5, airErr: 5,
    detect: 1, weakpoint: 0.55, focusHuman: 2, focusBot: 3, craft: 0.65, flareDelay: 1.3, ...drilled,
  },
  veteran: {
    reaction: [0.35, 0.75], rangeErr: 0.07, rangeLearn: 0.35, aimStart: 5, aimFloor: 1.4, settleS: 0.7, leadErr: 0.06, flakErr: 3.8, airErr: 2.6,
    detect: 1.5, weakpoint: 0.95, focusHuman: 3, focusBot: 4, craft: 1, flareDelay: 0.6, ...drilled,
  },
};

export const levelOf = (d: Difficulty): number => STEPS.indexOf(d);
export const nearestStep = (level: number): Difficulty => STEPS[clamp(Math.round(level), 0, STEPS.length - 1)]!;
const whole = new Set<keyof Skill>(['focusHuman', 'focusBot']), inverse = new Set<keyof Skill>(['slew', 'stray']);
export function skillAt(level: number): Skill {
  const at = clamp(level, 0, STEPS.length - 1), i = Math.min(STEPS.length - 2, Math.floor(at)), t = at - i, a = SKILLS[STEPS[i]!], b = SKILLS[STEPS[i + 1]!];
  if (t === 0) return a;
  if (t === 1) return b;
  const out = { ...a, careless: t < 0.5 ? a.careless : b.careless } as Record<keyof Skill, unknown>;
  for (const k of Object.keys(a) as (keyof Skill)[]) {
    const x = a[k], y = b[k];
    if (Array.isArray(x) && Array.isArray(y)) out[k] = [between(x[0], y[0], t), between(x[1], y[1], t)];
    if (typeof x !== 'number' || typeof y !== 'number') continue;
    out[k] = whole.has(k) ? Math.round(lerp(x, y, t)) : inverse.has(k) ? turned(x, y, t) : between(x, y, t);
  }
  return out as unknown as Skill;
}
const between = (x: number, y: number, t: number) => (x > 0 && y > 0 ? x * (y / x) ** t : lerp(x, y, t));
const turned = (x: number, y: number, t: number) => { const v = lerp(rate(x), rate(y), t); return v > 0 ? 1 / v : x === Infinity || y === Infinity ? Infinity : 0; };
const rate = (x: number) => (x === 0 || x === Infinity ? 0 : 1 / x);

export type BotGrade = Exclude<BotFill, 'off'>;
const GRADES: Record<BotGrade, readonly [number, number, number]> = { easy: [0.45, 0.95, 1.5], mixed: [0, 1.5, 3], hard: [2, 2.5, 3] };
export function ladder(grade: BotGrade, seats: number): number[] {
  const [low, mid, high] = GRADES[grade], bend = grade === 'mixed' ? 1 : 1.4;
  return Array.from({ length: seats }, (_, i) => {
    const x = seats > 1 ? (i / (seats - 1)) * 2 - 1 : 0, k = Math.abs(x) ** bend;
    return lerp(mid, x < 0 ? low : high, k);
  });
}
