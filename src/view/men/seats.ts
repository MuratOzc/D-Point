import type { V3 } from '../../core/types/ids.ts';
import type { CabinPose } from '../vehicles/air/interior.ts';
import { known } from '../vehicles/made/known.ts';
import type { Seat } from './man.ts';
import type { Hand, Pose } from './pose.ts';
import type { Face, Outfit } from './stock.ts';

type Follow = NonNullable<Seat['follow']>;
const EYES: Record<Face, { neck: [y: number, z: number]; eye: [y: number, z: number] }> = {
  hale: { neck: [0.582, -0.01], eye: [0.136, 0.122] }, brandt: { neck: [0.572, -0.011], eye: [0.132, 0.119] }, veit: { neck: [0.591, -0.009], eye: [0.15, 0.124] },
};
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export interface Sitter {
  tag?: string; face: Face; outfit: Outfit; seen?: Seat['seen']; yaw?: number;
  eye: V3; lean?: number; look?: number; nod?: number;
}
export function hips({ face, eye: e, lean = -0.1, yaw = 0 }: Sitter): V3 {
  const { neck, eye } = EYES[face], c = Math.cos(lean), s = Math.sin(lean), z = neck[0] * s + neck[1] * c + eye[1];
  return [e[0] - Math.sin(yaw) * z, e[1] - (neck[0] * c - neck[1] * s) - eye[0], e[2] - Math.cos(yaw) * z];
}
export const sitter = (o: Sitter & Pick<Pose, 'left' | 'right' | 'feet' | 'knees'> & Pick<Seat, 'follow'>): Seat => ({
  group: 'hull', at: hips(o), yaw: o.yaw, face: o.face, outfit: o.outfit, tag: o.tag, seen: o.seen, follow: o.follow,
  pose: { lean: o.lean ?? -0.1, look: o.look, nod: o.nod, left: o.left, right: o.right, feet: o.feet, knees: o.knees },
});
const side = (k: number): Hand => ({ at: [k * 0.13, 0.1, 0.36], along: [-0.12 * k, -0.12, 1], palm: [0, -1, 0] });
export const holding = (y: number, z: number, wide = 0.09): Pick<Pose, 'left' | 'right'> => {
  const h = (k: number): Hand => ({ at: [k * wide, y, z], along: [-0.25 * k, 0.2, 1], palm: [-k, -0.25, 0], around: 0.018 });
  return { left: h(1), right: h(-1) };
};
export const SEATED: Pose['feet'] = [[0.15, -0.38, 0.42], [-0.15, -0.38, 0.42]], CROUCHED: Pose['feet'] = [[0.14, -0.4, 0.16], [-0.14, -0.4, 0.16]];

export interface Flyer extends Sitter {
  stick: V3; throttle?: V3; pedal: V3;
  grip?: 'both' | 'wheel'; swapped?: boolean;
  sway?: number;
}
const onStick = known('onStick', (hand: 'none' | 'both' | 'left' | 'right', sway: number): Follow => (p, v) => {
  for (const h of hand === 'none' ? [] : hand === 'both' ? [p.left, p.right] : [p[hand]]) h.at = [h.at[0] - v.stick.z * sway, h.at[1], h.at[2] - v.stick.x * sway];
});
export function flyer(o: Flyer): Seat {
  const at = hips(o), pedal = sub(o.pedal, at), wide = Math.abs(pedal[0]), sway = o.sway ?? 0.05, far = o.swapped ? -1 : 1, stick = o.stick;
  const upright = (p: V3, k: number): Hand => ({ at: sub(p, at), along: [-0.35 * k, 0.12, 1], palm: [-k, 0, -0.1], around: 0.017 });
  const rim = (k: number): Hand => ({ at: sub([stick[0] + k * 0.15, stick[1], stick[2]], at), along: [-0.25 * k, 0.35, 1], palm: [-k, 0, 0.35], around: 0.016 });
  const main = upright(stick, -far), other = o.throttle ? { at: sub(o.throttle, at), along: [0.3 * far, -0.05, 1] as V3, palm: [-0.15 * far, -1, 0] as V3, around: 0.018 } : o.grip === 'both' ? upright([stick[0], stick[1] - 0.05, stick[2]], far) : side(far);
  const [left, right] = o.grip === 'wheel' ? [rim(1), rim(-1)] : far > 0 ? [other, main] : [main, other];
  const close = (h: Hand, k: number): Hand => ({ elbow: [0.1 * k, -1, -0.7], ...h });
  return sitter({
    ...o, left: close(left, 1), right: close(right, -1), feet: [[wide, pedal[1] + 0.035, pedal[2] - 0.115], [-wide, pedal[1] + 0.035, pedal[2] - 0.115]],
    follow: onStick(o.grip === 'wheel' ? 'none' : o.grip === 'both' ? 'both' : far > 0 ? 'right' : 'left', sway),
  });
}
export const onGun = known('onGun', (at: V3, pivot: V3, most: number = 0.5): Follow => (p, v) => {
  const a = Math.max(-0.25, Math.min(most, v.gunPitch)), c = Math.cos(a), s = Math.sin(a);
  for (const h of [p.left, p.right]) { const [x, y, z] = sub(h.at, sub(pivot, at)); h.at = [x + pivot[0] - at[0], y * c + z * s + pivot[1] - at[1], z * c - y * s + pivot[2] - at[2]]; }
  p.nod = (p.nod ?? 0) - v.gunPitch * 0.6;
});
export const rightOnGun = known('rightOnGun', (at: V3, pivot: V3): Follow => {
  const both = onGun(at, pivot);
  return (p, v) => { const q = { ...p, left: { ...p.left } }; both(q, v); p.right = q.right; };
});
export const nods = known('nods', (nod: number, lean: number = 0): Follow => (p, s) => { p.nod = (p.nod ?? 0) - s.gunPitch * nod; if (lean) p.lean = -s.gunPitch * lean; });
export const onWheel = known('onWheel', (at: V3, hub: V3, foot: V3, roll: CabinPose, tilt: CabinPose): Follow => (p, v) => {
  const a = roll(v, 0)[2], b = tilt(v, 0)[0], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), wheel = sub(hub, at), root = sub(foot, at);
  const turned = ([x, y, z]: V3): V3 => [x * ca - y * sa, x * sa + y * ca, z], tilted = ([x, y, z]: V3): V3 => [x, y * cb - z * sb, y * sb + z * cb], add = (q: V3, r: V3): V3 => [q[0] + r[0], q[1] + r[1], q[2] + r[2]];
  for (const h of [p.left, p.right]) {
    h.at = add(tilted(sub(add(turned(sub(h.at, wheel)), wheel), root)), root);
    h.along = tilted(turned(h.along));
    h.palm = tilted(turned(h.palm));
  }
});
