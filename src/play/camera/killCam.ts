import { Quaternion, Vector3, type PerspectiveCamera } from 'three';
import { DEG, clamp, lerp } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { DeathFilm, Stance } from '../../core/types/hits.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';

const UP = new Vector3(0, 1, 0);
export const FOV = 40;
const AIM_S = 2, WAIT_S = 2, XRAY_S = 5.5, CLOSING_S = 3.4, WRECKED_S = 3.4;
const FLIGHT_S = 2.7, FLIGHT_MS = 220, FLIGHT_MOST_S = 4.4;
const LEAVE_S = 0.35, CAUGHT_S = 1.7;
const TOUCH_S = 0.4, THROWN = 1.28, FALL_S = 1.6, SHORT_M = 14;
const ARRIVE = 3, STEPS = 160;
const LOOKS = 72, LOOKS_AT_ONCE = 9, ROUND = 9, MARGIN_M = 0.6, OVER_M = 0.5, EASE_M = 5;
const LIFTS = [0, 1.6, 4, 7, 11, 16, 23], BACK = 2.2, FARTHER = 2.4, GAZE_M = 12;

const soft = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
const mirror = (i: number) => { const j = Math.abs(i); return Math.min(j, 2 * (LOOKS - 1) - j); };
const V = (p: V3) => new Vector3(...p);
const a = new Vector3(), b = new Vector3(), dir = new Vector3(), right = new Vector3(), over = new Vector3(), at = new Vector3(), look = new Vector3(), eye = new Vector3(), q = new Quaternion();

export interface Place { pos: Vector3; quat: Quaternion; }
type Sight = Pick<BattleMap, 'height' | 'raycastTerrain' | 'raycastProps' | 'waterLevel'>;
interface Stand { az: number; el: number; r: number; }

export class KillCam {
  readonly film: DeathFilm;
  readonly kind: 'shot' | 'fall' | 'near' | 'ram';
  readonly fireAt: number;
  readonly hitAt: number;
  readonly end: number;
  private readonly skip: number;
  private readonly length: number;
  private readonly path: { p: Vector3; s: number; t: number }[] = [];
  private readonly way = new Float64Array(STEPS + 1);
  private readonly map: Sight;
  private readonly gone: ReadonlySet<number>;
  private readonly reach: number;
  private readonly tail: number;
  private gaze = 16;
  private readonly hold = { back: 12, lat: 3.4, up: 1.5 };
  private side = 1;
  private readonly lift = new Float32Array(LOOKS);
  private looked = 0;
  private stand: Stand = { az: 0, el: 0.3, r: 12 };
  private turn = 1;
  private readonly heart = new Vector3();
  private readonly base: number;
  private room = { back: 1, up: 0, at: 0 };

