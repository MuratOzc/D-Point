import * as THREE from 'three';
import { clamp, damp } from '../../core/math.ts';
import type { Climate } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { eraIndices } from '../../battle/damage/index.ts';
import { patternScale } from '../../content/paints.ts';
import { air } from '../env/air.ts';
import { markings, skinMaterial } from './air/materials.ts';
import { axesOf, tornEnd } from './burst.ts';
import { charState } from './char.ts';
import { liveryOf, type Livery } from './livery.ts';
import type { VehicleModel } from './model.ts';
import { dye, makeMaterials, paintMaterial, type Life } from './paint.ts';
import { Scars } from './scars.ts';
import { shadesOf } from './shades.ts';
import { RIM } from './surfaces.ts';

export type Materials = Record<string, THREE.Material>;
export type Zone = 'hull' | 'turret' | 'gun' | 'running';
export type Coat = Zone | `${Zone}:${number}`;
const materialCache = new Map<string, Materials>();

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
function coat(def: GroundDef, model: VehicleModel, wreck: boolean, zone: Zone, life: Life, seed: THREE.Vector3, spent: THREE.Vector2, livery: Livery, scars: Scars, burns: [THREE.Vector4, THREE.Vector4], charred: THREE.Vector4): THREE.Material {
  const ao = shadesOf(def, model), t = def.turret.pivot, g = def.gun.pivot, engine = def.modules.find((x) => x.type === 'engine');
  const m = paintMaterial({
    ...def.paint, livery, dirt: def.skis ? 0.22 : def.airscrew ? 0.36 : 0.62, wear: 0.7, life, seed, spent, stains: model.stains, scars: scars.uniforms(zone === 'running'), burns, charred: wreck && model.charred ? charred : undefined,
    ao: wreck && model.charred ? null : zone === 'turret' || zone === 'gun' ? ao.turret : ao.hull, mud: zone === 'running' ? 0.36 : 0,
    origin: zone === 'turret' ? t : zone === 'gun' ? [t[0] + g[0], t[1] + g[1], t[2] + g[2]] : [0, 0, 0],
    engine: engine && engine.group === 'hull' ? [engine.center[0], engine.center[1], engine.center[2], Math.max(engine.size[0], engine.size[2]) * 0.75] : undefined,
  });
  if (wreck) (m.userData.uniforms as { burnt: { value: number } }).burnt.value = model.charred ? 0 : 1;
  if (wreck && (zone === 'hull' || zone === 'turret')) Object.assign(m, { side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  return m;
}

export class Coats {
  readonly spent = new THREE.Vector2();
  readonly scars = new Map<string, Scars>();
  age = 0;
  private livery: Livery;
  private colour: string | null;
  private readonly def: VehicleDef;
  private readonly model: VehicleModel;
  private readonly climate: Climate;
  private readonly made = new Map<string, Materials>();
  private readonly burns: [THREE.Vector4, THREE.Vector4] = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  private readonly life: Life = new THREE.Vector4(0.2 + Math.random() * 0.22, 0.25 + Math.random() * 0.25, Math.random() * 0.2, 0.6);
  private readonly seed = new THREE.Vector3(Math.random() * 31, Math.random() * 31, Math.random() * 31);
  private readonly embers = new THREE.Vector4();
  private readonly singed = new THREE.Vector4();
  constructor(def: VehicleDef, model: VehicleModel, climate: Climate, paint: string | null = null) {
    this.def = def;
    this.model = model;
    this.climate = climate;
    this.colour = paint;
    this.livery = liveryOf(def, climate, model.livery, paint);
  }
  repaint(paint: string | null) {
    if (paint === this.colour) return;
    this.colour = paint;
    this.livery = liveryOf(this.def, this.climate, this.model.livery, paint);
    for (const m of this.made.values()) dye(m.paint, this.livery);
  }
  mats(zone: Coat, wreck: boolean) {
    const common = commonFor(this.def, this.model, wreck), air = this.def.kind === 'air', key = air ? `${wreck}` : `${zone}|${wreck}`;
    let m = this.made.get(key);
    if (!m) {
      const paint = this.def.kind === 'ground' ? coat(this.def, this.model, wreck, zone.split(':')[0] as Zone, this.life, this.seed, this.spent, this.livery, this.scarsOf(zone), this.burns, zone.includes(':') ? this.singed : this.embers) : skinMaterial(this.def as AirDef, wreck, this.scarsOf(zone).uniforms(), this.livery, this.seed);
      this.made.set(key, m = { ...common, paint, ...(air && !wreck ? { mark: markings((paint.userData.uniforms as { wash: THREE.IUniform }).wash, RIM * patternScale(this.def)) } : null) });
    }
    return m;
  }
  scarsOf(zone: Coat) {
    const key = this.def.kind === 'air' || zone === 'running' ? 'hull' : zone;
    let s = this.scars.get(key);
    if (!s) this.scars.set(key, s = new Scars());
    return s;
  }
  weather(s: VehicleState, dt: number) {
    const l = this.life, run = (Math.abs(s.trackL) + Math.abs(s.trackR)) * 0.5 * dt;
    l.x = clamp(l.x + run * (0.0002 + 0.0005 * air.wet + 0.0009 * air.puddles) - dt * 0.0012 * air.rain, 0.18, 1);
    l.y = clamp(l.y + run * 0.0004 * (1 - air.wet) + dt * 0.004 * air.dust - dt * 0.006 * air.rain, 0.12, 1);
    l.z = Math.max(0, l.z - dt * 0.002);
    l.w = damp(l.w, s.alive ? 1 : 0, 0.02, dt);
  }
  shedTiles(s: VehicleState, tiles: readonly string[]) {
    let lo = 0, hi = 0;
    for (const i of eraIndices(s)) {
      const t = tiles.indexOf(this.def.plates[i].id);
      if (t >= 32) hi |= 1 << (t - 32); else if (t >= 0) lo |= 1 << t;
    }
    this.spent.set(lo >>> 0, hi >>> 0);
  }
  smoulder(dt: number) {
    this.age += dt;
    charState(this.age, this.embers);
    charState(Math.min(this.age * 0.2, 7), this.singed).y = 0;
  }
  burnEnds(def: GroundDef, out: readonly number[]) {
    const [tx, ty, tz] = def.turret.pivot, [gx, gy, gz] = def.gun.pivot;
    this.burns.forEach((b, k) => {
      const axes = out[k] === undefined ? [] : axesOf(def, out[k]);
      if (!axes.length) { b.w = 0; return; }
      const [x, y] = [0, 1].map((q) => axes.reduce((a, v) => a + v[q], 0) / axes.length) as [number, number], e = tornEnd(def, x, y), wide = Math.max(...axes.map((a) => Math.hypot(a[0] - x, a[1] - y)));
      b.set(tx + gx + e[0], ty + gy + e[1], tz + gz + e[2] - 0.05, 0.28 + def.gun.barrelRadius * 4 + wide);
    });
    if (out.length) this.scars.get('gun')?.heal((p) => p.z > tz + gz + tornEnd(def, 0, 0)[2] - 0.15);
  }
  get wear(): number[] { return [...this.life.toArray(), ...this.seed.toArray()]; }
  set wear(w: readonly number[]) { this.life.fromArray(w); this.seed.fromArray(w, 4); }
  heat(by: number) { this.life.z = Math.min(1, this.life.z + by); }
  reset() {
    this.age = 0;
    this.life.set(0.2 + Math.random() * 0.22, 0.25 + Math.random() * 0.25, Math.random() * 0.2, 0.6);
    this.seed.set(Math.random() * 31, Math.random() * 31, Math.random() * 31);
    this.spent.set(0, 0);
    this.burns[0].set(0, 0, 0, 0);
    this.burns[1].set(0, 0, 0, 0);
    this.embers.set(0, 0, 0, 0);
    this.singed.set(0, 0, 0, 0);
    for (const sc of this.scars.values()) sc.clear();
  }
  dispose() { for (const m of this.made.values()) { m.paint.dispose(); if (this.def.kind === 'air') m.mark.dispose(); } }
}
