import type { V3 } from '../../core/types/ids.ts';
import type { ClutterInfo } from './clutter.ts';

export type HighlandKind = 'stonearch' | 'stonepier' | 'snowbank' | 'avfence' | 'logstack' | 'boards' | 'trestle' | 'orecart' | 'loco' | 'snowpole' | 'sledge' | 'iceblock' | 'crag' | 'railtunnel';
const row = (hx: number, hy: number, hz: number, crushT: number, hp: number, variants: number, solid = true): ClutterInfo => ({ half: [hx, hy, hz], crushT, hp, variants, solid });

export const RAILTUNNEL: readonly { half: V3; at: V3; turn: number; slope?: number }[] = [
  ...[1, -1].map((s) => ({ half: [2.425, 3.45, 1.1] as V3, at: [5.775 * s, 0, -1.1] as V3, turn: 0 })),
  ...[1, -1].map((s) => ({ half: [5.5, 2.6, 0.45] as V3, at: [13.188 * s, 0, 2.36] as V3, turn: -0.5236 * s })),
  ...[1, -1].map((s) => ({ half: [0.65, 3.4, 21.9] as V3, at: [4 * s, 0, -24.1] as V3, turn: 0 })),
  { half: [8.2, 2.05, 1.1], at: [0, 6.9, -1.1], turn: 0 },
  { half: [0.838, 2.3, 1.247], at: [-2.513, -4.041, -22.053], turn: 0, slope: -0.428 },
  { half: [0.838, 2.415, 1.5], at: [-0.838, -3.842, -21.8], turn: 0, slope: -0.566 },
  { half: [0.838, 2.536, 1.55], at: [0.838, -3.917, -21.75], turn: 0, slope: -0.599 },
  { half: [0.838, 2.663, 1.347], at: [2.513, -4.608, -21.953], turn: 0, slope: -0.509 },
  { half: [0.838, 2.796, 1.65], at: [-2.513, -3.794, -24.95], turn: 0, slope: -0.427 },
  { half: [0.838, 2.935, 1.65], at: [-0.838, -3.019, -24.95], turn: 0, slope: -0.616 },
  { half: [0.838, 3.082, 1.65], at: [0.838, -2.998, -24.95], turn: 0, slope: -0.657 },
  { half: [0.838, 3.236, 1.65], at: [2.513, -4.198, -24.95], turn: 0, slope: -0.528 },
  { half: [1.675, 3.398, 3.2], at: [-1.675, -4.989, -29.8], turn: 0, slope: 0.438 },
  { half: [1.675, 3.568, 3.2], at: [1.675, -5.034, -29.8], turn: 0, slope: 0.512 },
];
export const HIGHLAND: Record<Exclude<HighlandKind, 'stonearch' | 'stonepier' | 'railtunnel'>, ClutterInfo> = {
  snowbank: row(3, 0.7, 1.0, 9, 0.7, 5),
  avfence: row(3, 1.6, 0.9, 16, 0.6, 2, false),
  logstack: row(3.6, 1.5, 2.7, Infinity, 5, 3),
  boards: row(2.2, 1.15, 1.0, 32, 1.4, 3),
  trestle: row(1.7, 7, 1.9, 45, 1.6, 1, false),
  orecart: row(1.05, 0.68, 0.62, 11, 0.4, 3),
  loco: row(4.6, 1.85, 1.35, Infinity, 7, 1),
  snowpole: row(0.05, 1.25, 0.05, 1, 0.05, 2, false),
  sledge: row(1.7, 0.45, 0.65, 5, 0.25, 3),
  iceblock: row(1.1, 0.45, 0.7, 26, 0.5, 2),
  crag: row(6, 3.6, 2.4, Infinity, Infinity, 4),
};
