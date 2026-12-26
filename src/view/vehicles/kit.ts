import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { polyNormal } from '../../content/blueprint.ts';
import type { ArmorPlate } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { RigGroup } from './model.ts';
import { SURFACES, toneOf, type MatKey } from './surfaces.ts';

export type { AnimatedNode, Contact, ModelBuilder, MovingParts, PartGeo, RigGroup, RunningGear, VehicleModel, VehicleRig, WheelSpot } from './model.ts';
export { makeMaterials, paintMaterial, thermalUniform, type Life, type PaintOptions, type Stain } from './paint.ts';
export { bakeAO, type AOVolume } from './shadebake.ts';
export { PAINTED, RIM, rimOf, type MatKey } from './surfaces.ts';

export const ORIGIN: V3 = [0, 0, 0];
export const turnOr = <T extends number | (() => void)>(turn: V3 | T, next?: T): [V3, T] => (typeof turn === 'object' ? [turn, next!] : [ORIGIN, turn]);

export class Assembler {
  readonly reactive: string[] = [];
  private readonly bins = new Map<string, THREE.BufferGeometry[]>();
  private made = 0;
  private eraBit = 0;

  add(group: RigGroup, mat: MatKey, geo: THREE.BufferGeometry, m?: THREE.Matrix4): this {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g = g.clone().applyMatrix4(m);
    const count = g.getAttribute('position').count;
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('edge')) g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(count), 1));
    const surface = SURFACES[mat];
    if (!g.getAttribute('surf')) g.setAttribute('surf', new THREE.BufferAttribute(new Float32Array(count).fill((surface?.[0] ?? 0) + toneOf(++this.made)), 1));
    if (this.eraBit) { g = g.clone(); g.setAttribute('surf', new THREE.BufferAttribute(Float32Array.from(g.getAttribute('surf').array, (v) => v + 32 * this.eraBit), 1)); }
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'edge', 'surf'].includes(name)) g.deleteAttribute(name);
    const key = `${group}|${surface ? 'paint' : mat}`;
    const bin = this.bins.get(key);
    if (bin) bin.push(g); else this.bins.set(key, [g]);
    return this;
  }
  era(id: string, fn: () => void) {
    if (!this.reactive.includes(id)) this.reactive.push(id);
    if (this.reactive.length > 64) throw new Error('more than 64 reactive tiles');
    this.eraBit = this.reactive.indexOf(id) + 1;
    fn();
    this.eraBit = 0;
    return this;
  }
  box(group: RigGroup, mat: MatKey, c: V3, s: V3, rot: V3 | number = ORIGIN, bevel = 0.018) {
    const [turn, edge] = turnOr(rot, bevel);
    return this.add(group, mat, bevelBox(s[0], s[1], s[2], edge), xf(c, turn));
  }
  cyl(group: RigGroup, mat: MatKey, c: V3, r0: number, r1: number, len: number, rot: V3 = [0, 0, 0], seg = 20, open = false) {
    const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open).rotateX(Math.PI / 2);
    return this.add(group, mat, g, xf(c, rot));
  }
  lathe(group: RigGroup, mat: MatKey, pts: [number, number][], c: V3 | number = ORIGIN, rot: V3 | number = ORIGIN, seg = 24) {
    const [turn, n] = turnOr(rot, seg), [at, sides] = turnOr(c, n);
    const g = new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), sides).rotateX(Math.PI / 2);
    return this.add(group, mat, g, xf(at, turn));
  }
  extrude(group: RigGroup, mat: MatKey, pts: [number, number][], depth: number, c: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], bevel = 0.012) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1]))), {
      depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
    });
    return this.add(group, mat, g, xf(c, rot));
  }
  tube(group: RigGroup, mat: MatKey, pts: V3[], r: number, seg = 6) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.1);
    return this.add(group, mat, new THREE.TubeGeometry(curve, Math.max(2, pts.length * 4), r, seg, false));
  }
  plates(plates: readonly ArmorPlate[], coat?: (p: ArmorPlate) => MatKey | undefined): this {
    for (const g of ['hull', 'turret', 'gun'] as const) {
      const list = plates.filter((p) => p.group === g && !p.hidden && p.material !== 'track');
      if (list.length) this.add(g, 'paint', plateGeometry(list, 0.018, (i) => { const p = list[i]; return SURFACES[coat?.(p) ?? (p.material === 'cast' ? 'cast' : 'paint')]![0] + toneOf(i * 3); }));
    }
    return this;
  }
  build() {
    const out = new Map<RigGroup, Map<MatKey, THREE.BufferGeometry>>();
    for (const [key, list] of this.bins) {
      const [g, m] = key.split('|') as [RigGroup, MatKey];
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`merge failed for ${key}`);
      merged.computeBoundingSphere();
      if (!out.has(g)) out.set(g, new Map());
      out.get(g)!.set(m, merged);
    }
    return out;
  }
}

