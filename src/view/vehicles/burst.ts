import * as THREE from 'three';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { V3 } from '../../core/types/ids.ts';
import { type Burst, GROUND_TRAITS } from '../../content/traits.ts';
import { grainMap } from '../gpu/grain.ts';
import type { PartGeo, VehicleModel } from './kit.ts';

export function axesOf(def: GroundDef, i: number): [x: number, y: number][] {
  const m = def.modules[i], seen = new Map<string, [number, number]>();
  for (const [x, y] of def.weapons[0].muzzles) if (Math.abs(x - m.center[0]) <= m.size[0] / 2 + 0.02) seen.set(`${x}|${y}`, [x, y]);
  return [...seen.values()];
}
const lean = (b: Burst, k: number): [droop: number, side: number] => [b.droop * (1 - 0.45 * (k % 2)) * (k % 4 === 2 ? -0.4 : 1), b.side * (k % 2 ? -1 : 1)];
export function tornEnd(def: GroundDef, x: number, y: number, k = 0): V3 {
  const b = GROUND_TRAITS[def.id].burst, [d, s] = lean(b, k);
  return [x + s * b.from / 2, y - d * b.from / 2, b.cut + b.len * 0.3];
}

const PAINT = 0, DARK = 2, STEEL = 3;
interface Vert { p: THREE.Vector3; n: THREE.Vector3; edge: number; surf: number; }
class Mesh {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly edge: number[] = [];
  readonly surf: number[] = [];
  put(v: Vert) { this.pos.push(v.p.x, v.p.y, v.p.z); this.nor.push(v.n.x, v.n.y, v.n.z); this.edge.push(v.edge); this.surf.push(v.surf); }
  quad(a: Vert, b: Vert, c: Vert, d: Vert) { this.tri(a, b, c); this.tri(a, c, d); }
  private tri(a: Vert, b: Vert, c: Vert) {
    const n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)), off = n.dot(a.n) + n.dot(b.n) + n.dot(c.n) < n.length() * 0.6;
    if (off) n.normalize();
    for (const v of [a, b, c]) this.put(off ? { ...v, n } : v);
  }
  sheet(rows: Vert[][], flip: boolean) {
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) {
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];
      if (flip) this.quad(a, b, c, d); else this.quad(a, d, c, b);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('edge', new THREE.Float32BufferAttribute(this.edge, 1));
    g.setAttribute('surf', new THREE.Float32BufferAttribute(this.surf, 1));
    g.computeBoundingSphere();
    return g;
  }
}
const dice = (seed: number) => { let k = 0; const d = grainMap.value.image.data as Uint8Array; return () => d[(seed * 977 + k++ * 61) % d.length] / 255; };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

