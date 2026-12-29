import * as THREE from 'three';
import type { MapId } from '../../../core/types/ids.ts';
import { toLocal, toWorld } from '../../../world/structures/place.ts';
import type { Building, Wall, WallId } from '../../../world/structures/types.ts';
import type { AssetPack } from '../../gpu/assets.ts';

/** Order of the tiles in `posters.webp`; keep `ORDER` in tools/walls.py the same. */
export const POSTERS = ['bakery', 'cider', 'cinema', 'desert_tea_house', 'garage', 'mine_workers_dance', 'port_company', 'radio', 'railway', 'ski_wax', 'soap', 'tyres'] as const;
export type PosterId = (typeof POSTERS)[number];
const COLS = 4, ROWS = 3, INSET = 0.004;

const TOWN: Record<MapId, readonly PosterId[]> = {
  valley: ['cider', 'bakery', 'railway', 'soap', 'garage', 'tyres', 'cider'],
  city: ['cinema', 'bakery', 'soap', 'radio', 'railway', 'garage', 'tyres', 'cider', 'cinema'],
  desert: ['desert_tea_house', 'radio', 'desert_tea_house', 'tyres', 'garage'],
  coast: ['port_company', 'cinema', 'soap', 'radio', 'bakery', 'port_company'],
  snow: ['ski_wax', 'mine_workers_dance', 'railway', 'radio', 'mine_workers_dance'],
};
const SHARE: Record<MapId, number> = { valley: 0.3, city: 0.7, desert: 0.24, coast: 0.26, snow: 0.3 };
const PROUD: Partial<Record<WallId, number>> = { plaster: 0.014, plaster_worn: 0.014, plaster_moss: 0.014, stucco: 0.014, limewash: 0.014, mud: 0.014, mud_worn: 0.014, stone: 0.02, ashlar: 0.014, fieldstone: 0.02, brick: 0.014, brick_dark: 0.014, adobe: 0.016, concrete: 0.014, tiles: 0.014, planks: 0.034, log: 0.08 };

type P2 = readonly [s: number, y: number];
interface Rect { s: number; y: number; w: number; }
export interface Piece { house: number; cell: number; poster: number; ring: { at: [number, number, number]; uv: P2 }[]; n: [number, number, number]; }

