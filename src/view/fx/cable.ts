import * as THREE from 'three';
import { registerDynamicShadow, unregisterDynamicShadow } from '../env/sky/csm.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { GameMap } from '../../world/map.ts';
import { paintMaterial } from '../vehicles/kit.ts';

const NODES = 34, SIDES = 12, EYE = 14, EYE_SIDES = 8, R = 0.016, EYE_R = 0.075, STEEL = 3, G = 9.81, STEP = 1 / 120, MAX_STEPS = 6, PASSES = 14;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _t = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();

export class Rope {
  readonly p = new Float32Array(NODES * 3);
  private readonly old = new Float32Array(NODES * 3);
  private left = 0;
  private fresh = true;
  private readonly map: Pick<GameMap, 'height'>;
  constructor(map: Pick<GameMap, 'height'>) { this.map = map; }
  step(dt: number, a: THREE.Vector3, b: THREE.Vector3, length: number) {
    const { p, old } = this, last = (NODES - 1) * 3, jump = Math.hypot(p[0] - a.x, p[1] - a.y, p[2] - a.z) > 4;
    if (this.fresh || jump) {
      this.fresh = false;
      const slack = Math.sqrt(Math.max(0, length * length - a.distanceToSquared(b))) / 2;
      for (let i = 0; i < NODES; i++) { const t = i / (NODES - 1), o = i * 3; p[o] = a.x + (b.x - a.x) * t; p[o + 2] = a.z + (b.z - a.z) * t; p[o + 1] = Math.max(a.y + (b.y - a.y) * t - slack * 4 * t * (1 - t), this.map.height(p[o], p[o + 2], a.y + 1) + R); }
      old.set(p);
      this.left = STEP * MAX_STEPS;
    }
    this.left = Math.min(this.left + dt, STEP * MAX_STEPS);
    const rest = length / (NODES - 1), tight = Math.min(1, Math.max(0, 1 - (1 - a.distanceTo(b) / length) / 0.004)) * 0.6;
    while (this.left >= STEP) {
      this.left -= STEP;
      for (let i = 1; i < NODES - 1; i++) {
        const o = i * 3, soil = this.map.height(p[o], p[o + 2], Math.max(p[o + 1], Math.min(a.y, b.y) - 1.5) + 0.8) + R, lies = p[o + 1] < soil + 0.004, k = lies ? 0.72 : 0.994;
        for (let q = 0; q < 3; q++) { const v = (p[o + q] - old[o + q]) * k; old[o + q] = p[o + q]; p[o + q] += v; }
        p[o + 1] -= G * STEP * STEP;
        if (p[o + 1] < soil) p[o + 1] = soil;
      }
      for (let n = 0; n < PASSES; n++) {
        p[0] = a.x; p[1] = a.y; p[2] = a.z; p[last] = b.x; p[last + 1] = b.y; p[last + 2] = b.z;
        for (let i = n & 1 ? NODES - 2 : 0, to = n & 1 ? -1 : 1; i >= 0 && i < NODES - 1; i += to) {
          const o = i * 3, x = p[o + 3] - p[o], y = p[o + 4] - p[o + 1], z = p[o + 5] - p[o + 2], l = Math.hypot(x, y, z) || 1e-6, e = (l - rest) / l;
          const f = e > 0 ? e : e * 0.12, wa = i === 0 ? 0 : i === NODES - 2 ? 1 : 0.5, wb = 1 - wa;
          p[o] += x * f * wa; p[o + 1] += y * f * wa; p[o + 2] += z * f * wa;
          p[o + 3] -= x * f * wb; p[o + 4] -= y * f * wb; p[o + 5] -= z * f * wb;
        }
      }
      p[0] = a.x; p[1] = a.y; p[2] = a.z; p[last] = b.x; p[last + 1] = b.y; p[last + 2] = b.z;
      for (let i = 1; i < NODES - 1; i++) { const o = i * 3, soil = this.map.height(p[o], p[o + 2], Math.max(p[o + 1], Math.min(a.y, b.y) - 1.5) + 0.8) + R; if (p[o + 1] < soil) p[o + 1] = soil; }
      if (tight > 0) for (let i = 1; i < NODES - 1; i++) { const o = i * 3, t = i / (NODES - 1); p[o] += (a.x + (b.x - a.x) * t - p[o]) * tight; p[o + 1] += (a.y + (b.y - a.y) * t - p[o + 1]) * tight; p[o + 2] += (a.z + (b.z - a.z) * t - p[o + 2]) * tight; }
    }
  }
}

