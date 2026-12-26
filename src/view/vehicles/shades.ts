import * as THREE from 'three';
import { asset } from '../../core/files.ts';
import type { Era, V3, VehicleId } from '../../core/types/ids.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { PartGeo, VehicleModel, WheelSpot } from './model.ts';
import { bakeAO, volumeOf, type AOVolume } from './shadebake.ts';
import { trackLoop } from './stand.ts';

export interface Shades { hull: AOVolume; turret: AOVolume; }
interface Cut { size: V3; min: V3; }
type Head = Partial<Record<VehicleId, [hull: Cut, turret: Cut]>>;
const HEAD_AT = 8, MAGIC = 0x31485344;

export function bakeShades(def: GroundDef, model: VehicleModel): Shades {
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
  return { hull: bakeAO(hull, 0), turret: top.length ? bakeAO(top, t[1] - 0.12) : bakeAO(hull, 0) };
}

export function packShades(all: ReadonlyMap<VehicleId, Shades>): Uint8Array {
  const head: Head = {}, body: Uint8Array[] = [];
  for (const [id, { hull, turret }] of all) {
    const cut = ({ tex, min }: AOVolume): Cut => {
      const { data, width, height, depth } = tex.image as unknown as { data: Uint8Array; width: number; height: number; depth: number };
      body.push(data);
      return { size: [width, height, depth], min: min.toArray() };
    };
    head[id] = [cut(hull), cut(turret)];
  }
  const text = new TextEncoder().encode(JSON.stringify(head)), out = new Uint8Array(HEAD_AT + text.length + body.reduce((n, b) => n + b.length, 0));
  new Uint32Array(out.buffer, 0, 2).set([MAGIC, text.length]);
  out.set(text, HEAD_AT);
  let at = HEAD_AT + text.length;
  for (const b of body) { out.set(b, at); at += b.length; }
  return out;
}
export function readShades(file: ArrayBuffer): Map<VehicleId, Shades> {
  const [magic, long] = file.byteLength > HEAD_AT ? new Uint32Array(file, 0, 2) : [0, 0];
  if (magic !== MAGIC) throw new Error('This is no file of vehicle shades');
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, HEAD_AT, long))) as Head, out = new Map<VehicleId, Shades>();
  let at = HEAD_AT + long;
  const next = ({ size, min }: Cut) => {
    const n = size[0] * size[1] * size[2], v = volumeOf(new Uint8Array(file, at, n), size, min);
    at += n;
    return v;
  };
  for (const [id, [hull, turret]] of Object.entries(head)) out.set(id as VehicleId, { hull: next(hull), turret: next(turret) });
  return out;
}

const ready = new Map<VehicleId, Shades>(), asked = new Map<Era, Promise<void>>(), baked = new WeakMap<VehicleModel, Shades>();
async function read(era: Era) {
  if (!import.meta.env.PROD) return;
  try {
    const r = await fetch(asset(`vehicles/shades-${era}.bin`));
    if (r.ok) for (const [id, s] of readShades(await r.arrayBuffer())) ready.set(id, s);
  } catch (e) { console.warn('vehicle shades unavailable', e); }
}
/** Never fails: a vehicle without a finished shade gets it computed. */
export function loadShades(era: Era): Promise<void> {
  let p = asked.get(era);
  if (!p) asked.set(era, p = read(era));
  return p;
}
export function shadesOf(def: GroundDef, model: VehicleModel): Shades {
  let s = baked.get(model);
  if (!s) baked.set(model, s = ready.get(def.id) ?? bakeShades(def, model));
  return s;
}
