import * as THREE from 'three';
import type { AirDef } from '../../../core/types/vehicles.ts';
import type { V3 } from '../../../core/types/ids.ts';
import type { AirBuilder, Style } from './build.ts';
import { c } from './details.ts';
import type { Motion, Pose } from './live.ts';

const TAU = Math.PI * 2, BLUR_FROM = 0.3, BLADES_TO = 0.5, REST = -0.066, LIFTED = 0.075;
const _u = new THREE.Vector3(), _t = new THREE.Quaternion(), _s = new THREE.Quaternion(), _f = new THREE.Quaternion(), _w = new THREE.Vector3();

type Part = 'rotor' | 'tail_rotor';
const whole = (m: Motion, part: Part) => m.def.modules.every((x, i) => x.type !== part || (m.s.modules[i]?.hp ?? 1) > 0);
const turnOf = (o: THREE.Object3D, m: Motion, rate: number) => (o.userData.turn = ((o.userData.turn as number | undefined) ?? 0) + rate * m.dt) as number;
const speed = (m: Motion) => (m.s.alive || !m.s.grounded ? m.s.rpm : 0);
const bladed = (m: Motion) => whole(m, 'rotor') && (m.s.alive || !m.s.grounded);

function lean(m: Motion) {
  const st = m.s.stick;
  return _t.setFromAxisAngle(_u.set(st.x * 0.1, 0, st.z * 0.1), Math.min(1, m.s.rpm));
}
const cone = (m: Motion) => REST + (LIFTED - REST) * Math.min(1, speed(m)) ** 2 * (0.55 + 0.45 * Math.min(1.6, Math.max(0, m.s.gLoad ?? 1)));

export interface RotorLook { hub: V3; radius: number; blades: number; chord: number; root: number; dir: 1 | -1; colour: number; tip?: number; sweep?: number; }

function blade(b: AirBuilder, o: RotorLook) {
  const N = 16, rows: V3[][] = [];
  for (let k = 0; k <= N; k++) {
    const f = k / N, r = o.root + (o.radius - o.root) * f, out = Math.max(0, (f - 0.93) / 0.07);
    const ch = o.chord * (f < 0.12 ? 0.45 + 0.55 * (f / 0.12) : 1 - out * 0.35), th = ch * (f < 0.12 ? 0.2 : 0.1), back = -out * (o.sweep ?? 0), tw = ((9 - 9 * f) * Math.PI) / 180;
    rows.push([[0.25, 0], [0.18, 0.75], [-0.05, 1], [-0.75, 0], [-0.05, -0.6], [0.18, -0.6]].map(([u, v]): V3 => {
      const x = u * ch + back, y = v * th * 0.5;
      return [o.hub[0] + r, o.hub[1] - 0.15 * f * f + y * Math.cos(tw) + x * Math.sin(tw), o.hub[2] - o.dir * (x * Math.cos(tw))];
    }));
  }
  b.rings(rows.slice(0, N), c(o.colour));
  b.rings(rows.slice(N - 1), c(o.tip ?? o.colour));
}

function stub(b: AirBuilder, o: RotorLook, a: number, i: number) {
  const long = o.radius * [0.2, 0.42, 0.13, 0.3][i % 4], dip = [0.5, 0.24, 0.75, 0.34][i % 4], twist = [0.5, -0.35, 0.8, 0.2][i % 4], dir: V3 = [Math.cos(a), 0, -Math.sin(a)], side: V3 = [Math.sin(a), 0, Math.cos(a)], N = 6;
  const at = (f: number, u: number, v: number): V3 => {
    const r = o.root + long * f, w = twist * f, x = u * o.chord, y = v * o.chord, cw = Math.cos(w), sw = Math.sin(w), h = -dip * f * f * long * 0.55 + x * sw + y * cw, t = x * cw - y * sw;
    return [o.hub[0] + dir[0] * r + side[0] * t, o.hub[1] + h, o.hub[2] + dir[2] * r + side[2] * t];
  };
  const ring = (f: number, k: number): V3[] => [[0.25, 0], [0.1, 0.05], [-0.7 * k, 0], [0.1, -0.05]].map(([u, v]) => at(f, u!, v!));
  b.rings(Array.from({ length: N + 1 }, (_, k) => ring(k / N, k === 0 ? 0.4 : k === N ? 0.25 : 1)), c(o.colour));
  b.rod({ mat: 'steel' }, at(0.96, 0.1, 0), at(1.12, 0.12, -0.03), 0.03, 0.016, 8);
  for (const [u, len, v] of [[-0.02, 0.05, 0.05], [-0.3, 0.07, -0.05], [-0.55, 0.03, 0.03]] as const) b.slab([at(0.95, u + 0.13, 0), at(0.95, u - 0.13, 0), at(0.98 + len, u - 0.03, v)], 0.008, c(0x3a3c37));
}