const RINGS = NODES * 2 - 1, TUBE = RINGS * (SIDES + 1), LOOP = (EYE + 1) * (EYE_SIDES + 1), CLAMP = 2 * (SIDES + 1), VERTS = TUBE + 2 * (LOOP + CLAMP);
function grid(idx: number[], base: number, rows: number, cols: number) {
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++) { const a = base + i * cols + j, b = a + cols; idx.push(a, a + 1, b, a + 1, b + 1, b); }
}
class Cable {
  readonly rope: Rope;
  readonly mesh: THREE.Mesh;
  seen = 0;
  private readonly pos = new Float32Array(VERTS * 3);
  private readonly nor = new Float32Array(VERTS * 3);
  constructor(map: GameMap, mat: THREE.Material) {
    this.rope = new Rope(map);
    const g = new THREE.BufferGeometry(), idx: number[] = [], edge = new Float32Array(VERTS).fill(0.35), surf = new Float32Array(VERTS).fill(STEEL + 0.25);
    grid(idx, 0, RINGS, SIDES + 1);
    for (let e = 0; e < 2; e++) { const o = TUBE + e * (LOOP + CLAMP); grid(idx, o, EYE + 1, EYE_SIDES + 1); grid(idx, o + LOOP, 2, SIDES + 1); edge.fill(0.8, o + LOOP, o + LOOP + CLAMP); }
    for (const [name, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['edge', edge, 1], ['surf', surf, 1]] as const) g.setAttribute(name, new THREE.BufferAttribute(a, n));
    g.setIndex(idx);
    (g.getAttribute('position') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    (g.getAttribute('normal') as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(2);
  }
  private put(i: number, at: THREE.Vector3, x: number, y: number, z: number, r: number) {
    this.pos[i * 3] = at.x + x * r; this.pos[i * 3 + 1] = at.y + y * r; this.pos[i * 3 + 2] = at.z + z * r;
    this.nor[i * 3] = x; this.nor[i * 3 + 1] = y; this.nor[i * 3 + 2] = z;
  }
  private at(t: number, out: THREE.Vector3) {
    const p = this.rope.p, i = Math.min(NODES - 2, Math.floor(t)), f = t - i, g = (k: number, q: number) => p[Math.min(NODES - 1, Math.max(0, k)) * 3 + q], c = (q: number) => {
      const [a, b, d, e] = [g(i - 1, q), g(i, q), g(i + 1, q), g(i + 2, q)];
      return b + 0.5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a)));
    };
    return out.set(c(0), c(1), c(2));
  }
  draw() {
    _n.set(0, 1, 0);
    const mid = this.mesh.position.set(this.rope.p[0], this.rope.p[1], this.rope.p[2]);
    for (let k = 0; k < RINGS; k++) {
      this.at(Math.max(0, k / 2 - 0.02), _a); this.at(Math.min(NODES - 1, k / 2 + 0.02), _b);
      _t.copy(_b).sub(_a).normalize();
      _n.addScaledVector(_t, -_n.dot(_t));
      if (_n.lengthSq() < 1e-4) _n.set(_t.y, _t.z, _t.x).addScaledVector(_t, -(_t.y * _t.x + _t.z * _t.y + _t.x * _t.z));
      _n.normalize();
      _m.crossVectors(_t, _n);
      this.at(k / 2, _c).sub(mid);
      for (let j = 0; j <= SIDES; j++) {
        const w = (j / SIDES) * 6.2832 + k * 0.9, x = Math.cos(w), y = Math.sin(w);
        this.put(k * (SIDES + 1) + j, _c, _n.x * x + _m.x * y, _n.y * x + _m.y * y, _n.z * x + _m.z * y, R * (j % 2 ? 0.84 : 1.06));
      }
    }
    for (const e of [0, 1]) this.eye(e, mid);
    const g = this.mesh.geometry;
    g.getAttribute('position').needsUpdate = g.getAttribute('normal').needsUpdate = true;
  }
  private eye(e: number, mid: THREE.Vector3) {
    const base = TUBE + e * (LOOP + CLAMP), end = e ? NODES - 1 : 0;
    this.at(end, _c).sub(mid);
    this.at(e ? end - 0.6 : 0.6, _t).sub(mid).sub(_c).normalize();
    _n.set(0, 1, 0).addScaledVector(_t, -_t.y);
    if (_n.lengthSq() < 0.02) _n.set(1, 0, 0).addScaledVector(_t, -_t.x);
    _n.normalize();
    _m.crossVectors(_t, _n);
    _d.copy(_c).addScaledVector(_t, EYE_R * 0.75);
    for (let i = 0; i <= EYE; i++) {
      const w = (i / EYE) * 6.2832, long = Math.cos(w) * EYE_R * 1.25, up = Math.sin(w) * EYE_R * (1 - 0.35 * Math.max(0, Math.cos(w)));
      _a.copy(_d).addScaledVector(_t, long).addScaledVector(_n, up);
      _b.set(0, 0, 0).addScaledVector(_t, Math.cos(w)).addScaledVector(_n, Math.sin(w)).normalize();
      for (let j = 0; j <= EYE_SIDES; j++) { const q = (j / EYE_SIDES) * 6.2832, x = Math.cos(q), y = Math.sin(q); this.put(base + i * (EYE_SIDES + 1) + j, _a, _b.x * x + _m.x * y, _b.y * x + _m.y * y, _b.z * x + _m.z * y, R * 0.95); }
    }
    for (let k = 0; k < 2; k++) for (let j = 0; j <= SIDES; j++) {
      const q = (j / SIDES) * 6.2832, x = Math.cos(q), y = Math.sin(q);
      _a.copy(_d).addScaledVector(_t, EYE_R * 1.2 + k * 0.13);
      this.put(base + LOOP + k * (SIDES + 1) + j, _a, _n.x * x + _m.x * y, _n.y * x + _m.y * y, _n.z * x + _m.z * y, R * 1.9);
    }
  }
}

