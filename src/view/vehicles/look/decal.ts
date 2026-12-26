import * as THREE from 'three';
import { lend } from '../../gpu/lent.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { VehicleDef } from '../../../core/types/vehicles.ts';
import { airMaterials } from '../air/materials.ts';
import { PAINTED, paintMaterial } from '../kit.ts';
import { type DecalInfo, decalUrl } from '../../../content/looks.ts';
import { AIR_TRAITS, type DecalGroup, GROUND_TRAITS, type Spot } from '../../../content/traits.ts';

type Group = DecalGroup;
const STENCIL = new Set([9, 10, 11]);
export interface Patch { group: Group; geo: THREE.BufferGeometry; }
const cache = new WeakMap<THREE.BufferGeometry, Map<number, Patch | null>>();

function project(src: THREE.BufferGeometry, spot: Spot, origin: V3, side: 1 | -1, air: boolean) {
  const pos = src.getAttribute('position').array, surf = src.getAttribute('surf')?.array, ix = src.index?.array, count = (ix ? ix.length : pos.length / 3) / 3, half = spot.s / 2;
  const aim = new THREE.Vector3(...(spot.n ?? [1, 0, 0])).normalize(), up0 = new THREE.Vector3(...(spot.up ?? [0, 1, 0])), P = new THREE.Vector3(side * (spot.x ?? 0), spot.y, spot.z).sub(_v.set(...origin));
  aim.x *= side;
  const frame = (n: THREE.Vector3) => { const u = up0.clone().cross(n).normalize(); return { u, v: n.clone().cross(u), n }; };
  const near = (f: ReturnType<typeof frame>, min: number, half: number, on: ReadonlySet<number> | null) => {
    const out: number[] = [];
    for (let t = 0; t < count; t++) {
      const [a, b, c] = [0, 1, 2].map((k) => (ix ? ix[t * 3 + k] : t * 3 + k) * 3) as [number, number, number];
      if (on && surf && !on.has(Math.round(surf[a / 3]) & 31)) continue;
      _a.fromArray(pos, a).sub(P); _b.fromArray(pos, b).sub(P); _c.fromArray(pos, c).sub(P);
      let hit = true;
      for (const ax of [f.u, f.v]) { const p = _a.dot(ax), q = _b.dot(ax), r = _c.dot(ax); if (Math.min(p, q, r) > half || Math.max(p, q, r) < -half) hit = false; }
      if (hit && _n.copy(_b).sub(_a).cross(_e.copy(_c).sub(_a)).normalize().dot(f.n) > min) out.push(t);
    }
    return out;
  };
  let f = frame(aim);
  const N = new THREE.Vector3(), M = new THREE.Vector3();
  let hits = 0;
  const paint = air ? null : PAINTED, list = near(f, 0.3, half, paint), G = 13;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
    const U = ((i + 0.5) / G - 0.5) * spot.s, V = ((j + 0.5) / G - 0.5) * spot.s;
    let best = -Infinity;
    for (const t of list) {
      const [a, b, c] = [0, 1, 2].map((k) => (ix ? ix[t * 3 + k] : t * 3 + k) * 3) as [number, number, number];
      _a.fromArray(pos, a).sub(P); _b.fromArray(pos, b).sub(P); _c.fromArray(pos, c).sub(P);
      const ax = _a.dot(f.u) - U, ay = _a.dot(f.v) - V, bx = _b.dot(f.u) - U, by = _b.dot(f.v) - V, cx = _c.dot(f.u) - U, cy = _c.dot(f.v) - V, w0 = bx * cy - by * cx, w1 = cx * ay - cy * ax, w2 = ax * by - ay * bx;
      if (!((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0))) continue;
      const s = w0 + w1 + w2;
      if (!s) continue;
      const d = (w0 * _a.dot(f.n) + w1 * _b.dot(f.n) + w2 * _c.dot(f.n)) / s;
      if (d > best && d < (spot.reach ?? Infinity)) { best = d; _n.copy(_b).sub(_a).cross(_e.copy(_c).sub(_a)).normalize(); }
    }
    if (best > -Infinity) { hits++; N.add(_n); M.addScaledVector(f.u, U).addScaledVector(f.v, V).addScaledVector(f.n, best); }
  }
  if (hits < G) return null;
  P.addScaledVector(f.n, M.divideScalar(hits).dot(f.n));
  f = frame(N.normalize());
  const names = Object.keys(src.attributes), out = new Map(names.map((k) => [k, [] as number[]])), art: number[] = [], depth = Math.max(0.16, spot.s * 0.24);
  type Vert = { p: [number, number, number]; v: Record<string, number[]> };
  const cut = (t: number, half: number, over: number): void => {
    let poly: Vert[] = [0, 1, 2].map((k) => {
      const i = ix ? ix[t * 3 + k] : t * 3 + k, v: Record<string, number[]> = {};
      for (const name of names) { const q = src.getAttribute(name) as THREE.BufferAttribute; v[name] = Array.from({ length: q.itemSize }, (_, c) => q.getComponent(i, c)); }
      _a.fromArray(pos, i * 3).sub(P);
      return { p: [_a.dot(f.u), _a.dot(f.v), _a.dot(f.n)], v };
    });
    for (const [axis, sign, lim] of [[0, 1, half], [0, -1, half], [1, 1, half], [1, -1, half], [2, 1, depth], [2, -1, depth]] as const) {
      const next: Vert[] = [];
      poly.forEach((a, i) => {
        const b = poly[(i + 1) % poly.length], da = lim - sign * a.p[axis], db = lim - sign * b.p[axis];
        if (da >= 0) next.push(a);
        if (da >= 0 === db >= 0) return;
        const k = da / (da - db), mix = (x: number[], y: number[]): number[] => x.map((q, c) => q + (y[c]! - q) * k), v: Record<string, number[]> = {};
        for (const name of names) v[name] = mix(a.v[name]!, b.v[name]!);
        next.push({ p: mix(a.p, b.p) as [number, number, number], v });
      });
      poly = next;
    }
    for (let i = 1; i < poly.length - 1; i++) for (const q of [poly[0]!, poly[i]!, poly[i + 1]!]) {
      for (const name of names) out.get(name)!.push(...(name === 'position' ? q.v.position!.map((x, c) => x + q.v.normal![c]! * 0.0025) : name === 'surf' && over ? [0] : q.v[name]!));
      art.push(q.p[0] / spot.s + 0.5, q.p[1] / spot.s + 0.5, over);
    }
  };
  for (const t of near(f, 0.34, half, paint)) cut(t, half, 0);
  if (surf && !air && near(f, 0.9, half * 0.96, STENCIL).length) for (const t of near(f, 0.9, half + 0.85, STENCIL)) cut(t, half + 0.85, 1);
  if (!art.length) return null;
  const g = new THREE.BufferGeometry();
  for (const name of names) g.setAttribute(name, new THREE.Float32BufferAttribute(out.get(name)!, src.getAttribute(name).itemSize));
  g.setAttribute('art', new THREE.Float32BufferAttribute(art, 3));
  g.computeBoundingSphere();
  return g;
}
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _e = new THREE.Vector3(), _n = new THREE.Vector3();

