import * as THREE from 'three';
import type { AirDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { VehicleState } from '../../../core/types/state.ts';
import type { AnimatedNode, MovingParts } from '../kit.ts';
import { instruments, type Panel } from './cabin.ts';
import { type CabinSpec, Interior } from './interior.ts';
import { known, named } from '../made/known.ts';

export interface Motion { def: AirDef; s: VehicleState; dt: number; time: number; first: boolean; gear: number; bay: number; spin: number; }
export type Pose = (obj: THREE.Group, m: Motion, axis: V3) => void;

const GEAR_S = 4.5, LEVER_S = 0.45, BAY_OPENS_S = 0.3, BAY_SHUTS_S = 1.8, BAY_HOLD_S = 4, _a = new THREE.Vector3();
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
export const phase = (g: number, a: number, b: number): number => ease((g - a) / (b - a));

export const swing = known('swing', (angle: number, a: number, b: number, c: number = 2, d: number = 3): Pose => (o, m, axis) => {
  o.quaternion.setFromAxisAngle(_a.set(...axis), angle * (phase(m.gear, a, b) - phase(m.gear, c, d)));
});
export const drop = known('drop', (angle: number): Pose => (o, m, axis) => { o.quaternion.setFromAxisAngle(_a.set(...axis), angle * ease(m.bay)); });
export const leg = known('leg', (angle: number, a: number = 0.15, b: number = 0.9, bare: boolean = false): Pose => (o, m, axis) => {
  o.visible = bare || m.gear > a;
  o.quaternion.setFromAxisAngle(_a.set(...axis), angle * (1 - phase(m.gear, a, b)));
});
export const truck = known('truck', (angle: number, hinge: V3, arm: V3, a: number = 0.15, b: number = 0.9): Pose => (o, m, axis) => {
  o.visible = m.gear > a;
  o.position.set(...arm).applyAxisAngle(_a.set(...axis), angle * (1 - phase(m.gear, a, b)));
  o.position.add(_a.set(...hinge));
});
export function fold(down: V3, stowed: V3): { axis: V3; angle: number } {
  const a = new THREE.Vector3(...down).normalize(), b = new THREE.Vector3(...stowed).normalize(), n = new THREE.Vector3().crossVectors(a, b).normalize();
  return { axis: [n.x, n.y, n.z], angle: a.angleTo(b) };
}
export type Drive = 'gear' | 'bay';
export const shut = known('shut', (by: Drive): Pose => (o, m) => { o.visible = m[by] <= 0.001; });
export const outside = named<Pose>('outside', (o, m) => { o.visible = !m.first; });
type Loads = readonly (readonly [weapon: number, i: number])[];
const hangs = (m: Motion, weapon: number, i: number) => { const left = m.s.weapons?.[weapon]?.ammo[0]; return left === undefined || left >= m.def.weapons[weapon].ammo[0].count - i; };
const full = (m: Motion, all: Loads) => all.every(([w, i]) => hangs(m, w, i));
export const fullLoad = known('fullLoad', (all: Loads): Pose => (o, m) => { o.visible = full(m, all); });
export const behindDoor = known('behindDoor', (by: Drive, pose: Pose): Pose => (o, m, axis) => {
  o.visible = m[by] > 0.001;
  if (o.visible) pose(o, m, axis);
});
export const spinning = named<Pose>('spinning', (o, m) => { o.visible = !m.first && m.spin > 0.36; });
export const load = known('load', (weapon: number, i: number, all: Loads): Pose => (o, m) => { o.visible = !full(m, all) && hangs(m, weapon, i); });

export const racked = known('racked', (weapon: number): Pose => (o, m) => { o.visible = m.bay > 0.001 && (m.s.weapons?.[weapon]?.ammo[0] ?? 0) > 0; });

export const control = (turn: (m: Motion) => number): Pose => (o, m, axis) => {
  o.visible = m.first;
  if (m.first) o.quaternion.setFromAxisAngle(_a.set(...axis), turn(m));
};

export const live = known('live', (poses: ReadonlyMap<AnimatedNode, Pose>, panel: Panel, cabin?: CabinSpec) => ({ def: plane, nodes, cockpit }: MovingParts): ((s: VehicleState, dt: number, first: boolean) => void) => {
  const moving = nodes.flatMap(({ def, obj }) => { const pose = poses.get(def); return pose ? [{ def, obj, pose }] : []; });
  const props = nodes.filter((n) => n.def.name === 'prop' || n.def.name === 'propdisc'), flaps = nodes.filter((n) => n.def.name === 'flap');
  const inside = cabin && new Interior(cabin, cockpit), show = instruments(plane as AirDef, panel), bombs = (plane as AirDef).weapons.flatMap((w, i) => (w.kind === 'bombs' || w.kind === 'nuke' ? [i] : []));
  let gear = -1, lever = -1, spin = 0, time = 0, bay = 0, hold = 0, left = -1;
  return (s, dt, first) => {
    const down = s.gearDown ? 1 : 0;
    gear = gear < 0 || dt === 0 ? down : gear + Math.sign(down - gear) * Math.min(Math.abs(down - gear), dt / GEAR_S);
    lever = lever < 0 || dt === 0 ? down : lever + Math.sign(down - lever) * Math.min(Math.abs(down - lever), dt / LEVER_S);
    const run = s.alive ? 0.3 + 0.7 * Math.min(1, s.throttle) : 0;
    spin = dt === 0 ? run : spin + (run - spin) * (1 - Math.exp(-dt * 2.2));
    time += dt;
    let now = 0;
    for (const i of bombs) now += s.weapons?.[i]?.ammo[0] ?? 0;
    hold = now < left ? BAY_HOLD_S : hold - dt;
    left = now;
    bay = Math.min(1, Math.max(0, bay + (hold > 0 ? dt / BAY_OPENS_S : -dt / BAY_SHUTS_S)));
    const m: Motion = { def: plane as AirDef, s, dt, time, first, gear, bay, spin };
    for (const { def, obj, pose } of moving) pose(obj, m, def.axis);
    for (const { def, obj } of flaps) obj.quaternion.setFromAxisAngle(_a.set(...def.axis), def.gain * (s.flaps ?? phase(gear, 0, 1)));
    if (first) { show(s, dt, gear); inside?.update(s, ease(lever)); }
    for (const { def, obj } of props) obj.visible = def.name === 'prop' ? spin < 0.42 : spin > 0.36;
  };
});