function strips(out: Mesh, at: (r: number, a: number, z: number) => THREE.Vector3, o: { n: number; z0: number; len: number; curl: number; inner: number; outer: number; skin: number; roll: () => number; plain: number }) {
  const turn = o.roll() * 6.28, cuts = Array.from({ length: o.n }, (_, i) => (i + (o.roll() - 0.5) * 0.7) / o.n), ALONG = 9, ACROSS = 11, mid = (o.inner + o.outer) / 2, wall = o.outer - o.inner;
  for (let i = 0; i < o.n; i++) {
    const a0 = cuts[i] * 6.2832 + turn, a1 = (cuts[(i + 1) % o.n] + (i === o.n - 1 ? 1 : 0)) * 6.2832 + turn, am = (a0 + a1) / 2, half = (a1 - a0) / 2;
    const grip = o.roll(), len = o.len * (0.35 + 0.65 * grip), curl = o.curl * (0.15 + 0.85 * o.roll() ** 1.4), bow = 1.1 + 1.5 * o.roll(), twist = (o.roll() - 0.5) * 0.7, slant = (o.roll() - 0.5) * 0.7, teeth = Array.from({ length: ACROSS + 1 }, () => o.roll());
    const ragged = teeth.map((q, j) => Math.max(0.3, 0.82 + slant * (j / ACROSS - 0.5) + 0.42 * ((teeth[Math.max(0, j - 1)] + 2 * q + teeth[Math.min(ACROSS, j + 1)]) / 4 - 0.5) + 0.07 * (q - 0.5))), notch = Array.from({ length: ALONG + 1 }, () => [o.roll() * 0.13, o.roll() * 0.13]);
    const out1: Vert[][] = [], in1: Vert[][] = [];
    for (let k = 0; k <= ALONG; k++) {
      const top: Vert[] = [], low: Vert[] = [];
      for (let j = 0; j <= ACROSS; j++) {
        const s = (k / ALONG) * ragged[j], u = (j / ACROSS) * 2 - 1, STEPS = 10;
        let r = mid, z = o.z0;
        for (let q = 0; q < STEPS; q++) { const f = curl * ((s * (q + 0.5)) / STEPS) ** bow; r += Math.sin(f) * (len * s) / STEPS; z += Math.cos(f) * (len * s) / STEPS; }
        const f = curl * s ** bow + twist * u * s, w = half * (mid / r) * (1 - 0.1 * s - 0.05 * smooth(s * 6) - notch[k][u < 0 ? 0 : 1] * smooth(s * 3)), a = am + u * w + twist * 0.25 * s;
        const t = wall * (1 - 0.45 * s) * (1 - 0.25 * (teeth[j] - 0.5) * s), nr = Math.cos(f), nz = -Math.sin(f), rim = Math.max(Math.abs(u) > 0.99 ? 1 : 0, k === ALONG ? 1 : 0) * smooth(s * 4);
        const axis = at(0, 0, z), nor = at(1, a, z).sub(axis).multiplyScalar(nr).add(at(0, 0, z + 1).sub(axis).multiplyScalar(nz)).normalize();
        top.push({ p: at(r + (nr * t) / 2, a, z + (nz * t) / 2), n: nor, edge: rim, surf: s > 0.72 && o.plain ? STEEL + 0.1 : o.skin });
        low.push({ p: at(r - (nr * t) / 2, a, z - (nz * t) / 2), n: nor.clone().negate(), edge: rim * 0.6, surf: STEEL + 0.2 });
      }
      out1.push(top);
      in1.push(low);
    }
    out.sheet(out1, true);
    out.sheet(in1, false);
    const face = (a: Vert[], b: Vert[], next: Vert[]) => {
      for (let k = 0; k < a.length - 1; k++) {
        const c = [a[k], a[k + 1], b[k + 1], b[k]].map((v) => v.p), n = c[2].clone().sub(c[0]).cross(c[3].clone().sub(c[1])).normalize(), out4 = n.dot(c[0].clone().sub(next[k].p)) < 0 ? [c[0], c[3], c[2], c[1]] : c;
        if (out4 !== c) n.negate();
        const [p, q, r, s] = out4.map((v): Vert => ({ p: v, n, edge: 1, surf: STEEL + 0.4 })) as [Vert, Vert, Vert, Vert];
        out.quad(p, q, r, s);
      }
    };
    face(out1.map((r) => r[0]), in1.map((r) => r[0]), out1.map((r) => r[1]));
    face(out1.map((r) => r[ACROSS]), in1.map((r) => r[ACROSS]), out1.map((r) => r[ACROSS - 1]));
    face(out1[ALONG], in1[ALONG], out1[ALONG - 1]);
  }
}

