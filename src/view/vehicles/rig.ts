import * as THREE from 'three';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { Climate, V3 } from '../../core/types/ids.ts';
import type { VehicleLook, VehicleState } from '../../core/types/state.ts';
import { clamp, damp, wrapPi } from '../../core/math.ts';
import { AIR_TRAITS } from '../../content/traits.ts';
import { eraIndices } from '../../battle/damage/index.ts';
import { air } from '../env/air.ts';
import { unregisterDynamicShadow } from '../env/sky/csm.ts';
import { bakeAO, type Life, makeMaterials, paintMaterial, type AnimatedNode, type AOVolume, type MatKey, type Contact, type PartGeo, type RigGroup, type RunningGear, type VehicleModel, type VehicleRig, type WheelSpot } from './kit.ts';
import { skinMaterial } from './air/materials.ts';
import { Man } from '../men/man.ts';
import { CABINS } from './air/interior.ts';
import { Dressing } from './look/index.ts';
import { liveryOf, theatre } from './livery.ts';
import { barrelModules, tornBarrels, tornEnd, axesOf } from './burst.ts';
import { charState, pierced } from './char.ts';
import { CELLS, ghost, shape, stepFor, viewer } from './lod.ts';
import { Scars, type Ride, type ScarShape } from './scars.ts';
import { slump, type Slump } from './slump.ts';
import { LOOSE, plainLink, stand, trackLoop, type PathPoint, type Stand } from './stand.ts';
import { meet, nothing } from './trace.ts';

type Materials = Record<string, THREE.Material>;
const tornStands = new WeakMap<PartGeo, Stand>();
function tornStand(def: GroundDef, model: VehicleModel, broken: readonly number[]) {
  const barrel = tornBarrels(def, model, broken);
  if (!barrel) return stand(def, model);
  let s = tornStands.get(barrel);
  if (!s) tornStands.set(barrel, s = stand(def, { groups: new Map<RigGroup, PartGeo>([['gun', model.groups.get('gun') ?? new Map()], ['barrel', barrel]]), nodes: model.nodes?.filter((n) => n.group === 'gun' || n.group === 'barrel') }));
  return s;
}
type Zone = 'hull' | 'turret' | 'gun' | 'running';
type Coat = Zone | `${Zone}:${number}`;
const materialCache = new Map<string, Materials>();
const aoCache = new WeakMap<VehicleModel, { hull: AOVolume; turret: AOVolume }>();

function occlusion(def: GroundDef, model: VehicleModel) {
  let v = aoCache.get(model);
  if (v) return v;
  const move = (p: V3) => new THREE.Matrix4().makeTranslation(...p);
  const list = (parts: PartGeo | undefined, m?: THREE.Matrix4): { geo: THREE.BufferGeometry; m?: THREE.Matrix4 }[] => [...(parts?.values() ?? [])].map((geo) => ({ geo, m }));
  const hull = list(model.groups.get('hull'));
  const run = model.running;
  if (run) {
    const wheels = (spots: WheelSpot[] | undefined, geo: PartGeo | undefined) => {
      for (const w of spots ?? []) for (const s of [1, -1]) hull.push(...list(geo ?? run.wheelGeo, move([s * (def.running.gauge / 2 + (w.dx ?? 0)), w.y, w.z])));
    };
    wheels(run.roadWheels, run.wheelGeo);
    if (run.sprocket) wheels([run.sprocket], run.sprocketGeo);
    if (run.idler) wheels([run.idler], run.idlerGeo);
    wheels(run.rollers, run.rollerGeo);
    for (const e of run.extra ?? []) wheels(e.spots, e.geo);
    if (run.linkGeo) {
      const w = def.running.trackWidth / 2;
      const belt = trackLoop(run).pts.map((p) => [p.y, p.z] as const);
      const pos: number[] = [];
      belt.forEach(([y, z], i) => {
        const [y1, z1] = belt[(i + 1) % belt.length];
        for (const s of [1, -1]) {
          const x = (s * def.running.gauge) / 2;
          pos.push(x - w, y, z, x + w, y, z, x + w, y1, z1, x - w, y, z, x + w, y1, z1, x - w, y1, z1);
        }
      });
      hull.push({ geo: new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)) });
    }
  }
  const t = def.turret.pivot, g: V3 = [t[0] + def.gun.pivot[0], t[1] + def.gun.pivot[1], t[2] + def.gun.pivot[2]];
  const top = [...list(model.groups.get('turret'), move(t)), ...list(model.groups.get('gun'), move(g)), ...list(model.groups.get('barrel'), move(g))];
  v = { hull: bakeAO(hull, 0), turret: top.length ? bakeAO(top, t[1] - 0.12) : bakeAO(hull, 0) };
  aoCache.set(model, v);
  return v;
}

