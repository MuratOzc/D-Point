import * as THREE from 'three';
import type { ArmorPlate, PartGroup } from '../../core/types/armour.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { letGo } from '../gpu/send.ts';
import { tornEnd } from '../vehicles/burst.ts';
import { loadMen, menReady } from '../men/stock.ts';
import { createRig } from '../vehicles/index.ts';
import { weld } from '../vehicles/lod.ts';
import { Packed } from '../vehicles/made/numbers.ts';
import type { VehicleRig } from '../vehicles/kit.ts';
import { inkMaterial, MAX_PARTS, shellMaterial } from './drafting.ts';
import { figure } from './figures.ts';
import { machine } from './machines.ts';
import { Sketch } from './shapes.ts';

const HIDE = new Set(['blur', 'burn', 'glow', 'propdisc']);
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
export const mainShell = (def: VehicleDef): ShellDef | null => {
  const w = def.weapons.find((x) => x.kind === 'cannon') ?? def.weapons.find((x) => x.kind === 'autocannon') ?? def.weapons[0];
  return w?.ammo[0]?.shell ?? null;
};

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
  private gone = false;

  constructor(id: VehicleId) {
    const def = this.def = getDef(id);
    this.rig = createRig(id);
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
    this.furnish();
    const [w, , l] = def.dims;
    this.blob = new THREE.Vector4(0, 0, w * 0.5, l * 0.5);
    this.pose(0, 0);
  }

  private furnish() {
    const { def } = this, bench = { hull: new Sketch(), turret: new Sketch(), gun: new Sketch() };
    const ctx = { def, shell: mainShell(def), skin: def.modules.some((m) => m.type === 'tail' || m.type.startsWith('wing')) ? this.skin() : null };
    def.modules.forEach((m, i) => {
      if (def.crew.length + i >= MAX_PARTS) return;
      const s = bench[m.group];
      s.part = def.crew.length + i;
      machine(s, m, ctx);
    });
    this.hang(bench);
    if (menReady()) this.man(); else void loadMen().then(() => { if (!this.gone) this.man(); }, () => {});
  }
  private man() {
    const bench = { hull: new Sketch(), turret: new Sketch(), gun: new Sketch() };
    this.def.crew.forEach((c, i) => { bench[c.group].part = i; figure(bench[c.group], this.def, c, i); });
    this.hang(bench);
    this.inner.updateMatrixWorld(true);
  }
  private hang(bench: Record<PartGroup, Sketch>) {
    for (const g of ['hull', 'turret', 'gun'] as const) {
      const all = bench[g].merged();
      if (!all) continue;
      const geo = weld(all);
      geo.computeBoundingSphere();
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
      frames.gun.rotation.x = -gunPitch;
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
const LIMIT = 24;
export function subject(id: VehicleId): Subject {
  let s = cache.get(id);
  if (s) cache.delete(id);
  else {
    s = new Subject(id);
    if (cache.size >= LIMIT) { const [k, old] = cache.entries().next().value!; old.dispose(); cache.delete(k); }
  }
  cache.set(id, s);
  return s;
}
export function returnHulls(drawn: ReadonlySet<Subject> = new Set()): void { for (const s of cache.values()) if (!drawn.has(s)) s.returnHull(); }
