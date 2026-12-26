import { Vector3 } from 'three';
import type { Team, V3 } from '../../core/types/ids.ts';
import type { HitOutcome } from '../../core/types/hits.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { SimEvent, SurfaceKind } from '../../core/types/events.ts';
import { ByteWriter, type ByteReader } from '../wire.ts';
import type { ShellTable } from './shells.ts';

const SURFACES: (SurfaceKind | 'air')[] = ['dirt', 'grass', 'rock', 'sand', 'road', 'water', 'wood', 'concrete', 'metal', 'air', 'snow', 'brick', 'glass', 'ice'];
const OUTCOMES: HitOutcome[] = ['ricochet', 'nopen', 'pen', 'kill', 'splash', 'external'];
const enum0 = <T>(list: T[], v: T) => Math.max(0, list.indexOf(v));

export type FxRecord =
  | { k: 'shell'; id: number; def: ShellDef; ownerId: number; team: Team; weapon: number | null; pos: Vector3; vel: Vector3; age: number }
  | { k: 'shot'; ownerId: number; weapon: number; def: ShellDef; pos: V3; dir: V3 }
  | { k: 'gone'; id: number }
  | { k: 'guide'; id: number; pos: Vector3; vel: Vector3; targetId: number }
  | { k: 'event'; e: Extract<SimEvent, { t: 'impact' | 'armorHit' | 'explosion' | 'flare' }> };
const FX = { shell: 1, shot: 2, gone: 3, guide: 4, impact: 5, armorHit: 6, explosion: 7, flare: 8 };
const at3 = (p: V3) => ({ x: p[0], y: p[1], z: p[2] });
const SHELL_V = 12;

export function encodeFx(r: FxRecord, table: ShellTable): Uint8Array<ArrayBuffer> {
  const w = new ByteWriter();
  switch (r.k) {
    case 'shell':
      w.u8(FX.shell); w.u24(r.id); w.u16(table.ref(r.def)); w.u24(Math.max(0, r.ownerId)); w.u8((r.team === 'blue' ? 1 : 0) | (r.weapon === null ? 0 : 2 | (r.weapon << 2)));
      w.position(r.pos); w.velocity(r.vel, SHELL_V); w.u8(r.age * 1000);
      break;
    case 'shot': w.u8(FX.shot); w.u24(r.ownerId); w.u8(r.weapon); w.u16(table.ref(r.def)); w.position(at3(r.pos)); w.dir8(...r.dir); break;
    case 'gone': w.u8(FX.gone); w.u24(r.id); break;
    case 'guide': w.u8(FX.guide); w.u24(r.id); w.position(r.pos); w.velocity(r.vel, SHELL_V); w.u24(Math.max(0, r.targetId)); break;
    case 'event': {
      const e = r.e;
      w.u8(FX[e.t]);
      w.position(at3(e.pos));
      if (e.t === 'impact') { w.dir8(...e.normal); w.dir8(...e.dir); w.u16(table.ref(e.shell)); w.u8(enum0(SURFACES, e.surface)); }
      else if (e.t === 'armorHit') { w.dir8(...e.normal); w.dir8(...e.dir); w.u16(table.ref(e.shell)); w.u8(enum0(OUTCOMES, e.outcome)); w.u24(e.victimId); w.u8(e.hull ? 1 : 0); for (const x of e.hull ?? []) w.i16(x * 1000); }
      else if (e.t === 'explosion') { w.f32(e.tntKg); w.u8(enum0(SURFACES, e.surface)); }
      else { w.velocity(at3(e.vel)); w.u24(e.vehicleId); }
    }
  }
  return w.finish();
}
export function readFx(r: ByteReader, table: ShellTable): FxRecord | null {
  const kind = r.u8();
  if (kind === FX.shell) {
    const id = r.u24(), def = table.get(r.u16()), ownerId = r.u24(), f = r.u8(), pos = r.position(new Vector3()), vel = r.velocity(new Vector3(), SHELL_V), age = r.u8() / 1000;
    return def && { k: 'shell', id, def, ownerId, team: f & 1 ? 'blue' : 'red', weapon: f & 2 ? f >> 2 : null, pos, vel, age };
  }
  if (kind === FX.shot) {
    const ownerId = r.u24(), weapon = r.u8(), def = table.get(r.u16()), p = r.position(new Vector3()), dir = r.dir8();
    return def && { k: 'shot', ownerId, weapon, def, pos: [p.x, p.y, p.z], dir };
  }
  if (kind === FX.gone) return { k: 'gone', id: r.u24() };
  if (kind === FX.guide) return { k: 'guide', id: r.u24(), pos: r.position(new Vector3()), vel: r.velocity(new Vector3(), SHELL_V), targetId: r.u24() };
  const p = r.position(new Vector3()), pos: V3 = [p.x, p.y, p.z];
  if (kind === FX.impact) {
    const normal = r.dir8(), dir = r.dir8(), shell = table.get(r.u16()), surface = SURFACES[r.u8()] as SurfaceKind;
    return shell && { k: 'event', e: { t: 'impact', pos, normal, dir, shell, surface } };
  }
  if (kind === FX.armorHit) {
    const normal = r.dir8(), dir = r.dir8(), shell = table.get(r.u16()), outcome = OUTCOMES[r.u8()], victimId = r.u24(), hull: V3 | undefined = r.u8() ? [r.i16() / 1000, r.i16() / 1000, r.i16() / 1000] : undefined;
    return shell && { k: 'event', e: { t: 'armorHit', pos, normal, dir, shell, outcome, victimId, hull } };
  }
  if (kind === FX.explosion) return { k: 'event', e: { t: 'explosion', pos, tntKg: r.f32(), surface: SURFACES[r.u8()] } };
  if (kind === FX.flare) { const v = r.velocity(new Vector3()); return { k: 'event', e: { t: 'flare', pos, vel: [v.x, v.y, v.z], vehicleId: r.u24() } }; }
  throw new RangeError('unknown fx record');
}