/** Everything but the paint of a ground vehicle, which each one has for itself: its dirt is its own. */
function commonFor(def: VehicleDef, model: VehicleModel, wreck: boolean) {
  const key = `${def.id}|${wreck}`;
  let m = materialCache.get(key);
  if (m) return m;
  m = { ...makeMaterials(def.paint) };
  if (wreck) {
    const char = new THREE.MeshStandardMaterial({ color: 0x17130f, roughness: 0.96, metalness: 0.15 });
    for (const k of Object.keys(m)) m[k] = char;
  }
  if (model.materials) Object.assign(m, model.materials(def, wreck));
  materialCache.set(key, m);
  return m;
}
const hollows = new WeakMap<VehicleModel, THREE.BufferGeometry>();
function hollow(def: VehicleDef, rest: VehicleModel) {
  let g = hollows.get(rest);
  if (!g) hollows.set(rest, (g = pierced(stand(def, rest).shade.get('hull')!)));
  return g;
}
function coat(def: GroundDef, model: VehicleModel, wreck: boolean, zone: Zone, life: Life, seed: THREE.Vector3, spent: THREE.Vector2, climate: Climate, scars: Scars, burns: [THREE.Vector4, THREE.Vector4], charred: THREE.Vector4): THREE.Material {
  const ao = occlusion(def, model), t = def.turret.pivot, g = def.gun.pivot, engine = def.modules.find((x) => x.type === 'engine');
  const m = paintMaterial({
    ...def.paint, livery: liveryOf(def, climate, model.livery), dirt: def.skis ? 0.22 : def.airscrew ? 0.36 : 0.62, wear: 0.7, life, seed, spent, stains: model.stains, scars: scars.uniforms(zone === 'running'), burns, charred: wreck && model.charred ? charred : undefined,
    ao: wreck && model.charred ? null : zone === 'turret' || zone === 'gun' ? ao.turret : ao.hull, mud: zone === 'running' ? 0.36 : 0,
    origin: zone === 'turret' ? t : zone === 'gun' ? [t[0] + g[0], t[1] + g[1], t[2] + g[2]] : [0, 0, 0],
    engine: engine && engine.group === 'hull' ? [engine.center[0], engine.center[1], engine.center[2], Math.max(engine.size[0], engine.size[2]) * 0.75] : undefined,
  });
  if (wreck) (m.userData.uniforms as { burnt: { value: number } }).burnt.value = model.charred ? 0 : 1;
  if (wreck && (zone === 'hull' || zone === 'turret')) Object.assign(m, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  return m;
}

function meshes(parts: PartGeo | undefined, mats: Materials, into: THREE.Object3D) {
  parts?.forEach((geo, key) => {
    const mat = mats[key] ?? mats.paint, mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !mat.transparent;
    mesh.receiveShadow = true;
    mesh.userData.mat = key;
    into.add(mesh);
  });
}

const BEFORE_M = 0.7, AFTER_M = 0.6;
const THIN: ReadonlySet<string> = new Set(['blur', 'burn', 'glow', 'mark', 'inst']);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1), _s1 = new THREE.Vector3();
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
interface LinkSample { y: number; z: number; a: number; bottom: boolean; top: number; }
class Running {
  private readonly wheelSets: { spots: WheelSpot[]; meshes: THREE.InstancedMesh[]; sprung: boolean; near: number[] }[] = [];
  private readonly arms: { spots: WheelSpot[]; meshes: THREE.InstancedMesh[]; near: number[]; from: [number, number] }[] = [];
  private readonly links: THREE.InstancedMesh[] = [];
  private readonly farLinks: THREE.InstancedMesh[] = [];
  private step = 0;
  private readonly samples: LinkSample[] = [];
  private readonly count: number = 0;
  private readonly pitch: number = 0.15;
  private readonly travel: [Float32Array, Float32Array];
  private readonly phase = [0, 0];
  private readonly spin = [0, 0];
  private readonly mesh = { r: 0, turn: 0, wrap: 1e4 };
  broken: [boolean, boolean] = [false, false];
  private lost: Slump['wheel'] = null;
  private readonly thick: number;
  private readonly shown: [boolean | null, boolean | null] = [null, null];
  private readonly run: RunningGear;
  private readonly gauge: number;
  private helm = 0;

