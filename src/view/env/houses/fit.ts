import type { V3 } from '../../../core/types/ids.ts';
import type { BuildingShape, Cell } from '../../../world/structures/types.ts';
import type { Detail } from './draw.ts';
import { NONE, type Shell } from './shell.ts';
import type { Surf } from './surfaces.ts';

export interface Skin { surf: Surf; pos: Float32Array; nrm: Float32Array; uv: Float32Array; ao: Float32Array; index: Uint32Array; }
export interface Fitting { on: V3; steps: Skin[][]; }

const STEP: Record<Detail, number> = { broken: 0, whole: 0, far: 1 };
const ready = new Map<string, readonly Fitting[]>();
export const hung = (name: string): boolean => ready.has(name);
export const fittingsOf = (shape: BuildingShape): readonly Fitting[] => ready.get(shape.name) ?? [];
export const hang = (name: string, fittings: readonly Fitting[]): void => { ready.set(name, fittings); };

const CARRIES = new Set<Cell['part']>(['wall', 'gable', 'roof', 'frame', 'pier', 'deck', 'floor', 'chimney', 'dressing', 'window', 'door']);
const reach = (q: Cell, [x, y, z]: V3) => {
  const c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = x - q.c[0], dz = z - q.c[2], a = Math.abs(dx * c - dz * s) - q.h[0], b = Math.abs(y - q.c[1]) - q.h[1], d = Math.abs(dx * s + dz * c) - q.h[2];
  return Math.hypot(Math.max(0, a), Math.max(0, b), Math.max(0, d)) + Math.max(a, b, d) * 0.001;
};
export function carrier(shape: BuildingShape, on: V3): number {
  let best = NONE, least = 1.5;
  shape.cells.forEach((q, i) => { const off = CARRIES.has(q.part) ? reach(q, on) : least; if (off < least) { least = off; best = i; } });
  return shape.lost.some((q) => CARRIES.has(q.part) && reach(q, on) < least) ? NONE : best;
}
export function fit(k: Shell, shape: BuildingShape, detail: Detail): void {
  for (const f of fittingsOf(shape)) {
    const cell = carrier(shape, f.on);
    if (cell === NONE) continue;
    k.pen(cell);
    for (const s of f.steps[STEP[detail]]) {
      const first = k.verts;
      for (let i = 0; i < s.uv.length / 2; i++) k.vert([s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]], [s.nrm[i * 3], s.nrm[i * 3 + 1], s.nrm[i * 3 + 2]], s.uv[i * 2], s.uv[i * 2 + 1], s.surf, s.ao[i * 3], 0, [s.ao[i * 3 + 1], s.ao[i * 3 + 2]]);
      for (let i = 0; i < s.index.length; i += 3) k.tri(first + s.index[i], first + s.index[i + 1], first + s.index[i + 2]);
    }
  }
}
