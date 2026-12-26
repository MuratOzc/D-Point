import { Vector3 } from 'three';
import { clamp } from '../core/math.ts';
import type { SimEvent, SurfaceKind } from '../core/types/events.ts';
import type { V3 } from '../core/types/ids.ts';
import type { VehicleState } from '../core/types/state.ts';
import { getDef } from '../content/index.ts';
import type { SoundName } from '../content/sounds/names.ts';
import type { Breaking } from './breaking.ts';
import { SOUND_MS, apart, fall, haze, point, thin, type Point } from './ear.ts';
import { emit, inside, layered, vary, type Stage } from './stage.ts';

type Ev<T extends SimEvent['t']> = Extract<SimEvent, { t: T }>;
const SMALL_MM = 20, SMALL_REACH = 240, AUTO_REACH = 900, ORDNANCE_KEY = -500000, RIDE_KEY = -499999, FLYBY_M = 45, MOTOR_REACH = 2200, WHISTLE_REACH = 1000;
interface Knock { name: SoundName; lufs: number; rate: number; ricochet?: number; }
const EARTH: Knock = { name: 'dirt_small', lufs: -27, rate: 1 }, STONE: Knock = { name: 'hit_brick', lufs: -27, rate: 1.12, ricochet: 0.14 };
export const SMALL: Record<SurfaceKind, Knock> = {
  dirt: EARTH, grass: EARTH, sand: { name: 'hit_snow', lufs: -28, rate: 1.1 }, snow: { name: 'hit_snow', lufs: -29, rate: 0.95 }, ice: { name: 'hit_glass', lufs: -30, rate: 0.72, ricochet: 0.2 },
  rock: STONE, road: STONE, concrete: STONE, brick: { name: 'hit_brick', lufs: -26, rate: 0.96 }, water: { name: 'splash', lufs: -33, rate: 1.5 },
  wood: { name: 'hit_wood', lufs: -26, rate: 1 }, glass: { name: 'hit_glass', lufs: -28, rate: 1 }, metal: { name: 'hit_sheet', lufs: -27, rate: 1, ricochet: 0.1 },
};
const SOIL: Knock = { name: 'dirt_hit', lufs: -18, rate: 1 }, SLAB: Knock = { name: 'stone_hit', lufs: -18, rate: 1 };
export const LARGE: Record<SurfaceKind, Knock> = {
  dirt: SOIL, grass: SOIL, sand: { name: 'dirt_hit', lufs: -19, rate: 0.92 }, snow: { name: 'dirt_hit', lufs: -20, rate: 0.85 }, ice: { name: 'stone_hit', lufs: -18, rate: 1.2 },
  rock: SLAB, road: SLAB, concrete: SLAB, brick: { name: 'break_brick', lufs: -19, rate: 1 }, water: { name: 'splash', lufs: -20, rate: 1 },
  wood: { name: 'break_wood', lufs: -20, rate: 1 }, glass: { name: 'break_glass', lufs: -23, rate: 1 }, metal: { name: 'clang_ap', lufs: -18, rate: 0.95 },
};
const rel = new Vector3(), vel = new Vector3();

export class Impacts {
  private bangs: { p: Point; at: number }[] = [];
  private pending: { e: Ev<'impact'>; at: number }[] = [];
  private smallAt = 0;
  private crackAt = 0;
  private snapAt = 0;
  private smokeAt = -1;
  private readonly breaking: Breaking;
  constructor(breaking: Breaking) { this.breaking = breaking; }