  constructor(run: RunningGear, def: GroundDef, mats: Materials, hull: THREE.Object3D) {
    this.run = run;
    this.gauge = def.running.gauge;
    this.thick = Math.max(...[...run.wheelGeo.values()].map((g) => { g.computeBoundingBox(); return g.boundingBox!.max.x; }));
    this.travel = [new Float32Array(run.roadWheels.length), new Float32Array(run.roadWheels.length)];
    const reach = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), Math.hypot(...def.dims) * 0.6);
    const inst = (geo: PartGeo, n: number): THREE.InstancedMesh[] => [...geo].map(([key, g]) => {
      const m = new THREE.InstancedMesh(g, mats[key] ?? mats.paint, n * 2);
      m.castShadow = true;
      m.receiveShadow = true;
      m.boundingSphere = reach;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.userData.mat = key;
      hull.add(m);
      return m;
    });
    const nearest = (z: number) => run.roadWheels.reduce((b, w, i) => (Math.abs(w.z - z) < Math.abs(run.roadWheels[b].z - z) ? i : b), 0);
    const set = (spots: WheelSpot[], geo: PartGeo | undefined, sprung: boolean) => {
      if (!geo || !spots.length) return;
      this.wheelSets.push({ spots, meshes: inst(geo, spots.length), sprung, near: spots.map((w) => nearest(w.z)) });
    };
    set(run.roadWheels, run.wheelGeo, true);
    for (const e of run.extra ?? []) set(e.spots, e.geo, e.sprung ?? false);
    if (run.sprocket) set([run.sprocket], run.sprocketGeo ?? run.wheelGeo, false);
    for (const a of run.arms ?? []) this.arms.push({ spots: a.spots, meshes: inst(a.geo, a.spots.length), near: a.spots.map((w) => nearest(w.z)), from: a.from });
    if (run.idler) set([run.idler], run.idlerGeo ?? run.wheelGeo, false);
    if (run.rollers) set(run.rollers, run.rollerGeo ?? run.wheelGeo, false);
    if (run.linkGeo) {
      const loop = trackLoop(run);
      this.count = Math.round(loop.length / (run.linkPitch ?? 0.15));
      this.pitch = loop.length / this.count;
      this.links = inst(run.linkGeo, this.count);
      this.farLinks = inst(plainLink(run.linkGeo), this.count);
      for (const m of this.farLinks) { m.instanceMatrix = this.links[0].instanceMatrix; m.visible = false; }
      this.sample(loop.pts);
      if (run.sprocket) this.engage(run.sprocket);
    }
  }
  private engage(w: WheelSpot) {
    const teeth = Math.round((Math.PI * 2 * (w.r + (this.run.linkOffset ?? 0.03))) / this.pitch), r = (teeth * this.pitch) / (Math.PI * 2), out = Math.sign(w.z) * r;
    let best = Infinity;
    for (let i = 0; i < this.samples.length; i += 4) {
      const s = this.samples[i], d = Math.hypot(s.y - w.y, s.z - w.z - out);
      if (d < best) { best = d; this.mesh.turn = Math.atan2(s.z - w.z, s.y - w.y) - (this.run.grip ?? 0) / r; }
    }
    this.mesh.r = r;
    this.mesh.wrap = teeth * this.pitch * 2000;
  }
  private sample(pts: PathPoint[]) {
    const N = this.count * 4, total = this.pitch * this.count, off = this.run.linkOffset ?? 0.03;
    const ys = pts.map((p) => p.y), minY = Math.min(...ys), maxY = Math.max(...ys), mid = (minY + maxY) / 2;
    const zTop = pts.filter((p) => p.y > mid + (maxY - mid) * 0.55).map((p) => p.z);
    const [z0, z1] = [Math.min(...zTop), Math.max(...zTop)];
    const held = [...this.run.roadWheels, ...(this.run.rollers ?? [])];
    let seg = 0, acc = 0;
    for (let i = 0; i < N; i++) {
      const d = (i / N) * total;
      for (;;) {
        const a = pts[seg], b = pts[(seg + 1) % pts.length];
        const l = Math.hypot(b.y - a.y, b.z - a.z);
        if (acc + l >= d || seg === pts.length - 1) {
          const t = l > 0 ? clamp((d - acc) / l, 0, 1) : 0;
          const z = a.z + (b.z - a.z) * t, y0 = a.y + (b.y - a.y) * t;
          const top = y0 > mid && z > z0 && z < z1 ? Math.sin(((z - z0) / (z1 - z0)) * Math.PI) : 0;
          let y = y0;
          if (top > 0) {
            y -= Math.min(1, top * 1.6) * (this.run.sag ?? 0.05);
            for (const w of held) { const h = (w.r + off) ** 2 - (z - w.z) ** 2; if (h > 0) y = Math.max(y, w.y + Math.sqrt(h)); }
          }
          this.samples.push({ y, z, a: 0, bottom: y0 < minY + 0.1, top });
          break;
        }
        acc += l;
        seg++;
      }
    }
    const at = (i: number) => this.samples[(i + N) % N];
    for (let pass = 0; pass < 2; pass++) {
      const ys2 = this.samples.map((s, i) => (s.top > 0 ? (at(i - 2).y + at(i - 1).y + s.y * 2 + at(i + 1).y + at(i + 2).y) / 6 : s.y));
      this.samples.forEach((s, i) => { s.y = ys2[i]; });
    }
    this.samples.forEach((s, i) => { const a = at(i - 2), b = at(i + 2); s.a = Math.atan2(b.y - a.y, b.z - a.z); });
  }
  private steer(state: VehicleState, dt: number) {
    const least = this.run.steers;
    if (!least || !state.alive) return false;
    const u = (state.trackL + state.trackR) / 2, was = this.helm, want = Math.abs(u) > 1.5 ? state.angVel.y / u : state.stick.y / least;
    this.helm = damp(was, clamp(want, -1 / least, 1 / least), 8, dt);
    return Math.abs(this.helm - was) > 1e-5;
  }
  private wheels(s: number) {
    const side = s === 0 ? 1 : -1, x = side * (this.gauge / 2);
    for (const set of this.wheelSets) {
      set.spots.forEach((w, i) => {
        _q.setFromAxisAngle(_x, w === this.run.sprocket && this.mesh.r ? this.spin[s] / this.mesh.r + this.mesh.turn : this.spin[s] / w.r);
        if (s === 1) _q.multiply(FLIP);
        if (this.run.steers && set.sprung) _q.premultiply(_q1.setFromAxisAngle(_y, Math.atan((w.z - (this.run.pivotZ ?? 0)) * this.helm)));
        _p.set(x + side * (w.dx ?? 0), w.y + (set.sprung ? this.travel[s][set.near[i]] : 0), w.z);
        if (this.lost?.[0] === s && set.spots === this.run.roadWheels && i === this.lost[1]) this.drop(side, w);
        _m.compose(_p, _q, _s);
        for (const mesh of set.meshes) mesh.setMatrixAt(i + s * set.spots.length, _m);
      });
      for (const mesh of set.meshes) mesh.instanceMatrix.needsUpdate = true;
    }
    for (const set of this.arms) {
      const [dy, dz] = set.from;
      set.spots.forEach((w, i) => {
        _q.setFromAxisAngle(_x, Math.atan2(dy, dz) - Math.atan2(dy - this.travel[s][set.near[i]], dz));
        _p.set(x + side * (w.dx ?? 0), w.y + dy, w.z + dz);
        _m.compose(_p, _q, _s);
        for (const mesh of set.meshes) mesh.setMatrixAt(i + s * set.spots.length, _m);
      });
      for (const mesh of set.meshes) mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private drop(side: number, w: WheelSpot) {
    _p.set(side * (this.gauge / 2 + w.r + 0.75), w.y - w.r + this.travel[side > 0 ? 0 : 1][0] + this.thick * 0.3, w.z + 0.35);
    _q.setFromAxisAngle(_z, (side * Math.PI) / 2 - 0.06);
  }
  reset() {
    this.broken[0] = this.broken[1] = false;
    this.lost = null;
    this.shown[0] = this.shown[1] = null;
    this.travel[0].fill(0);
    this.travel[1].fill(0);
    this.spin[0] = this.spin[1] = 0;
    this.phase[0] = this.phase[1] = 0;
    this.helm = 0;
  }
  rest(at: THREE.Matrix4, lost: Slump['wheel']) {
    const n = this.run.roadWheels.length;
    this.lost = lost && [lost[0], lost[1] % n];
    for (const s of [0, 1]) this.run.roadWheels.forEach((w, i) => {
      _p.set((s === 0 ? 1 : -1) * (this.gauge / 2), 0, w.z).applyMatrix4(at);
      this.travel[s][i] = clamp(this.travel[s][i] - _p.y, -0.14, 0.17);
    });
    this.shown[0] = this.shown[1] = null;
  }
  private belt(s: number, v: number) {
    const x = (s === 0 ? 1 : -1) * (this.gauge / 2), N = this.samples.length, jit = Math.min(Math.abs(v) * 0.004, 0.03);
    for (let i = 0; i < this.count; i++) {
      const f = ((((i * this.pitch - this.phase[s]) / (this.pitch * this.count)) % 1) + 1) % 1;
      const k = f * N, k0 = Math.floor(k) % N, a = this.samples[k0], b = this.samples[(k0 + 1) % N], t = k - Math.floor(k);
      let y = a.y + (b.y - a.y) * t;
      const z = a.z + (b.z - a.z) * t;
      if (a.bottom) y += this.liftAt(s, z);
      if (a.top) y += Math.sin(i * 1.7 + this.spin[s] * 9) * jit * a.top;
      _p.set(x, y, z);
      _q.setFromAxisAngle(_x, -(a.a + wrapPi(b.a - a.a) * t));
      _m.compose(_p, _q, _s);
      for (const mesh of this.links) mesh.setMatrixAt(i + s * this.count, _m);
    }
  }
  private shed(s: number) {
    const w = this.run.roadWheels, y = Math.min(...w.map((r, i) => r.y - r.r + this.travel[s][i])) - (this.run.linkOffset ?? 0.03);
    const front = Math.max(...w.map((r) => r.z)) + 0.1, x = (s === 0 ? 1 : -1) * (this.gauge / 2), n = Math.floor(this.count * 0.86);
    for (let i = 0; i < this.count; i++) {
      const d = i * this.pitch, out = Math.max(0, d - (front - Math.min(...w.map((r) => r.z))));
      _p.set(x + Math.sin(out * 0.9 + s) * out * 0.09, y + (i % 7 === 0 ? 0.012 : 0), front - d * 0.995);
      _q.setFromAxisAngle(_x, i === n - 1 ? 0.5 : Math.PI);
      if (i < n) _m.compose(_p, _q, _s); else _m.copy(GONE);
      for (const mesh of this.links) mesh.setMatrixAt(i + s * this.count, _m);
    }
  }
  get sets(): { mesh: THREE.InstancedMesh; src: THREE.BufferGeometry }[] {
    return [...this.wheelSets, ...this.arms].flatMap((w) => w.meshes).concat(this.links).map((mesh) => ({ mesh, src: (mesh.userData.src ?? mesh.geometry) as THREE.BufferGeometry }));
  }
  prepare() { for (const w of [...this.wheelSets, ...this.arms]) for (const m of w.meshes) shape((m.userData.src ??= m.geometry) as THREE.BufferGeometry, 1); }
  show(step: number, casts: boolean) {
    this.step = step;
    this.shown[0] = this.shown[1] = null;
    for (const m of this.links) { m.visible = step < 1; m.castShadow = casts; }
    for (const m of this.farLinks) { m.visible = step === 1; m.castShadow = casts; }
    for (const w of [...this.wheelSets, ...this.arms]) for (const m of w.meshes) {
      const src = (m.userData.src ??= m.geometry) as THREE.BufferGeometry;
      m.visible = step < 2;
      m.castShadow = casts;
      if (step < 2) m.geometry = shape(src, step);
    }
  }
  update(state: VehicleState, root: THREE.Object3D, dt: number, detailed: boolean, height?: (x: number, z: number) => number) {
    if (this.step > 1) return;
    let moved = false;
    const turned = this.steer(state, dt);
    for (let s = 0; s < 2; s++) {
      const broken = this.broken[s], v = s === 0 ? state.trackL : state.trackR;
      this.spin[s] = (this.spin[s] + v * dt) % this.mesh.wrap;
      this.phase[s] = (((this.phase[s] + v * dt) % this.pitch) + this.pitch) % this.pitch;
      let stir = turned || Math.abs(v * dt) > 1e-6 || this.shown[s] !== broken;
      if (height && detailed) {
        const x = (s === 0 ? 1 : -1) * (this.gauge / 2);
        this.run.roadWheels.forEach((w, i) => {
          _p.set(x, this.links.length ? 0 : w.y - w.r, w.z).applyMatrix4(root.matrixWorld);
          const lift = clamp(height(_p.x, _p.z) - _p.y, -0.14, 0.16), old = this.travel[s][i];
          this.travel[s][i] = damp(old, lift, 16, dt);
          if (Math.abs(this.travel[s][i] - old) > 2e-4) stir = true;
        });
      }
      if (!stir) continue;
      moved = true;
      this.wheels(s);
      if (!this.links.length) { this.shown[s] = broken; continue; }
      if (!broken) this.belt(s, v);
      else if (this.shown[s] !== broken) this.shed(s);
      this.shown[s] = broken;
    }
    if (moved) for (const mesh of this.links) mesh.instanceMatrix.needsUpdate = true;
  }
  private liftAt(s: number, z: number) {
    const w = this.run.roadWheels;
    let lo = -1, hi = -1;
    for (let i = 0; i < w.length; i++) {
      if (w[i].z <= z && (lo < 0 || w[i].z > w[lo].z)) lo = i;
      if (w[i].z >= z && (hi < 0 || w[i].z < w[hi].z)) hi = i;
    }
    if (lo < 0) lo = hi;
    if (hi < 0) hi = lo;
    const a = w[lo], b = w[hi], t = b.z - a.z > 1e-4 ? (z - a.z) / (b.z - a.z) : 0;
    return this.travel[s][lo] * (1 - t) + this.travel[s][hi] * t;
  }
}
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);

