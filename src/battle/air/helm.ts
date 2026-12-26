import { Vector3 } from 'three';
import { DEG, G, approach, clamp, lerp, smooth, wrapPi } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { HeliMem } from './heli.ts';

const UP = 13, DOWN = 9, SETTLE = 7, CREEP = 7;
export const NIMBLE = { tailed: { side: 17, back: 13, turn: 58 * DEG }, coaxial: { side: 24, back: 19, turn: 82 * DEG } } as const;
const FAST = 86, NEVER = 97;
const REST = 5 * DEG, FLAP = 5 * DEG, STICK = 13 * DEG;
const GLIDE = 36, TOUCH = 1.2;
export const MIDDLE = 0.5, IDLE = 0.06;

export interface Rig {
  F: Vector3;
  agl: number;
  ahead: number;
  right: number;
  dead: boolean;
  torque: number;
  rise: number;
  load: number;
  can: (typeof NIMBLE)[keyof typeof NIMBLE];
}
export interface Orders { sink: number; nose: number; bank: number; turn: number; tilt: number; }
const aim = new Vector3();

export function terrain(v: VehicleState, map: BattleMap, agl: number): number {
  const flat = Math.hypot(v.vel.x, v.vel.z);
  if (flat < 6) return -Infinity;
  const clear = Math.min(7, Math.max(1.5, agl * 0.7));
  let up = -Infinity;
  for (const t of [1, 1.8, 2.8, 4]) {
    const x = v.pos.x + v.vel.x * t, z = v.pos.z + v.vel.z * t, ground = Math.max(map.height(x, z, v.pos.y), map.waterLevel);
    up = Math.max(up, (ground + clear + (v.pos.y - map.height(v.pos.x, v.pos.z, v.pos.y) - agl) - v.pos.y) / t);
  }
  return up;
}

export function steer(v: VehicleState, m: HeliMem, input: ControlInput, r: Rig, h: number, out: Orders): Orders {
  aim.copy(input.aim);
  if (aim.lengthSq() < 1e-6) aim.copy(r.F);
  aim.normalize();
  const head = Math.atan2(r.F.x, r.F.z), el = Math.asin(clamp(aim.y, -1, 1)), off = Math.abs(aim.y) > 0.985 ? 0 : wrapPi(Math.atan2(aim.x, aim.z) - head);
  const flat = Math.hypot(r.ahead, r.right), slow = 1 - smooth(5, 15, flat), hold = input.brake, lift = (clamp(input.throttle, 0, 1) - MIDDLE) * 2, low = smooth(2, 14, r.agl);
  const fore = -clamp(input.pitch, -1, 1), side = clamp(input.roll, -1, 1);

  const most = Math.min(r.can.turn, (G * Math.tan(50 * DEG)) / Math.max(flat, 7));
  const want = input.yaw ? -clamp(input.yaw, -1, 1) * most : clamp(off * 2.1, -most, most);
  m.turn = approach(m.turn, want * (1 - r.load), 2.4 * h);
  out.turn = m.turn;

  m.hover = hold;
  let nose: number, push: number, swing: number;
  if (hold) {
    const still = flat < 1.2 && !fore && !side;
    if (still && !m.hold) m.hold = { x: v.pos.x + v.vel.x * 0.8, z: v.pos.z + v.vel.z * 0.8 };
    if (fore || side) m.hold = null;
    let toAhead = fore * CREEP, toRight = side * CREEP;
    if (m.hold) {
      const dx = m.hold.x - v.pos.x, dz = m.hold.z - v.pos.z, s = Math.sin(head), c = Math.cos(head);
      toAhead = clamp((dx * s + dz * c) * 0.45, -3, 3);
      toRight = clamp((dz * s - dx * c) * 0.45, -3, 3);
    }
    push = clamp((toAhead - r.ahead) * 0.9, -4.6, 3.2) / G;
    swing = clamp((toRight - r.right) * 0.9, -4.2, 4.2) / G;
    nose = lerp(-Math.atan(push), clamp(el, -FLAP, FLAP), slow * smooth(0.12, 0.05, Math.abs(push)));
  } else {
    m.hold = null;
    nose = clamp(el, -34 * DEG, 28 * DEG) - fore * STICK;
    if (r.ahead > FAST) nose += (r.ahead - FAST) * 1.6 * DEG;
    if (r.ahead < 0 && nose > 0) nose *= smooth(r.can.back + 3, r.can.back - 4, -r.ahead);
    const calm = slow * smooth(REST * 1.7, REST, Math.abs(el)) * (fore ? 0 : 1);
    push = lerp(Math.tan(-nose), clamp(-r.ahead * 0.8, -1.2, 1.2) / G, calm);
    swing = clamp((side * r.can.side - r.right) * 0.75, -4.5, 4.5) / G;
  }

  if (r.dead && r.load < 0.3) {
    const flare = smooth(26, 14, r.agl) * smooth(7, 12, r.ahead), cushion = smooth(6, 2.5, r.agl);
    nose = fore ? -fore * STICK : lerp(clamp((r.ahead - GLIDE) * 1.4 * DEG, -16 * DEG * smooth(12, 45, r.agl + r.ahead), 12 * DEG), 17 * DEG, flare) * (1 - cushion);
    push = Math.tan(-nose);
  }
  nose = clamp(nose, lerp(-9, -36, low) * DEG, lerp(7, 28, low) * DEG);
  const short = m.want - v.vel.y, need = r.dead || lift < -0.1 ? -1 : clamp((r.torque - 0.955) / 0.05, -1, 1);
  m.ease = Math.max(nose - DEG, m.ease + (need > 0 ? need * clamp(short + 0.25, 0, 3) * 1.6 : need * (1 + 14 * smooth(0.93, 0.8, r.torque))) * DEG * h);
  nose = Math.max(nose, Math.min(m.ease + (need > 0 ? clamp(short, 0, 4) * need * DEG : 0), 6 * DEG));
  out.nose = nose * (1 - r.load);
  out.tilt = clamp(Math.atan(push) + nose, -FLAP, FLAP) * (r.load > 0.2 ? 1 : slow);
  if (r.load > 0.2) out.tilt = clamp(fore * 1.4, -1, 1) * FLAP;
  const g = Math.atan(swing + (-m.turn * Math.max(0, r.ahead)) / G);
  out.bank = clamp(g, -56 * DEG, 56 * DEG) * lerp(0.35, 1, low) * (1 - r.load);

  const free = smooth(24, 45, r.ahead) * (hold ? 0 : 1), slope = el > 0 ? Math.max(0, el - 12 * DEG) : Math.min(0, el + 12 * DEG);
  let rate = lift > IDLE ? lift * UP : lift < -IDLE ? lift * lerp(DOWN, SETTLE, slow) : 0;
  const along = free * Math.sin(slope) * r.ahead;
  if (Math.abs(lift) > IDLE || Math.abs(along) > 0.3) { m.level = null; rate += along; } else {
    m.level ??= v.pos.y + v.vel.y * 1.1;
    rate = clamp((m.level - v.pos.y) * 0.9, -5, 5);
  }
  if (rate < 0) rate = Math.max(rate, -Math.max(TOUCH * 0.75, r.agl * 0.55));
  if (r.rise > rate && lift > -0.9) { rate = Math.min(UP, r.rise); if (m.level !== null) m.level = Math.max(m.level, v.pos.y); }
  out.sink = m.want = rate;
  if (flat > NEVER) out.nose = Math.max(out.nose, 4 * DEG);
  return out;
}