function pivot(def: VehicleDef, g: Group): V3 {
  if (g === 'hull' || def.kind === 'air') return [0, 0, 0];
  const t = def.turret.pivot, q = def.gun.pivot;
  return g === 'turret' ? t : [t[0] + q[0], t[1] + q[1], t[2] + q[2]];
}
const mirrors = new WeakMap<Patch, Patch>();
function mirror(p: Patch) {
  let m = mirrors.get(p);
  if (!m) {
    const geo = new THREE.BufferGeometry(), art = p.geo.getAttribute('art').clone();
    for (const [name, a] of Object.entries(p.geo.attributes)) geo.setAttribute(name, a);
    for (let i = 0; i < art.count; i++) art.setX(i, 1 - art.getX(i));
    geo.setAttribute('art', art);
    geo.boundingSphere = p.geo.boundingSphere;
    mirrors.set(p, m = { group: p.group, geo });
  }
  return m;
}
export function patches(def: VehicleDef, painted: (g: Group) => THREE.BufferGeometry | undefined, faces?: DecalInfo['faces']): Patch[] {
  const [left, right = left] = (def.kind === 'air' ? AIR_TRAITS[def.id] : GROUND_TRAITS[def.id]).decal, out: Patch[] = [];
  for (const [side, spot] of [[1, left], [-1, right]] as const) {
    const src = painted(spot.on);
    if (!src) continue;
    const of = cache.get(src) ?? new Map<number, Patch | null>();
    cache.set(src, of);
    if (!of.has(side)) { const geo = project(src, spot, pivot(def, spot.on), side, def.kind === 'air'); of.set(side, geo && { group: spot.on, geo }); }
    const p = of.get(side);
    if (p) out.push(faces && !spot.up && (faces === 'right') === (side === 1) ? mirror(p) : p);
  }
  return out;
}

const sheets = new Map<string, THREE.Texture>();
/** Clear until the picture has arrived. Straight alpha: premultiplying would pull dark edges into the mipmaps. */
export function artTexture(id: string): THREE.Texture {
  let t = sheets.get(id);
  if (t) return t;
  const made = t = new THREE.Texture();
  Object.assign(t, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, flipY: false });
  sheets.set(id, t);
  const read = async () => { made.image = await createImageBitmap(await (await fetch(decalUrl(id))).blob(), { premultiplyAlpha: 'none', imageOrientation: 'flipY' }); };
  void read().then(() => { made.needsUpdate = true; lend(made, read); }, () => { sheets.delete(id); });
  return t;
}

export function decalMaterial(def: VehicleDef, under: THREE.Material, id: string): THREE.MeshStandardMaterial {
  const was = under as THREE.MeshStandardMaterial, air = def.kind === 'air';
  const m = air ? airMaterials(def, false).paint as THREE.MeshStandardMaterial : paintMaterial({ base: 0, camo: [0, 0], roughness: was.roughness, metal: was.metalness });
  const mine = m.userData.uniforms as Record<string, THREE.IUniform>, from = was.userData.uniforms as Record<string, THREE.IUniform> | undefined, artMap = { value: artTexture(id) };
  for (const [k, u] of Object.entries(from ?? {})) if (mine[k] && k !== 'thermal') mine[k].value = u.value;
  Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
  m.defines = { ...m.defines, INK: '' };
  mine.artMap = artMap;
  return m;
}