function tear(def: GroundDef, whole: THREE.BufferGeometry, axes: readonly { x: number; y: number; k: number }[]) {
  const b = GROUND_TRAITS[def.id].burst, all = [...new Map(def.weapons[0].muzzles.map(([x, y]) => [`${x}|${y}`, { x, y }])).values()], out = new Mesh(), bore = def.weapons[0].ammo[0].shell.caliberMm / 2000;
  const src = whole.index ? whole.toNonIndexed() : whole, P = src.getAttribute('position'), N = src.getAttribute('normal'), E = src.getAttribute('edge'), S = src.getAttribute('surf'), start = b.cut - b.from;
  const bends = axes.map((a) => { const [d, s] = lean(b, a.k); return { a, k: d / (2 * b.from), l: s / (2 * b.from), skin: 0 }; });
  const shift = (e: (typeof bends)[number], v: Vert) => {
    const dz = Math.max(0, v.p.z - start), wide = 1 + b.swell * smooth((v.p.z - b.cut + b.from * 0.3) / (b.from * 0.3)) ** 2;
    if (dz === 0) return v;
    v.p.set(e.a.x + (v.p.x - e.a.x) * wide + e.l * dz * dz, e.a.y + (v.p.y - e.a.y) * wide - e.k * dz * dz, v.p.z);
    const sy = -2 * e.k * dz, sx = 2 * e.l * dz, { x, y, z } = v.n;
    v.p.z -= (v.p.y - (e.a.y - e.k * dz * dz)) * sy + (v.p.x - (e.a.x + e.l * dz * dz)) * sx;
    v.n.set(x + z * sx, y + z * sy, z - x * sx - y * sy).normalize();
    return v;
  };
  for (let i = 0; i < P.count; i += 3) {
    const tri: Vert[] = [0, 1, 2].map((k) => ({ p: new THREE.Vector3().fromBufferAttribute(P, i + k), n: new THREE.Vector3().fromBufferAttribute(N, i + k), edge: E.getX(i + k), surf: S.getX(i + k) }));
    const cx = (tri[0].p.x + tri[1].p.x + tri[2].p.x) / 3, cy = (tri[0].p.y + tri[1].p.y + tri[2].p.y) / 3, near = all.reduce((m, a) => (Math.hypot(a.x - cx, a.y - cy) < Math.hypot(m.x - cx, m.y - cy) ? a : m));
    const e = bends.find((q) => q.a.x === near.x && q.a.y === near.y);
    if (!e) { tri.forEach((v) => { out.put(v); }); continue; }
    const kept: Vert[] = [];
    tri.forEach((v, k) => {
      const w = tri[(k + 1) % 3], a = b.cut - v.p.z, c = b.cut - w.p.z;
      if (a >= 0) kept.push({ p: v.p.clone(), n: v.n.clone(), edge: v.edge, surf: v.surf });
      if (a >= 0 === c >= 0) return;
      const t = a / (a - c), p = v.p.clone().lerp(w.p, t);
      e.skin = Math.max(e.skin, Math.hypot(p.x - near.x, p.y - near.y));
      kept.push({ p, n: v.n.clone().lerp(w.n, t).normalize(), edge: v.edge + (w.edge - v.edge) * t, surf: v.surf });
    });
    for (let k = 1; k < kept.length - 1; k++) for (const v of [kept[0]!, kept[k]!, kept[k + 1]!]) out.put(shift(e, { ...v, p: v.p.clone(), n: v.n.clone() }));
  }
  for (const e of bends) {
    const end = b.cut - start, cy = e.a.y - e.k * end * end, cx = e.a.x + e.l * end * end, sy = -2 * e.k * end, sx = 2 * e.l * end;
    const at = (r: number, a: number, z: number) => {
      const f = z - b.cut, x = Math.cos(a) * r, y = Math.sin(a) * r, back = Math.min(0, f), dz = Math.max(0, z - start);
      return back < 0 ? new THREE.Vector3(e.a.x + x + e.l * dz * dz, e.a.y + y - e.k * dz * dz, z) : new THREE.Vector3(cx + x + sx * f, cy + y + sy * f, z - x * sx - y * sy);
    };
    const wide = 1 + b.swell, skin = Math.max(e.skin, bore * 1.5) * wide, tube = Math.min(skin, Math.max(def.gun.barrelRadius, bore * 1.35) * wide), sleeved = skin > tube * 1.22, roll = dice(e.a.k * 7 + Math.round(b.cut * 100));
    const ring = (r0: number, z0: number, r1: number, z1: number, surf: number, inward: boolean) => {
      const rows = [[r0, z0], [r1, z1]].map(([r, z]) => Array.from({ length: 21 }, (_, i) => { const a = (i / 20) * 6.2832, c = at(0, 0, z), n = at(1, a, z).sub(c).multiplyScalar(z0 === z1 ? 0 : inward ? -1 : 1); if (z0 === z1) n.set(0, 0, 1); return { p: at(r, a, z), n: n.normalize(), edge: 0, surf }; }));
      out.sheet(rows, z0 === z1 || !inward);
    };
    const mouth = sleeved ? b.cut + b.len * 0.3 : b.cut;
    if (sleeved) {
      strips(out, at, { n: 5, z0: b.cut, len: b.len * 0.42, curl: b.curl * 0.9, inner: skin - 0.012, outer: skin, skin: PAINT + 0.1, roll, plain: 0 });
      ring(tube * 0.98, b.cut - 0.1, tube * 0.98, mouth, STEEL + 0.1, false);
      ring(skin * 0.99, b.cut - 0.1, tube * 0.9, b.cut - 0.1, DARK, true);
    }
    strips(out, at, { n: b.strips, z0: mouth, len: b.len, curl: b.curl, inner: bore, outer: tube, skin: sleeved ? STEEL + 0.1 : PAINT, roll, plain: 1 });
    ring(bore, b.cut - 0.5, bore, mouth + 0.002, DARK, true);
    ring(bore, b.cut - 0.5, 0, b.cut - 0.5, DARK, true);
  }
  return out.geometry();
}

const made = new WeakMap<VehicleModel, Map<string, PartGeo>>();
export function keepTorn(model: VehicleModel, broken: readonly number[], barrel: PartGeo): void { made.set(model, new Map([[broken.join(), barrel]])); }
export function tornBarrels(def: GroundDef, model: VehicleModel, broken: readonly number[]): PartGeo | null {
  const parts = model.groups.get('barrel');
  if (!parts || !broken.length) return null;
  let sets = made.get(model);
  if (!sets) made.set(model, sets = new Map());
  const key = broken.join();
  let g = sets.get(key);
  if (!g) {
    let k = 0;
    const axes = def.modules.flatMap((m, i) => (m.type === 'barrel' ? axesOf(def, i).map(([x, y]) => ({ x, y, k: k++, i })) : [])).filter((a) => broken.includes(a.i));
    sets.set(key, g = new Map([...parts].map(([mat, geo]) => [mat, geo.getAttribute('surf') ? tear(def, geo, axes) : geo])));
  }
  return g;
}
export const barrelModules = (def: GroundDef): number[] => def.modules.flatMap((m, i) => (m.type === 'barrel' ? [i] : []));
