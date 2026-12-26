import * as THREE from 'three';
import type { VehicleState } from '../../core/types/state.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { clamp, damp, wrapPi } from '../../core/math.ts';
import { releaseSteps, shape } from './lod.ts';
import type { PartGeo, RunningGear, WheelSpot } from './model.ts';
import type { Slump } from './slump.ts';
import { plainLink, trackLoop, type PathPoint } from './stand.ts';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0), _y = new THREE.Vector3(0, 1, 0), _z = new THREE.Vector3(0, 0, 1);
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);
const FLIP = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
interface LinkSample { y: number; z: number; a: number; bottom: boolean; top: number; }

export class Running {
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

  constructor(run: RunningGear, def: GroundDef, mats: Record<string, THREE.Material>, hull: THREE.Object3D) {
    this.run = run;
    this.gauge = def.running.gauge;
    this.thick = Math.max(...[...run.wheelGeo.values()].map((g) => { if (!g.boundingBox) g.computeBoundingBox(); return g.boundingBox!.max.x; }));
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
  release() { for (const w of [...this.wheelSets, ...this.arms]) for (const m of w.meshes) releaseSteps((m.userData.src ?? m.geometry) as THREE.BufferGeometry); }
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