export function xf(c: V3, rot: V3 = [0, 0, 0], s = 1): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(...c),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    new THREE.Vector3(s, s, s),
  );
}

export function bevelBox(w: number, h: number, d: number, b: number): THREE.BufferGeometry {
  const [x, y, z] = [w / 2, h / 2, d / 2];
  const q = (vs: V3[]): ArmorPlate => ({ id: '', name: '', group: 'hull', material: 'rha', thicknessMm: 0, verts: vs });
  return plateGeometry([
    q([[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]]), q([[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]]),
    q([[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]]), q([[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]]),
    q([[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]]), q([[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]]),
  ], Math.min(b, w * 0.3, h * 0.3, d * 0.3));
}

export function blockGeo([w, h, d]: V3, faces = 'XxYyZz', shine: Partial<Record<string, number>> = {}): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], half = [w / 2, h / 2, d / 2];
  for (const f of faces) {
    const a = 'xyz'.indexOf(f.toLowerCase()), k = f === f.toLowerCase() ? -1 : 1, u = (a + 1) % 3, v = (a + 2) % 3;
    for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) {
      const at = [0, 0, 0], n = [0, 0, 0];
      at[a] = k * half[a]; at[u] = p * k * half[u]; at[v] = q * half[v]; n[a] = k;
      pos.push(...at); nor.push(...n); edge.push(shine[f] ?? 0);
    }
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)).setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
}

/** The `edge` attribute must stay 1 on real edges only: the paint shader chips and brightens there. */
export function plateGeometry(plates: readonly ArmorPlate[], bevel = 0.018, surfOf?: (plate: number) => number): THREE.BufferGeometry {
  const faces = plates.map((p) => {
    const n = new THREE.Vector3(...polyNormal(p.verts)), vs = p.verts.map((v) => new THREE.Vector3(...v));
    const c = vs.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(vs.length);
    return { n, vs, c, r: Math.max(...vs.map((v) => v.distanceTo(c))) };
  });
  const pos: number[] = [], nor: number[] = [], edge: number[] = [], surf: number[] = [];
  let id = 0;
  const push = (v: THREE.Vector3, n: THREE.Vector3, e: number) => {
    pos.push(v.x, v.y, v.z);
    nor.push(n.x, n.y, n.z);
    edge.push(e);
    surf.push(id);
  };
  const e1 = new THREE.Vector3(), d = new THREE.Vector3();
  const covers = (f: (typeof faces)[number], p: THREE.Vector3) => {
    if (d.copy(p).sub(f.c).length() > f.r + 0.01 || Math.abs(d.dot(f.n)) > 0.004) return false;
    return f.vs.every((v, i) => e1.copy(f.vs[(i + 1) % f.vs.length]).sub(v).normalize().cross(d.copy(p).sub(v)).dot(f.n) > -0.004);
  };
  for (const [at, f] of faces.entries()) {
    const { vs, n } = f, len = vs.length;
    id = surfOf?.(at) ?? 0;
    const along = vs.map((v, i) => vs[(i + 1) % len].clone().sub(v).normalize());
    const inward = along.map((a) => n.clone().cross(a));
    const reach = Math.min(...vs.map((v, i) => d.copy(f.c).sub(v).dot(inward[i])));
    const b = Math.min(bevel, Math.max(0, reach) * 0.4);
    const rim = vs.map((v, i) => {
      const mid = v.clone().add(vs[(i + 1) % len]).multiplyScalar(0.5);
      const out = n.clone();
      for (const g of faces) {
        if (g === f || !covers(g, mid)) continue;
        const k = g.n.dot(n);
        if (k > 0.999) return null;
        if (k > -0.9) out.add(g.n);
      }
      return out.normalize();
    });
    const inner = vs.map((v, i) => {
      const p = (i + len - 1) % len, o0 = rim[p] ? b : 0, o1 = rim[i] ? b : 0;
      const k = inward[p].dot(inward[i]), det = 1 - k * k;
      if (det < 0.01) return v.clone().addScaledVector(inward[i], Math.max(o0, o1));
      return v.clone().addScaledVector(inward[p], (o0 - k * o1) / det).addScaledVector(inward[i], (o1 - k * o0) / det);
    });
    for (let k = 1; k < len - 1; k++) { push(inner[0], n, 0); push(inner[k], n, 0); push(inner[k + 1], n, 0); }
    rim.forEach((r, i) => {
      if (!r || b < 1e-4) return;
      const j = (i + 1) % len;
      push(vs[i], r, 1); push(vs[j], r, 1); push(inner[j], n, 0);
      push(vs[i], r, 1); push(inner[j]!, n, 0); push(inner[i]!, n, 0);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
  if (surfOf) g.setAttribute('surf', new THREE.Float32BufferAttribute(surf, 1));
  return g;
}
