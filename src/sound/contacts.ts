import { Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import type { GroundDef } from '../core/types/vehicles.ts';
import type { Tow, VehicleState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import { SNAP_M, hookAt, stretchOf } from '../battle/ground/tow.ts';
import { fall, haze, thin } from './ear.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { ram, slam } from './heavy.ts';
import { felt, inside, vary, type Stage } from './stage.ts';

const KEY = -700000, NEAR_M = 260, GRIND_REACH = 320, AGAIN_S = 0.5, TOUCH_M = 0.4, TAUT_M = 0.03, SNAPPED_M = SNAP_M * 0.6, LANDS_MS = 1.6;
interface Touch { closing: number; at: number; }
interface Cable { tow: Tow; stretch: number; tautAt: number; }
const mid = new Vector3(), rel = new Vector3(), end = new Vector3();

const axes: [x: number, z: number, halfL: number, halfW: number][] = [[0, 0, 0, 0], [0, 0, 0, 0]];
export function gapOf(a: VehicleState, b: VehicleState): number {
  [a, b].forEach((v, i) => {
    const { x, y, z, w } = v.quat, fx = 2 * (x * z + w * y), fz = 1 - 2 * (x * x + y * y), l = Math.hypot(fx, fz) || 1, { dims } = getDef(v.defId);
    axes[i] = [fx / l, fz / l, dims[2] / 2, dims[0] / 2];
  });
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
  let most = -Infinity;
  for (const [fx, fz] of axes) for (const [nx, nz] of [[fx, fz], [fz, -fx]] as const) {
    let half = 0;
    for (const [ax, az, l, w] of axes) half += l * Math.abs(ax * nx + az * nz) + w * Math.abs(az * nx - ax * nz);
    most = Math.max(most, Math.abs(dx * nx + dz * nz) - half);
  }
  return most;
}

export class Contacts {
  private readonly touches = new Map<number, Touch>();
  private readonly cables = new Map<number, Cable>();
  private readonly ground: VehicleState[] = [];
  private readonly pushed = new Set<number>();
  private readonly downward = new Map<number, number>();

  update(s: Stage) {
    if (s.dt <= 0) return;
    const { ground } = this;
    ground.length = 0;
    for (const v of s.world.vehicles.values()) if (getDef(v.defId).kind === 'ground') { ground.push(v); this.cable(s, v); }
    for (const id of this.cables.keys()) if (!s.world.vehicles.has(id)) this.cables.delete(id);
    for (let i = 0; i < ground.length; i++) for (let k = i + 1; k < ground.length; k++) this.pair(s, ground[i], ground[k]);
    for (const v of ground) if (!v.alive) this.wreck(s, v);
    for (const id of this.downward.keys()) if (!s.world.vehicles.has(id)) this.downward.delete(id);
    this.pushed.clear();
  }
  private wreck(s: Stage, v: VehicleState) {
    const { massT, dims } = getDef(v.defId) as GroundDef, now = Math.max(-v.vel.y, (Math.hypot(v.angVel.x, v.angVel.z) * dims[0]) / 2), was = this.downward.get(v.id) ?? 0, down = was > LANDS_MS && now < 0.4 * was, slide = Math.hypot(v.vel.x, v.vel.z);
    if (down) slam(s, false, v.pos.clone(), massT, was);
    this.downward.set(v.id, down ? 0 : Math.max(now, was - 4 * s.dt));
    if (slide < 0.4 || !v.grounded || this.pushed.has(v.id)) return;
    mid.copy(v.pos);
    this.grind(s, v.id * 65536 + v.id, 'push_loop', -33 + 9 * Math.log10(slide), s.ear.dist(mid), false);
  }

  private pair(s: Stage, a: VehicleState, b: VehicleState) {
    const da = getDef(a.defId) as GroundDef, db = getDef(b.defId) as GroundDef, key = a.id * 65536 + b.id;
    rel.subVectors(b.pos, a.pos);
    const d = rel.length();
    if (d > (da.dims[2] + db.dims[2]) / 2 + 1 || d < 0.1 || (a.vel.lengthSq() + b.vel.lengthSq() < 0.02 && !this.touches.has(key))) { this.touches.delete(key); return; }
    mid.addVectors(a.pos, b.pos).multiplyScalar(0.5);
    mid.y += 1;
    const ear = s.ear.dist(mid);
    if (ear > NEAR_M * 2) return;
    rel.multiplyScalar(1 / d);
    const va = a.vel.dot(rel), vb = b.vel.dot(rel), closing = va - vb, own = a.id === s.own?.id || b.id === s.own?.id, light = Math.min(da.massT, db.massT);
    let t = this.touches.get(key);
    if (!t) this.touches.set(key, (t = { closing, at: -9 }));
    const before = t.closing, struck = before > 0.7 && before - closing > 0.45 * before && s.now - t.at > AGAIN_S && gapOf(a, b) < TOUCH_M;
    t.closing = struck ? closing : Math.max(closing, before - 6 * s.dt);
    if (struck) {
      t.at = s.now;
      ram(s, own, { x: mid.x, y: mid.y, z: mid.z }, light, before);
    }
    const along = Math.min(Math.abs(va), Math.abs(vb)), pushed = !a.alive || !b.alive ? along : 0, slide = rel.subVectors(a.vel, b.vel).length();
    if ((pushed <= 0.25 && slide <= 0.5) || gapOf(a, b) > TOUCH_M) return;
    if (pushed > 0.25) { this.pushed.add(a.id).add(b.id); this.grind(s, key, 'push_loop', -33 + 9 * Math.log10(pushed), ear, own); }
    else this.grind(s, key, 'scrape_loop', -37 + 9 * Math.log10(slide), ear, own);
  }
  private grind(s: Stage, key: number, name: SoundName, lufs: number, d: number, own: boolean) {
    s.loops.want(KEY - key, name, own && inside(s) ? 'crew' : 'combat', Math.min(-22, lufs) - fall(d, 10, 0.9) - thin(d, GRIND_REACH), 1, own && inside(s) ? 1800 : haze(d), s.ear.pan(mid));
  }

  private cable(s: Stage, v: VehicleState) {
    const was = this.cables.get(v.id), tow = v.tow ?? null, own = v.id === s.own?.id || (tow ?? was?.tow)?.otherId === s.own?.id;
    if (!tow) {
      if (!was) return;
      this.cables.delete(v.id);
      const snapped = was.stretch > SNAPPED_M, at = hookAt(v, was.tow.mine, end).clone();
      felt(s, own, at, snapped ? { name: 'tow_snap', lufs: -19, ref: 8, exp: 0.8, reach: 700, bus: 'combat', prio: own ? 14 : 2 } : { name: 'tow_hook', lufs: -33, ref: 6, exp: 1, reach: 120, bus: 'combat', rate: 0.9 * vary(0.05) });
      return;
    }
    const o = s.world.vehicles.get(tow.otherId), at = hookAt(v, tow.mine, end);
    if (!was) {
      this.cables.set(v.id, { tow, stretch: -1, tautAt: -9 });
      felt(s, own, at.clone(), { name: 'tow_hook', lufs: -30, ref: 6, exp: 1, reach: 120, bus: 'combat', rate: vary(0.05), prio: own ? 8 : 0 });
      return;
    }
    if (!o) return;
    const stretch = stretchOf(v, o, tow), d = s.ear.dist(at), taut = stretch > TAUT_M;
    was.tow = tow;
    if (taut && was.stretch <= TAUT_M && s.now - was.tautAt > 1.5) felt(s, own, at.clone(), { name: 'tow_tight', lufs: clamp(-30 + 5 * v.vel.length(), -30, -21), ref: 8, exp: 0.95, reach: 260, bus: 'combat', rate: vary(0.06), prio: own ? 9 : 0 });
    if (taut) was.tautAt = s.now;
    was.stretch = stretch;
    const pull = clamp(stretch / 0.5, 0, 1) * clamp(Math.max(v.vel.length(), 0.25) / 1.5, 0, 1);
    if (pull > 0.04) s.loops.want(KEY + v.id + 1, 'tow_strain', 'combat', -36 + 8 * Math.log10(pull) - fall(d, 8, 1) - thin(d, 160), 0.85 + 0.25 * pull, haze(d), s.ear.pan(at));
  }
  reset() {
    this.touches.clear();
    this.downward.clear();
    this.cables.clear();
  }
}