function veil(b: AirBuilder, o: RotorLook, lift: number, tip: number): void {
  const per = 28, m = per * o.blades, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], edge = new THREE.Color(tip);
  const rows = [0, 0.1, 0.3, 0.6, 0.93, 0.97, 1].map((f) => ({ f, r: o.root + (o.radius - o.root) * f }));
  rows.forEach(({ f, r }, i) => {
    const haze = Math.min(0.36, Math.max(0.2, (o.blades * o.chord * 1.5) / (TAU * r))), k = f >= 1 ? 0 : f === 0 ? 0.5 : 1;
    for (let j = 0; j <= m; j++) {
      const a = (j / m) * TAU, u = ((((j / per) % 1) - 0.5) * TAU) / o.blades, smear = Math.exp(-u * u * 45);
      pos.push(Math.cos(a) * r, r * lift, Math.sin(a) * r);
      nor.push(0, 1, 0);
      col.push(...(f >= 0.93 ? [edge.r * 0.5, edge.g * 0.5, edge.b * 0.5] : [0.03, 0.031, 0.03]), k * (haze + 0.55 * smear));
      if (i < rows.length - 1 && j < m) { const q = i * (m + 1) + j; idx.push(q, q + 1, q + m + 2, q, q + m + 2, q + m + 1); }
    }
  });
  b.raw('blur', pos, nor, col, idx, o.hub);
}

export function mainRotor(b: AirBuilder, o: RotorLook, head: () => void): void {
  const rate = (m: Motion): number => o.dir * speed(m) * ((m.def.rotor!.rpm * TAU) / 60);
  b.own((obj, m) => { obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, rate(m))); }, o.hub, [0, 1, 0], head);
  for (let i = 0; i < o.blades; i++) {
    const at = (i / o.blades) * TAU + 0.42;
    b.own((obj, m) => {
      obj.visible = bladed(m) && speed(m) < BLADES_TO;
      const a = at + turnOf(obj, m, rate(m));
      if (obj.visible) obj.quaternion.copy(lean(m)).multiply(_s.setFromAxisAngle(_u.set(0, 1, 0), a)).multiply(_f.setFromAxisAngle(_w.set(0, 0, 1), cone(m)));
    }, o.hub, [0, 1, 0], () => blade(b, o));
  }
  b.own((obj, m) => {
    obj.visible = !bladed(m);
    if (obj.visible) obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, rate(m)));
  }, o.hub, [0, 1, 0], () => { for (let i = 0; i < o.blades; i++) stub(b, o, (i / o.blades) * TAU + 0.42, i); });
  const drawn = 0.09;
  b.own((obj, m) => {
    obj.visible = bladed(m) && speed(m) > BLUR_FROM;
    if (!obj.visible) return;
    obj.scale.set(1, Math.tan(cone(m)) / drawn, 1);
    obj.quaternion.copy(lean(m)).multiply(_s.setFromAxisAngle(_u.set(0, 1, 0), turnOf(obj, m, o.dir * 16)));
  }, o.hub, [0, 1, 0], () => veil(b, o, drawn, o.tip ?? o.colour));
}