export class Cables {
  readonly group = new THREE.Group();
  readonly material = paintMaterial({ base: 0, camo: [0, 0], dirt: 0.5, wear: 1 });
  private readonly live = new Map<number, Cable>();
  private readonly idle: Cable[] = [];
  private tick = 0;
  private readonly map: GameMap;
  constructor(map: GameMap) { this.map = map; registerDynamicShadow(this.group); }
  update(dt: number, vehicles: ReadonlyMap<number, VehicleState>) {
    this.tick++;
    for (const v of vehicles.values()) {
      const tow = v.tow, o = tow && vehicles.get(tow.otherId);
      if (!tow || !o) continue;
      let c = this.live.get(v.id);
      if (!c) {
        c = this.idle.pop() ?? new Cable(this.map, this.material);
        this.live.set(v.id, c);
        this.group.add(c.mesh);
      }
      c.seen = this.tick;
      c.rope.step(dt, _a.set(...tow.mine).applyQuaternion(v.quat).add(v.pos), _b.set(...tow.theirs).applyQuaternion(o.quat).add(o.pos), tow.lengthM);
      c.draw();
    }
    for (const [id, c] of this.live) if (c.seen !== this.tick) { this.live.delete(id); c.mesh.removeFromParent(); this.idle.push(c); }
  }
  dispose() { unregisterDynamicShadow(this.group); for (const c of [...this.live.values(), ...this.idle]) c.mesh.geometry.dispose(); this.material.dispose(); }
}