  constructor(film: DeathFilm, victim: VehicleId, map: Sight, gone: ReadonlySet<number>) {
    this.film = film;
    this.map = map;
    this.gone = gone;
    const vd = getDef(victim), own = Math.max(...vd.dims) / 2;
    let s = 0;
    for (const [t, ...p] of film.path) {
      const v = V(p), last = this.path.at(-1);
      if (last) s += v.distanceTo(last.p);
      this.path.push({ p: v, s, t });
    }
    this.kind = film.why === 'ram' ? 'ram' : s < SHORT_M ? 'near' : film.shooter ? 'shot' : 'fall';
    const { path } = this, late = path.findLast((p) => p.t <= (path.at(-1)?.t ?? 0) - FALL_S);
    this.skip = this.kind === 'fall' ? late?.s ?? 0 : 0;
    this.length = s - this.skip;
    this.fireAt = this.kind === 'shot' ? AIM_S : 0;
    this.hitAt = this.kind === 'ram' ? CLOSING_S : this.kind === 'near' ? WAIT_S : this.fireAt + this.layOut();
    this.end = this.hitAt + (this.kind === 'ram' ? WRECKED_S : XRAY_S);
    this.reach = Math.min(own * (vd.kind === 'air' ? 1.6 : 1) + 4.5, Math.max(3, this.length - 6));
    this.tail = vd.kind === 'air' ? 5 : 3.4;
    this.heart.copy(V(film.victim.pos)).addScaledVector(a.set(0, 1, 0).applyQuaternion(q.fromArray(film.victim.quat)), vd.dims[1] * 0.45);
    if (this.kind === 'ram') this.heart.lerp(a.set(...film.shooter!.pos).setY(film.shooter!.pos[1] + vd.dims[1] * 0.45), 0.4);
    this.from(this.kind === 'ram' ? null : this.length, dir);
    this.base = Math.hypot(dir.x, dir.z) > 0.15 ? Math.atan2(-dir.x, -dir.z) : 0.6;
    const half = Math.tan((FOV * DEG) / 2), wide = Math.hypot(vd.dims[0], vd.dims[2]);
    this.stand.r = Math.max(wide / (2 * half * 1.5 * 0.72), vd.dims[1] / (2 * half * 0.42), 5) * (this.kind === 'ram' ? 1.5 : 1);
    if (film.shooter) this.settle(film.shooter);
    this.chooseStand();
  }
  makeRoom(at: number, up: number) {
    const { az, el, r } = this.stand;
    eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(r * THROWN).add(this.heart);
    this.room = { back: Math.max(1, THROWN * this.open(this.heart, eye)), up, at };
  }

  private layOut() {
    const { way, length } = this, seconds = clamp(FLIGHT_S + length / FLIGHT_MS, 0, FLIGHT_MOST_S), leave = this.kind === 'fall' ? 1 : 0.05, brake = 1.2 + Math.min(0.8, length / 1400);
    for (let i = 1; i <= STEPS; i++) { const u = (i - 0.5) / STEPS; way[i] = way[i - 1] + lerp(leave, 1, soft(0, 0.5, u)) * (1 - u) ** brake; }
    const least = Math.min(ARRIVE * seconds, length * 0.5), scale = (length - least) / way[STEPS];
    for (let i = 1; i <= STEPS; i++) way[i] = way[i] * scale + (least * i) / STEPS;
    return seconds;
  }
  flown(t: number) {
    if (t <= this.fireAt || this.kind === 'ram' || this.kind === 'near') return 0;
    if (t >= this.hitAt) return this.length;
    const x = ((t - this.fireAt) / (this.hitAt - this.fireAt)) * STEPS, i = Math.floor(x);
    return lerp(this.way[i], this.way[i + 1], x - i);
  }
  pace(t: number) {
    const { fireAt, hitAt } = this;
    if (t >= hitAt) return lerp(0.16, 0.4, soft(hitAt + 0.3, hitAt + 1.6, t));
    return t < fireAt ? lerp(0.6, 0.25, soft(0, fireAt, t)) : lerp(fireAt ? 0.25 : 0.6, 0.16, soft(fireAt, hitAt, t));
  }
  private point(s: number, out: Vector3) {
    const { path } = this, d = s + this.skip;
    if (path.length < 2) return out.copy(path[0]?.p ?? this.heart);
    let i = 1;
    while (i < path.length - 1 && path[i].s < d) i++;
    const p = path[i - 1], n = path[i];
    return out.copy(p.p).lerp(n.p, (d - p.s) / Math.max(n.s - p.s, 1e-3));
  }
  private from(s: number | null, out: Vector3) {
    const { shooter, victim } = this.film;
    if (s === null) return out.copy(V(shooter!.vel)).sub(b.set(...victim.vel)).normalize();
    if (this.path.length < 2 || this.length < 0.5) return shooter ? out.copy(V(victim.pos)).sub(b.set(...shooter.pos)).normalize() : out.set(0, -1, 0);
    return out.copy(this.point(Math.min(s + 1.5, this.length), a)).sub(this.point(Math.max(0, s - 1.5), b)).normalize();
  }
  private clock(t: number) {
    if (this.kind === 'ram') { const left = Math.max(0, this.hitAt - t); return -0.32 * (left - TOUCH_S * (1 - Math.exp(-left / TOUCH_S))); }
    const { path } = this, d = this.flown(t) + this.skip;
    if (path.length < 2) return path[0]?.t ?? 0;
    if (t < this.fireAt) {
      const left = this.fireAt - t, u = left / this.fireAt, slow = ((this.way[1] * STEPS) / (this.hitAt - this.fireAt)) * (path[1].t / Math.max(path[1].s, 1));
      return -(slow * left + (0.5 - slow) * this.fireAt * (u ** 3 - u ** 4 / 2));
    }
    let i = 1;
    while (i < path.length - 1 && path[i].s < d) i++;
    const p = path[i - 1], n = path[i];
    return lerp(p.t, n.t, clamp((d - p.s) / Math.max(n.s - p.s, 1e-3), 0, 1));
  }
  private moved(s: Stance, seconds: number, out: Place) {
    out.pos.set(...s.pos).addScaledVector(b.set(...s.vel), seconds);
    out.quat.fromArray(s.quat);
  }
  shooter(t: number, out: Place) { this.moved(this.film.shooter!, this.clock(t), out); }
  victim(t: number, out: Place) { this.moved(this.film.victim, this.kind === 'ram' ? this.clock(t) : t >= this.hitAt ? 0 : this.clock(t) - (this.path.at(-1)?.t ?? 0), out); }
  round(t: number, pos: Vector3, way: Vector3) { return (this.kind === 'shot' || this.kind === 'fall') && t >= this.fireAt && t < this.hitAt && this.along(this.flown(t), pos, way); }
  along(s: number, pos: Vector3, way: Vector3) {
    const d = clamp(s, 0, this.length);
    this.point(d, pos);
    this.from(d, way);
    return s === d;
  }

