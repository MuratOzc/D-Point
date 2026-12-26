import * as THREE from 'three';
import { ORDER } from '../order.ts';
import { occlusion } from '../../gpu/occlusion.ts';
import { ghost } from '../../vehicles/lod.ts';
import { NOWHERE, cascades, castBy } from '../sky/csm.ts';
import { DEG, clamp } from '../../../core/math.ts';
import type { MapProp } from '../../../world/types.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { GameMap } from '../../../world/map.ts';
import { PLANTS, isPlant, type PlantKind } from '../../../world/props/plants.ts';
import type { Quality } from '../../gpu/quality.ts';
import { CRUSH, makeTreeDepthMaterial, makeTreeMaterial } from './foliageMaterial.ts';
import { ImpostorAtlas, impostorGeometry, impostorHalf, makeImpostorDepthMaterial, makeImpostorMaterial, type ImpostorSource } from './impostor.ts';
import { standMatrix } from '../../../world/props/models.ts';
import { NEEDLES, STEPS, loadedPlants, shapeFor, type PlantSet, type Shape } from './treeGeom.ts';

const CELL = 64, REGION = 256, REF = Math.tan(31 * DEG), FAR = 8500, DYNAMIC = 16000;
const REACH = { low: [8, 52], medium: [26, 220], high: [40, 350], ultra: [56, 450] } as const;
const FALL = 1.2, BLEND = { low: 0.08, medium: 0.25, high: 0.25, ultra: 0.25 } as const, SHADOW = 2;
const CAPS = [400, 800, 1500, 3000, 6000], SHADOW_CAPS = [60, 200, 500, 1500, 6000];
const CLEAR: Partial<Record<PlantKind, number>> = { willow: 0.998, birch: 0.998, baretree: 0.998, pine: 0.998, bush: 0.78, apple: 0.7, poplar: 0.65, palm: 0.6, spruce: 0.4, cypress: 0.4, oak: 0.38, linden: 0.34, acacia: 0.3, olive: 0.28, hedge: 0.38, vine: 0.15, stonepine: 0.02 };
const GAPS: Partial<Record<PlantKind, number>> = { pine: 0.5, birch: 0.42, willow: 0.39, oak: 0.36, spruce: 0.34 };
const LOW = new Set<PlantKind>(['agave', 'scrub']);
interface Batch { mesh: THREE.InstancedMesh; outline?: THREE.InstancedMesh; mat: Float32Array; inst: THREE.InstancedBufferAttribute; n: number; }
interface Casters extends Batch { ids: Int32Array; fades: Float32Array; keeps: Float32Array; first: Uint8Array; upTo: Uint32Array; }
const CASCADES = 4;
interface Model { shape: Shape; layer: number; near: number; lods: Batch[]; shadows: Casters[]; stump: Batch | null; visBatches: Batch[]; }
interface Cell { x: number; y: number; z: number; r: number; ids: number[]; }
interface Region { box: THREE.Box3; cx: number; cy: number; cz: number; cr: number; cells: Cell[]; pos: Float32Array; dat: Float32Array; count: number; vis: boolean; whole: boolean; }
interface Fall { i: number; ax: THREE.Vector3; angle: number; rate: number; end: number; squash: boolean; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
export const hash01 = (n: number, k = 0): number => {
  let h = Math.imul(n + 1, 0x27d4eb2d) ^ Math.imul(k + 7, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((Math.imul(h, 0xc2b2ae35) >>> 0) % 1000003) / 1000003;
};

function reaches({ planes }: THREE.Frustum, x: number, y: number, z: number, r: number) {
  for (let k = 0; k < 4; k++) { const { normal: n, constant } = planes[k]; if (n.x * x + n.y * y + n.z * z + constant < -r) return false; }
  return true;
}

export class Forest {
  readonly group = new THREE.Group();
  readonly stats = { lod0: 0, lod1: 0, lod2: 0, impostor: 0, shadow: 0 };
  private readonly map: GameMap;
  private readonly set: PlantSet;
  private readonly models: Model[] = [];
  private readonly regions: Region[] = [];
  private readonly byProp = new Map<number, number>();
  private readonly count: number;
  private readonly pos: Float32Array;
  private readonly scale: Float32Array;
  private readonly look: Float32Array;
  private readonly luck: Float32Array;
  private readonly model: Uint16Array;
  private readonly mats: Float32Array;
  private readonly down: Uint8Array;
  private readonly feet = new Map<number, Float32Array>();
  private readonly leans = new Map<number, MapProp>();
  private readonly home: { region: number; slot: number }[] = [];
  private readonly falls: Fall[] = [];
  private readonly atlas: ImpostorAtlas;
  private readonly far: THREE.Mesh;
  private readonly iPos: THREE.InstancedBufferAttribute;
  private readonly iDat: THREE.InstancedBufferAttribute;
  private farStatic: THREE.Mesh | null = null;
  private farStaticPos: THREE.InstancedBufferAttribute | null = null;
  private farStaticDat: THREE.InstancedBufferAttribute | null = null;
  private farShadow: THREE.Mesh | null = null;
  private farShadowPos: THREE.InstancedBufferAttribute | null = null;
  private farShadowDat: THREE.InstancedBufferAttribute | null = null;
  private farDirty = true;
  private farShadowDirty = true;
  private readonly planes = new Float32Array(24);
  private readonly starts = new Uint32Array(CASCADES);
  private readonly full: number;
  private readonly blend: number;
  private readonly end: number;
  private readonly from: readonly number[];
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly outline: THREE.MeshStandardMaterial | null = null;
  private readonly depth: THREE.MeshDepthMaterial;
  private readonly farMat: THREE.MeshStandardMaterial;
  private readonly farDepth: THREE.MeshDepthMaterial;
  private fellVer = 0;
  private lastVer = -1;
  private lastOccRev = -1;
  private lastCx = NaN; private lastCy = NaN; private lastCz = NaN;
  private lastFx = NaN; private lastFy = NaN; private lastFz = NaN;
  private lastFov = NaN;

  constructor(props: MapProp[], map: GameMap, q: Quality) {
    this.map = map;
    this.set = loadedPlants();
    [this.full, this.end] = REACH[q.tier];
    this.blend = BLEND[q.tier];
    this.from = STEPS.map((s) => this.full * s.keep ** (-1 / FALL));
    this.mat = makeTreeMaterial(this.set.uniforms);
    if (q.tier === 'high' || q.tier === 'ultra') {
      this.outline = makeTreeMaterial(this.set.uniforms, true);
      Object.assign(this.mat, { depthFunc: THREE.EqualDepth, depthWrite: false });
    }
    this.depth = makeTreeDepthMaterial(this.set.uniforms);
    const sc = map.scenery, extra = sc.length / 5, n = (this.count = props.length + extra), index = new Map<string, number>(), shapes: Shape[] = [], per: number[] = [];
    this.pos = new Float32Array(n * 3);
    this.scale = new Float32Array(n * 3);
    this.look = new Float32Array(n * 4);
    this.luck = new Float32Array(n);
    this.model = new Uint16Array(n);
    this.mats = new Float32Array(n * 16);
    this.down = new Uint8Array(n);
    const plant = (i: number, kind: PlantKind, variant: number, half: V3, x: number, y: number, z: number, yaw: number): void => {
      const { shape, scale } = shapeFor(this.set, kind, variant, half);
      let m = index.get(shape.key);
      if (m === undefined) { index.set(shape.key, (m = shapes.length)); shapes.push(shape); per.push(0); }
      per[m]++;
      this.pos.set([x, y, z], i * 3);
      this.scale.set(scale, i * 3);
      this.look.set([hash01(i, 1), hash01(i, 2), 1, yaw], i * 4);
      this.luck[i] = Math.floor(hash01(i, 1) * 255) + hash01(i, 2) * 0.998;
      this.model[i] = m;
      this.writeMatrix(i, null);
    };
    props.forEach((p, i) => { if (p.lean) this.leans.set(i, p); plant(i, p.kind as PlantKind, p.variant, p.half, p.x, p.y, p.z, p.yaw); this.byProp.set(p.id, i); });
    for (let j = 0; j < extra; j++) {
      const o = j * 5, kind = map.sceneryKinds[sc[o + 4]], i = props.length + j, k = sc[o + 3];
      if (!isPlant(kind)) throw new Error(`${kind} is not a plant`);
      const [hx, hy, hz] = PLANTS[kind].half;
      plant(i, kind, Math.floor(hash01(i, 8) * 12), [hx * k, hy * k, hz * k], sc[o]!, sc[o + 1]!, sc[o + 2]!, hash01(i, 9) * Math.PI * 2);
    }
    const sources: ImpostorSource[] = [], pages = new Map<PlantKind, number>();
    shapes.forEach((shape, m) => {
      const cap = per[m]!, mass = PLANTS[shape.kind].shape === 'mass', low = LOW.has(shape.kind);
      let layer = low ? -1 : mass ? pages.get(shape.kind) ?? -1 : -1;
      if (!low && layer < 0) {
        layer = sources.length;
        sources.push({ geometry: shape.lods.at(-1)!, keep: this.keep(this.end * (1 - this.blend / 2)), cut: GAPS[shape.kind] ?? 0.3, center: new THREE.Vector3(0, shape.mid, 0), radius: shape.radius });
        pages.set(shape.kind, layer);
      }
      const lods = shape.lods.map((g, l) => this.lit(g, Math.min(cap, CAPS[l]!), l));
      const shadows = shape.lods.map((g, l) => this.casters(g, Math.min(cap, SHADOW_CAPS[l]!)));
      const stump = shape.stump && this.lit(shape.stump, Math.min(cap, 300));
      this.models.push({
        shape, layer: layer < 0 ? -1 : layer + (NEEDLES.has(shape.kind) ? 0.25 : 0), near: low ? 0.45 : mass ? 0.7 : 1,
        lods, shadows, stump, visBatches: stump ? [...lods, stump] : lods,
      });
    });
    this.atlas = new ImpostorAtlas(sources);
    this.farMat = makeImpostorMaterial(this.atlas);
    this.farDepth = makeImpostorDepthMaterial(this.atlas);
    const cap = Math.max(1, Math.min(n, DYNAMIC));
    this.far = this.farMesh(new Float32Array(cap * 4), new Float32Array(cap * 4));
    this.far.frustumCulled = false;
    this.iPos = (this.far.geometry.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.iDat = (this.far.geometry.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.buildRegions();
  }
  bake(renderer: THREE.WebGLRenderer) { this.atlas.bake(renderer, this.set.uniforms); }

  private farMesh(pos: Float32Array, dat: Float32Array, cast = true): THREE.Mesh {
    const m = new THREE.Mesh(impostorGeometry(pos, dat), this.farMat);
    m.receiveShadow = true;
    m.castShadow = cast;
    m.renderOrder = ORDER.farTree;
    if (cast) m.customDepthMaterial = this.farDepth;
    this.group.add(m);
    return m;
  }
  private batch(src: THREE.BufferGeometry, cap: number, step = 0): Batch {
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    for (const k of ['position', 'normal', 'uv', 'aDat', 'aCard']) g.setAttribute(k, src.getAttribute(k));
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    const mesh = new THREE.InstancedMesh(g, this.mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = ORDER.tree + step;
    this.group.add(mesh);
    return { mesh, mat: mesh.instanceMatrix.array as Float32Array, inst, n: 0 };
  }
  private lit(src: THREE.BufferGeometry, cap: number, step = 0): Batch {
    const b = this.batch(src, cap, step);
    if (!this.outline) return b;
    const outline = new THREE.InstancedMesh(b.mesh.geometry, this.outline, 0);
    Object.assign(outline, { instanceMatrix: b.mesh.instanceMatrix, frustumCulled: false, renderOrder: ORDER.tree - 1 + (step + 1) / 10 });
    this.group.add(outline);
    return { ...b, outline };
  }
  private casters(src: THREE.BufferGeometry, cap: number): Casters {
    const b = this.batch(src, cap), { mesh } = b, upTo = new Uint32Array(CASCADES);
    mesh.castShadow = true;
    mesh.customDepthMaterial = this.depth;
    mesh.boundingSphere = NOWHERE;
    castBy(mesh, (i) => (mesh.count = upTo[i]) > 0);
    return { ...b, ids: new Int32Array(cap), fades: new Float32Array(cap), keeps: new Float32Array(cap), first: new Uint8Array(cap), upTo };
  }
  private buildRegions() {
    const by = new Map<number, Map<number, number[]>>(), key = (i: number, s: number) => Math.floor(this.pos[i * 3] / s) * 4096 + Math.floor(this.pos[i * 3 + 2] / s);
    for (let i = 0; i < this.count; i++) {
      const rk = key(i, REGION), ck = key(i, CELL), cells = by.get(rk) ?? new Map<number, number[]>(), ids = cells.get(ck) ?? [];
      ids.push(i); cells.set(ck, ids); by.set(rk, cells);
    }
    let totalFar = 0;
    for (const group of by.values()) {
      const box = new THREE.Box3(), cells: Cell[] = [], pos: number[] = [], dat: number[] = [];
      for (const ids of group.values()) {
        const b = new THREE.Box3();
        for (const i of ids) {
          const o = i * 3, m = this.models[this.model[i]], s = this.size(i), sy = this.scale[o + 1], r = m.shape.radius * s * 1.3;
          b.expandByPoint(_v.set(this.pos[o] - r, this.pos[o + 1] - 1, this.pos[o + 2] - r)).expandByPoint(_v.set(this.pos[o] + r, this.pos[o + 1] + m.shape.mid * 2 * sy, this.pos[o + 2] + r));
          this.home[i] = { region: this.regions.length, slot: m.layer < 0 ? -1 : pos.length / 4 };
          if (m.layer < 0) continue;
          pos.push(this.pos[o], this.pos[o + 1] + m.shape.mid * sy, this.pos[o + 2], impostorHalf(m.shape.radius * s));
          dat.push(m.layer, this.look[i * 4 + 3], this.shine(i, m), 1);
        }
        box.union(b);
        const s = b.getBoundingSphere(new THREE.Sphere());
        cells.push({ x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius, ids });
      }
      const sp = box.getBoundingSphere(new THREE.Sphere()), count = pos.length / 4;
      totalFar += count;
      this.regions.push({ box, cx: sp.center.x, cy: sp.center.y, cz: sp.center.z, cr: sp.radius, cells, pos: new Float32Array(pos), dat: new Float32Array(dat), count, vis: false, whole: false });
    }
    if (totalFar > 0) {
      const fs = this.farStatic = this.farMesh(new Float32Array(totalFar * 4), new Float32Array(totalFar * 4), false);
      fs.frustumCulled = false;
      fs.visible = false;
      (fs.geometry as THREE.InstancedBufferGeometry).instanceCount = 0;
      this.farStaticPos = (fs.geometry.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
      this.farStaticDat = (fs.geometry.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);

      const shGeo = impostorGeometry(new Float32Array(totalFar * 4), new Float32Array(totalFar * 4));
      shGeo.instanceCount = 0;
      shGeo.boundingSphere = NOWHERE;
      const sh = this.farShadow = new THREE.Mesh(shGeo, ghost);
      sh.castShadow = true;
      sh.customDepthMaterial = this.farDepth;
      castBy(sh, () => shGeo.instanceCount > 0);
      this.group.add(sh);
      this.farShadowPos = (shGeo.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
      this.farShadowDat = (shGeo.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    }
  }
  private shine(i: number, m: Model): number { return Math.floor(this.look[i * 4] * 255) + (CLEAR[m.shape.kind] ?? 0.22); }
  private size(i: number) { const s = this.scale, o = i * 3; return Math.max(s[o], s[o + 1], s[o + 2]); }
  private writeMatrix(i: number, f: Fall | null) {
    const o = i * 3, [sx, sy, sz] = [this.scale[o], this.scale[o + 1], this.scale[o + 2]];
    _q.setFromAxisAngle(UP, this.look[i * 4 + 3]);
    _p.set(this.pos[o], this.pos[o + 1] - 0.06, this.pos[o + 2]);
    _s.set(sx, sy, sz);
    if (f?.squash) _s.set(sx * (1 + 0.25 * f.angle), sy * (1 - 0.78 * f.angle), sz * (1 + 0.25 * f.angle));
    const lean = this.leans.get(i);
    if (lean) { standMatrix(lean, [_s.x, _s.y, _s.z], -0.06, null, _m).toArray(this.mats, i * 16); return; }
    if (!f?.squash) _q.multiply(_q2.setFromEuler(_e.set((hash01(i, 5) - 0.5) * 0.07, 0, (hash01(i, 6) - 0.5) * 0.07)));
    if (f && !f.squash) {
      const cut = this.models[this.model[i]].shape.cut;
      _q.premultiply(_q2.setFromAxisAngle(f.ax, f.angle));
      _p.y += cut * sy;
      _p.addScaledVector(_v.set(0, 1, 0).applyQuaternion(_q), -cut * sy);
      this.look[i * 4 + 2] = -cut;
    }
    _m.compose(_p, _q, _s).toArray(this.mats, i * 16);
  }
  has(propId: number) { return this.byProp.has(propId); }
  fell(propId: number, dir: V3 | null) {
    const i = this.byProp.get(propId);
    if (i === undefined || this.down[i]) return;
    this.down[i] = 1;
    this.fellVer++;
    const h = this.home[i], rg = this.regions[h.region];
    if (h.slot >= 0) { rg.pos[h.slot * 4 + 3] = 0; this.farDirty = this.farShadowDirty = true; }
    const o = i * 3, { shape } = this.models[this.model[i]], sy = this.scale[o + 1], a = hash01(propId, 3) * Math.PI * 2, squash = PLANTS[shape.kind].shape === 'mass';
    let dx = dir?.[0] ?? 0, dz = dir?.[2] ?? 0;
    const l = Math.hypot(dx, dz);
    if (l < 0.01) { dx = Math.sin(a); dz = Math.cos(a); } else { dx /= l; dz /= l; }
    const reach = shape.mid * 1.3 * sy, rise = Math.atan2(this.map.height(this.pos[o] + dx * reach, this.pos[o + 2] + dz * reach) + (CRUSH - shape.cut) * sy - this.pos[o + 1], reach);
    const f: Fall = { i, ax: new THREE.Vector3(dz, 0, -dx), angle: 0.02, rate: 0.35, end: squash ? 1 : clamp(Math.PI / 2 - rise, 1.0, 2.1), squash };
    if (shape.stump) this.feet.set(i, this.mats.slice(i * 16, i * 16 + 16));
    if (!dir || this.falls.length >= 48) { f.angle = f.end; this.writeMatrix(i, f); return; }
    this.falls.push(f);
  }
  private animate(dt: number) {
    for (let k = this.falls.length - 1; k >= 0; k--) {
      const f = this.falls[k], len = this.models[this.model[f.i]].shape.mid * 2 * this.scale[f.i * 3 + 1];
      if (f.squash) f.rate = 5;
      else f.rate += dt * ((14 / len) * Math.sin(f.angle) + 0.12 - f.rate * 0.12);
      f.angle += f.rate * dt;
      if (f.angle >= f.end) {
        f.angle = f.end;
        f.rate *= -0.17;
        if (f.squash || Math.abs(f.rate) < 0.06) this.falls.splice(k, 1);
      }
      this.writeMatrix(f.i, f);
    }
  }
  private keep(d: number) { return Math.min(1, (this.full / d) ** FALL); }
  private place(to: Batch[] | Casters[], i: number, d: number, out: number, first = 0) {
    const { from } = this, keep = this.keep(d);
    let s = STEPS.length - 1;
    while (s > 0 && d < from[s]) s--;
    const next = from[s + 1], part = next && STEPS[s].wood !== STEPS[s + 1].wood ? (next - d) / (next * this.blend) : 1;
    this.put(to[s], i, out < 1 ? 4 + out : Math.min(1, part), keep, first);
    if (part < 1) this.put(to[s + 1], i, 2 + part, keep, first);
  }
  private put(b: Batch | Casters, i: number, fade: number, keep: number, first = 0) {
    if (b.n >= b.inst.count) return;
    const n = b.n++;
    if ('ids' in b) { b.ids[n] = i; b.fades[n] = fade; b.keeps[n] = keep; b.first[n] = first; b.upTo[first]++; }
    else this.write(b, n, i, fade, keep);
  }
  private sort(b: Casters) {
    const { ids, fades, keeps, first, upTo } = b, at = this.starts;
    for (let k = 0, sum = 0; k < CASCADES; k++) { at[k] = sum; sum += upTo[k]; upTo[k] = sum; }
    for (let n = 0; n < b.n; n++) this.write(b, at[first[n]]++, ids[n], fades[n], keeps[n]);
  }
  private write(b: Batch, n: number, i: number, fade: number, keep: number, src = this.mats, o = i * 16, sway = this.look[i * 4 + 2]) {
    const d = b.mat, t = n * 16;
    for (let k = 0; k < 16; k++) d[t + k] = src[o + k];
    const a = b.inst.array, l = n * 4;
    a[l] = fade; a[l + 1] = keep; a[l + 2] = this.luck[i]; a[l + 3] = sway;
  }
  private depthOf(x: number, y: number, z: number) {
    const p = this.planes;
    let m = Infinity;
    for (let k = 0; k < 20; k += 4) { const s = p[k] * x + p[k + 1] * y + p[k + 2] * z + p[k + 3]; if (s < m) m = s; }
    return m;
  }
  update(cam: THREE.PerspectiveCamera, dt: number) {
    const fellMoved = dt > 0 && this.falls.length > 0;
    if (fellMoved) { this.animate(dt); this.fellVer++; }
    const clist = cascades.list;
    let needShadows = false;
    for (let ci = 0; ci < clist.length; ci++) if (clist[ci].staticDue) { needShadows = true; break; }
    const mw = cam.matrixWorld.elements, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    const fx = -mw[8], fy = -mw[9], fz = -mw[10], fov = cam.fov;
    const camSame =
      this.lastVer === this.fellVer &&
      this.lastOccRev === occlusion.revision &&
      Math.abs(cx - this.lastCx) < 0.02 && Math.abs(cy - this.lastCy) < 0.02 && Math.abs(cz - this.lastCz) < 0.02 &&
      Math.abs(fx - this.lastFx) < 0.0003 && Math.abs(fy - this.lastFy) < 0.0003 && Math.abs(fz - this.lastFz) < 0.0003 &&
      Math.abs(fov - this.lastFov) < 0.005;
    if (camSame && !needShadows) return;
    this.lastVer = this.fellVer;
    this.lastOccRev = occlusion.revision;
    this.lastCx = cx; this.lastCy = cy; this.lastCz = cz;
    this.lastFx = fx; this.lastFy = fy; this.lastFz = fz; this.lastFov = fov;

    const e = _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, pl = this.planes;
    for (let k = 0; k < 5; k++) {
      const row = k < 4 ? k >> 1 : 2, g = k & 1 ? -1 : 1, a = e[3] + g * e[row], b = e[7] + g * e[4 + row], c = e[11] + g * e[8 + row], d = e[15] + g * e[12 + row], l = 1 / Math.hypot(a, b, c);
      pl[k * 4] = a * l; pl[k * 4 + 1] = b * l; pl[k * 4 + 2] = c * l; pl[k * 4 + 3] = d * l;
    }
    const kz = Math.tan((fov * DEG) / 2) / REF, last = this.end;
    const updateVis = !camSame;
    for (const m of this.models) {
      if (updateVis) { for (const b of m.lods) b.n = 0; if (m.stump) m.stump.n = 0; }
      if (needShadows) for (const b of m.shadows) { b.n = 0; b.upTo.fill(0); }
    }
    const ip = this.iPos.array, id = this.iDat.array, cap = this.iPos.count;
    const occ = updateVis && occlusion.active && occlusion.camera === cam;
    let far = 0, still = 0, visChanged = false, wholeChanged = false;
    for (const rg of this.regions) {
      const away = rg.box.distanceToPoint(cam.position) * kz, whole = away > last && away < FAR;
      if (updateVis) {
        if (whole !== rg.whole) { rg.whole = whole; wholeChanged = true; }
        const inFrustum = whole && rg.count > 0 && this.depthOf(rg.cx, rg.cy, rg.cz) >= -rg.cr;
        const vis = inFrustum && (!occ || !occlusion.isBoxHidden(rg.box.min.x, rg.box.min.y, rg.box.min.z, rg.box.max.x, rg.box.max.y, rg.box.max.z));
        if (vis !== rg.vis) { rg.vis = vis; visChanged = true; }
      }
      if (whole) { if (rg.vis) still += rg.count; continue; }
      if (away >= FAR) continue;
      for (const c of rg.cells) {
        const dc = (Math.hypot(c.x - cx, c.y - cy, c.z - cz) - c.r) * kz, depth = this.depthOf(c.x, c.y, c.z);
        if (depth < -c.r - 30) continue;
        const cellHidden = !updateVis || (occ && occlusion.isHidden(c.x, c.y, c.z, c.r + 1.0));
        if (cellHidden && (!needShadows || dc > last)) continue;
        const inside = depth > c.r;
        for (const i of c.ids) {
          const o = i * 3, x = this.pos[o], z = this.pos[o + 2], m = this.models[this.model[i]], r = m.shape.radius * this.size(i), my = this.pos[o + 1] + m.shape.mid * this.scale[o + 1], dn = this.down[i];
          const d = dc > last ? 1e9 : (Math.hypot(x - cx, my - cy, z - cz) * kz) / m.near, edge = inside ? 1e9 : this.depthOf(x, my, z);
          if (edge < -r - 28) continue;
          const out = (last - d) / (last * this.blend);
          if (out > 0 && needShadows) {
            const sr = dn ? r * 2.2 : r;
            let first = -1;
            for (let ci = 0; ci < clist.length; ci++) if (reaches(clist[ci].frustum, x, my, z, sr)) { first = ci; break; }
            if (first >= 0) this.place(m.shadows, i, Math.min(d * SHADOW, last), out, first);
          }
          if (cellHidden || (occ && occlusion.isHidden(x, my, z, r + 0.8))) continue;
          if (out < 1 && !dn && m.layer >= 0 && far < cap) {
            const t = far++ * 4;
            ip[t] = x; ip[t + 1] = my; ip[t + 2] = z; ip[t + 3] = impostorHalf(r);
            id[t] = m.layer; id[t + 1] = this.look[i * 4 + 3]; id[t + 2] = this.shine(i, m); id[t + 3] = out > 0 ? 2 + out : 1;
          }
          if (out <= 0 || edge < -r * (dn ? 2 : 1)) continue;
          this.place(m.lods, i, d, out);
          const foot = 2 - d / (last * 0.35);
          if (dn && m.stump && foot > 0 && m.stump.n < m.stump.inst.count) this.write(m.stump, m.stump.n++, i, foot < 1 ? 4 + foot : 1, 1, this.feet.get(i)!, 0, 1);
        }
      }
    }
    const st = this.stats;
    if (updateVis) st.lod0 = st.lod1 = st.lod2 = 0;
    if (needShadows) st.shadow = 0;
    for (const m of this.models) {
      if (updateVis) {
        for (const b of m.visBatches) {
          const im = b.mesh.instanceMatrix;
          im.clearUpdateRanges(); b.inst.clearUpdateRanges();
          b.mesh.visible = b.n > 0;
          if (b.outline) { b.outline.visible = b.n > 0; b.outline.count = b.n; }
          if (b.n) { im.addUpdateRange(0, b.n * 16); b.inst.addUpdateRange(0, b.n * 4); im.needsUpdate = b.inst.needsUpdate = true; }
        }
        for (const b of m.lods) b.mesh.count = b.n;
        if (m.stump) m.stump.mesh.count = m.stump.n;
        m.lods.forEach((b, l) => { st[l === 0 ? 'lod0' : l < 3 ? 'lod1' : 'lod2'] += b.n; });
      }
      if (needShadows) {
        for (const b of m.shadows) {
          this.sort(b);
          const im = b.mesh.instanceMatrix;
          im.clearUpdateRanges(); b.inst.clearUpdateRanges();
          b.mesh.visible = b.n > 0;
          if (b.n) { im.addUpdateRange(0, b.n * 16); b.inst.addUpdateRange(0, b.n * 4); im.needsUpdate = b.inst.needsUpdate = true; }
          st.shadow += b.n;
        }
      }
    }
    if (updateVis) {
      (this.far.geometry as THREE.InstancedBufferGeometry).instanceCount = far;
      st.impostor = far + still;
      this.far.visible = far > 0;
      this.iPos.clearUpdateRanges(); this.iDat.clearUpdateRanges();
      if (far) { this.iPos.addUpdateRange(0, far * 4); this.iDat.addUpdateRange(0, far * 4); this.iPos.needsUpdate = this.iDat.needsUpdate = true; }
      if (this.farStatic && (visChanged || this.farDirty)) {
        this.farDirty = false;
        const dstP = this.farStaticPos!.array as Float32Array, dstD = this.farStaticDat!.array as Float32Array;
        let off = 0;
        for (const rg of this.regions) {
          if (!rg.vis || !rg.count) continue;
          dstP.set(rg.pos, off * 4);
          dstD.set(rg.dat, off * 4);
          off += rg.count;
        }
        (this.farStatic.geometry as THREE.InstancedBufferGeometry).instanceCount = off;
        this.farStatic.visible = off > 0;
        this.farStaticPos!.clearUpdateRanges(); this.farStaticDat!.clearUpdateRanges();
        if (off) { this.farStaticPos!.addUpdateRange(0, off * 4); this.farStaticDat!.addUpdateRange(0, off * 4); this.farStaticPos!.needsUpdate = this.farStaticDat!.needsUpdate = true; }
      }
      if (this.farShadow && (wholeChanged || this.farShadowDirty)) {
        this.farShadowDirty = false;
        const dstP = this.farShadowPos!.array as Float32Array, dstD = this.farShadowDat!.array as Float32Array;
        let off = 0;
        for (const rg of this.regions) {
          if (!rg.whole || !rg.count) continue;
          dstP.set(rg.pos, off * 4);
          dstD.set(rg.dat, off * 4);
          off += rg.count;
        }
        (this.farShadow.geometry as THREE.InstancedBufferGeometry).instanceCount = off;
        this.farShadowPos!.clearUpdateRanges(); this.farShadowDat!.clearUpdateRanges();
        if (off) { this.farShadowPos!.addUpdateRange(0, off * 4); this.farShadowDat!.addUpdateRange(0, off * 4); this.farShadowPos!.needsUpdate = this.farShadowDat!.needsUpdate = true; }
      }
    }
  }
  dispose() {
    for (const m of this.models) for (const b of m.stump ? [...m.lods, ...m.shadows, m.stump] : [...m.lods, ...m.shadows]) { b.mesh.geometry.dispose(); b.mesh.dispose(); }
    this.farStatic?.geometry.dispose();
    this.farShadow?.geometry.dispose();
    this.far.geometry.dispose();
    this.atlas.dispose();
    for (const m of [this.mat, this.outline, this.depth, this.farMat, this.farDepth]) m?.dispose();
  }
}
