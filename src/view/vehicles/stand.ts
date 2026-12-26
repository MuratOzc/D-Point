import * as THREE from 'three';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { V3 } from '../../core/types/ids.ts';
import { Assembler, blockGeo, xf, type PartGeo, type RigGroup, type RunningGear, type VehicleModel, type WheelSpot } from './kit.ts';
import { CELLS, fuse, lean, shape, type Piece } from './lod.ts';

const RUBBER = 4;
export function plainWheel(wheel: PartGeo, size?: number): PartGeo {
  const box = new THREE.Box3();
  let rubber = false, rim = 0;
  for (const g of wheel.values()) {
    g.computeBoundingBox(); box.union(g.boundingBox!);
    const surf = g.getAttribute('surf'), pos = g.getAttribute('position');
    if (surf) for (let i = 0; i < pos.count; i++) if (Math.round(surf.getX(i)) === RUBBER) rubber = true; else rim = Math.max(rim, pos.getY(i));
  }
  const [x0, x1] = [Math.max(box.min.x, -box.max.x), box.max.x - 0.04], r = size ?? box.max.y, ri = rubber ? Math.min(Math.max(rim, r * 0.4), r * 0.92) : r * 0.84, about: V3 = [0, Math.PI / 2, 0];
  return new Assembler().lathe('hull', rubber ? 'rubber' : 'steel', [[ri, x0], [r, x0], [r, x1], [ri, x1]], [0, 0, 0], about, 18)
    .lathe('hull', 'base', [[ri, x1 - 0.005], [r * 0.34, x1 - 0.05], [r * 0.3, x1 + 0.02], [0, x1 + 0.02]], [0, 0, 0], about, 14).lathe('hull', 'base', [[0, x0 + 0.01], [ri, x0 + 0.01]], [0, 0, 0], about, 12).build().get('hull')!;
}
const plainLinks = new WeakMap<PartGeo, PartGeo>();
export function plainLink(link: PartGeo): PartGeo {
  const had = plainLinks.get(link);
  if (had) return had;
  const box = new THREE.Box3();
  for (const g of link.values()) { g.computeBoundingBox(); box.union(g.boundingBox!); }
  const w = box.max.x - box.min.x, l = box.max.z - box.min.z;
  const horn = box.max.y > 0.05 ? box.max.y : 0, a = new Assembler();
  a.add('hull', 'track', blockGeo([w, 0.034, l * 0.86], 'XxYyZz', { Y: 0.4 })).add('hull', 'track', blockGeo([w * 0.96, 0.024, l * 0.2], 'yZz', { y: 0.9 }), xf([0, -0.028, 0]));
  if (horn) a.add('hull', 'track', blockGeo([Math.min(0.3, w * 0.4), horn, l * 0.3], 'XxYZz'), xf([0, horn / 2, 0]));
  const plain = a.build().get('hull')!;
  plainLinks.set(link, plain);
  return plain;
}

export function keepPlainLink(link: PartGeo, plain: PartGeo): void { plainLinks.set(link, plain); }

export interface PathPoint { y: number; z: number; }
export function trackLoop(run: RunningGear): { pts: PathPoint[]; length: number } {
  const cloud: PathPoint[] = [], off = run.linkOffset ?? 0.03;
  const circle = (w: WheelSpot | undefined) => {
    if (!w) return;
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      cloud.push({ y: w.y + Math.sin(a) * (w.r + off), z: w.z + Math.cos(a) * (w.r + off) });
    }
  };
  run.roadWheels.forEach(circle);
  circle(run.sprocket);
  circle(run.idler);
  run.rollers?.forEach(circle);
  cloud.sort((a, b) => a.z - b.z || a.y - b.y);
  const cr = (o: PathPoint, a: PathPoint, b: PathPoint): number => (a.z - o.z) * (b.y - o.y) - (a.y - o.y) * (b.z - o.z);
  const half = (list: PathPoint[]) => {
    const h: PathPoint[] = [];
    for (const p of list) {
      while (h.length > 1 && cr(h[h.length - 2]!, h[h.length - 1]!, p) <= 0) h.pop();
      h.push(p);
    }
    h.pop();
    return h;
  };
  const hull = [...half(cloud), ...half([...cloud].reverse())];
  const length = hull.reduce((s, p, i) => s + Math.hypot(hull[(i + 1) % hull.length]!.y - p.y, hull[(i + 1) % hull.length]!.z - p.z), 0);
  return { pts: hull, length };
}