  private open(from: Vector3, to: Vector3) {
    dir.copy(to).sub(from);
    const d = dir.length();
    if (d < 0.05) return 1;
    dir.divideScalar(d);
    const { map, gone } = this, reach = d + MARGIN_M, land = map.raycastTerrain(from, dir, reach);
    return clamp((Math.min(land < 0 ? Infinity : land, map.raycastProps(from, dir, reach, gone)?.dist ?? Infinity, map.raycastProps(from, dir, reach, gone, 'soft')?.dist ?? Infinity) - MARGIN_M) / d, 0, 1);
  }
  private above(p: Vector3, m: number) { p.y = Math.max(p.y, Math.max(this.map.height(p.x, p.z, p.y + 1), this.map.waterLevel) + m); return p; }
  private settle(s: NonNullable<DeathFilm['shooter']>) {
    const def = getDef(this.film.by.def), air = def.kind === 'air', [w, h, l] = def.dims, start = this.path[0]?.p ?? V(s.pos), { hold } = this;
    if (this.kind === 'ram') return;
    this.from(0, look);
    const out = Math.max(0, a.copy(start).sub(b.set(...s.pos)).dot(look));
    Object.assign(hold, air ? { back: out + l * 1.2 + 3, lat: w * 0.6, up: h * 0.55 + 1.2 } : { back: out + l * 0.55 + 8, lat: w / 2 + 2.2, up: 1.7 });
    if (air) this.gaze = 3;
    const want = { ...hold }, body = V(s.pos).setY(s.pos[1] + h * 0.85);
    let best = -1, side = 1;
    for (const [near, up] of [[1, 0], [0.75, 0.3], [0.8, 2.4], [0.55, 3.6], [0.4, 5.5]] as const) for (const way of [1, -1]) {
      this.side = way;
      const seen = this.open(body, this.spot(-want.back * near, want.lat * Math.max(near, 0.8), want.up + up, eye));
      if (seen > best + 0.02) { best = seen; side = way; Object.assign(hold, { back: want.back * near, lat: want.lat * Math.max(near, 0.8), up: want.up + up }); }
      if (seen >= 1) return;
    }
    this.side = side;
    hold.back *= Math.max(best, 0.3);
  }
  private spot(c: number, lat: number, up: number, out: Vector3) {
    this.from(clamp(c, 0, this.length), at);
    this.point(Math.max(c, 0), out);
    if (c < 0) out.addScaledVector(at, c);
    right.crossVectors(at, UP);
    if (right.lengthSq() < 1e-4) right.set(Math.cos(this.base), 0, -Math.sin(this.base)); else right.normalize();
    over.crossVectors(right, at);
    return out.addScaledVector(right, lat * this.side).addScaledVector(over, up);
  }
  private ride(t: number, out: Vector3, high = 0) {
    const { hold, length } = this, s = this.flown(t), stop = length - this.reach, go = this.fireAt ? soft(this.fireAt + LEAVE_S, this.fireAt + CAUGHT_S, t) : 1;
    const far = lerp(-hold.back + 0.9 * soft(0, AIM_S * 1.6, t), s - this.tail - high * BACK, go), left = stop - far, c = left >= EASE_M ? far : left <= -EASE_M ? stop : stop - (left + EASE_M) ** 2 / (4 * EASE_M), along = this.fireAt ? soft(1, 45, c) : 1;
    this.spot(c, lerp(hold.lat, 0.95, along), lerp(hold.up, 0.75, along), out);
    if (c < 0 && this.film.shooter) out.addScaledVector(b.set(...this.film.shooter.vel), this.clock(Math.min(t, this.fireAt)) * (1 - go));
    return c;
  }
  private chooseStand() {
    const { heart, stand } = this;
    let best = -1;
    const pick: Stand = { ...stand }, came = this.kind === 'shot' || this.kind === 'fall' ? new Vector3() : null;
    if (came) this.ride(this.hitAt, came);
    const nose = a.set(0, 0, 1).applyQuaternion(q.fromArray(this.film.victim.quat)), yaw = Math.atan2(nose.x, nose.z);
    const plain = (off: number) => Math.abs(Math.asin(Math.min(1, Math.abs(Math.sin(this.base + off * DEG - yaw)))) / DEG - 52) + Math.max(0, Math.abs(off) - 50) * 0.8;
    const sides = (this.kind === 'ram' ? [90, 70, 110] : [20, 32, 44, 56, 68]).flatMap((off) => [off * this.side, -off * this.side]);
    if (this.kind !== 'ram') sides.sort((x, y) => plain(x) - plain(y));
    for (const el of [15, 26, 42, 62]) for (const off of sides) {
      const az = this.base + off * DEG;
      eye.set(Math.sin(az) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az) * Math.cos(el * DEG)).multiplyScalar(stand.r).add(heart);
      const seen = Math.min(this.open(heart, eye), came ? 0.6 + 0.4 * this.open(came, eye) : 1);
      if (seen > best + 0.02) { best = seen; Object.assign(pick, { az, el: el * DEG }); this.turn = -Math.sign(off); }
      if (best >= 1) { this.stand = pick; return; }
    }
    this.stand = { ...pick, r: Math.max(pick.r * best, 4) };
  }
  survey() {
    if (this.kind === 'ram' || this.kind === 'near' || this.looked >= LOOKS) return true;
    for (let n = 0; n < LOOKS_AT_ONCE && this.looked < LOOKS; n++) {
      const i = this.looked++, step = (this.hitAt - this.fireAt) / (LOOKS - 1), t = this.fireAt + i * step;
      if (this.ride(t, eye) < 0) continue;
      this.ride(t + step, look);
      const on = Math.max(look.distanceTo(eye), 1), back = eye.clone(), front = eye.clone();
      this.from(clamp(this.flown(t), 0, this.length), look);
      back.addScaledVector(look, -3);
      front.addScaledVector(look, on);
      const y = [back.y, front.y] as const;
      this.lift[i] = LIFTS.find((up) => { back.y = y[0] + up; front.y = y[1] + up; return this.open(back, front) >= 1; }) ?? 0;
    }
    if (this.looked < LOOKS) return false;
    const near = (list: Float32Array, i: number, r: number) => Array.from({ length: r * 2 + 1 }, (_, k) => list[mirror(i + k - r)]), raw = this.lift.slice();
    const high = raw.map((_, i) => Math.max(...near(raw, i, ROUND)));
    for (let i = 0; i < LOOKS; i++) this.lift[i] = near(high, i, ROUND).reduce((sum, y, k) => sum + y * (1 + Math.cos((Math.PI * (k - ROUND)) / (ROUND + 1))), 0) / (2 * ROUND + 2);
    return true;
  }
  private climb(t: number) {
    const x = clamp((t - this.fireAt) / (this.hitAt - this.fireAt), 0, 1) * (LOOKS - 1), i = Math.floor(x);
    const [p, q0, q1, n] = [i - 1, i, i + 1, i + 2].map((k) => this.lift[mirror(k)]), u = x - i;
    return Math.max(0, q0 + 0.5 * u * (q1 - p + u * (2 * p - 5 * q0 + 4 * q1 - n + u * (3 * (q0 - q1) + n - p))));
  }
  private swing(t: number) { return this.kind === 'ram' ? 1 : this.kind === 'near' ? 1 : soft(this.hitAt - 0.3, this.hitAt + 1.5, t); }

  place(cam: PerspectiveCamera, t: number) {
    const { stand, heart } = this, w = this.swing(t), calm = soft(this.hitAt - 0.3, this.hitAt + 3.2, t), turn = 10 * DEG * this.turn * calm, push = this.kind === 'near' ? 1 + 0.5 * (1 - soft(0, this.hitAt, t)) : this.kind === 'ram' ? 1.25 - 0.25 * soft(0, this.hitAt, t) : 1;
    const thrown = this.room.up ? soft(this.hitAt + this.room.at - 0.3, this.hitAt + this.room.at + 1.1, t) : 0;
    let az = stand.az + turn, el = stand.el, r = stand.r * push * (1 - 0.05 * calm) * lerp(1, this.room.back, thrown);
    look.copy(heart);
    if (w < 1) {
      const high = this.climb(t);
      this.ride(t, eye, high);
      eye.y += high;
      this.above(eye, OVER_M);
      const s = this.flown(t), ahead = (this.kind === 'shot' ? lerp(this.gaze, 9, soft(this.fireAt + LEAVE_S, this.fireAt + CAUGHT_S, t)) : 12) + high * FARTHER;
      const left = this.length - s - ahead, near = clamp(-left / ahead, 0, 1);
      this.point(left >= GAZE_M ? s + ahead : left <= -GAZE_M ? this.length : this.length - (left + GAZE_M) ** 2 / (4 * GAZE_M), look);
      look.lerp(heart, near * near * (3 - 2 * near) * 0.6);
      if (this.film.shooter && t < this.fireAt) look.addScaledVector(b.set(...this.film.shooter.vel), this.clock(t));
      if (w > 0) {
        const d = a.copy(eye).sub(heart), dist = d.length(), az0 = Math.atan2(d.x, d.z), el0 = Math.asin(clamp(d.y / dist, -1, 1));
        let sweep = az - az0;
        sweep -= Math.round(sweep / (2 * Math.PI)) * 2 * Math.PI;
        az = az0 + sweep * w; el = lerp(el0, el, w); r = lerp(dist, r, w);
        look.lerp(heart, w);
      }
    }
    if (w > 0) this.above(eye.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(r).add(heart), OVER_M);
    cam.position.copy(eye);
    cam.position.y += this.room.up * thrown;
    look.y += this.room.up * thrown;
    cam.up.copy(UP);
    cam.lookAt(look);
    return FOV;
  }
}
