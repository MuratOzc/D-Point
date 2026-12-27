import * as THREE from 'three';
import { layGun } from '../../core/math.ts';
import { groundMount } from '../../core/mount.ts';
import type { ArmorPlate, PartGroup } from '../../core/types/armour.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { Hands } from '../gpu/hands.ts';
import { letGo } from '../gpu/send.ts';
import { withoutPaint } from '../vehicles/air/skins.ts';
import { tornEnd } from '../vehicles/burst.ts';
import { loadMen, menReady } from '../men/stock.ts';
import { createRig } from '../vehicles/index.ts';
import { Packed } from '../vehicles/made/numbers.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { inkMaterial, shellMaterial } from './drafting.ts';
import { figure } from './figures.ts';
import { GROUPS, bench, geometryOf, machinesOf, pressed, winged, type FurnishJob, type Machines } from './furnish.ts';
import { whenIdle } from './gpu.ts';
import { MAX_PARTS } from './shapes.ts';

const HIDE = new Set(['blur', 'burn', 'glow', 'propdisc', 'rim']);
export function stillState(def: VehicleDef, y = 0): VehicleState {
  return {
    id: 0, defId: def.id, playerId: '', name: '', bot: false, team: 'blue', alive: true, bornAt: 0, diedAt: 0, deathCause: null,
    pos: new THREE.Vector3(0, y, 0), quat: new THREE.Quaternion(), vel: new THREE.Vector3(), angVel: new THREE.Vector3(),
    turretYaw: 0, gunPitch: 0, trackL: 0, trackR: 0, rpm: 0, gear: 0, grounded: true, spread: 0,
    throttle: 0, afterburner: false, gLoad: 1, aoa: 0, stick: new THREE.Vector3(), gearDown: false, gEffect: 0, flares: 0,
    weapons: [], activeWeapon: 0, crew: def.crew.map(() => ({ hp: 1, max: 1 })), modules: def.modules.map((m) => ({ hp: m.hp, max: m.hp })),
    fire: 0, repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 0, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
}

const hulls = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The numbers of the model under attributes of its own: it can leave the graphics card while the hangar still draws the model. */
function hullOf(src: THREE.BufferGeometry): THREE.BufferGeometry {
  let g = hulls.get(src);
  if (g) return g;
  const own = (a: THREE.BufferAttribute) => (a instanceof Packed ? a.twin() : new THREE.BufferAttribute(a.array, a.itemSize, a.normalized));
  hulls.set(src, g = new THREE.BufferGeometry());
  for (const name of ['position', 'normal']) g.setAttribute(name, own(src.getAttribute(name) as THREE.BufferAttribute));
  if (src.index) g.setIndex(own(src.index));
  g.boundingSphere = src.boundingSphere ?? (src.computeBoundingSphere(), src.boundingSphere);
  hulls.set(g, g);
  return g;
}

export class Subject {
  readonly def: VehicleDef;
  readonly shell = new THREE.Scene();
  readonly inner = new THREE.Scene();
  readonly parts: THREE.Vector4[] = Array.from({ length: MAX_PARTS }, () => new THREE.Vector4());
  readonly frames: Record<PartGroup, THREE.Group> = { hull: new THREE.Group(), turret: new THREE.Group(), gun: new THREE.Group() };
  readonly plates = new Map<string, ArmorPlate>();
  readonly blob: THREE.Vector4;
  private readonly rig: VehicleRig;
  private readonly still: VehicleState;
  private readonly rigTurret: THREE.Object3D | null;
  private readonly skins: THREE.Mesh[] = [];
  wings: Float32Array | null;
  furnished = false;
  private manned = false;
  gone = false;

  constructor(id: VehicleId) {
    const def = this.def = getDef(id);
    this.rig = withoutPaint(() => createRig(id));
    this.still = stillState(def);
    this.rig.update(this.still, 0);
    this.rigTurret = (this.rig as unknown as { turret?: THREE.Object3D }).turret ?? null;
    this.shell.add(this.rig.root);
    this.rig.root.getObjectsByProperty('name', 'man').forEach((o) => { o.removeFromParent(); });
    this.shell.matrixWorldAutoUpdate = this.inner.matrixWorldAutoUpdate = true;
    this.rig.root.updateMatrixWorld(true);
    this.rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) { if (o instanceof THREE.Light || o instanceof THREE.Points || o instanceof THREE.Sprite) o.visible = false; return; }
      const key = String(o.userData.mat ?? 'paint');
      if (HIDE.has(key)) { o.visible = false; return; }
      o.material = shellMaterial(key);
      o.castShadow = o.receiveShadow = false;
      this.skins.push(o);
    });
    for (const p of def.plates) this.plates.set(p.id, p);
    const { hull, turret, gun } = this.frames;
    if (def.kind === 'ground') { turret.position.set(...def.turret.pivot); gun.position.set(...def.gun.pivot); }
    this.inner.add(hull);
    hull.add(turret);
    turret.add(gun);
    this.wings = winged(def) ? this.skin() : null;
    const [w, , l] = def.dims;
    this.blob = new THREE.Vector4(0, 0, w * 0.5, l * 0.5);
    this.pose(0, 0);
  }

  /** The machines come first: a shot barrel is looked for in the first mesh of the gun. */
  furnish(machines?: Machines) {
    if (this.furnished) return;
    this.furnished = true;
    this.hang(machines ?? machinesOf(this.def, this.wings));
    this.wings = null;
  }
  man() {
    if (this.manned) return;
    this.manned = true;
    if (!menReady()) { void loadMen().then(() => { if (!this.gone) this.seat(); }, () => {}); return; }
    this.seat();
  }
  private seat() {
    const b = bench();
    this.def.crew.forEach((c, i) => { b[c.group].part = i; figure(b[c.group], this.def, c, i); });
    this.hang(pressed(b));
    this.inner.updateMatrixWorld(true);
  }
  private hang(all: Machines) {
    for (const g of GROUPS) {
      const plain = all[g];
      if (!plain) continue;
      const geo = geometryOf(plain);
      for (const [name, a] of Object.entries(geo.attributes)) if (g !== 'gun' || (name !== 'position' && name !== 'part')) letGo(a as THREE.BufferAttribute);
      letGo(geo.index!);
      const mesh = new THREE.Mesh(geo, inkMaterial);
      mesh.frustumCulled = false;
      this.frames[g].add(mesh);
    }
  }
  private skin(): Float32Array {
    const out: number[] = [], v = new THREE.Vector3();
    this.rig.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o.userData.mat !== 'paint' || !o.visible) return;
      const g = o.geometry as THREE.BufferGeometry, p = g.getAttribute('position'), idx = g.index, n = idx ? idx.count : p.count;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(p as THREE.BufferAttribute, idx ? idx.getX(i) : i).applyMatrix4(o.matrixWorld); out.push(v.x, v.y, v.z); }
    });
    return new Float32Array(out);
  }

  pose(turretYaw: number, gunPitch: number, toss = 0) {
    const { def, still, frames } = this;
    still.turretYaw = turretYaw;
    still.gunPitch = gunPitch;
    this.rig.update(still, 0);
    for (const m of this.skins) m.geometry = hullOf(m.geometry);
    if (def.kind === 'ground') {
      const [x, y, z] = def.turret.pivot;
      for (const t of [frames.turret, this.rigTurret]) if (t) {
        t.position.set(x + toss * 0.12, y + toss, z - toss * 0.1);
        t.rotation.set(-toss * 0.16, turretYaw + toss * 0.14, toss * 0.2);
      }
      frames.gun.rotation.x = -layGun(groundMount(def), gunPitch, frames.gun.position);
    }
    this.shell.updateMatrixWorld(true);
    this.inner.updateMatrixWorld(true);
  }
  toHull(group: PartGroup, p: V3, out = new THREE.Vector3()) {
    return out.set(p[0], p[1], p[2]).applyMatrix4(this.frames[group].matrixWorld);
  }
  setPart(i: number, damage: number, flash: number, dim: number, hidden = false) {
    if (i < MAX_PARTS) this.parts[i].set(damage, flash, dim, hidden ? 1 : 0);
    const m = this.def.modules[i - this.def.crew.length], own = this.still.modules[i - this.def.crew.length];
    if (own && (m?.type === 'barrel' || m?.type === 'track_l' || m?.type === 'track_r')) {
      const hp = damage >= 1 ? 0 : own.max;
      if (own.hp !== hp && m.type === 'barrel') this.shorten(i, hp <= 0);
      own.hp = hp;
    }
  }
  private shorten(slot: number, broken: boolean) {
    const mesh = this.frames.gun.children[0], { def } = this;
    if (!(mesh instanceof THREE.Mesh) || def.kind !== 'ground') return;
    const g = mesh.geometry as THREE.BufferGeometry, pos = g.getAttribute('position') as THREE.BufferAttribute, part = g.getAttribute('part'), end = broken ? tornEnd(def, 0, 0)[2] - 0.25 : Infinity;
    const whole = (g.userData.whole ??= Float32Array.from({ length: pos.count }, (_, i) => pos.getZ(i))) as Float32Array;
    for (let i = 0; i < pos.count; i++) if (Math.round(part.getX(i)) === slot) pos.setZ(i, Math.min(whole[i], end));
    pos.needsUpdate = true;
  }
  reset() {
    const { crew, modules } = this.def;
    crew.forEach((_, i) => { this.setPart(i, 0, 0, 0); });
    modules.forEach((m, i) => { this.setPart(crew.length + i, 0, 0, 0, m.type === 'track_l' || m.type === 'track_r'); });
  }
  returnHull() { for (const m of this.skins) hulls.get(m.geometry)?.dispose(); }
  dispose() {
    this.gone = true;
    this.returnHull();
    this.inner.traverse((o) => { if (o instanceof THREE.Mesh) (o.geometry as THREE.BufferGeometry).dispose(); });
    this.rig.dispose();
  }
}

