import * as THREE from 'three';
import { groundTraits } from '../../content/traits.ts';
import { layGun } from '../../core/math.ts';
import { groundMount } from '../../core/mount.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleLook, VehicleState } from '../../core/types/state.ts';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { unregisterDynamicShadow } from '../env/sky/csm.ts';
import { Man } from '../men/man.ts';
import { CABINS } from './air/interior.ts';
import { barrelModules } from './burst.ts';
import { Coats, type Coat, type Materials, type Zone } from './coats.ts';
import { Collapse } from './collapse.ts';
import { contact } from './contact.ts';
import { Levels } from './levels.ts';
import { theatre } from './livery.ts';
import { CELLS } from './lod.ts';
import { Dressing } from './look/index.ts';
import type { Contact, PartGeo, VehicleModel, VehicleRig } from './model.ts';
import { moversOf } from './movers.ts';
import { MovingNodes } from './nodes.ts';
import { Running } from './running.ts';
import { Stroke } from './stroke.ts';
import type { MatKey } from './surfaces.ts';

function meshes(parts: PartGeo | undefined, mats: Materials, into: THREE.Object3D) {
  parts?.forEach((geo, key) => {
    const mat = mats[key] ?? mats.paint, mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !mat.transparent && key !== 'rim';
    mesh.receiveShadow = true;
    mesh.userData.mat = key;
    into.add(mesh);
  });
}

export class Rig implements VehicleRig {
  readonly root = new THREE.Group();
  readonly def: VehicleDef;
  private readonly hull = new THREE.Group();
  private readonly turret = new THREE.Group();
  private readonly gun = new THREE.Group();
  private readonly barrel = new THREE.Group();
  private readonly cockpit = new THREE.Group();
  private readonly nodes: MovingNodes;
  private running: Running | null = null;
  private readonly model: VehicleModel;
  private readonly coats: Coats;
  private readonly levels: Levels;
  private readonly fall: Collapse;
  private readonly tubes: readonly number[];
  private tornMask = 0;
  private readonly trackLIdx: number;
  private readonly trackRIdx: number;
  private readonly stroke: Stroke;
  private wreck: string | null = null;
  private first = false;
  private readonly animator: ReturnType<NonNullable<VehicleModel['animate']>> | null;
  private readonly men: { man: Man; crewIdx: number }[];
  private readonly dressing: Dressing;
  private occluded = false;