export function tailRotor(b: AirBuilder, o: { hub: V3; radius: number; chord: number; angle: number; gap: number; colour: number; hubStyle: Style }): void {
  const paddle = (a: number, x: number) => {
    const N = 6, dir: V3 = [0, Math.sin(a), Math.cos(a)], tan: V3 = [0, Math.cos(a), -Math.sin(a)], rows: V3[][] = [];
    for (let k = 0; k <= N; k++) {
      const f = k / N, r = 0.24 + (o.radius - 0.24) * f, ch = o.chord * (0.35 + 0.65 * Math.min(1, f * 4)), tw = 0.24 - 0.14 * f;
      rows.push([[0.5, 0], [0.2, 0.013], [-0.5, 0], [0.2, -0.013]].map(([u, v]): V3 => [o.hub[0] + x + u! * ch * Math.sin(tw) + v!, o.hub[1] + dir[1] * r + tan[1] * u! * ch, o.hub[2] + dir[2] * r + tan[2] * u! * ch]));
    }
    b.rings(rows, c(o.colour));
  };
  const rate = (m: Motion): number => (whole(m, 'tail_rotor') ? speed(m) : 0) * ((m.def.rotor!.tail!.rpm * TAU) / 60);
  const pairs = () => { [0.5, 0.5 + o.angle].forEach((a, i) => { for (const q of [a, a + Math.PI]) paddle(q, (i - 0.5) * o.gap); }); };
  b.own((obj, m, axis) => { obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, rate(m))); }, o.hub, [1, 0, 0], () => {
    b.rod(o.hubStyle, [o.hub[0] - 0.14, o.hub[1], o.hub[2]], [o.hub[0] + 0.12, o.hub[1], o.hub[2]], 0.06, 0.05, 12);
    [0.5, 0.5 + o.angle].forEach((a, i) => { const x = o.hub[0] + (i - 0.5) * o.gap, y = Math.sin(a) * 0.3, z = Math.cos(a) * 0.3; b.rod(o.hubStyle, [x, o.hub[1] - y, o.hub[2] - z], [x, o.hub[1] + y, o.hub[2] + z], 0.035, 0.035, 8); });
  });
  b.own((obj, m, axis) => {
    obj.visible = whole(m, 'tail_rotor') && speed(m) < BLADES_TO;
    obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, rate(m)));
  }, o.hub, [1, 0, 0], pairs);
  b.own((obj, m, axis) => {
    obj.visible = whole(m, 'tail_rotor') && speed(m) > BLUR_FROM;
    obj.quaternion.setFromAxisAngle(_u.set(...axis), turnOf(obj, m, 9));
  }, o.hub, [1, 0, 0], () => {
    const n = 48, pos: number[] = [], nor: number[] = [], col: number[] = [], idx: number[] = [], rs = [0.2, 0.5, o.radius * 0.93, o.radius];
    rs.forEach((r, i) => { for (let j = 0; j <= n; j++) {
      const a = (j / n) * TAU, u = ((j / 12) % 1) - 0.5;
      pos.push(0, Math.sin(a) * r, Math.cos(a) * r); nor.push(1, 0, 0);
      col.push(0.035, 0.036, 0.034, i === 3 ? 0 : Math.min(0.5, (4 * o.chord * 1.5) / (TAU * r)) * (0.55 + 0.8 * Math.exp(-u * u * 30)));
      if (i < 3 && j < n) { const q = i * (n + 1) + j; idx.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
    } });
    b.raw('blur', pos, nor, col, idx, o.hub);
  });
}

export type Turret = (m: Motion) => [yaw: number, pitch: number];
export const aimed = (at: Turret, part: 'yaw' | 'both' = 'both'): Pose => (obj, m) => {
  const [y, p] = at(m);
  obj.quaternion.setFromAxisAngle(_u.set(0, 1, 0), y);
  if (part === 'both') obj.quaternion.multiply(_s.setFromAxisAngle(_w.set(1, 0, 0), -p));
};
export const rotorOf = (def: AirDef): NonNullable<AirDef['rotor']> => { if (!def.rotor) throw new Error(`${def.id} has no rotor`); return def.rotor; };
