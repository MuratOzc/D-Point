import { Rng } from '../../core/math.ts';
import type { BattleMap, PropKind } from '../types.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import { len, spline, type MapSize, type Pt } from '../terrain/grid.ts';
import type { IceSpec } from '../terrain/ice.ts';

export type RoadKind = 'main' | 'concrete' | 'street' | 'rail' | 'gravel' | 'sand' | 'dirt' | 'lane';
interface RoadSpec {
  id: number;
  cost: number;
  grade: number;
  smooth: number;
  soft: number;
  order: number;
  surface: SurfaceKind;
}
export const ROADS: Record<RoadKind, RoadSpec> = {
  main: { id: 15, cost: 9, grade: 0.085, smooth: 60, soft: 15, order: 0, surface: 'road' },
  concrete: { id: 13, cost: 9, grade: 0.085, smooth: 50, soft: 12, order: 0, surface: 'concrete' },
  street: { id: 11, cost: 11, grade: 0.15, smooth: 22, soft: 9, order: 1, surface: 'road' },
  rail: { id: 9, cost: 16, grade: 0.03, smooth: 160, soft: 12, order: 0, surface: 'dirt' },
  gravel: { id: 8, cost: 10, grade: 0.085, smooth: 40, soft: 13, order: 1, surface: 'dirt' },
  sand: { id: 5, cost: 12, grade: 0.15, smooth: 22, soft: 9, order: 2, surface: 'sand' },
  dirt: { id: 4, cost: 12, grade: 0.15, smooth: 22, soft: 9, order: 2, surface: 'dirt' },
  lane: { id: 3, cost: 12, grade: 0.15, smooth: 22, soft: 5, order: 2, surface: 'dirt' },
};
export const ROAD_KERB = 1, ROAD_RAILS = 2, ROAD_LINES = 4;
export const PAVEMENT = 2.5;
const byId: (RoadKind | undefined)[] = [];
for (const k of Object.keys(ROADS) as RoadKind[]) byId[ROADS[k].id] = k;
export const roadKind = (cls: number): RoadKind | undefined => byId[cls >> 4];

export interface Road {
  kind: RoadKind;
  width: number;
  pts: Pt[];
  sink?: (f: number) => number;
  over?: Span[];
  ford?: number;
  kerb?: boolean;
  rails?: boolean;
  lines?: boolean;
}
export interface Span {
  x: number; z: number; yaw: number; length: number; width: number;
  deckY: number;
  kind?: PropKind;
  variant?: number;
  thick?: number;
  pillars?: number;
  under?: boolean;
  piece?: number;
  crushT?: number;
  hp?: number;
}
export interface Bore {
  x: number; z: number; yaw: number; length: number;
  half: number;
  y: number; high: number;
}
export interface Runway { x: number; z: number; yaw: number; length: number; width: number; y: number; apron?: number; }
export type Zone = BattleMap['zones'][number];
export type Spawns = BattleMap['spawns'];

export const planRng = (seed: number): Rng => new Rng(seed * 7919 + 13);

export class Plan {
  readonly seed: number;
  readonly size: MapSize;
  readonly rng: Rng;
  readonly roads: Road[] = [];
  readonly spans: Span[] = [];
  readonly bores: Bore[] = [];
  ice: IceSpec | null = null;
  readonly zones: Zone[] = [];
  readonly runways: Runway[] = [];
  spawns!: Spawns;
  readonly clearings: { x: number; z: number; r: number }[] = [];
  fieldAngle = 0;
  constructor(seed: number, size: MapSize) {
    this.seed = seed;
    this.size = size;
    this.rng = planRng(seed);
  }
  road(kind: RoadKind, width: number, pts: Pt[], extra: Omit<Partial<Road>, 'kind' | 'width' | 'pts'> & { straight?: boolean } = {}): Road {
    const { straight, ...rest } = extra, r: Road = { kind, width, pts: straight ? straighten(pts) : spline(pts, 4), ...rest };
    this.roads.push(r);
    return r;
  }
  span(s: Span) {
    this.spans.push(s);
    return s;
  }
  clearance(x: number, z: number) {
    let m = 9;
    for (const c of this.clearings) {
      const dx = x - c.x, dz = z - c.z, r = m * c.r;
      if (dx < r && dx > -r && dz < r && dz > -r) m = Math.min(m, len(dx, dz) / c.r);
    }
    return m;
  }
}
const straighten = (pts: Pt[]): Pt[] => {
  const out: Pt[] = [{ ...pts[0] }];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(len(b.x - a.x, b.z - a.z) / 4));
    for (let k = 1; k <= n; k++) out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n });
  }
  return out;
};
