import type { ActionId } from '../input/keys.ts';

export interface Area { w: number; h: number; left: number; right: number; top: number; bottom: number; }
export interface Box { x: number; y: number; w: number; h: number; }
export type Hand = 'tank' | 'plane' | 'heli' | 'ride' | 'map' | 'strike' | 'watch';
export type Place = 'fire' | 'fire2' | 'sight' | 'mg' | 'smoke' | 'round' | 'need' | 'range' | 'magnify' | 'zeroDown' | 'zeroUp' | 'drop' | 'store' | 'salvo' | 'lock' | 'pause' | 'talk' | 'map' | 'scores' | 'close' | 'guns' | 'call' | 'before' | 'next' | 'deploy';
export type Deed = ActionId | 'pause' | 'talk' | 'openMap' | 'closeMap' | 'openGuns' | 'call' | 'before' | 'next' | 'deploy';
export interface Wish { id: string; place: Place; act: Deed; }
export interface Button extends Wish, Box { round: boolean; aims: boolean; }
export interface Layout {
  hand: Hand;
  unit: number;
  buttons: Button[];
  stick: { x: number; y: number; r: number; zone: Box } | null;
  slider: Box | null;
  map: Box;
}

const LEAST = 44, NEED_FROM = 172, NEED_GAP = 50, TILE = 24, ROUND_STEP = 53, STACK = 48, STACK_STEP = 52, REACH = 345;
export const STEPS: ReadonlySet<string> = new Set<Place & ActionId>(['zeroUp', 'zeroDown']);
const BIG = new Set<Place>(['fire', 'fire2']), AIMS = new Set<Place>(['fire', 'mg', 'drop']);
const RIGHT: Partial<Record<Place, readonly [x: number, y: number, r: number]>> = {
  fire: [0, 0, 42], sight: [-98, 24, 28], drop: [-98, 24, 31], mg: [-86, -62, 26], lock: [-86, -62, 26], smoke: [6, -100, 26], store: [-164, -20, TILE], salvo: [-150, -72, TILE],
};

const VALUES = 394;
export const unitOf = (a: Area): number => Math.min(1.25, Math.max(1, Math.min(a.h / 390, a.w / 844)));
const lift = (a: Area) => Math.max(0, a.h - 500) * 0.28;

export const mapBox = (a: Area): Box => { const s = Math.round(114 * unitOf(a)); return { x: a.left + 8, y: a.top + 8, w: s, h: s }; };

/** How many stores fit beside the values of an aircraft. */
export const tilesOf = (a: Area): number => { const u = unitOf(a); return Math.min(4, Math.floor((a.w - a.right - a.left - (58 + 138 + VALUES) * u) / (ROUND_STEP * u))); };

export function layoutOf(a: Area, hand: Hand, wishes: readonly Wish[]): Layout {
  const u = unitOf(a), L = a.left, R = a.w - a.right, B = a.h - a.bottom - lift(a), low = a.h - a.bottom, fx = R - 58 * u, fy = B - 58 * u, map = mapBox(a), mid = a.w / 2, set = Math.max(a.top + 112 * u, fy - 170 * u), rounds = wishes.filter((w) => w.place === 'round').length;
  const last = fx - 138 * u - rounds * ROUND_STEP * u, row = hand !== 'tank' ? last : Math.min(Math.max(mid - (rounds * ROUND_STEP * u) / 2, R - REACH * u - TILE * u), last);
  let round = 0, needs = 0;
  const at = (place: Place): readonly [number, number, number, number?] => {
    const near = RIGHT[place];
    if (near) return [fx + near[0] * u, fy + near[1] * u, near[2] * u];
    switch (place) {
      case 'fire2': return hand === 'plane' ? [L + 104 * u, B - 52 * u, 32 * u] : [L + 42 * u, Math.max(map.y + map.h + 42 * u, B - 205 * u), 31 * u];
      case 'round': return [row + (TILE + ROUND_STEP * round++) * u, low - 35 * u, TILE * u, 27 * u];
      case 'need': { const n = needs++; return [L + (NEED_FROM + NEED_GAP * n) * u, B - 122 * u, TILE * u]; }
      case 'zeroDown': return [R - 190 * u, set, 22 * u];
      case 'zeroUp': return [R - 90 * u, set, 22 * u];
      case 'range': return [R - 190 * u, set + 52 * u, 23 * u];
      case 'magnify': return [R - 136 * u, set + 52 * u, 23 * u];
      case 'pause': case 'close': return [R - 8 - STACK / 2, a.top + 8 + STACK / 2, STACK / 2];
      case 'talk': return [R - 8 - STACK / 2, a.top + 8 + STACK / 2 + STACK_STEP, STACK / 2];
      case 'scores': return [R - 8 - STACK / 2, a.top + 8 + STACK / 2 + STACK_STEP * 2, STACK / 2];
      case 'guns': case 'call': return [R - 62 * u, B - 62 * u, 46 * u];
      case 'before': return [mid - 112 * u, low - 32 * u, 26 * u];
      case 'next': return [mid + 112 * u, low - 32 * u, 26 * u];
      case 'deploy': return [mid, low - 32 * u, 74 * u, 26 * u];
      default: return [map.x + map.w / 2, map.y + map.h / 2, map.w / 2];
    }
  };
  const buttons = wishes.map((wish): Button => {
    const [x, y, rx, ry = rx] = at(wish.place);
    return { ...wish, x: x - rx, y: y - ry, w: rx * 2, h: ry * 2, round: BIG.has(wish.place), aims: AIMS.has(wish.place) };
  });
  const stick = hand === 'tank' || hand === 'heli' ? { x: L + 96 * u, y: B - 74 * u, r: 52 * u, zone: { x: 0, y: map.y + map.h, w: a.w * 0.42, h: a.h } } : null;
  const top = Math.max(map.y + map.h + 14, B - 250 * u);
  return { hand, unit: u, buttons, stick, map, slider: hand === 'plane' ? { x: L + 8, y: top, w: 46 * u, h: B - 4 - top } : null };
}

export const inside = (b: Box, x: number, y: number, slack = 0): boolean => x >= b.x - slack && x <= b.x + b.w + slack && y >= b.y - slack && y <= b.y + b.h + slack;
export function buttonAt(l: Layout, x: number, y: number): Button | null {
  let best: Button | null = null, near = Infinity;
  for (const b of l.buttons) {
    if (!inside(b, x, y, Math.max(5, (LEAST - Math.min(b.w, b.h)) / 2))) continue;
    const d = Math.hypot((x - b.x - b.w / 2) / b.w, (y - b.y - b.h / 2) / b.h);
    if (d < near) { near = d; best = b; }
  }
  return best;
}
