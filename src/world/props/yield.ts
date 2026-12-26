import type { MapProp, PropKind } from '../types.ts';
import { heftOf } from './heft.ts';

const YIELDS: Partial<Record<PropKind, readonly [crushT: number, hp: number]>> = {
  wall: [20, 0.9], terrace: [28, 1.6], stubwall: [19, 0.7], rebar: [28, 1.6], spoil: [28, 3], hulk: [42, 30], hedgehog: [30, 1.6], teeth: [44, 4], bollard: [16, 0.8], bufferstop: [20, 0.8],
  wagon: [34, 8], tram: [40, 8], loco: [60, 60], steamer: [85, 9], lorry: [20, 0.9], shovel: [55, 5], conveyor: [22, 1.2], trough: [12, 0.5], well: [18, 0.9], statue: [26, 1.6],
  pipe: [24, 1.2], valves: [22, 0.8], pumpjack: [40, 3], column: [62, 6], vessel: [45, 3], flare: [60, 5], derrick: [60, 5], watertank: [30, 2], planewreck: [22, 1.6],
  container: [38, 6], tetrapod: [60, 40], trawler: [48, 8], lander: [55, 25], barge: [60, 9], quayside: [60, 14], buoy: [14, 0.6], logstack: [40, 4], boards: [20, 1.4], iceblock: [16, 0.5], snowbank: [12, 0.7],
  sabat: [26, 1.6], gatearch: [44, 7], piperack: [34, 3],
  pylon: [18, 1.4], trestle: [18, 1.3], quaycrane: [26, 2.2],
};
const STOUT = new Set<PropKind>(['spoil', 'hulk', 'hedgehog', 'teeth', 'bollard', 'rebar', 'wagon', 'tram', 'loco', 'steamer', 'shovel', 'pipe', 'valves', 'pumpjack', 'column', 'vessel', 'flare', 'derrick', 'watertank', 'planewreck', 'container', 'tetrapod', 'trawler', 'lander', 'barge', 'buoy', 'logstack', 'boards', 'terrace', 'statue', 'pylon', 'trestle', 'quaycrane']);
const BOULDER_T = 21;

export const volume = (p: Pick<MapProp, 'half'>): number => 5 * p.half[0] * p.half[1] * p.half[2];
export function loosen(props: readonly MapProp[]): void {
  for (const p of props) {
    if (p.part || (p.deck && !YIELDS[p.kind])) continue;
    if (p.kind === 'rock') {
      const v = volume(p), t = p.crushT > 20 ? Math.max(BOULDER_T, 12 + 7 * v) : 20;
      p.crushT = Math.min(p.crushT, t);
      p.hp = Math.min(p.hp, 0.8 + 0.6 * v);
      continue;
    }
    const y = YIELDS[p.kind];
    if (y) { p.crushT = Math.min(p.crushT, y[0]); p.hp = heftOf(p) ? y[1] : Math.min(p.hp, y[1]); }
  }
}
export const stout = (p: MapProp): boolean => p.crushT > 30 || STOUT.has(p.kind) || (p.kind === 'rock' && p.crushT >= BOULDER_T);