  constructor(def: VehicleDef, model: VehicleModel, look?: VehicleLook, climate = theatre.climate) {
    this.def = def;
    this.model = model;
    this.coats = new Coats(def, model, climate, look?.paint);
    this.nodes = new MovingNodes(def);
    this.tubes = def.kind === 'ground' ? barrelModules(def) : [];
    this.trackLIdx = def.kind === 'ground' ? def.modules.findIndex((m) => m.type === 'track_l') : -1;
    this.trackRIdx = def.kind === 'ground' ? def.modules.findIndex((m) => m.type === 'track_r') : -1;
    this.stroke = new Stroke(groundTraits(def.id)?.recoilM ?? 0);
    this.root.add(this.hull);
    if (def.kind === 'ground') {
      this.turret.position.set(...def.turret.pivot);
      this.gun.position.set(...def.gun.pivot);
      this.hull.add(this.turret);
      this.turret.add(this.gun);
      this.gun.add(this.barrel);
    }
    const bodies = { hull: this.hull, turret: this.turret, gun: this.gun, barrel: this.barrel };
    this.levels = new Levels(def, model, bodies);
    this.fall = new Collapse(bodies);
    const zones: [Zone, THREE.Group, PartGeo | undefined][] = [
      ['hull', this.hull, model.groups.get('hull')], ['turret', this.turret, model.groups.get('turret')],
      ['gun', this.gun, model.groups.get('gun')], ['gun', this.barrel, model.groups.get('barrel')], ['hull', this.cockpit, model.cockpit],
    ];
    for (const [zone, into, parts] of zones) {
      this.dress(into, () => { meshes(parts, this.mats(zone, false), into); }, zone);
      if (into !== this.cockpit) parts?.forEach((src, mat) => { this.levels.solid.push({ src, mat, into, coat: zone }); });
    }
    this.cockpit.visible = false;
    this.root.add(this.cockpit);
    for (const [i, n] of (model.nodes ?? []).entries()) {
      const obj = new THREE.Group();
      obj.position.set(...n.pivot);
      const zone: Zone = n.group === 'barrel' ? 'gun' : n.group, own: Coat = def.kind === 'ground' ? `${zone}:${i}` : zone;
      this.dress(obj, () => { meshes(n.parts, this.mats(own, false), obj); }, own);
      if (n.name !== 'crew') n.parts.forEach((src, mat) => { this.levels.solid.push({ src, mat, into: obj, coat: own }); });
      ({ hull: this.hull, turret: this.turret, gun: this.gun, barrel: this.barrel })[n.group].add(obj);
      this.nodes.list.push({ def: n, obj });
    }
    if (def.kind === 'ground' && model.running) this.dress(this.hull, () => { this.running = new Running(model.running!, def, this.mats('running', false), this.hull); }, 'running');
    this.animator = model.animate?.({ def, nodes: this.nodes.list, cockpit: this.cockpit }) ?? null;
    this.men = (model.men ?? []).map((seat) => {
      const man = new Man(seat, seat.seen === 'inside' && def.kind === 'air' && CABINS.has(def.id) ? def.id : undefined, () => this.levels.step >= 0);
      (seat.seen === 'inside' ? this.cockpit : { hull: this.hull, turret: this.turret, gun: this.gun }[seat.group]).add(man.root);
      const crewIdx = seat.tag === undefined ? -1 : (def.crew ?? []).findIndex((c) => c.id === seat.tag);
      return { man, crewIdx };
    });
    this.root.userData.rig = this;
    this.root.userData.movers = moversOf(def, this.root, this.turret);
    this.dressing = new Dressing({ def, model, hull: this.hull, turret: this.turret, gun: this.gun });
    this.dressing.set(look);
  }
  enlist(crisp: boolean) {
    if (this.levels.step >= 0) return;
    this.levels.enlist(crisp, this.nodes.list, this.tubes, this.running, (body) => this.mats(body, !!this.wreck));
    this.pick();
    this.root.traverse((o) => { o.layers.enable(2); });
  }
  private tear(def: GroundDef, s: VehicleState) {
    let mask = 0;
    for (let i = 0; i < this.tubes.length; i++) if ((s.modules[this.tubes[i]]?.hp ?? 1) <= 0) mask |= 1 << i;
    if (mask === this.tornMask) return;
    this.tornMask = mask;
    const out = this.tubes.filter((_, i) => (mask & (1 << i)) !== 0);
    this.levels.tear(def, out);
    this.coats.burnEnds(def, out);
  }
  private pick() {
    const { levels } = this;
    if (!levels.pick(this.root.position, this.first, this.wreck !== null && !!this.model.charred)) return;
    const { step } = levels, near = step < 2;
    this.running?.show(step, levels.own);
    for (const s of this.coats.scars.values()) s.detail(0.03 + (step > 0 ? CELLS[step - 1] : 0), !near);
    this.dressing.recede(!near);
  }
  setLook(look: VehicleLook | undefined, force = false) {
    this.coats.repaint(look?.paint ?? null);
    const changed = this.dressing.set(look, force);
    if (changed) this.syncLayers();
    return changed;
  }
  private syncLayers() {
    const layer = this.occluded ? 1 : 0;
    this.root.traverse((o) => { o.layers.set(layer); o.layers.enable(2); });
  }
  rustle(dt: number) { this.dressing.rustle(dt); }
  get wear(): number[] { return this.coats.wear; }
  set wear(w: number[]) { this.coats.wear = w; }
  private mats(zone: Coat, wreck: boolean) { return this.coats.mats(zone, wreck); }
  struck(s: VehicleState, at: V3, dir: V3): Contact | null {
    const { def, root, hull, coats, model: { reactive } } = this;
    if (reactive) coats.shedTiles(s, reactive);
    return contact({ def, root, hull, solid: this.levels.solid, gear: this.running?.sets ?? null, reactive, spent: coats.spent, wrecked: this.wreck !== null }, s, at, dir, (on, ...scar) => { coats.scarsOf(on).add(...scar); });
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
    if (this.levels.step >= 0) this.pick();
    this.stroke.step(dt);
    this.barrel.position.z = -this.stroke.back;
    if (this.def.kind === 'ground') {
      this.coats.weather(s, dt);
      if (this.model.reactive) this.coats.shedTiles(s, this.model.reactive);
      this.tear(this.def, s);
      if (this.wreck && !this.fall.slump) layGun(groundMount(this.def), s.gunPitch, this.gun.position);
      if (this.wreck && !this.fall.slump) { const at = this.fall.settle(s, this.def, this.wreck); this.running?.rest(at.hull, at.wheel); }
      if (this.wreck && this.model.charred && this.wreck !== 'drowned') this.coats.smoulder(dt);
      if (this.fall.flying) this.fall.fly(dt, s, this.def, height);
      else if (!this.fall.slump) {
        this.turret.rotation.y = s.turretYaw;
        this.gun.rotation.x = -layGun(groundMount(this.def), s.gunPitch, this.gun.position);
      }
      if (this.running) {
        this.running.broken[0] = !!this.fall.slump?.tracks[0] || (this.trackLIdx >= 0 && (s.modules[this.trackLIdx]?.hp ?? 1) <= 0);
        this.running.broken[1] = !!this.fall.slump?.tracks[1] || (this.trackRIdx >= 0 && (s.modules[this.trackRIdx]?.hp ?? 1) <= 0);
        this.running.update(s, this.root, dt, !this.wreck, height);
      }
    }
    this.nodes.update(s, dt, this.wreck !== null);
    this.animator?.(s, dt, this.first, this.wreck ? undefined : height);
    for (let i = 0; i < this.men.length; i++) {
      const { man, crewIdx } = this.men[i];
      man.update(s, dt, !this.wreck && s.alive && (man.seat.seen === undefined || (man.seat.seen === 'inside') === this.first) && (crewIdx < 0 || (s.crew[crewIdx]?.hp ?? 1) > 0) && (this.first || this.levels.step < 2));
    }
    this.dressing.update(s, dt);
    for (const k of this.coats.scars.values()) k.update(dt);
  }
  recoil(weapon: number) {
    const w = this.def.weapons[weapon];
    if (!w || w.mount !== 'gun') return;
    this.stroke.fire(w);
    this.coats.heat(w.kind === 'cannon' ? 0.07 : 0.01);
    this.dressing.recoil(w.kind === 'cannon' ? 1 : 0.12);
  }
  setWreck(cause: string, age = 0) {
    if (this.wreck) return false;
    this.wreck = cause;
    this.coats.age = age;
    this.dressing.wreck();
    this.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !o.userData.mat) return;
      const mats = this.mats((o.userData.zone as Coat | undefined) ?? 'hull', true);
      o.material = mats[o.userData.mat as MatKey] ?? mats.paint;
    });
    if (this.model.charred && cause !== 'drowned') { this.levels.burnDown(this.model.charred()); if (this.levels.step >= 0) { this.levels.step = Math.max(this.levels.step, 0) + 100; this.pick(); } }
    this.syncLayers();
    return true;
  }
  setFirstPerson(on: boolean) {
    if (this.first === on) return;
    this.first = on;
    this.hull.visible = !on || (this.animator !== null && this.def.kind === 'air');
    this.cockpit.visible = on;
    if (this.levels.step >= 0) this.pick();
  }
  setOccluded(on: boolean) {
    if (this.occluded === on) return;
    this.occluded = on;
    this.syncLayers();
  }
  muzzle(weapon: number, index: number, outPos: THREE.Vector3, outDir: THREE.Vector3) {
    const w = this.def.weapons[weapon];
    const p = w.muzzles[index % w.muzzles.length] ?? [0, 0, 0];
    const parent = w.mount === 'gun' || w.mount === 'coax' ? this.gun : w.mount === 'roof' ? this.turret : this.hull;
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
      this.levels.tear(this.def, []);
    }
    this.fall.reset();
    this.stroke.reset();
    this.hull.position.set(0, 0, 0);
    this.hull.quaternion.identity();
    if (this.def.kind === 'ground') {
      this.turret.position.set(...this.def.turret.pivot);
      this.turret.rotation.set(0, 0, 0);
      this.gun.position.set(...this.def.gun.pivot);
      this.gun.rotation.set(0, 0, 0);
      this.barrel.position.set(0, 0, 0);
    }
    this.nodes.reset();
    this.coats.reset();
    this.coats.repaint(look?.paint ?? null);
    this.running?.reset();
    this.setFirstPerson(false);
    this.occluded = false;
    this.dressing.reset(look);
    if (this.levels.step >= 0) { this.levels.step = 99; this.pick(); }
    this.syncLayers();
    return true;
  }
  dispose() {
    unregisterDynamicShadow(this.root);
    this.dressing.clear();
    for (const { man } of this.men) man.dispose();
    this.coats.dispose();
    this.root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    this.root.removeFromParent();
  }
}
