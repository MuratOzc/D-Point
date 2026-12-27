import * as THREE from 'three';
import type { GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { tornBarrels } from './burst.ts';
import { pierced } from './char.ts';
import type { Coat } from './coats.ts';
import { ghost, release, releaseSteps, shape, stepFor, viewer } from './lod.ts';
import type { AnimatedNode, PartGeo, RigGroup, VehicleModel } from './model.ts';
import type { Running } from './running.ts';
import { LOOSE, stand, type Stand } from './stand.ts';
import type { MatKey } from './surfaces.ts';

const tornStands = new WeakMap<PartGeo, Stand>();
export function keepTornStand(barrel: PartGeo, s: Stand): void { tornStands.set(barrel, s); }
export function tornStand(def: GroundDef, model: VehicleModel, broken: readonly number[]) {
  const barrel = tornBarrels(def, model, broken);
  if (!barrel) return stand(def, model);
  let s = tornStands.get(barrel);
  if (!s) tornStands.set(barrel, s = stand(def, { groups: new Map<RigGroup, PartGeo>([['barrel', barrel]]), nodes: model.nodes?.filter((n) => n.group === 'barrel') }));
  return s;
}
const hollows = new WeakMap<VehicleModel, THREE.BufferGeometry>();
export function keepHollow(rest: VehicleModel, g: THREE.BufferGeometry): void { hollows.set(rest, g); }
export function hollow(def: VehicleDef, rest: VehicleModel) {
  let g = hollows.get(rest);
  if (!g) hollows.set(rest, (g = pierced(stand(def, rest).shade.get('hull')!)));
  return g;
}

function releaseStand(s: Stand) {
  for (const list of s.far.values()) for (const { geo } of list) for (const g of geo) release(g);
  for (const g of s.shade.values()) release(g);
}

export interface Solid { src: THREE.BufferGeometry; mat: string; into: THREE.Object3D; coat: Coat; }
export type Bodies = Readonly<Record<RigGroup, THREE.Group>>;

export class Levels {
  readonly solid: Solid[] = [];
  step = -1;
  own = false;
  private readonly def: VehicleDef;
  private readonly model: VehicleModel;
  private readonly bodies: Bodies;
  private readonly fine: { mesh: THREE.Mesh; src: THREE.BufferGeometry; loose: boolean; whole: boolean }[] = [];
  private readonly coarse: { mesh: THREE.Mesh; geo: readonly [THREE.BufferGeometry, THREE.BufferGeometry] }[] = [];
  private readonly shades: THREE.Mesh[] = [];
  private crisp = false;

  constructor(def: VehicleDef, model: VehicleModel, bodies: Bodies) {
    this.def = def;
    this.model = model;
    this.bodies = bodies;
  }
  enlist(crisp: boolean, nodes: readonly { def: AnimatedNode; obj: THREE.Group }[], tubes: readonly number[], running: Running | null, matsOf: (body: 'hull' | 'turret' | 'gun') => Record<string, THREE.Material>) {
    this.crisp = crisp;
    const s = stand(this.def, this.model), still = (o: THREE.Object3D) => { o.updateMatrix(); o.matrixAutoUpdate = false; };
    const take = (o: THREE.Object3D, loose: boolean) => {
      const art = o.children.some((c) => c.userData.look && !(c as THREE.Mesh).castShadow);
      for (const m of o.children) if (m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.userData.mat) { still(m); this.fine.push({ mesh: m, src: m.geometry, loose, whole: art && m.userData.mat === 'paint' }); }
    };
    for (const o of [this.bodies.hull, this.bodies.turret, this.bodies.gun, this.bodies.barrel]) take(o, false);
    for (const n of nodes) take(n.obj, n.def.name !== 'prop' && LOOSE.has(n.def.name));
    for (const f of this.fine) shape(f.src, f.loose ? 3 : 1);
    running?.prepare();
    if (this.model.charred) { const rest = this.model.charred(); stand(this.def, rest); for (const g of rest.groups.get('hull')!.values()) shape(g, 1); hollow(this.def, rest); }
    if (this.def.kind === 'ground') { tornStand(this.def, this.model, tubes); for (const p of tornBarrels(this.def, this.model, tubes)?.values() ?? []) shape(p, 1); }
    for (const [body, list] of s.far) for (const { mat, geo } of list) {
      const zone = body === 'barrel' ? 'gun' : body, mats = matsOf(zone), mesh = new THREE.Mesh(geo[0], mats[mat] ?? mats.paint);
      mesh.castShadow = mat !== 'mark';
      mesh.receiveShadow = true;
      Object.assign(mesh.userData, { mat, zone });
      still(mesh);
      this.bodies[body].add(mesh);
      this.coarse.push({ mesh, geo });
    }
    for (const [body, geo] of s.shade) {
      const mesh = new THREE.Mesh(geo, ghost);
      mesh.castShadow = true;
      still(mesh);
      this.bodies[body].add(mesh);
      this.shades.push(mesh);
    }
    this.release(nodes, tubes, running);
  }
  private release(nodes: readonly { def: AnimatedNode }[], tubes: readonly number[], running: Running | null) {
    const { def, model } = this, own = [...model.groups].concat(nodes.map(({ def: n }): [RigGroup, PartGeo] => [n.group, n.parts]));
    // With several barrels every set of broken ones gets a stand of its own in the battle, made from step 1 of the gun.
    for (const [group, parts] of own) for (const g of parts.values()) releaseSteps(g, tubes.length > 1 && (group === 'gun' || group === 'barrel') ? 1 : -1);
    running?.release();
    releaseStand(stand(def, model));
    if (model.charred) { const rest = model.charred(); for (const parts of rest.groups.values()) for (const g of parts.values()) releaseSteps(g); releaseStand(stand(def, rest)); release(hollow(def, rest)); }
    if (def.kind === 'ground' && tubes.length) { for (const g of tornBarrels(def, model, tubes)?.values() ?? []) releaseSteps(g); releaseStand(tornStand(def, model, tubes)); }
  }
  burnDown(rest: VehicleModel) {
    const parts = rest.groups.get('hull')!, far = this.step < 0 ? null : stand(this.def, rest).far.get('hull');
    for (const m of this.bodies.hull.children) if (m instanceof THREE.Mesh) {
      const c = this.coarse.find((x) => x.mesh === m), mat = m.userData.mat as MatKey | undefined;
      if (m.userData.look) m.visible = false;
      else if (c) { c.geo = far?.find((x) => x.mat === mat)?.geo ?? c.geo; if (this.step > 1) m.geometry = c.geo[this.step - 2]; }
      else if (this.shades.includes(m)) m.geometry = hollow(this.def, rest);
      else if (mat) {
        const src = parts.get(mat) ?? new THREE.BufferGeometry(), f = this.fine.find((x) => x.mesh === m), e = this.solid.find((x) => x.into === this.bodies.hull && x.mat === mat);
        if (e) e.src = src;
        if (f && !parts.has(mat)) this.fine.splice(this.fine.indexOf(f), 1);
        if (f && parts.has(mat)) { f.src = src; m.geometry = shape(src, Math.min(Math.max(this.step, 0), 1)); } else m.geometry = src;
      }
    }
  }
  tear(def: GroundDef, out: readonly number[]) {
    const parts = tornBarrels(def, this.model, out) ?? this.model.groups.get('barrel'), far = out.length ? tornStand(def, this.model, out) : stand(def, this.model);
    for (const e of this.solid) if (e.into === this.bodies.barrel) e.src = parts?.get(e.mat as MatKey) ?? e.src;
    for (const m of this.bodies.barrel.children) if (m instanceof THREE.Mesh && m.userData.mat) {
      const src = parts?.get(m.userData.mat as MatKey), f = this.fine.find((x) => x.mesh === m);
      if (!src || this.coarse.some((c) => c.mesh === m)) continue;
      if (f) { f.src = src; m.geometry = shape(src, Math.min(Math.max(this.step, 0), 1)); } else m.geometry = src;
    }
    for (const c of this.coarse) if (c.mesh.parent === this.bodies.barrel) { c.geo = far.far.get('barrel')?.find((x) => x.mat === c.mesh.userData.mat)?.geo ?? c.geo; if (this.step > 1) c.mesh.geometry = c.geo[this.step - 2]; }
    for (const m of this.shades) if (m.parent === this.bodies.barrel) m.geometry = far.shade.get('barrel') ?? m.geometry;
  }
  pick(at: THREE.Vector3, first: boolean, burnt: boolean): boolean {
    const step = first ? 0 : stepFor(Math.max(0, viewer.pos.distanceTo(at) - Math.max(...this.def.dims) * 0.5), Math.max(0, this.step));
    if (step === this.step) return false;
    this.step = step;
    const near = step < 2, own = this.own = step === 0 && this.crisp && !burnt;
    for (const f of this.fine) {
      f.mesh.visible = near || f.loose;
      if (f.mesh.visible) f.mesh.geometry = shape(f.src, f.whole && step === 1 ? 0 : f.loose ? step : Math.min(step, 1));
      f.mesh.castShadow = (own || (f.loose && step < 3)) && f.mesh.userData.mat !== 'rim' && !(f.mesh.material as THREE.Material).transparent;
    }
    for (const c of this.coarse) { c.mesh.visible = !near; if (!near) c.mesh.geometry = c.geo[step - 2]; }
    for (const m of this.shades) m.visible = near && !own;
    return true;
  }
}
