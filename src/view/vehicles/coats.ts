import * as THREE from 'three';
import { clamp, damp } from '../../core/math.ts';
import type { Climate, V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import { eraIndices } from '../../battle/damage/index.ts';
import { air } from '../env/air.ts';
import { skinMaterial } from './air/materials.ts';
import { axesOf, tornEnd } from './burst.ts';
import { charState } from './char.ts';
import { liveryOf } from './livery.ts';
import type { PartGeo, VehicleModel, WheelSpot } from './model.ts';
import { makeMaterials, paintMaterial, type Life } from './paint.ts';
import { Scars } from './scars.ts';
import { bakeAO, type AOVolume } from './shadebake.ts';
import { trackLoop } from './stand.ts';

export type Materials = Record<string, THREE.Material>;
export type Zone = 'hull' | 'turret' | 'gun' | 'running';
export type Coat = Zone | `${Zone}:${number}`;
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

export class Coats {
  readonly spent = new THREE.Vector2();
  readonly scars = new Map<string, Scars>();
  age = 0;
  private readonly def: VehicleDef;
  private readonly model: VehicleModel;
  private readonly climate: Climate;
  private readonly made = new Map<string, Materials>();
  private readonly burns: [THREE.Vector4, THREE.Vector4] = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  private readonly life: Life = new THREE.Vector4(0.2 + Math.random() * 0.22, 0.25 + Math.random() * 0.25, Math.random() * 0.2, 0.6);
  private readonly seed = new THREE.Vector3(Math.random() * 31, Math.random() * 31, Math.random() * 31);
  private readonly embers = new THREE.Vector4();
  private readonly singed = new THREE.Vector4();
  constructor(def: VehicleDef, model: VehicleModel, climate: Climate) {
    this.def = def;
    this.model = model;
    this.climate = climate;
  }
  mats(zone: Coat, wreck: boolean) {
    const common = commonFor(this.def, this.model, wreck), air = this.def.kind === 'air', key = air ? `${wreck}` : `${zone}|${wreck}`;
    let m = this.made.get(key);
    if (!m) {
      const paint = this.def.kind === 'ground' ? coat(this.def, this.model, wreck, zone.split(':')[0] as Zone, this.life, this.seed, this.spent, this.climate, this.scarsOf(zone), this.burns, zone.includes(':') ? this.singed : this.embers) : skinMaterial(this.def as AirDef, wreck, this.scarsOf(zone).uniforms());
      this.made.set(key, m = { ...common, paint });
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
  dispose() { for (const m of this.made.values()) m.paint.dispose(); }
}