const cache = new Map<VehicleId, Subject>();
const LIMIT = 28;
function bare(id: VehicleId): Subject {
  let s = cache.get(id);
  if (s) cache.delete(id);
  else {
    s = new Subject(id);
    if (cache.size >= LIMIT) { const [k, old] = cache.entries().next().value!; old.dispose(); cache.delete(k); }
  }
  cache.set(id, s);
  return s;
}
export function subject(id: VehicleId): Subject {
  const s = bare(id);
  s.furnish();
  s.man();
  return s;
}

const hands = new Hands<FurnishJob, Machines>(() => new Worker(new URL('./furnish.worker.ts', import.meta.url), { type: 'module' }), 1);
const idly = <T>(f: () => T) => new Promise<T>((done, failed) => { whenIdle(() => { try { done(f()); } catch (e) { failed(e as Error); } }); });
/** The model must be loaded. What `subject` would do at once, in small idle steps; `subject` may come in between and then finishes the rest itself.
 * `here` does without the worker, whose program has to wait for its turn among the downloads of a start. */
export async function prepareSubject(id: VehicleId, here = false, whole?: () => void): Promise<void> {
  const s = await idly(() => bare(id)), machines = here || s.furnished ? undefined : await hands.ask({ id, skin: s.wings }).catch(() => undefined);
  if (s.gone) return;
  await idly(() => { if (!s.gone) { s.furnish(machines); s.man(); whole?.(); } });
}
export function forgetSubjects(): void { for (const s of cache.values()) s.dispose(); cache.clear(); }
export function returnHulls(drawn: ReadonlySet<Subject> = new Set()): void { for (const s of cache.values()) if (!drawn.has(s)) s.returnHull(); }
