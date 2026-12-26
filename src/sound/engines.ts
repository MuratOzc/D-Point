import { Vector3 } from 'three';
import { clamp, damp, lerp, smooth, wrapPi } from '../core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../core/types/vehicles.ts';
import type { VehicleState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import { SOUND_MS, fall, haze, thin } from './ear.ts';
import type { Bus } from './mixer.ts';
import { airVoice, groundVoice, type AirVoice, type GroundVoice, type Motor, type RotorVoice } from './profiles.ts';
import { inside, vary, type Stage } from './stage.ts';

const TRAIL = 80, TRAIL_S = 0.1, NEAREST = 6, C2 = SOUND_MS * 0.35;
const LAYERS = 16;
const L = { rev: 0, burner: 3, whine: 4, tracks: 5, tracks2: 6, squeal: 7, turret: 8, cabin: 9, wind: 10, buffet: 11, fire: 12, flap: 13, slap: 1, tail: 2 } as const;
const REACH = { ground: 1500, running: 500, fire: 420, prop: 4500, jet: 8000, rotor: 7000 } as const, LOST = -62;

const _side = new Vector3();
const side = (v: VehicleState) => _side.set(1, 0, 0).applyQuaternion(v.quat).dot(v.vel);

class Track {
  readonly id: number;
  readonly def: VehicleDef;
  readonly ground: GroundVoice | null;
  readonly air: AirVoice | null;
  seen = 0;
  rpm = 0.2;
  load = 0.3;
  gear = 1;
  gearDown = false;
  flaps = 0;
  flapping = 0;
  yaw = 0;
  slew = 0;
  squeal = 0;
  squealGoal = 0;
  squealAt = 0;
  hidden = 0;
  hiddenGoal = 0;
  hiddenAt = 0;
  burner = 0;
  speed = 0;
  readonly heard = new Vector3();
  shift = 1;
  private readonly trail = Array.from({ length: TRAIL }, () => ({ t: -1e9, p: new Vector3(), v: new Vector3() }));
  private head = 0;
  private count = 0;
  private laid = -1e9;

  constructor(v: VehicleState) {
    this.id = v.id;
    this.def = getDef(v.defId);
    this.ground = groundVoice(v.defId);
    this.air = airVoice(v.defId);
    this.gear = v.gear;
    this.gearDown = v.gearDown;
    this.flaps = v.flaps ?? 0;
    this.yaw = v.turretYaw;
    this.rpm = v.rpm;
    this.heard.copy(v.pos);
  }
  lay(clock: number, v: VehicleState) {
    if (clock - this.laid < TRAIL_S) return;
    this.laid = clock;
    this.head = (this.head + 1) % TRAIL;
    const e = this.trail[this.head];
    e.t = clock;
    e.p.copy(v.pos);
    e.v.copy(v.vel);
    this.count = Math.min(TRAIL, this.count + 1);
  }
  hear(clock: number, v: VehicleState, ear: Vector3, earVel: Vector3) {
    let t1 = clock, p1 = v.pos, v1 = v.vel;
    let vx = v.vel.x, vy = v.vel.y, vz = v.vel.z;
    this.heard.copy(v.pos);
    for (let i = 0; i < this.count; i++) {
      const e = this.trail[(this.head - i + TRAIL) % TRAIL], late = (clock - e.t) * SOUND_MS - e.p.distanceTo(ear);
      if (late >= 0 || i === this.count - 1) {
        const ahead = p1.distanceTo(ear) - (clock - t1) * SOUND_MS, k = late >= 0 ? clamp(late / Math.max(1e-3, late + ahead), 0, 1) : 0;
        this.heard.lerpVectors(e.p, p1, k);
        vx = lerp(e.v.x, v1.x, k); vy = lerp(e.v.y, v1.y, k); vz = lerp(e.v.z, v1.z, k);
        break;
      }
      t1 = e.t; p1 = e.p; v1 = e.v;
    }
    const nx = ear.x - this.heard.x, ny = ear.y - this.heard.y, nz = ear.z - this.heard.z, d = Math.hypot(nx, ny, nz) || 1;
    const toward = (vx * nx + vy * ny + vz * nz) / d, away = (earVel.x * nx + earVel.y * ny + earVel.z * nz) / d;
    this.shift = clamp((SOUND_MS - away) / Math.max(C2, SOUND_MS - toward), 0.5, 1.9);
  }
}

export class Engines {
  private readonly tracks = new Map<number, Track>();
  private readonly near: { t: Track; v: VehicleState; d: number; loss: number; rank: number }[] = [];
  private clock = 0;
  private frame = 0;

  track(id: number): { heard: Vector3; shift: number; hidden: number } | null { return this.tracks.get(id) ?? null; }

  update(s: Stage) {
    const { dt, ear } = s;
    this.clock += dt;
    this.frame++;
    const near = this.near;
    near.length = 0;
    for (const v of s.world.vehicles.values()) {
      let t = this.tracks.get(v.id);
      if (!t || t.def.id !== v.defId) this.tracks.set(v.id, (t = new Track(v)));
      t.seen = this.frame;
      this.feel(s, t, v);
      if (t.air) {
        t.lay(this.clock, v);
        if (v.id === s.own?.id) { t.heard.copy(v.pos); t.shift = 1; } else t.hear(this.clock, v, ear.pos, ear.vel);
      } else t.heard.copy(v.pos);
      if (v.id === s.own?.id) continue;
      const running = v.alive || (t.air && !v.grounded);
      if (!running) continue;
      const d = ear.dist(t.heard), loss = t.air ? fall(d, 30, 0.8) + thin(d, REACH[t.air.kind]) : fall(d, 12, 0.76) + thin(d, REACH.ground);
      if (this.clock > t.hiddenAt) {
        t.hiddenAt = this.clock + 0.4 + Math.random() * 0.2;
        t.hiddenGoal = d < 1600 ? ear.shade(t.heard) : 0;
      }
      t.hidden = damp(t.hidden, t.hiddenGoal, 3, dt);
      near.push({ t, v, d, loss, rank: (t.air ? -20 : -26) - loss });
    }
    for (const [id, t] of this.tracks) if (t.seen !== this.frame) this.tracks.delete(id);
    if (s.own) {
      const t = this.tracks.get(s.own.id)!;
      if (t.ground) this.ownGround(s, t, s.own, t.ground); else this.ownAir(s, t, s.own, t.air!);
    }
    near.sort((a, b) => b.rank - a.rank);
    let power = 0, px = 0;
    near.forEach((n, i) => {
      if (i < NEAREST) { this.other(s, n.t, n.v, n.d, n.loss); return; }
      const e = 10 ** ((n.rank - 2) / 10);
      power += e;
      px += e * ear.pan(n.t.heard);
    });
    if (power > 10 ** (LOST / 10)) s.loops.want(-1, 'diesel_mid', 'engine', Math.min(-43, 10 * Math.log10(power)), 0.82, 260, clamp(px / power, -0.6, 0.6));
    this.fires(s);
  }
  reset() { this.tracks.clear(); }

  private feel(s: Stage, t: Track, v: VehicleState) {
    const { dt } = s;
    if (dt <= 0) return;
    const rise = (v.rpm - t.rpm) / dt, speed = t.ground ? (Math.abs(v.trackL) + Math.abs(v.trackR)) / 2 : v.vel.length(), pull = (speed - t.speed) / dt;
    t.rpm = damp(t.rpm, v.rpm, 14, dt);
    t.speed = damp(t.speed, speed, 12, dt);
    t.load = damp(t.load, t.ground ? clamp(0.25 + rise * 0.35 + pull * 0.16 + v.rpm * 0.35, 0, 1) : clamp(v.throttle, 0, 1), 3.5, dt);
    t.burner = damp(t.burner, v.afterburner ? 1 : 0, v.afterburner ? 5 : 3.2, dt);
    t.slew = damp(t.slew, Math.abs(wrapPi(v.turretYaw - t.yaw)) / dt, 16, dt);
    t.yaw = v.turretYaw;
  }

  private motor(s: Stage, key: number, m: Motor, rpm: number, load: number, bus: Bus, gain: number, shift: number, lp: number, pan: number, single = false) {
    const f = clamp((rpm - 0.2) / 0.8, -0.2, 1.15), rev = Math.max(m.idle * 0.7, m.idle + (m.top - m.idle) * f), n = m.revs.length;
    const lufs = lerp(m.quiet, m.loud, clamp(f, 0, 1) ** 0.75) + (load - 0.5) * 2.4 + gain;
    let i = 0;
    while (i < n - 2 && rev > m.revs[i + 1][1]) i++;
    const hi = m.revs[i + 1], k = hi ? clamp(Math.log(rev / m.revs[i][1]) / Math.log(hi[1] / m.revs[i][1]), 0, 1) : 0;
    const bright = Math.min(lp, 2600 + 15000 * load * load + 3500 * clamp(f, 0, 1));
    for (const [j, w] of [[i, Math.cos((k * Math.PI) / 2)], [i + 1, Math.sin((k * Math.PI) / 2)]] as const) {
      const r = m.revs[j];
      if (!r || w < 0.03 || (single && w < 0.7)) continue;
      s.loops.want(key + j, r[0], bus, lufs + (single ? 0 : 20 * Math.log10(w)), clamp(m.pitch * shift * (rev / r[1]) ** m.follow, 0.4, 2.4), bright, pan);
    }
  }
  private running(s: Stage, key: number, t: Track, g: GroundVoice, v: VehicleState, bus: Bus, gain: number, lp: number, pan: number, own: boolean) {
    const sp = t.speed;
    if (sp > 0.25) {
      const lufs = -41 + 15 * Math.log10(Math.max(0.3, sp) / 1.5) + gain;
      if (lufs < LOST) return;
      if (g.run === 'steel') {
        const k = smooth(3, 8, sp);
        if (k < 0.97) s.loops.want(key + L.tracks, 'tracks_slow', bus, lufs + 20 * Math.log10(Math.cos((k * Math.PI) / 2)), clamp(sp / 2.6, 0.55, 1.9), lp, pan);
        if (k > 0.03) s.loops.want(key + L.tracks2, 'tracks_fast', bus, lufs + 20 * Math.log10(Math.sin((k * Math.PI) / 2)), clamp(sp / 8.7, 0.6, 1.5), lp, pan);
      } else if (g.run === 'ski') {
        const ice = s.ear.map?.surface(t.heard.x, t.heard.z, t.heard.y) === 'ice', skid = own || lufs > -58 ? Math.abs(side(v)) : 0;
        s.loops.want(key + (ice ? L.tracks2 : L.tracks), ice ? 'ski_ice' : 'ski_snow', bus, lufs - 3.5 + 6 * smooth(1, 7, skid), clamp(0.74 + 0.02 * sp + 0.02 * skid, 0.7, 1.3), Math.min(lp, 2600 + 520 * sp + 700 * skid), pan);
      } else s.loops.want(key + L.tracks, g.run === 'pad' ? 'tracks_pad' : 'tyres', bus, lufs - (g.run === 'pad' ? 1.5 : 3), clamp(0.72 + 0.035 * sp, 0.7, 1.45), lp, pan);
    }
    if (!own || g.run === 'tyre' || g.run === 'ski') return;
    if (this.clock > t.squealAt) {
      t.squealAt = this.clock + 0.25 + Math.random() * 0.9;
      const scrub = Math.abs(v.trackL - v.trackR);
      t.squealGoal = scrub > 1.2 && Math.random() < 0.62 ? clamp(scrub / 6, 0.2, 1) * (0.5 + Math.random() * 0.5) : 0;
    }
    t.squeal = damp(t.squeal, t.squealGoal, 7, s.dt);
    if (t.squeal > 0.04) s.loops.want(key + L.squeal, 'track_squeal', bus, -40 + 20 * Math.log10(t.squeal) + gain + (g.run === 'pad' ? -5 : 0), 0.85 + 0.25 * t.squeal, Math.min(lp, 5200), pan);
  }

  private ownGround(s: Stage, t: Track, v: VehicleState, g: GroundVoice) {
    const key = v.id * LAYERS, hull = inside(s), pan = s.ear.pan(v.pos) * 0.5;
    this.motor(s, key, g.motor, t.rpm, t.load, 'own', hull ? 0.5 : 0, 1, 22000, pan);
    this.running(s, key, t, g, v, 'own', hull ? 1 : 0, 9000, pan, true);
    if (hull) s.loops.want(key + L.cabin, 'hull_interior', 'crew', -36 + 5 * t.rpm + 4 * clamp(t.speed / 10, 0, 1), 0.9 + 0.15 * t.rpm, 3000);
    const top = ((t.def as GroundDef).turret.traverseDegS * Math.PI) / 180, x = clamp(t.slew / Math.max(0.1, top), 0, 1);
    if (t.slew > 0.012) s.loops.want(key + L.turret, g.turret, 'crew', (hull ? -36 : -41) + 7 * Math.sqrt(x) + Math.min(0, 20 * Math.log10(t.slew / 0.03)), 0.72 + 0.36 * x, hull ? 7000 : 4200);
    if (v.gear !== t.gear) {
      if (t.speed > 0.6 && !(t.def as GroundDef).airscrew) s.voices.play({ name: 'gear_shift', lufs: hull ? -31 : -37, bus: 'crew', rate: vary(0.08), pan: 0 });
      t.gear = v.gear;
    }
  }

  private ownAir(s: Stage, t: Track, v: VehicleState, a: AirVoice) {
    const key = v.id * LAYERS, def = t.def as AirDef, cockpit = inside(s), airspeed = v.vel.length(), k = clamp(airspeed / def.vne, 0, 1.1);
    if (a.kind === 'prop') this.motor(s, key, a.motor, t.rpm, t.load, 'own', cockpit ? 1.5 : 0, 1, 22000, 0);
    else if (a.kind === 'rotor') this.rotor(s, key, t, v, a, 'own', cockpit ? -5 : 0, 1, cockpit ? 1300 : 22000, 0, 0, 0, cockpit);
    else {
      const p = clamp((t.rpm - 0.25) / 0.75, 0, 1), base = lerp(-34, -25.5, p ** 0.8) + a.level;
      s.loops.want(key, 'jet_dry', 'own', base - (cockpit ? 2 : 0), a.pitch * lerp(0.74, 1.04, p), lerp(2600, 11000, p));
      if (t.burner > 0.02) s.loops.want(key + L.burner, 'jet_burner', 'own', -21.5 + a.level + 20 * Math.log10(t.burner), a.pitch * lerp(0.82, 1, t.burner), 14000);
      s.loops.want(key + L.whine, 'jet_whine', 'own', base + a.whine - (cockpit ? 0 : 3), a.pitch * lerp(0.55, 1, p), 6500);
      if (cockpit) s.loops.want(key + L.cabin, 'jet_cockpit', 'crew', lerp(-34, -29, p), lerp(0.9, 1.05, p), 6000);
    }
    s.loops.want(key + L.wind, 'wind_rush', 'own', (def.rotor ? -56 : -50) + 22 * k ** 1.3 + (cockpit ? 5 : 0) + clamp(v.gLoad - 3, 0, 5) * 0.5, 0.75 + 0.5 * k, 1500 + 9000 * k);
    const stall = def.aero.clMax / def.aero.clAlpha, shake = v.grounded || def.rotor ? 0 : smooth(0.72, 1.1, Math.abs(v.aoa) / stall) * smooth(0.2, 0.5, airspeed / def.stallMs);
    if (shake > 0.03) s.loops.want(key + L.buffet, 'buffet', 'crew', -29 + 20 * Math.log10(shake), 0.9 + 0.3 * k, cockpit ? 2500 : 1200);
    if (v.gearDown !== t.gearDown) {
      t.gearDown = v.gearDown;
      s.voices.play({ name: 'flap_gear', lufs: cockpit ? -30 : -37, bus: 'crew' });
    }
    const flaps = v.flaps ?? 0, turning = s.dt > 0 && Math.abs(flaps - t.flaps) / s.dt > 0.004 ? 1 : 0;
    if (turning) t.flapping = 0.12;
    else if (t.flapping > 0 && (t.flapping -= s.dt) <= 0) s.voices.play({ name: 'flap_stop', lufs: cockpit ? -35 : -42, bus: 'crew', rate: vary(0.05) });
    t.flaps = flaps;
    if (t.flapping > 0) s.loops.want(key + L.flap, 'flap_motor', 'crew', cockpit ? -37 : -44, 1.05, cockpit ? 6000 : 3000);
  }

  private other(s: Stage, t: Track, v: VehicleState, d: number, loss: number) {
    const key = v.id * LAYERS, pan = s.ear.pan(t.heard), lp = haze(d) * lerp(1, 0.3, t.hidden), cut = loss + 7 * t.hidden, dead = v.alive ? 1 : 0.82 + 0.1 * Math.sin(this.clock * 5 + v.id);
    if (t.ground) {
      this.motor(s, key, t.ground.motor, t.rpm, t.load, 'engine', -cut, 1, lp, pan, d > 160);
      this.running(s, key, t, t.ground, v, 'engine', -cut - thin(d, REACH.running), lp, pan, false);
      return;
    }
    const a = t.air!;
    if (a.kind === 'prop') { this.motor(s, key, a.motor, t.rpm, t.load, 'engine', -cut + 5, t.shift * dead, lp, pan, d > 700); return; }
    if (a.kind === 'rotor') { this.rotor(s, key, t, v, a, 'engine', 9 - cut + 3 * Math.max(0, this.facing(v, s.ear.pos, d)), t.shift, lp, pan, thin(d, 1700), thin(d, 1000), false); return; }
    const p = clamp((t.rpm - 0.25) / 0.75, 0, 1), base = lerp(-29, -17, p) + a.level - cut;
    const facing = this.facing(v, s.ear.pos, d);
    s.loops.want(key, 'jet_dry', 'engine', base - 2.5 * Math.max(0, facing), a.pitch * lerp(0.78, 1.04, p) * t.shift * dead, lp, pan);
    if (t.burner > 0.05) s.loops.want(key + L.burner, 'jet_burner', 'engine', -13.5 + a.level - cut + 20 * Math.log10(t.burner), a.pitch * t.shift, lp, pan);
    s.loops.want(key + L.whine, 'jet_whine', 'engine', base + a.whine + 4 * facing - thin(d, 900), a.pitch * lerp(0.6, 1, p) * t.shift, lp, pan);
  }
  private rotor(s: Stage, key: number, t: Track, v: VehicleState, a: RotorVoice, bus: Bus, gain: number, shift: number, lp: number, pan: number, tailLoss: number, whineLoss: number, cabin: boolean) {
    const works = (type: string) => t.def.modules.some((m, i) => m.type === type && v.modules[i].hp > 0);
    const turn = clamp(t.rpm, 0, 1.15), on = turn < 0.03 || !works('rotor') ? -80 : 50 * Math.log10(turn), fast = v.vel.length(), sink = Math.exp(-(((v.vel.y + 3.5) / 3) ** 2)) * smooth(6, 18, fast) * (1 - smooth(50, 70, fast));
    const cut = v.grounded ? 0 : clamp((a.twin ? 0.36 : 0.24) + 0.72 * sink + 1.3 * Math.max(0, v.gLoad - 1.12) + 0.6 * smooth(66, 84, fast), 0, 1.15), main = a.pitch * turn * shift;
    if (on > -45) {
      s.loops.want(key, a.twin ? 'twin_main' : 'rotor_main', bus, -27.5 + a.level + on + 6 * (t.load - 0.55) + gain, main, lp, pan);
      if (cut > 0.05) s.loops.want(key + L.slap, a.twin ? 'twin_slap' : 'rotor_slap', bus, -21.5 + a.level + on + 20 * Math.log10(cut) + gain, main, lp, pan);
      if (a.tail !== null) s.loops.want(key + L.tail, 'rotor_tail', bus, -37 + a.tail + on + gain - tailLoss, main, lp, pan);
    }
    const run = clamp((t.rpm - 0.05) / 0.95, 0, 1);
    if (works('engine') && (v.fuel ?? 1) > 0) s.loops.want(key + L.whine, 'heli_turbine', bus, lerp(-46, -36.5, run) + a.whine + 3 * (t.load - 0.55) + gain - whineLoss, lerp(0.62, 1, run) * shift, cabin ? 2600 : lp, pan);
    if (cabin) s.loops.want(key + L.cabin, 'heli_cabin', 'crew', -28 + 0.4 * on + 3 * (t.load - 0.55), clamp(main, 0.5, 1.2), 9000);
  }
  private facing(v: VehicleState, ear: Vector3, d: number) {
    const q = v.quat, fx = 2 * (q.x * q.z + q.w * q.y), fy = 2 * (q.y * q.z - q.w * q.x), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return clamp((fx * (ear.x - v.pos.x) + fy * (ear.y - v.pos.y) + fz * (ear.z - v.pos.z)) / Math.max(1, d), -1, 1);
  }

  private fires(s: Stage): void {
    let first: VehicleState | null = null, second: VehicleState | null = null, d1: number = REACH.fire, d2: number = REACH.fire;
    for (const v of s.world.vehicles.values()) {
      if (!(v.fire > 0) && (v.alive || s.world.time - v.diedAt > 40)) continue;
      const d = s.ear.dist(v.pos);
      if (d < d1) { second = first; d2 = d1; first = v; d1 = d; } else if (d < d2) { second = v; d2 = d; }
    }
    for (const [v, d] of [[first, d1], [second, d2]] as const) {
      if (!v) continue;
      const age = v.alive ? 0 : s.world.time - v.diedAt;
      s.loops.want(v.id * LAYERS + L.fire, 'fire_loop', v.id === s.own?.id ? 'own' : 'combat', -30 - fall(d, 9, 0.9) - thin(d, REACH.fire) - (age > 20 ? (age - 20) * 1.7 : 0), 0.96, haze(d), s.ear.pan(v.pos));
    }
  }
}