export class Rig implements VehicleRig {
  readonly root = new THREE.Group();
  readonly def: VehicleDef;
  private readonly hull = new THREE.Group();
  private readonly turret = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly barrel = new THREE.Group();
  private readonly cockpit = new THREE.Group();
  private readonly nodes: { def: AnimatedNode; obj: THREE.Group }[] = [];
  private running: Running | null = null;
  private readonly model: VehicleModel;
  private readonly coats = new Map<string, Materials>();
  private readonly scars = new Map<string, Scars>();
  private readonly burns: [THREE.Vector4, THREE.Vector4] = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  private readonly tubes: readonly number[];
  private tornMask = 0;
  private readonly trackLIdx: number;
  private readonly trackRIdx: number;
  private readonly solid: { src: THREE.BufferGeometry; mat: string; into: THREE.Object3D; coat: Coat }[] = [];
  private readonly life: Life = new THREE.Vector4(0.2 + Math.random() * 0.22, 0.25 + Math.random() * 0.25, Math.random() * 0.2, 0.6);
  private readonly seed = new THREE.Vector3(Math.random() * 31, Math.random() * 31, Math.random() * 31);
  private readonly spent = new THREE.Vector2();
  private readonly climate: Climate;
  private kick = 0;
  private kickV = 0;
  private flapped = false;
  private wreck: string | null = null;
  private age = 0;
  private readonly embers = new THREE.Vector4();
  private readonly singed = new THREE.Vector4();
  private slump: Slump | null = null;
  private readonly toss = { v: new THREE.Vector3(), w: new THREE.Vector3(), active: false };
  private first = false;
  private readonly animator: ReturnType<NonNullable<VehicleModel['animate']>> | null;
  private readonly men: { man: Man; crewIdx: number }[];
  private readonly dressing: Dressing;
  private readonly fine: { mesh: THREE.Mesh; src: THREE.BufferGeometry; loose: boolean; whole: boolean }[] = [];
  private readonly coarse: { mesh: THREE.Mesh; geo: readonly [THREE.BufferGeometry, THREE.BufferGeometry] }[] = [];
  private readonly shades: THREE.Mesh[] = [];
  private step = -1;
  private crisp = false;