const LENS = 12, WHITE = 9, TRACK = 7, FLIP = new THREE.Matrix4().makeRotationY(Math.PI);
function belt(run: RunningGear, x: number, half: number): THREE.BufferGeometry {
  const { pts } = trackLoop(run), cy = pts.reduce((s, p) => s + p.y, 0) / pts.length, cz = pts.reduce((s, p) => s + p.z, 0) / pts.length, pos: number[] = [], nor: number[] = [], idx: number[] = [];
  const quad = (v: number[][], n: number[]) => {
    const o = pos.length / 3, e = [0, 1, 2].map((k) => v[1][k] - v[0][k]), f = [0, 1, 2].map((k) => v[2][k] - v[0][k]);
    const turn = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2];
    for (const p of v) { pos.push(...p); nor.push(...n); }
    idx.push(...(turn > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map((k) => k + o));
  };
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length], l = Math.hypot(q.y - p.y, q.z - p.z);
    if (l < 1e-4) return;
    let [ny, nz] = [(q.z - p.z) / l, -(q.y - p.y) / l];
    if (ny * (p.y - cy) + nz * (p.z - cz) < 0) { ny = -ny; nz = -nz; }
    const at = (k: PathPoint, sx: number, d: number) => [x + sx * half, k.y + ny * d, k.z + nz * d];
    for (const [d, s] of [[0.02, 1], [-0.03, -1]] as const) quad([at(p, -1, d), at(p, 1, d), at(q, 1, d), at(q, -1, d)], [0, ny * s, nz * s]);
    for (const sx of [1, -1]) quad([at(p, sx, 0.02), at(p, sx, -0.03), at(q, sx, -0.03), at(q, sx, 0.02)], [sx, 0, 0]);
  });
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setIndex(idx);
}
function gear(run: RunningGear, def: GroundDef): Piece[] {
  const out: Piece[] = [], put = (spots: WheelSpot[] | undefined, geo: PartGeo | undefined): void => {
    if (!spots?.length || !geo) return;
    const plain = plainWheel(geo, run.linkGeo ? spots[0].r : undefined);
    for (const w of spots) for (const side of [1, -1]) {
      const at = new THREE.Matrix4().makeTranslation(side * (def.running.gauge / 2 + (w.dx ?? 0)), w.y, w.z);
      if (side < 0) at.multiply(FLIP);
      for (const g of plain.values()) out.push({ geo: g, at });
    }
  };
  put(run.roadWheels, run.wheelGeo);
  if (run.sprocket) put([run.sprocket], run.sprocketGeo ?? run.wheelGeo);
  if (run.idler) put([run.idler], run.idlerGeo ?? run.wheelGeo);
  put(run.rollers, run.rollerGeo ?? run.wheelGeo);
  for (const e of run.extra ?? []) put(e.spots, e.geo);
  if (run.linkGeo) for (const side of [1, -1]) out.push({ geo: belt(run, (side * def.running.gauge) / 2, def.running.trackWidth / 2), surf: TRACK });
  return out;
}

export type Body = 'hull' | 'turret' | 'gun';
export interface Stand { far: Map<Body, { mat: string; geo: [THREE.BufferGeometry, THREE.BufferGeometry] }[]>; shade: Map<Body, THREE.BufferGeometry>; }
export const LOOSE: ReadonlySet<string> = new Set(['gear', 'burner', 'propdisc', 'prop', 'own']);
const made = new WeakMap<VehicleModel, Stand>();
export function keepStand(model: VehicleModel, s: Stand): void { made.set(model, s); }

export function stand(def: VehicleDef, model: VehicleModel): Stand {
  let s = made.get(model);
  if (s) return s;
  made.set(model, s = { far: new Map(), shade: new Map() });
  const bodies = new Map<Body, Map<string, Piece[]>>();
  const put = (body: Body, mat: string, p: Piece) => {
    const b = bodies.get(body) ?? new Map<string, Piece[]>();
    bodies.set(body, b);
    b.set(mat, [...(b.get(mat) ?? []), p]);
  };
  const add = (g: RigGroup, parts: PartGeo | undefined, at?: THREE.Matrix4): void => parts?.forEach((geo, key) => {
    const body = g === 'barrel' ? 'gun' : g, src = shape(geo, 1), mat = key as string;
    if (mat === 'rim') return;
    if (def.kind === 'ground') put(body, 'paint', { geo: src, at, surf: mat === 'glass' ? LENS : mat === 'light' ? WHITE : undefined });
    else if (mat === 'clear') put(body, 'decal', { geo: src, at, color: [0.05, 0.07, 0.08, 0] });
    else if (mat === 'paint' || mat === 'decal' || mat === 'mark') put(body, mat, { geo: src, at });
  });
  for (const [g, parts] of model.groups) add(g, parts);
  for (const n of model.nodes ?? []) if (!LOOSE.has(n.name) && n.name !== 'crew') add(n.group, n.parts, new THREE.Matrix4().makeTranslation(...n.pivot));
  if (def.kind === 'ground' && model.running) for (const p of gear(model.running, def)) put('hull', 'paint', p);
  for (const [body, mats] of bodies) {
    const fit = body === 'gun' ? 0.45 : 1;
    s.far.set(body, [...mats].map(([mat, list]) => {
      const want: Record<string, number> = { position: 3, normal: 3, ...(def.kind === 'ground' ? { edge: 1, surf: 1 } : mat === 'paint' ? { surf: 1, tint: 4, hpos: 3 } : mat === 'mark' ? { muv: 2 } : { color: 4 }) };
      const near = lean(fuse(list, want), CELLS[1] * fit);
      return { mat, geo: [near, lean(near, CELLS[2] * fit)] };
    }));
    s.shade.set(body, lean(fuse([...mats].filter(([k]) => k !== 'mark').flatMap(([, l]) => l), { position: 3 }), 0.05 * fit));
  }
  return s;
}