  armor(s: Stage, e: Ev<'armorHit'>) {
    const own = e.victimId === s.ownId, mm = e.shell.caliberMm, at = point(e.pos), heat = e.shell.tntKg > 0.25;
    if (mm < SMALL_MM) {
      if (own && inside(s)) s.voices.play({ name: 'hit_small', lufs: -31, bus: 'crew', lp: 2600, rate: vary(0.12), pan: Math.random() * 0.6 - 0.3 });
      else if (this.sparse(s, 0.035)) emit(s, at, { name: 'hit_small', lufs: -25, ref: 10, exp: 0.9, bus: 'combat', rate: vary(0.12), reach: 380 });
      return;
    }
    const big = clamp((mm - 20) / 100, 0, 1), pen = e.outcome === 'pen' || e.outcome === 'kill', bounce = e.outcome === 'ricochet';
    if (own) {
      s.mix.dip(pen ? 9 : 6, s.now, 0.5);
      if (inside(s)) s.voices.play({ name: pen ? 'int_pen' : 'int_clang', lufs: (pen ? -13 : -15.5) + 3 * (big - 1), bus: 'crew', rate: vary(0.05), echo: undefined, prio: 25 });
      else s.voices.play({ name: 'int_clang', lufs: -26 + 3 * (big - 1), bus: 'crew', lp: 900, prio: 6 });
    }
    if (heat) { this.heatFlash(s, at, own); return; }
    emit(s, at, { name: pen ? 'pen_ap' : 'clang_ap', lufs: (pen ? -14 : -16.5) + 3 * (big - 1), ref: 10, exp: 0.62, bus: 'combat', echo: -16, rate: vary(0.05) * (1.15 - 0.2 * big), prio: own ? 20 : 4, reach: 2200 });
    if (bounce) emit(s, at, { name: 'ricochet', lufs: -21 + 2 * (big - 1), ref: 10, exp: 0.68, bus: 'combat', echo: -14, rate: vary(0.12) * (1.12 - 0.22 * big), prio: 4, reach: 1200 });
  }
  private heatFlash(s: Stage, at: Point, own: boolean) {
    emit(s, at, { name: 'clang_ap', lufs: -21, ref: 10, exp: 0.62, reach: 1600, bus: 'combat', prio: own ? 10 : 0 });
  }

  barrel(s: Stage, v: VehicleState) {
    const own = v.id === s.ownId;
    emit(s, { x: v.pos.x, y: v.pos.y + 2, z: v.pos.z }, { name: 'barrel_burst', lufs: -15, ref: 10, exp: 0.65, reach: 1500, bus: 'combat', echo: -15, prio: own ? 22 : 5, rate: vary(0.06) });
  }

  ground(s: Stage, e: Ev<'impact'>) { this.pending.push({ e, at: s.now }); }
  private settle(s: Stage) {
    for (const { e } of this.pending) {
      const at = point(e.pos), mm = e.shell.caliberMm;
      if (e.shell.tntKg >= 0.04 && e.shell.type !== 'APHE' && this.bangs.some((b) => s.now - b.at < 0.2 && apart(b.p, at) < 3)) continue;
      if (mm >= SMALL_MM && this.breaking.covers(at)) continue;
      this.strike(s, at, e.surface, mm, e.shell.tntKg);
    }
    this.pending.length = 0;
  }
  private strike(s: Stage, at: Point, surface: SurfaceKind, mm: number, tnt: number) {
    const d = s.ear.dist(at);
    if (mm < SMALL_MM) {
      if (d > SMALL_REACH || !this.sparse(s, 0.04)) return;
      const n = SMALL[surface];
      emit(s, at, { name: n.name, lufs: n.lufs, ref: 10, exp: 1, bus: 'combat', rate: n.rate * vary(0.12), reach: SMALL_REACH });
      if (n.ricochet && Math.random() < n.ricochet) emit(s, at, { name: 'ricochet', lufs: -30, ref: 10, exp: 0.8, bus: 'combat', rate: 1.2 * vary(0.12), reach: 350 });
      return;
    }
    const k = 5 * Math.log10(mm / 88), auto = mm < 37;
    if (auto && (d > AUTO_REACH || !this.sparse(s, 0.045))) return;
    const e = { bus: 'combat', ref: 10, exp: auto ? 0.8 : 0.7, reach: auto ? AUTO_REACH : 1500 } as const;
    if (auto && tnt > 0.005) { emit(s, at, { ...e, name: 'he_s', lufs: -21, rate: 1.35 * vary(0.08) }); return; }
    const n = auto ? SMALL[surface] : LARGE[surface];
    emit(s, at, { ...e, name: n.name, lufs: auto ? n.lufs + 5 : n.lufs + k, rate: n.rate * (auto ? 0.85 : 1) * vary(0.07) });
  }
  private sparse(s: Stage, gap: number) {
    if (s.now - this.smallAt < gap) return false;
    this.smallAt = s.now;
    return true;
  }

