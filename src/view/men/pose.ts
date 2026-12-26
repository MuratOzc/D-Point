import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';

/** Joints of one man in the pose his clothes were made in: seated, hips at the origin, facing +Z, +X his left. Written by art/crew/men.py. */
export interface Bones { names: string[]; up: number[]; at: V3[]; }
export type Side = 'l' | 'r';
export interface Hand { at: V3; along: V3; palm: V3; around?: number; elbow?: V3; }
export interface Pose { lean?: number; look?: number; nod?: number; left: Hand; right: Hand; feet: [V3, V3]; knees?: V3; }

const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;
const _q = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3(), _m = new THREE.Matrix4(), _i = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);

export class Skeleton {
  readonly matrices: Float32Array;
  readonly bones: Bones;
  private readonly rest: THREE.Vector3[];
  private readonly turnOf: THREE.Quaternion[];
  private readonly spot: THREE.Vector3[];
  private readonly under: number[][];
  private readonly index: Map<string, number>;
  constructor(bones: Bones) {
    this.bones = bones;
    this.rest = bones.at.map((p) => new THREE.Vector3(...p));
    this.spot = this.rest.map((p) => p.clone());
    this.turnOf = bones.at.map(() => new THREE.Quaternion());
    this.index = new Map(bones.names.map((n, i) => [n, i]));
    this.under = bones.at.map((_, k) => bones.at.flatMap((__, i) => { let q = i; while (q > k) q = bones.up[q]; return q === k ? [i] : []; }));
    this.matrices = new Float32Array(bones.at.length * 16);
  }
  private at(name: string) { return this.index.get(name)!; }
  joint(name: string) { return this.spot[this.at(name)]; }
  private turn(k: number, q: THREE.Quaternion) {
    const o = _t.copy(this.spot[k]);
    for (const i of this.under[k]) { this.turnOf[i].premultiply(q); this.spot[i].sub(o).applyQuaternion(q).add(o); }
  }
  private aim(k: number, tip: number, to: THREE.Vector3) {
    _a.copy(this.spot[tip]).sub(this.spot[k]).normalize();
    _b.copy(to).sub(this.spot[k]).normalize();
    this.turn(k, _q.setFromUnitVectors(_a, _b));
  }
  private reach(a: number, b: number, c: number, to: THREE.Vector3, hint: V3) {
    const l1 = this.rest[a].distanceTo(this.rest[b]), l2 = this.rest[b].distanceTo(this.rest[c]), from = this.spot[a];
    _d.copy(to).sub(from);
    const l = Math.min(_d.length(), (l1 + l2) * 0.998), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l);
    _d.normalize();
    _n.set(...hint).addScaledVector(_d, -_d.dot(_n)).normalize();
    _c.copy(from).addScaledVector(_d, x).addScaledVector(_n, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
    _e.copy(from).addScaledVector(_d, l);
    this.aim(a, b, _c);
    this.aim(b, c, _e);
  }
  private frame(d: THREE.Vector3, n: THREE.Vector3, out: THREE.Quaternion) {
    const x = d.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x)).normalize();
    return out.setFromRotationMatrix(_m.makeBasis(x, y, new THREE.Vector3().crossVectors(x, y)));
  }
  private palm(s: Side, d: THREE.Vector3, n: THREE.Vector3) {
    const h = this.joint(`hand_${s}`);
    d.copy(this.joint(`middle_01_${s}`)).sub(h).normalize();
    _a.copy(this.joint(`index_01_${s}`)).sub(h);
    _b.copy(this.joint(`pinky_01_${s}`)).sub(h);
    n.crossVectors(_b, _a).multiplyScalar(s === 'l' ? 1 : -1);
    n.addScaledVector(d, -n.dot(d)).normalize();
  }
  private hold(s: Side, h: Hand) {
    const along = new THREE.Vector3(...h.along).normalize(), out = new THREE.Vector3(...h.palm), r = h.around ?? 0.03, side = s === 'l' ? 1 : -1;
    out.addScaledVector(along, -out.dot(along)).normalize();
    const wrist = new THREE.Vector3(...h.at).addScaledVector(along, -0.088).addScaledVector(out, -(r + 0.022));
    const arm = this.at(`upperarm_${s}`), fore = this.at(`lowerarm_${s}`), hand = this.at(`hand_${s}`);
    const gap = wrist.distanceTo(this.spot[arm]) - 0.97 * (this.rest[arm].distanceTo(this.rest[fore]) + this.rest[fore].distanceTo(this.rest[hand]));
    if (gap > 0) this.turn(this.at(`clavicle_${s}`), _q.setFromAxisAngle(Y, -side * Math.min(0.32, gap / 0.15)));
    this.reach(arm, fore, hand, wrist, h.elbow ?? [side * 0.75, -1, -0.25]);
    const d = new THREE.Vector3(), n = new THREE.Vector3(), want = this.frame(along, out, new THREE.Quaternion());
    this.palm(s, d, n);
    const twist = want.clone().multiply(this.frame(d, n, _q1).invert());
    const ax = _a.copy(this.spot[hand]).sub(this.spot[fore]).normalize(), half = Math.atan2(twist.x * ax.x + twist.y * ax.y + twist.z * ax.z, twist.w) * (twist.w < 0 ? -1 : 1);
    this.turn(fore, _q.setFromAxisAngle(ax, Math.max(-0.6, Math.min(0.6, half))));
    this.palm(s, d, n);
    this.turn(hand, want.multiply(this.frame(d, n, _q1).invert()));
    const more = h.around === undefined ? -0.35 : Math.min(0.62, Math.max(-0.1, (0.034 - r) * 26)), bend = new THREE.Vector3().crossVectors(along, out);
    FINGERS.forEach((f, i) => { for (const k of [1, 2, 3]) this.turn(this.at(`${f}_0${k}_${s}`), _q.setFromAxisAngle(bend, more * (0.92 + i * 0.05) * (k === 1 ? 0.8 : k === 2 ? 1 : 0.7))); });
    for (const k of [2, 3]) {
      const t = this.at(`thumb_0${k}_${s}`);
      _a.copy(this.spot[t]).sub(this.joint(`thumb_0${k - 1}_${s}`));
      _b.copy(this.joint(`middle_02_${s}`)).sub(this.spot[t]);
      this.turn(t, _q.setFromAxisAngle(_a.cross(_b).normalize(), more * 0.8));
    }
  }
  set(p: Pose, breath = 0, blink = 0, glance = 0) {
    this.rest.forEach((r, i) => { this.spot[i].copy(r); this.turnOf[i].identity(); });
    const lean = p.lean ?? 0, about = (name: string, axis: THREE.Vector3, a: number) => { this.turn(this.at(name), _q.setFromAxisAngle(axis, a)); };
    about('pelvis', X, lean * 0.7);
    _c.copy(this.joint('thigh_l')).add(this.joint('thigh_r')).multiplyScalar(-0.5);
    for (const s of this.spot) s.add(_c);
    about('spine_02', X, lean * 0.3 - breath * 0.006);
    about('spine_03', X, -breath * 0.008);
    about('clavicle_l', new THREE.Vector3(0, 0, 1), breath * 0.012);
    about('clavicle_r', new THREE.Vector3(0, 0, 1), -breath * 0.012);
    const nod = (p.nod ?? 0) - lean * 0.9, look = p.look ?? 0;
    about('neck_01', Y, look * 0.4);
    about('neck_01', X, nod * 0.4);
    about('head', Y, look * 0.6);
    _d.set(Math.cos(look), 0, -Math.sin(look));
    about('head', _d, nod * 0.6);
    this.turn(this.at('eye_l'), _q.setFromAxisAngle(Y, glance));
    this.turn(this.at('eye_r'), _q.setFromAxisAngle(Y, glance));
    for (const s of ['l', 'r'] as const) this.turn(this.at(`lid_${s}`), _q.setFromAxisAngle(_d, blink * 0.62));
    for (const [i, s] of (['l', 'r'] as const).entries()) {
      const x = i === 0 ? 1 : -1, f = p.feet[i], [kx, ky, kz] = p.knees ?? [0.12, 1, 0.5];
      this.reach(this.at(`thigh_${s}`), this.at(`calf_${s}`), this.at(`foot_${s}`), _t.set(...f).clone(), [kx * x, ky, kz]);
      const foot = this.at(`foot_${s}`);
      this.turn(foot, _q.copy(this.turnOf[foot]).invert());
      this.hold(s, i === 0 ? p.left : p.right);
    }
    this.rest.forEach((r, i) => {
      _m.compose(this.spot[i], this.turnOf[i], _s).multiply(_i.makeTranslation(-r.x, -r.y, -r.z)).toArray(this.matrices, i * 16);
    });
  }
}
const _s = new THREE.Vector3(1, 1, 1);
