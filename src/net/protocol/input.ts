import { clamp } from '../../core/math.ts';
import type { ControlInput } from '../../core/types/input.ts';
import { neutralInput } from '../../battle/match/index.ts';
import { fromSteps, readSteps, toSteps, writeSteps } from '../poses.ts';
import { ByteReader, ByteWriter } from '../wire.ts';
import { newPose, type Pose } from './pose.ts';

export const C_INPUT = 1;
export interface InputPacket {
  fix: number;
  vehicle: number;
  view: number;
  stamp: number;
  input: ControlInput;
  pose: Pose;
  fate: Fate;
  shot: boolean;
}
export type Fate = 'crash' | 'breakup' | 'drowned' | null;
const FATES: Fate[] = [null, 'crash', 'breakup', 'drowned'];
const cw = new ByteWriter();
export function encodeInput(k: InputPacket, air: boolean): Uint8Array<ArrayBuffer> {
  const w = cw.reset(), i = k.input;
  w.u8(C_INPUT);
  w.u8(k.fix);
  w.u24(k.vehicle);
  w.time(Math.max(0, k.view));
  w.u24(k.stamp & 0xffffff);
  w.u8((i.fire ? 1 : 0) | (i.fireSecondary ? 2 : 0) | (i.brake ? 4 : 0) | (i.freeLook ? 8 : 0) | (FATES.indexOf(k.fate) << 4) | (k.shot ? 64 : 0));
  w.i8(i.throttle * 100); w.i8(i.steer * 127);
  w.i16(i.aim.x * 32767); w.i16(i.aim.y * 32767); w.i16(i.aim.z * 32767);
  w.i8(i.pitch * 127); w.i8(i.roll * 127); w.i8(i.yaw * 127);
  w.u16(i.zeroM);
  w.u8(clamp(k.pose.spread, 0, 25) * 10);
  w.i8(k.pose.gEffect * 127);
  writeSteps(w, toSteps(k.pose, air));
  w.align();
  return w.finish();
}
export function decodeInput(b: ArrayBuffer | Uint8Array): (InputPacket & { air: boolean }) | null {
  try {
    const r = new ByteReader(b);
    if (r.u8() !== C_INPUT) return null;
    const fix = r.u8(), vehicle = r.u24(), view = r.time(), stamp = r.u24(), f = r.u8(), input = neutralInput(), pose = newPose();
    input.fire = (f & 1) !== 0; input.fireSecondary = (f & 2) !== 0; input.brake = (f & 4) !== 0; input.freeLook = (f & 8) !== 0;
    input.throttle = clamp(r.i8() / 100, -1, 1.1); input.steer = clamp(r.i8() / 127, -1, 1);
    input.aim.set(r.i16(), r.i16(), r.i16());
    if (input.aim.lengthSq() < 1) input.aim.set(0, 0, 1);
    input.aim.normalize();
    input.pitch = r.i8() / 127; input.roll = r.i8() / 127; input.yaw = r.i8() / 127;
    input.zeroM = Math.min(r.u16(), 5000);
    pose.spread = r.u8() / 10;
    pose.gEffect = r.i8() / 127;
    const air = fromSteps(readSteps(r, 0), pose);
    return r.left === 0 && f < 128 ? { fix, vehicle, view, stamp, input, pose, fate: FATES[(f >> 4) & 3]!, shot: (f & 64) !== 0, air } : null;
  } catch { return null; }
}