  boom(s: Stage, pos: V3, tnt: number, surface: SurfaceKind | 'air') {
    const p = point(pos), size = Math.log10(Math.max(0.04, tnt));
    this.bangs.push({ p, at: s.now });
    const near: SoundName = tnt < 0.3 ? 'he_s' : tnt < 2 ? 'he_m' : tnt < 20 ? 'he_l' : 'he_xl';
    const lufs = clamp(-14.5 + 2.6 * size, -18.5, -9), prio = 6 + 4 * size, exp = tnt > 20 ? 0.5 : 0.6, reach = clamp(3200 + 1900 * size, 1500, 9000);
    layered(s, p, { name: near, lufs, ref: 11, exp, reach, bus: 'combat', echo: -13, prio, rate: vary(0.05) }, 'boom_far', tnt > 20 ? 450 : 240, tnt > 20 ? 1500 : 800);
    if (surface === 'water') emit(s, p, { name: 'splash', lufs: lufs - 5, ref: 10, exp: 0.8, bus: 'combat', rate: tnt > 20 ? 0.75 : 1, reach: 900 });
    const d = s.ear.dist(p);
    if (d < 45 * Math.cbrt(tnt)) s.mix.dip(clamp(9 - d / 12, 2, 8), s.now + d / SOUND_MS, 0.5);
  }

  death(s: Stage, e: Ev<'kill'>) {
    const p = point(e.pos), air = getDef(e.victimDef).kind === 'air';
    if (e.victimDef === 'toilet') { emit(s, p, { name: 'toilet_burst', lufs: -11, ref: 14, exp: 0.55, bus: 'combat', echo: -14, reach: 3000, prio: 18, rate: 1 }); return; }
    if (e.cause === 'ammo') layered(s, p, { name: 'cookoff', lufs: -12, ref: 12, exp: 0.55, reach: 5000, bus: 'combat', echo: -13, prio: 16 }, 'boom_far', 350, 1100);
    else if (air && (e.cause === 'breakup' || e.cause === 'fuel')) emit(s, p, { name: 'he_m', lufs: -15, ref: 25, exp: 0.6, bus: 'combat', echo: -12, reach: 4000 });
  }

  smoke(s: Stage, e: Ev<'smoke'>) {
    this.smokeAt = Math.max(this.smokeAt + 0.045, s.now);
    if (this.smokeAt > s.now + 0.3) return;
    const own = e.vehicleId === s.ownId, v = s.world.vehicles.get(e.vehicleId);
    if (own) s.voices.play({ name: 'smoke_pop', lufs: -24, bus: 'combat', at: this.smokeAt, rate: vary(0.08), pan: Math.random() - 0.5, echo: -14 });
    else if (v) emit(s, { x: v.pos.x, y: v.pos.y + 2, z: v.pos.z }, { name: 'smoke_pop', lufs: -23, ref: 10, exp: 0.8, bus: 'combat', reach: 700 });
  }
  flare(s: Stage, e: Ev<'flare'>) {
    if (e.vehicleId === s.ownId) s.voices.play({ name: 'flare_pop', lufs: -28, bus: 'combat', rate: vary(0.08), pan: Math.random() * 0.8 - 0.4 });
    else emit(s, point(e.pos), { name: 'flare_pop', lufs: -26, ref: 20, exp: 0.8, bus: 'combat', reach: 700 });
  }