const dice = (seed: number) => { let a = (seed * 2654435761) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function cut(ring: readonly P2[], axis: 0 | 1, limit: number, sign: 1 | -1): P2[] {
  const out: P2[] = [];
  ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], da = (a[axis] - limit) * sign, db = (b[axis] - limit) * sign;
    if (da >= 0) out.push(a);
    if (da >= 0 !== db >= 0) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
const clip = (ring: readonly P2[], r: Rect): P2[] => cut(cut(cut(cut(ring, 0, r.s, 1), 0, r.s + r.w, -1), 1, r.y, 1), 1, r.y + r.w, -1);
const area = (ring: readonly P2[]) => Math.abs(ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

export function hang(id: MapId, buildings: readonly Building[], height: (x: number, z: number) => number): Piece[] {
  const out: Piece[] = [], near = (b: Building, x: number, z: number) => buildings.some((o) => {
    if (Math.hypot(o.x - x, o.z - z) > Math.hypot(o.shape.half[0], o.shape.half[2]) + 1) return false;
    const [lx, lz] = toLocal(o, x, z);
    return o.shape.grounds.some((g) => Math.abs(lx - g.x) < g.w / 2 + 0.1 && Math.abs(lz - g.z) < g.d / 2 + 0.1) || (o === b && o.shape.cells.some((c) => c.form.t === 'block' && Math.hypot(lx - c.c[0], lz - c.c[2]) < Math.max(c.h[0], c.h[2]) + 1));
  });
  let turn = 0;
  for (const b of buildings) {
    const rnd = dice(b.index + 101 + Math.round(b.x * 7) + Math.round(b.z * 13)), { shape } = b, st = shape.style;
    if (shape.kind === 'church' || rnd() > SHARE[id]) continue;
    const panels = new Map<number, { cell: number; ring: P2[] }[]>();
    shape.cells.forEach(({ form: f }, cell) => {
      if (f.t !== 'panel' || !f.outer) return;
      const q = f.quad, list = panels.get(f.wall) ?? [];
      list.push({ cell, ring: [[q[0], q[1]], [q[2], q[3]], [q[4], q[5]], [q[6], q[7]]] });
      panels.set(f.wall, list);
    });
    const fits = (w: Wall, wi: number, r: Rect) => {
      const line = w.levels[1], eave = w.levels[w.levels.length - 1], top = r.y + r.w;
      if (r.y < st.plinth + 0.1 || (st.cornice && (top > eave - 0.35 || (w.levels.length > 2 && r.y < line + 0.2 && top > line - 0.06)))) return false;
      if (w.look !== w.upper && r.y < line && top > line) return false;
      if (w.openings.some((o) => { const side = o.shutters ? 0.95 : 0.3; return r.s < o.s1 + side && r.s + r.w > o.s0 - side && r.y < o.y1 + 0.4 && top > o.y0 - 0.25; })) return false;
      return (panels.get(wi) ?? []).reduce((a, p) => a + area(clip(p.ring, r)), 0) > r.w * r.w * 0.995;
    };
    const open = (w: Wall, r: Rect) => [[0.1, 1.3], [0.5, 1.3], [0.9, 1.3], [0.5, 3], [0.5, 2 + r.w * 1.6]].every(([t, d], i) => {
      const s = r.s + r.w * t, [x, z] = toWorld(b, w.o[0] + w.u[0] * s + w.n[0] * d, w.o[1] + w.u[1] * s + w.n[1] * d);
      return (i > 2 || height(x, z) < b.y + r.y - 0.35) && !near(b, x, z);
    });
    const walls = shape.walls.map((w, wi) => ({ w, wi, k: rnd() })).filter(({ w }) => !w.inner && !w.bend && Math.abs(w.lean) < 1e-4 && w.levels[0]! < 0.1 && PROUD[w.look] !== undefined).sort((p, q) => p.k - q.k);
    const seek = (sizes: readonly number[], from: number, to: number): { w: Wall; wi: number; r: Rect } | null => {
      for (const size of sizes) for (const { w, wi } of walls) {
        const end = st.quoins ? 0.7 : 0.45, free = w.length - 2 * end - size;
        if (free < 0) continue;
        const n = Math.max(1, Math.ceil(free / 0.45)), first = Math.floor(rnd() * n);
        for (let y = from; y + size <= Math.min(to, w.levels[w.levels.length - 1] + 3); y += 0.4) for (let i = 0; i < n; i++) {
          const r = { s: end + (free * ((first + i) % n)) / n, y, w: size };
          if (fits(w, wi, r) && open(w, r)) return { w, wi, r };
        }
      }
      return null;
    };
    const big = rnd() < 0.45 ? seek([5.4, 4.4, 3.4], 2.4, 14) : null, spot = big ?? seek([1.9 + rnd() * 0.3, 1.5, 1.2], 0.95, 3.4);
    if (!spot) continue;
    const { w, wi, r } = spot, poster = POSTERS.indexOf(TOWN[id][turn++ % TOWN[id].length]!), u0 = poster % COLS, v0 = ROWS - 1 - Math.floor(poster / COLS), d = PROUD[r.y > w.levels[1]! - 0.1 ? w.upper : w.look] ?? 0.034, n: Piece['n'] = [w.n[0] * b.c + w.n[1] * b.s, 0, -w.n[0] * b.s + w.n[1] * b.c];
    for (const { cell, ring } of panels.get(wi)!) {
      const c = clip(ring, r);
      if (c.length < 3 || area(c) < 1e-4) continue;
      out.push({ house: b.index, cell, poster, n, ring: c.map(([s, y]) => {
        const [x, z] = toWorld(b, w.o[0] + w.u[0] * s + w.n[0] * d, w.o[1] + w.u[1] * s + w.n[1] * d), u = INSET + (1 - 2 * INSET) * ((s - r.s) / r.w), v = INSET + (1 - 2 * INSET) * ((y - r.y) / r.w);
        return { at: [x, b.y + y, z], uv: [(u0 + u) / COLS, (v0 + v) / ROWS] };
      }) });
    }
  }
  return out;
}

export const posterMaterial = (map: THREE.Texture): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ map, roughness: 0.92, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });

export class Posters {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly runs = new Map<number, [start: number, count: number][]>();
  private readonly index: THREE.BufferAttribute;
  constructor(id: MapId, buildings: readonly Building[], height: (x: number, z: number) => number, pack: AssetPack) {
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
    for (const p of hang(id, buildings, height)) {
      const base = pos.length / 3, start = idx.length, key = p.house * 4096 + p.cell;
      for (const { at, uv: t } of p.ring) { pos.push(...at); nor.push(...p.n); uv.push(...t); }
      for (let i = 2; i < p.ring.length; i++) idx.push(base, base + i - 1, base + i);
      this.runs.set(key, [...(this.runs.get(key) ?? []), [start, idx.length - start]]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex((this.index = new THREE.BufferAttribute(new Uint32Array(idx), 1)));
    const blank = new THREE.DataTexture(new Uint8Array([200, 190, 170, 0]), 1, 1);
    blank.colorSpace = THREE.SRGBColorSpace;
    blank.needsUpdate = true;
    const m = posterMaterial(blank);
    this.mesh = Object.assign(new THREE.Mesh(g, m), { receiveShadow: true, visible: idx.length > 0, renderOrder: -10 });
    if (idx.length) void pack.texture('houses/posters.webp', { srgb: true }).then((t) => { m.map = t; blank.dispose(); }, () => {});
  }
  drop(house: number, cell: number) {
    for (const [start, count] of this.runs.get(house * 4096 + cell) ?? []) { (this.index.array as Uint32Array).fill(0, start, start + count); this.index.addUpdateRange(start, count); this.index.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