  constructor(def: VehicleDef, model: VehicleModel, look?: VehicleLook, climate = theatre.climate) {
    this.def = def;
    this.climate = climate;
    this.tubes = def.kind === 'ground' ? barrelModules(def) : [];
    this.trackLIdx = def.kind === 'ground' ? def.modules.findIndex((m) => m.type === 'track_l') : -1;
    this.trackRIdx = def.kind === 'ground' ? def.modules.findIndex((m) => m.type === 'track_r') : -1;
    this.root.add(this.hull);
    if (def.kind === 'ground') {
      this.turret.position.set(...def.turret.pivot);
      this.gun.position.set(...def.gun.pivot);
      this.hull.add(this.turret);
      this.turret.add(this.gun);
      this.gun.add(this.barrel);
    }
    this.model = model;
    const zones: [Zone, THREE.Group, PartGeo | undefined][] = [
      ['hull', this.hull, model.groups.get('hull')], ['turret', this.turret, model.groups.get('turret')],
      ['gun', this.gun, model.groups.get('gun')], ['gun', this.barrel, model.groups.get('barrel')], ['hull', this.cockpit, model.cockpit],
    ];
    for (const [zone, into, parts] of zones) {
      this.dress(into, () => { meshes(parts, this.mats(zone, false), into); }, zone);
      if (into !== this.cockpit) parts?.forEach((src, mat) => { this.solid.push({ src, mat, into, coat: zone }); });
    }
    this.cockpit.visible = false;
    this.root.add(this.cockpit);
    for (const [i, n] of (model.nodes ?? []).entries()) {
      const obj = new THREE.Group();
      obj.position.set(...n.pivot);
      const zone: Zone = n.group === 'barrel' ? 'gun' : n.group, own: Coat = def.kind === 'ground' ? `${zone}:${i}` : zone;
      this.dress(obj, () => { meshes(n.parts, this.mats(own, false), obj); }, own);
      if (n.name !== 'crew') n.parts.forEach((src, mat) => { this.solid.push({ src, mat, into: obj, coat: own }); });
      ({ hull: this.hull, turret: this.turret, gun: this.gun, barrel: this.barrel })[n.group].add(obj);
      this.nodes.push({ def: n, obj });
    }
    if (def.kind === 'ground' && model.running) this.dress(this.hull, () => { this.running = new Running(model.running!, def, this.mats('running', false), this.hull); }, 'running');
    this.animator = model.animate?.({ def, nodes: this.nodes, cockpit: this.cockpit }) ?? null;
    this.men = (model.men ?? []).map((seat) => {
      const man = new Man(seat, seat.seen === 'inside' && def.kind === 'air' && CABINS.has(def.id) ? def.id : undefined, () => this.step >= 0);
      (seat.seen === 'inside' ? this.cockpit : { hull: this.hull, turret: this.turret, gun: this.gun }[seat.group]).add(man.root);
      const crewIdx = seat.tag === undefined ? -1 : (def.crew ?? []).findIndex((c) => c.id === seat.tag);
      return { man, crewIdx };
    });
    this.root.userData.rig = this;
    this.dressing = new Dressing({ def, model, hull: this.hull, turret: this.turret, gun: this.gun });
    this.dressing.set(look);
  }
  enlist(crisp: boolean) {
    if (this.step >= 0) return;
    this.crisp = crisp;
    const s = stand(this.def, this.model), still = (o: THREE.Object3D) => { o.updateMatrix(); o.matrixAutoUpdate = false; };
    const take = (o: THREE.Object3D, loose: boolean) => {
      const art = o.children.some((c) => c.userData.look && !(c as THREE.Mesh).castShadow);
      for (const m of o.children) if (m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.userData.mat) { still(m); this.fine.push({ mesh: m, src: m.geometry, loose, whole: art && m.userData.mat === 'paint' }); }
    };
    for (const o of [this.hull, this.turret, this.gun, this.barrel]) take(o, false);
    for (const n of this.nodes) take(n.obj, n.def.name !== 'prop' && LOOSE.has(n.def.name));
    for (const f of this.fine) shape(f.src, f.loose ? 3 : 1);
    this.running?.prepare();
    if (this.model.charred) { const rest = this.model.charred(); stand(this.def, rest); for (const g of rest.groups.get('hull')!.values()) shape(g, 1); hollow(this.def, rest); }
    if (this.def.kind === 'ground') { tornStand(this.def, this.model, this.tubes); for (const p of tornBarrels(this.def, this.model, this.tubes)?.values() ?? []) shape(p, 1); }
    for (const [body, list] of s.far) for (const { mat, geo } of list) {
      const mats = this.mats(body, !!this.wreck), mesh = new THREE.Mesh(geo[0], mats[mat] ?? mats.paint);
      mesh.castShadow = mat !== 'mark';
      mesh.receiveShadow = true;
      Object.assign(mesh.userData, { mat, zone: body });
      still(mesh);
      this[body].add(mesh);
      this.coarse.push({ mesh, geo });
    }
    for (const [body, geo] of s.shade) {
      const mesh = new THREE.Mesh(geo, ghost);
      mesh.castShadow = true;
      still(mesh);
      this[body].add(mesh);
      this.shades.push(mesh);
    }
    this.pick();
    this.root.traverse((o) => { o.layers.enable(2); });
  }
  private burnDown(rest: VehicleModel) {
    const parts = rest.groups.get('hull')!, far = this.step < 0 ? null : stand(this.def, rest).far.get('hull');
    for (const m of this.hull.children) if (m instanceof THREE.Mesh) {
      const c = this.coarse.find((x) => x.mesh === m), mat = m.userData.mat as MatKey | undefined;
      if (m.userData.look) m.visible = false;
      else if (c) { c.geo = far?.find((x) => x.mat === mat)?.geo ?? c.geo; if (this.step > 1) m.geometry = c.geo[this.step - 2]; }
      else if (this.shades.includes(m)) m.geometry = hollow(this.def, rest);
      else if (mat) {
        const src = parts.get(mat) ?? new THREE.BufferGeometry(), f = this.fine.find((x) => x.mesh === m), e = this.solid.find((x) => x.into === this.hull && x.mat === mat);
        if (e) e.src = src;
        if (f) { f.src = src; m.geometry = parts.has(mat) ? shape(src, Math.min(Math.max(this.step, 0), 1)) : src; } else m.geometry = src;
      }
    }
  }
  private tear(def: GroundDef, s: VehicleState) {
    let mask = 0;
    for (let i = 0; i < this.tubes.length; i++) if ((s.modules[this.tubes[i]]?.hp ?? 1) <= 0) mask |= 1 << i;
    if (mask === this.tornMask) return;
    this.tornMask = mask;
    const out = this.tubes.filter((_, i) => (mask & (1 << i)) !== 0);
    const parts = tornBarrels(def, this.model, out) ?? this.model.groups.get('barrel'), far = out.length ? tornStand(def, this.model, out) : stand(def, this.model);
    for (const e of this.solid) if (e.into === this.barrel) e.src = parts?.get(e.mat as MatKey) ?? e.src;
    for (const m of this.barrel.children) if (m instanceof THREE.Mesh && m.userData.mat) {
      const src = parts?.get(m.userData.mat as MatKey), f = this.fine.find((x) => x.mesh === m);
      if (!src) continue;
      if (f) { f.src = src; m.geometry = shape(src, Math.min(Math.max(this.step, 0), 1)); } else m.geometry = src;
    }
    for (const c of this.coarse) if (c.mesh.userData.zone === 'gun') { c.geo = far.far.get('gun')?.find((x) => x.mat === c.mesh.userData.mat)?.geo ?? c.geo; if (this.step > 1) c.mesh.geometry = c.geo[this.step - 2]; }
    for (const m of this.shades) if (m.parent === this.gun) m.geometry = far.shade.get('gun') ?? m.geometry;
    const [tx, ty, tz] = def.turret.pivot, [gx, gy, gz] = def.gun.pivot;
    this.burns.forEach((b, k) => {
      const axes = out[k] === undefined ? [] : axesOf(def, out[k]);
      if (!axes.length) { b.w = 0; return; }
      const [x, y] = [0, 1].map((q) => axes.reduce((a, v) => a + v[q], 0) / axes.length) as [number, number], e = tornEnd(def, x, y), wide = Math.max(...axes.map((a) => Math.hypot(a[0] - x, a[1] - y)));
      b.set(tx + gx + e[0], ty + gy + e[1], tz + gz + e[2] - 0.05, 0.28 + def.gun.barrelRadius * 4 + wide);
    });
    if (out.length) this.scars.get('gun')?.heal((p) => p.z > tz + gz + tornEnd(def, 0, 0)[2] - 0.15);
  }
  private pick() {
    const step = this.first ? 0 : stepFor(Math.max(0, viewer.pos.distanceTo(this.root.position) - Math.max(...this.def.dims) * 0.5), Math.max(0, this.step));
    if (step === this.step) return;
    this.step = step;
    const near = step < 2, own = step === 0 && this.crisp && !(this.wreck && this.model.charred);
    for (const f of this.fine) {
      f.mesh.visible = near || f.loose;
      if (f.mesh.visible) f.mesh.geometry = shape(f.src, f.whole && step === 1 ? 0 : f.loose ? step : Math.min(step, 1));
      f.mesh.castShadow = (own || (f.loose && step < 3)) && !(f.mesh.material as THREE.Material).transparent;
    }
    for (const c of this.coarse) { c.mesh.visible = !near; if (!near) c.mesh.geometry = c.geo[step - 2]; }
    for (const m of this.shades) m.visible = near && !own;
    this.running?.show(step, own);
    for (const s of this.scars.values()) s.detail(0.03 + (step > 0 ? CELLS[step - 1] : 0), !near);
    this.dressing.recede(!near);
  }
  setLook(look: VehicleLook | undefined, force = false) {
    const changed = this.dressing.set(look, force);
    if (changed) this.syncLayers();
    return changed;
  }
  private syncLayers() {
    const layer = this.occluded ? 1 : 0;
    this.root.traverse((o) => { o.layers.set(layer); o.layers.enable(2); });
  }
  rustle(dt: number) { this.dressing.rustle(dt); }