  update(s: Stage) {
    this.settle(s);
    if (this.bangs.length) this.bangs = this.bangs.filter((b) => s.now - b.at < 0.3);
    this.passing(s);
  }

  private passing(s: Stage) {
    let motors = 0, whistles = 0;
    const { ear, now, dt } = s;
    if (dt <= 0) return;
    for (const sh of s.world.shells.values()) {
      const own = sh.ownerId === s.ownId, d2 = sh.def;
      rel.copy(sh.pos).sub(ear.pos);
      const dist = rel.length();
      if (d2.motor && d2.caliberMm >= 100 && dist < MOTOR_REACH && motors < 3 && sh.age < d2.motor.burnS + 4) {
        const n = rel.dot(vel.copy(sh.vel)) / Math.max(1, dist), lit = sh.age < d2.motor.burnS;
        s.loops.want(ORDNANCE_KEY - sh.id, 'missile_loop', 'combat', (lit ? -20 : -30) - fall(dist, 15, 0.75) - thin(dist, MOTOR_REACH) + (own ? -3 : 0), clamp(SOUND_MS / Math.max(120, SOUND_MS + n), 0.55, 1.7), haze(dist), ear.pan(sh.pos));
        motors++;
        continue;
      }
      const speed = sh.vel.length(), bomb = d2.type === 'BOMB' || d2.type === 'GBU';
      if (own) {
        if (!bomb || (s.own && dist > ear.dist(s.own.pos))) continue;
        if (dist < 90 && vel.copy(sh.vel).sub(ear.vel).length() < 0.4 * speed) {
          s.loops.want(RIDE_KEY, 'bomb_fall', 'combat', -26 + 14 * Math.log10(Math.max(40, speed) / 180) - fall(dist, 25, 0.8), clamp(0.72 + speed / 620, 0.75, 1.35));
          continue;
        }
      }
      if ((bomb || (d2.type === 'HE' && speed < 330)) && dist < WHISTLE_REACH && whistles < 2) {
        const closing = -rel.dot(sh.vel) / Math.max(1, dist);
        if (closing > -20) { s.loops.want(ORDNANCE_KEY - sh.id, 'shell_whistle', 'combat', -29 - fall(dist, 60, 0.9) - thin(dist, WHISTLE_REACH), clamp(1.18 - sh.vel.y * -0.0016, 0.7, 1.2), haze(dist), ear.pan(sh.pos)); whistles++; }
        continue;
      }
      if (dist > FLYBY_M + speed * dt * 1.5 || speed < 350) continue;
      vel.copy(sh.vel).sub(ear.vel);
      const v2 = vel.lengthSq(), t = -rel.dot(vel) / v2;
      if (t > 0 || t <= -dt || sh.age < -t) continue;
      const cx = rel.x + vel.x * t, cy = rel.y + vel.y * t, cz = rel.z + vel.z * t, miss = Math.hypot(cx, cy, cz), at = { x: ear.pos.x + cx, y: ear.pos.y + cy, z: ear.pos.z + cz }, big = d2.caliberMm >= 37;
      if (big ? miss > FLYBY_M : miss > 14) continue;
      if (big) {
        if (now - this.crackAt < 0.08) continue;
        this.crackAt = now;
        s.voices.play({ name: 'crack_shell', lufs: -17 - fall(miss, 5, 0.8), bus: 'combat', at: now + miss / SOUND_MS, pos: at, near: true, rate: vary(0.05), prio: 12 });
      } else if (now - this.snapAt > 0.045) {
        this.snapAt = now;
        s.voices.play({ name: 'snap_bullet', lufs: -25 - fall(miss, 2.5, 0.7), bus: 'combat', at: now + miss / SOUND_MS, pos: at, near: true, rate: vary(0.1) });
      }
    }
  }
  reset() {
    this.bangs.length = 0;
    this.pending.length = 0;
    this.smokeAt = -1;
  }
}
