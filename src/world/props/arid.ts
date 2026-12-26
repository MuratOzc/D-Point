import type { ClutterInfo } from './clutter.ts';

export type AridKind =
  | 'mudwall' | 'jars' | 'wares' | 'rug' | 'blacktent' | 'palmfence' | 'bones'
  | 'pipe' | 'valves' | 'pumpjack' | 'column' | 'vessel' | 'flare' | 'derrick' | 'watertank' | 'planewreck'
  | 'awning' | 'sabat' | 'gatearch' | 'piperack';
const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number, solid = true): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid });

export const ARID: Record<Exclude<AridKind, 'awning' | 'sabat' | 'gatearch' | 'piperack'>, ClutterInfo> = {
  mudwall: row(2, 1.1, 0.24, 14, 0.45, 4),
  jars: row(0.75, 0.45, 0.5, 2, 0.1, 3),
  wares: row(1.1, 0.45, 0.6, 2, 0.1, 4),
  rug: row(1.0, 1.1, 0.05, 1, 0.1, 5, false),
  blacktent: row(5.2, 1.25, 2.7, 3, 0.2, 2, false),
  palmfence: row(1.6, 0.65, 0.12, 1, 0.08, 3, false),
  bones: row(1.1, 0.35, 0.5, 1, 0.1, 2, false),
  pipe: row(3, 0.62, 0.62, Infinity, 1.6, 3),
  valves: row(1.6, 0.95, 0.9, 32, 0.8, 2),
  pumpjack: row(4.4, 3.3, 1.3, Infinity, 3, 1),
  column: row(1.7, 13, 1.7, Infinity, 6, 3),
  vessel: row(4.6, 1.75, 1.45, Infinity, 3, 2),
  flare: row(1.5, 26, 1.5, Infinity, 5, 1),
  derrick: row(3.6, 17, 3.6, Infinity, 5, 1),
  watertank: row(2.1, 5.4, 2.1, Infinity, 2, 1),
  planewreck: row(7.6, 1.7, 1.7, Infinity, Infinity, 3),
};
