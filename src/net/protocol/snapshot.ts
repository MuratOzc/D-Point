import { clamp } from '../../core/math.ts';
import { fromSteps, readSteps, toSteps, writeSteps, type Steps } from '../poses.ts';
import { ByteReader, ByteWriter, TIME_HZ } from '../wire.ts';
import type { ShellTable } from './shells.ts';
import { newPose, type Pose } from './pose.ts';
import { readFx, type FxRecord } from './effects.ts';

export const S_SNAP = 2;
const vw = new ByteWriter(), AGO_MAX = 32767;
export const stepsOf = (v: Pose, air: boolean, time: number, ago: number): Steps => toSteps(v, air, Math.round(time * TIME_HZ) - clamp(Math.round(ago * TIME_HZ), -AGO_MAX, AGO_MAX));
export function encodeVehicle(slot: number, time: number, now: Steps, base: Steps | null): Uint8Array<ArrayBuffer> {
  const w = vw.reset(), ago = Math.round(time * TIME_HZ) - now.at;
  w.u8(slot);
  w.bits(ago ? 1 : 0, 1);
  if (ago) w.bits(ago, 16);
  writeSteps(w, now, base);
  w.align();
  return w.finish();
}
export interface TimedFx { ago: number; bytes: Uint8Array; }
const sw = new ByteWriter();
export interface Echo { stamp: number; heldMs: number; dated: number; }
export function encodeSnapshot(time: number, vehicles: Uint8Array[], fx: TimedFx[], echo: Echo | null = null): Uint8Array<ArrayBuffer> {
  const w = sw.reset();
  w.u8(S_SNAP);
  w.time(time);
  w.u8(echo ? 1 : 0);
  if (echo) { w.u24(echo.stamp); w.u8(echo.heldMs); w.time(Math.max(0, echo.dated)); }
  w.u8(vehicles.length);
  for (const v of vehicles) w.bytes(v);
  w.u16(fx.length);
  for (const f of fx) { w.u8(f.ago); w.bytes(f.bytes); }
  return w.finish();
}
export interface Snapshot { time: number; echo: Echo | null; vehicles: { slot: number; at: number; pose: Pose }[]; fx: { at: number; r: FxRecord }[]; }
/** `bases` holds the last pose of every slot and must see each snapshot of the connection once, in order. */
export function decodeSnapshot(b: ArrayBuffer | Uint8Array, table: ShellTable, bases: Map<number, Steps>): Snapshot {
  const r = new ByteReader(b);
  if (r.u8() !== S_SNAP) throw new RangeError('not a snapshot');
  const time = r.time(), echo = r.u8() ? { stamp: r.u24(), heldMs: r.u8(), dated: r.time() } : null, vehicles: Snapshot['vehicles'] = [], fx: Snapshot['fx'] = [];
  for (let n = r.u8(); n > 0; n--) {
    const slot = r.u8(), ago = r.bits(1) ? (r.bits(16) << 16) >> 16 : 0, now = readSteps(r, Math.round(time * TIME_HZ) - ago, bases.get(slot)), pose = newPose();
    r.align();
    bases.set(slot, now);
    fromSteps(now, pose);
    vehicles.push({ slot, at: now.at / TIME_HZ, pose });
  }
  for (let n = r.u16(); n > 0; n--) { const ago = r.u8(), rec = readFx(r, table); if (rec) fx.push({ at: time - ago / 60, r: rec }); }
  return { time, echo, vehicles, fx };
}