  private mats(zone: Coat, wreck: boolean) {
    const common = commonFor(this.def, this.model, wreck), air = this.def.kind === 'air', key = air ? `${wreck}` : `${zone}|${wreck}`;
    let m = this.coats.get(key);
    if (!m) {
      const paint = this.def.kind === 'ground' ? coat(this.def, this.model, wreck, zone.split(':')[0] as Zone, this.life, this.seed, this.spent, this.climate, this.scarsOf(zone), this.burns, zone.includes(':') ? this.singed : this.embers) : skinMaterial(this.def as AirDef, wreck, this.scarsOf(zone).uniforms());
      this.coats.set(key, m = { ...common, paint });
    }
    return m;
  }
  private scarsOf(zone: Coat) {
    const key = this.def.kind === 'air' || zone === 'running' ? 'hull' : zone;
    let s = this.scars.get(key);
    if (!s) this.scars.set(key, s = new Scars());
    return s;
  }
  struck(s: VehicleState, at: V3, dir: V3): Contact | null {
    if (this.model.reactive) this.shedTiles(s, this.model.reactive);
    const best = nothing(), back = _q.copy(s.quat).invert(), dHull = new THREE.Vector3(...dir).applyQuaternion(back).normalize(), oHull = new THREE.Vector3(...at).addScaledVector(dHull, -BEFORE_M);
    const gone = (surf: number) => { const t = Math.floor(surf + 0.5) >> 5; return t > 0 && (((t < 33 ? this.spent.x : this.spent.y) >>> ((t - 1) & 31)) & 1) === 1; };
    const o = new THREE.Vector3(), d = new THREE.Vector3(), to = new THREE.Matrix4(), both = this.wreck !== null;
    let part: (typeof this.solid)[number] | null = null, ride: Ride | null = null, from: THREE.BufferGeometry | null = null, place = new THREE.Matrix4();
    best.t = BEFORE_M + AFTER_M;
    const within = (into: THREE.Object3D): THREE.Matrix4 | null => {
      const m = new THREE.Matrix4();
      for (let p: THREE.Object3D | null = into; p && p !== this.root; p = p.parent) { if (!p.visible && p !== this.hull) return null; p.updateMatrix(); m.premultiply(p.matrix); }
      return m;
    };
    let last: THREE.Object3D | null = null, m: THREE.Matrix4 | null = null;
    for (const e of this.solid) {
      if (THIN.has(e.mat)) continue;
      if (e.into !== last) {
        last = e.into;
        m = within(e.into);
        if (m) { to.copy(m).invert(); o.copy(oHull).applyMatrix4(to); d.copy(dHull).transformDirection(to); }
      }
      if (m && meet(e.src, o, d, 0, best, both, this.model.reactive ? gone : undefined)) { part = e; from = e.src; place = m; }
    }
    if (this.running) {
      const at0 = within(this.hull)!, box = new THREE.Matrix4(), inv = new THREE.Matrix4(), c = new THREE.Vector3();
      for (const { mesh, src } of this.running.sets) {
        if (!src.boundingSphere) src.computeBoundingSphere();
        const r = src.boundingSphere!.radius;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, box);
          if (Math.abs(box.determinant()) < 1e-6) continue;
          box.premultiply(at0);
          c.copy(src.boundingSphere!.center).applyMatrix4(box).sub(oHull);
          const along = c.dot(dHull);
          if (along < -r || along > best.t + r || c.lengthSq() - along * along > r * r) continue;
          inv.copy(box).invert();
          if (meet(src, o.copy(oHull).applyMatrix4(inv), d.copy(dHull).transformDirection(inv), 0, best, both)) { ride = { mesh, index: i }; part = null; from = src; place = box.clone(); }
        }
      }
    }
    if (!from) return null;
    const hit = oHull.clone().addScaledVector(dHull, best.t), nor = best.nor.clone().transformDirection(place), key = part ? part.coat : 'running', paint = part ? part.mat === 'paint' : ride!.mesh.userData.mat === 'paint';
    to.copy(place).invert();
    const p = hit.clone().applyMatrix4(to), n = best.nor.clone(), along = dHull.clone().transformDirection(to), hpos = from.getAttribute('hpos') as THREE.BufferAttribute | undefined;
    if (hpos) {
      p.set(0, 0, 0);
      for (const [i, w] of [[best.a, 1 - best.u - best.v], [best.b, best.u], [best.c, best.v]] as const) p.x += hpos.getX(i) * w, p.y += hpos.getY(i) * w, p.z += hpos.getZ(i) * w;
    } else if (part) p.add(this.origin(key));
    return {
      pos: hit.applyQuaternion(s.quat).add(s.pos), nor: nor.applyQuaternion(s.quat), off: best.t - BEFORE_M,
      mark: paint ? (shape: ScarShape) => { this.scarsOf(key).add(shape, p, n, along, ride); } : null,
    };
  }
  private origin(zone: Coat) {
    const at = new THREE.Vector3(), d = this.def;
    if (d.kind !== 'ground' || zone.startsWith('hull')) return at;
    at.set(...d.turret.pivot);
    return zone.startsWith('gun') ? at.add(_p.set(...d.gun.pivot)) : at;
  }
  private weather(s: VehicleState, dt: number) {
    const l = this.life, run = (Math.abs(s.trackL) + Math.abs(s.trackR)) * 0.5 * dt;
    l.x = clamp(l.x + run * (0.0002 + 0.0005 * air.wet + 0.0009 * air.puddles) - dt * 0.0012 * air.rain, 0.18, 1);
    l.y = clamp(l.y + run * 0.0004 * (1 - air.wet) + dt * 0.004 * air.dust - dt * 0.006 * air.rain, 0.12, 1);
    l.z = Math.max(0, l.z - dt * 0.002);
    l.w = damp(l.w, s.alive ? 1 : 0, 0.02, dt);
  }
  private shedTiles(s: VehicleState, tiles: readonly string[]) {
    let lo = 0, hi = 0;
    for (const i of eraIndices(s)) {
      const t = tiles.indexOf(this.def.plates[i].id);
      if (t >= 32) hi |= 1 << (t - 32); else if (t >= 0) lo |= 1 << t;
    }
    this.spent.set(lo >>> 0, hi >>> 0);
  }
  private dress(into: THREE.Object3D, build: () => void, zone: Coat) {
    const from = into.children.length;
    build();
    for (const o of into.children.slice(from)) if (o instanceof THREE.Mesh) o.userData.zone = zone;
  }
  update(s: VehicleState, step: number, height?: (x: number, z: number) => number) {
    const dt = Math.max(0, step);
    this.root.position.copy(s.pos);
    this.root.quaternion.copy(s.quat);
    this.root.updateWorldMatrix(false, false);
    if (this.step >= 0) this.pick();
    this.kickV += (-this.kick * 90 - this.kickV * 13) * dt;
    this.kick = Math.max(0, this.kick + this.kickV * dt);
    this.barrel.position.z = -this.kick;
    if (this.def.kind === 'ground') {
      this.weather(s, dt);
      if (this.model.reactive) this.shedTiles(s, this.model.reactive);
      this.tear(this.def, s);
      if (this.wreck && !this.slump) this.settle(s, this.def, this.wreck);
      if (this.wreck && this.model.charred && this.wreck !== 'drowned') { this.age += dt; charState(this.age, this.embers); charState(Math.min(this.age * 0.2, 7), this.singed).y = 0; }
      if (this.toss.active) this.stepToss(dt, s, height);
      else if (!this.slump) {
        this.turret.rotation.y = s.turretYaw;
        this.gun.rotation.x = -s.gunPitch;
      }
      if (this.running) {
        this.running.broken[0] = !!this.slump?.tracks[0] || (this.trackLIdx >= 0 && (s.modules[this.trackLIdx]?.hp ?? 1) <= 0);
        this.running.broken[1] = !!this.slump?.tracks[1] || (this.trackRIdx >= 0 && (s.modules[this.trackRIdx]?.hp ?? 1) <= 0);
        this.running.update(s, this.root, dt, !this.wreck, height);
      }
    }
    for (const { def: n, obj } of this.nodes) this.animate(n, obj, s, dt);
    this.animator?.(s, dt, this.first, this.wreck ? undefined : height);
    for (let i = 0; i < this.men.length; i++) {
      const { man, crewIdx } = this.men[i];
      man.update(s, dt, !this.wreck && s.alive && (man.seat.seen === undefined || (man.seat.seen === 'inside') === this.first) && (crewIdx < 0 || (s.crew[crewIdx]?.hp ?? 1) > 0) && (this.first || this.step < 2));
    }
    this.dressing.update(s, dt);
    for (const k of this.scars.values()) k.update(dt);
  }
  private fit(s: VehicleState, tag?: string) { return tag === undefined || (s.crew[(this.def.crew ?? []).findIndex((c) => c.id === tag)]?.hp ?? 1) > 0; }
  private droop(s: VehicleState) { return (this.def.kind === 'air' ? AIR_TRAITS[this.def.id].flaperon : 0) * (s.flaps ?? (s.gearDown ? 1 : 0)); }
  private animate(n: AnimatedNode, obj: THREE.Group, s: VehicleState, dt: number) {
    const turn = (a: number) => { obj.quaternion.setFromAxisAngle(_p.set(...n.axis), a); };
    switch (n.name) {
      case 'prop': obj.rotateOnAxis(_p.set(...n.axis), (s.alive ? n.gain * (0.35 + s.throttle) : 0) * dt); break;
      case 'propdisc': obj.visible = s.alive && s.throttle > 0.05; obj.rotateOnAxis(_p.set(...n.axis), 23 * dt); break;
      case 'radar': obj.rotateOnAxis(_p.set(...n.axis), s.alive ? n.gain * dt : 0); break;
      case 'elevator': turn(n.gain * s.stick.x); break;
      case 'aileron_l': turn(n.gain * s.stick.z - this.droop(s)); break;
      case 'aileron_r': turn(-n.gain * s.stick.z - this.droop(s)); break;
      case 'rudder': turn(n.gain * s.stick.y); break;
      case 'flap':
        if (s.flaps !== undefined) this.flapped = true;
        obj.visible = s.flaps !== undefined || !this.flapped;
        turn(n.gain * (s.flaps ?? (s.gearDown ? 1 : 0)));
        break;
      case 'gear': obj.visible = s.gearDown; break;
      case 'crew': obj.visible = !this.wreck && s.alive && this.fit(s, n.tag); break;
      case 'burner': {
        obj.visible = s.alive && s.afterburner;
        obj.scale.set(1, 1, 0.8 + Math.random() * 0.4);
        break;
      }
    }
  }
  recoil(weapon: number) {
    const w = this.def.weapons[weapon];
    if (!w || w.mount !== 'gun') return;
    this.kickV += w.kind === 'cannon' ? 7.5 : 1.6;
    this.life.z = Math.min(1, this.life.z + (w.kind === 'cannon' ? 0.07 : 0.01));
    this.dressing.recoil(w.kind === 'cannon' ? 1 : 0.12);
  }
  setWreck(cause: string, age = 0) {
    if (this.wreck) return false;
    this.wreck = cause;
    this.age = age;
    this.dressing.wreck();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.mat) return;
      const mats = this.mats((o.userData.zone as Coat | undefined) ?? 'hull', true);
      o.material = mats[o.userData.mat as MatKey] ?? mats.paint;
    });
    if (this.model.charred && cause !== 'drowned') { this.burnDown(this.model.charred()); if (this.step >= 0) { this.step = Math.max(this.step, 0) + 100; this.pick(); } }
    this.syncLayers();
    return true;
  }
  private settle(s: VehicleState, def: GroundDef, cause: string) {
    const at = this.slump = slump(s, def, cause);
    at.hull.decompose(this.hull.position, this.hull.quaternion, _s1);
    this.gun.rotation.x = at.gun;
    this.running?.rest(at.hull, at.wheel);
    if (!at.thrown) {
      this.turret.position.set(...def.turret.pivot).add(at.shift);
      this.turret.quaternion.setFromAxisAngle(_y, s.turretYaw).premultiply(at.turretTurn);
      return;
    }
    const r = Math.sin(s.pos.x * 12.9 + s.pos.z * 78.2);
    this.turret.rotation.y = s.turretYaw;
    this.toss.active = true;
    this.toss.v.set(r * 3, 11 + Math.abs(r) * 5, Math.cos(r * 9) * 3);
    this.toss.w.set(r * 3, 1.5, Math.cos(r * 5) * 4);
  }
  private stepToss(dt: number, s: VehicleState, height?: (x: number, z: number) => number) {
    this.toss.v.y -= 9.81 * dt;
    this.turret.position.addScaledVector(this.toss.v, dt);
    this.turret.rotation.x += this.toss.w.x * dt;
    this.turret.rotation.y += this.toss.w.y * dt;
    this.turret.rotation.z += this.toss.w.z * dt;
    this.turret.getWorldPosition(_p);
    const soil = height?.(_p.x, _p.z) ?? s.pos.y, ground = soil + this.lying();
    if (_p.y < ground && this.toss.v.y < 0) {
      this.turret.position.y += ground - _p.y;
      this.toss.v.multiplyScalar(0.3);
      this.toss.v.y *= -0.6;
      this.toss.w.multiplyScalar(0.35);
      if (this.toss.v.length() < 0.6) {
        this.toss.active = false;
        this.turret.rotation.x = Math.round(wrapPi(this.turret.rotation.x) / Math.PI) * Math.PI + 0.18;
        this.turret.rotation.z = 0.12;
        this.turret.getWorldPosition(_p);
        this.turret.position.y += soil + this.lying() - _p.y;
      }
    }
  }
  private lying() {
    const roof = Math.max(0.35, ...this.def.plates.flatMap((p) => (p.group === 'turret' ? p.verts.map((v) => v[1]) : []))), e = this.turret.matrixWorld.elements;
    return THREE.MathUtils.lerp(roof, 0.35, (e[5] + 1) / 2);
  }
  private occluded = false;
  setFirstPerson(on: boolean) {
    if (this.first === on) return;
    this.first = on;
    this.hull.visible = !on || (this.animator !== null && this.def.kind === 'air');
    this.cockpit.visible = on;
    if (this.step >= 0) this.pick();
  }
  setOccluded(on: boolean) {
    if (this.occluded === on) return;
    this.occluded = on;
    this.syncLayers();
  }
  muzzle(weapon: number, index: number, outPos: THREE.Vector3, outDir: THREE.Vector3) {
    const w = this.def.weapons[weapon];
    const p = w.muzzles[index % w.muzzles.length] ?? [0, 0, 0];
    const parent = w.mount === 'gun' || w.mount === 'coax' ? this.gun : this.hull;
    parent.updateWorldMatrix(true, false);
    outPos.set(...p).applyMatrix4(parent.matrixWorld);
    outDir.set(0, 0, 1).transformDirection(parent.matrixWorld);
  }
  reset(look?: VehicleLook): boolean {
    if (this.wreck && this.model.charred) return false;
    if (this.wreck) {
      this.wreck = null;
      this.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !o.userData.mat) return;
        const mats = this.mats((o.userData.zone as Coat | undefined) ?? 'hull', false);
        o.material = mats[o.userData.mat as MatKey] ?? mats.paint;
      });
    }
    if (this.tornMask !== 0 && this.def.kind === 'ground') {
      this.tornMask = 0;
      const parts = this.model.groups.get('barrel'), far = stand(this.def, this.model);
      for (const e of this.solid) if (e.into === this.barrel) e.src = parts?.get(e.mat as MatKey) ?? e.src;
      for (const m of this.barrel.children) if (m instanceof THREE.Mesh && m.userData.mat) {
        const src = parts?.get(m.userData.mat as MatKey), f = this.fine.find((x) => x.mesh === m);
        if (!src) continue;
        if (f) { f.src = src; m.geometry = shape(src, Math.min(Math.max(this.step, 0), 1)); } else m.geometry = src;
      }
      for (const c of this.coarse) if (c.mesh.userData.zone === 'gun') { c.geo = far.far.get('gun')?.find((x) => x.mat === c.mesh.userData.mat)?.geo ?? c.geo; if (this.step > 1) c.mesh.geometry = c.geo[this.step - 2]; }
      for (const m of this.shades) if (m.parent === this.gun) m.geometry = far.shade.get('gun') ?? m.geometry;
    }
    this.slump = null;
    this.toss.active = false;
    this.kick = this.kickV = this.age = 0;
    this.flapped = false;
    this.hull.position.set(0, 0, 0);
    this.hull.quaternion.identity();
    if (this.def.kind === 'ground') {
      this.turret.position.set(...this.def.turret.pivot);
      this.turret.rotation.set(0, 0, 0);
      this.gun.position.set(...this.def.gun.pivot);
      this.gun.rotation.set(0, 0, 0);
      this.barrel.position.set(0, 0, 0);
    }
    for (const { obj } of this.nodes) { obj.visible = true; obj.scale.set(1, 1, 1); obj.quaternion.identity(); }
    this.life.set(0.2 + Math.random() * 0.22, 0.25 + Math.random() * 0.25, Math.random() * 0.2, 0.6);
    this.seed.set(Math.random() * 31, Math.random() * 31, Math.random() * 31);
    this.spent.set(0, 0);
    this.burns[0].set(0, 0, 0, 0);
    this.burns[1].set(0, 0, 0, 0);
    this.embers.set(0, 0, 0, 0);
    this.singed.set(0, 0, 0, 0);
    for (const sc of this.scars.values()) sc.clear();
    this.running?.reset();
    this.setFirstPerson(false);
    this.occluded = false;
    this.dressing.reset(look);
    if (this.step >= 0) { this.step = 99; this.pick(); }
    this.syncLayers();
    return true;
  }
  dispose() {
    unregisterDynamicShadow(this.root);
    this.dressing.clear();
    for (const { man } of this.men) man.dispose();
    for (const m of this.coats.values()) m.paint.dispose();
    this.root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.root.removeFromParent();
  }
}
