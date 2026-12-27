import * as THREE from 'three';
import { known, named } from '../made/known.ts';
import type { Motion, Pose } from './live.ts';

const TAU = Math.PI * 2, BLUR_FROM = 0.3, BLADES_TO = 0.5, REST = -0.066, LIFTED = 0.075;
const _u = new THREE.Vector3(), _t = new THREE.Quaternion(), _s = new THREE.Quaternion(), _f = new THREE.Quaternion(), _w = new THREE.Vector3();

type Part = 'rotor' | 'tail_rotor';
const whole = (m: Motion, part: Part) => m.def.modules.every((x, i) => x.type !== part || (m.s.modules[i]?.hp ?? 1) > 0);
const turnOf = (o: THREE.Object3D, m: Motion, rate: number) => (o.userData.turn = ((o.userData.turn as number | undefined) ?? 0) + rate * m.dt) as number;
const speed = (m: Motion) => (m.s.alive || !m.s.grounded ? m.s.rpm : 0);
const bladed = (m: Motion) => whole(m, 'rotor') && (m.s.alive || !m.s.grounded);

function lean(m: Motion) {
  const st = m.s.stick, half = 0.05 * Math.min(1, m.s.rpm);
  return _t.set(st.x * half, 0, st.z * half, 1).normalize();
}
const cone = (m: Motion) => REST + (LIFTED - REST) * Math.min(1, speed(m)) ** 2 * (0.55 + 0.45 * Math.min(1.6, Math.max(0, m.s.gLoad ?? 1)));

const rate = (m: Motion, dir: number) => dir * speed(m) * ((m.def.rotor!.rpm * TAU) / 60);
const tailRate = (m: Motion) => (whole(m, 'tail_rotor') ? speed(m) : 0) * ((m.def.rotor!.tail!.rpm * TAU) / 60);

export const mast = known('mast', (dir: number): Pose => (obj, m) => { obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, rate(m, dir))); });
export const mainBlade = known('mainBlade', (dir: number, at: number): Pose => (obj, m) => {
  obj.visible = bladed(m) && speed(m) < BLADES_TO;
  const a = at + turnOf(obj, m, rate(m, dir));
  if (obj.visible) obj.quaternion.copy(lean(m)).multiply(_s.setFromAxisAngle(_u.set(0, 1, 0), a)).multiply(_f.setFromAxisAngle(_w.set(0, 0, 1), cone(m)));
});
export const stubs = known('stubs', (dir: number): Pose => (obj, m) => {
  obj.visible = !bladed(m);
  if (obj.visible) obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, rate(m, dir)));
});
export const mainBlur = known('mainBlur', (dir: number, drawn: number): Pose => (obj, m) => {
  obj.visible = bladed(m) && speed(m) > BLUR_FROM;
  if (!obj.visible) return;
  obj.scale.set(1, Math.tan(cone(m)) / drawn, 1);
  obj.quaternion.copy(lean(m)).multiply(_s.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, dir * 16)));
});
export const tailHub = named<Pose>('tailHub', (obj, m, axis) => { obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, tailRate(m))); });
export const tailBlades = named<Pose>('tailBlades', (obj, m, axis) => {
  obj.visible = whole(m, 'tail_rotor') && speed(m) < BLADES_TO;
  obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, tailRate(m)));
});
export const tailBlur = named<Pose>('tailBlur', (obj, m, axis) => {
  obj.visible = whole(m, 'tail_rotor') && speed(m) > BLUR_FROM;
  obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, 9));
});
export const aimed = known('aimed', (part: 'yaw' | 'both' = 'both'): Pose => (obj, { s }) => {
  obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), s.turretYaw);
  if (part === 'both') obj.quaternion.multiply(_s.setFromAxisAngle(_w.set(1, 0, 0), -s.gunPitch));
});
