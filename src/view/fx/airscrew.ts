import { smooth } from '../../core/math.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import * as THREE from 'three';
import { getDef } from '../../content/index.ts';
import { slump } from '../vehicles/slump.ts';
import { clods, fuelBall, glow, scrap, sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { LIT } from './sprites.ts';
import { frame, groundOf, type FxStage } from './stage.ts';

const SKI_Z = 1.5, TAIL_Z = 0.7, HALF_W = 0.165, SOLE_M = 1.5;
const _f = new THREE.Vector3(), _l = new THREE.Vector3();

class Groove { on = false; lx = 0; lz = 0; rx = 0; rz = 0; roll = 0; }

export class AirscrewFx {
  private readonly grooves = [new Groove(), new Groove(), new Groove(), new Groove()];
  private spray = 0;
  private wash = 0;

  update(s: FxStage, dt: number, v: VehicleState, def: GroundDef, d: number) {
    if (!v.grounded || d > 3000) { for (const g of this.grooves) g.on = false; return; }
    _f.set(0, 0, 1).applyQuaternion(v.quat);
    _l.set(1, 0, 0).applyQuaternion(v.quat);
    const inWater = v.pos.y < s.map.waterLevel - 0.15, reach = d < 250 ? 1 : d < 900 ? 0.5 : 0.22, bulk = d < 250 ? 1 : d < 900 ? 1.5 : 2.4;
    if (!inWater) this.stream(s, dt, v, d, reach, bulk);
    if (!def.skis || inWater) return;
    if (d < 500) this.cut(s, v, def, d);
    this.powder(s, dt, v, def, d, reach, bulk);
  }

  private stream(s: FxStage, dt: number, v: VehicleState, d: number, reach: number, bulk: number) {
    const g = groundOf(s, s.map.surface(v.pos.x, v.pos.z, v.pos.y + 1)), blow = Math.max(0, v.rpm - 0.3) / 0.7;
    this.wash += dt * 15 * blow * Math.min(1, g.loose) * s.density * reach;
    while (this.wash > 1) {
      this.wash--;
      const back = -SKI_Z - rand(1.4, 4.2), aside = srand() * (0.7 - back * 0.12), x = v.pos.x + _f.x * back + _l.x * aside, z = v.pos.z + _f.z * back + _l.z * aside, y = s.map.height(x, z, v.pos.y + 1), out = rand(3.5, 9) * blow;
      s.sp.add(LIT, x, y + 0.12, z, rand(0.7, 1.7), 0).vel(v.vel.x * 0.35 - _f.x * out + _l.x * aside * 1.3, rand(0.2, 1.1) * blow, v.vel.z * 0.35 - _f.z * out + _l.z * aside * 1.3).size(0.3 * bulk, rand(1, 1.9) * bulk, 1.6).move(1.7, 0.12, 1, 0.5)
        .rgb(g.dust[0], g.dust[1], g.dust[2], 0.06).fade(0.26 * blow * Math.min(1, g.loose), 0.12, 0.2).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
      if (d < 60 && g.loose >= 1 && Math.random() < 0.25) { frame(-_f.x, 0.3, -_f.z); clods(s, x, y + 0.05, z, 1 / s.density, 6 * blow, 0.6, 0.014, g.soil[0], g.soil[1], g.soil[2]); }
    }
  }

  private cut(s: FxStage, v: VehicleState, def: GroundDef, d: number) {
    const speed = Math.hypot(v.vel.x, v.vel.z), slip = speed > 0.5 ? Math.abs(v.vel.x * _l.x + v.vel.z * _l.z) / speed : 0, hw = Math.min(0.62, HALF_W * Math.sqrt(1 - slip * slip) + (SOLE_M / 2) * slip);
    let wx = _l.x, wz = _l.z;
    if (speed > 0.5) { const back = v.vel.x * _f.x + v.vel.z * _f.z < 0 ? -1 : 1; wx = (v.vel.z / speed) * back; wz = (-v.vel.x / speed) * back; }
    this.grooves.forEach((q, i) => {
      const own = i < 2 ? smooth(0.06, 0.14, slip) : 1;
      if (own < 0.05) { q.on = false; return; }
      const side = (i & 1 ? -1 : 1) * def.running.gauge * 0.5, along = i < 2 ? SKI_Z - TAIL_Z : -SKI_Z - TAIL_Z, cx = v.pos.x + _l.x * side + _f.x * along, cz = v.pos.z + _l.z * side + _f.z * along;
      const ax = cx + wx * hw, az = cz + wz * hw, bx = cx - wx * hw, bz = cz - wz * hw;
      if (!q.on) { q.on = true; q.lx = ax; q.lz = az; q.rx = bx; q.rz = bz; return; }
      const step = Math.hypot((ax + bx - q.lx - q.rx) / 2, (az + bz - q.lz - q.rz) / 2);
      if (step > 9) { q.on = false; return; }
      if (step < (d < 120 ? 0.7 : 1.5) + speed * 0.07) return;
      const g = groundOf(s, s.map.surface(cx, cz, v.pos.y + 1)), to = q.roll + step;
      s.gd.track(v.pos.y, q.lx, q.lz, q.rx, q.rz, ax, az, bx, bz, q.roll, to, Math.min(0.95, 0.35 + g.loose * 0.55) * (1 - 0.35 * slip) * own, g.soil, true);
      q.roll = to % 628; q.lx = ax; q.lz = az; q.rx = bx; q.rz = bz;
    });
  }

  private powder(s: FxStage, dt: number, v: VehicleState, def: GroundDef, d: number, reach: number, bulk: number) {
    const speed = Math.hypot(v.vel.x, v.vel.z), bare = s.map.surface(v.pos.x, v.pos.z, v.pos.y + 1) === 'ice' ? 0.3 : 1;
    if (speed < 1.2) return;
    const side = v.vel.x * _l.x + v.vel.z * _l.z, fast = Math.min(1, speed / 20), skid = Math.min(1, Math.abs(side) / 6), k = Math.min(1.15, fast ** 1.2 + 0.75 * skid) * (0.45 + 0.55 * bare);
    this.spray += dt * (4 + 78 * fast ** 1.7 + 34 * skid) * s.density * reach * (0.5 + 0.5 * bare);
    while (this.spray > 1) {
      this.spray--;
      const lee = side > 0 ? 1 : -1, hand = Math.random() < 0.5 + 0.4 * skid ? lee : -lee, front = Math.random() < 0.36, skidding = Math.random() < skid;
      const a = (front ? SKI_Z : -SKI_Z) + (skidding ? rand(-0.8, 0.8) : front ? rand(0.1, 0.5) : -rand(0.6, 1.1)), b = hand * (def.running.gauge * 0.5 + (skidding ? HALF_W * lee * hand : srand() * HALF_W));
      const x = v.pos.x + _f.x * a + _l.x * b, z = v.pos.z + _f.z * a + _l.z * b, y = s.map.height(x, z, v.pos.y + 1), g = groundOf(s, s.map.surface(x, z, v.pos.y + 1)), loose = Math.min(1, g.loose);
      if (Math.random() > loose + 0.1) continue;
      const out = skidding ? side * rand(0.45, 0.95) : hand * rand(0.3, 1.6) * (0.4 + fast), up = rand(0.6, 2.6) * (0.3 + 1.2 * k);
      s.sp.add(LIT, x, y + 0.1, z, rand(0.8, 2.6) * (0.55 + 0.75 * k) * Math.sqrt(bulk), 0).vel(v.vel.x * 0.32 + _l.x * out, up, v.vel.z * 0.32 + _l.z * out).size(0.16 + 0.2 * k * bulk, rand(0.9, 2.2) * (0.35 + 1.25 * k) * bulk, 1.7).move(1.5, -0.35, 1, 0.55)
        .rgb(g.dust[0], g.dust[1], g.dust[2], 0.08).fade((0.18 + 0.58 * k) * loose * (0.4 + 0.6 * bare), 0.07, 0.2).tile(Math.random() < 0.35 * k ? 'billow2' : Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.7);
      if (d < 90 && Math.random() < 0.35 + 0.5 * k) {
        frame(v.vel.x * 0.25 + _l.x * out, 1.2 + up, v.vel.z * 0.25 + _l.z * out);
        clods(s, x, y + 0.06, z, (1 + 2 * skid) / s.density, 1.5 + 4.5 * k, 0.45, 0.022, g.soil[0], g.soil[1], g.soil[2]);
      }
    }
  }
}

interface Tongue { at: V3; from: number; till: number; size: number; strew: V3; }
const TONGUES: readonly Tongue[] = [
  { at: [0, 0.86, -0.72], from: 0, till: 46, size: 0.42, strew: [0.2, 0, 0.3] }, { at: [0, 0.8, -0.72], from: 0, till: 34, size: 0.36, strew: [0.3, 0.1, 0.36] },
  { at: [0.05, 1.3, -0.5], from: 0, till: 24, size: 0.42, strew: [0.26, 0.05, 0.36] }, { at: [0.02, 1.24, -0.95], from: 0.3, till: 17, size: 0.33, strew: [0.24, 0.05, 0.2] },
  { at: [0.52, 0.46, -0.6], from: 0.3, till: 15, size: 0.23, strew: [0.03, 0.16, 0.5] }, { at: [-0.52, 0.46, -0.56], from: 0.5, till: 16, size: 0.23, strew: [0.03, 0.16, 0.5] },
  { at: [0, 1.5, 0.5], from: 0.15, till: 26, size: 0.3, strew: [0.3, 0.02, 0.3] }, { at: [0.42, 0.86, 0.06], from: 0.4, till: 30, size: 0.22, strew: [0.05, 0.22, 0.2] },
  { at: [0, 0.98, -1.28], from: 0.6, till: 30, size: 0.28, strew: [0.28, 0.2, 0.05] }, { at: [0.42, 0.98, -0.66], from: 5, till: 38, size: 0.24, strew: [0.03, 0.18, 0.28] },
  { at: [-0.42, 0.94, -0.5], from: 6, till: 42, size: 0.25, strew: [0.03, 0.2, 0.34] }, { at: [0.42, 1.08, 0.66], from: 10, till: 36, size: 0.19, strew: [0.03, 0.2, 0.2] },
  { at: [-0.42, 1.14, 0.78], from: 12, till: 34, size: 0.18, strew: [0.03, 0.15, 0.22] }, { at: [0.12, 0.44, 0.3], from: 14, till: 54, size: 0.24, strew: [0.26, 0.02, 0.6] },
  { at: [0.05, 0.36, -1.62], from: 0.3, till: 26, size: 0.17, strew: [0.3, 0.12, 0.2] },
];
const PUDDLE_S = 14, OUT_S = 56, SMOULDER_S = 170;
const _w = new THREE.Vector3();

export class PlywoodFire {
  private tongue = 0;
  private smoke = 0;
  private bared = false;
  private readonly seed = Math.random() * 10;

  static burst(s: FxStage, v: VehicleState | undefined, x: number, y: number, z: number) {
    const vx = (v?.vel.x ?? 0) * 0.4, vz = (v?.vel.z ?? 0) * 0.4;
    glow(s, x, y + 0.9, z, 2.6, 9, 0.1, 1, 0.74, 0.42);
    fuelBall(s, x, y + 0.9, z, 0.62, vx, 0.6, vz);
    scrap(s, x, y + 1.1, z, 9, 7, 0.09, vx, 2.5, vz, 0.5);
    sparks(s, x, y + 1, z, 26, 8, 0.9, 1.1, 0.01, y);
    s.kick(0.12, s.cam.distanceTo(_w.set(x, y, z)));
  }

  private put(v: VehicleState, def: GroundDef, x: number, y: number, z: number) {
    _w.set(x, y, z);
    if (!v.alive) _w.applyMatrix4(slump(v, def, v.deathCause ?? 'crew').hull);
    return _w.applyQuaternion(v.quat).add(v.pos);
  }
  private lick(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, size: number, heat: number) {
    const w = size * rand(0.45, 1.6) * (Math.random() < 0.3 ? 1.25 : 1), tx = srand() * 0.34 - vx * 0.05 + s.sp.wind.x * 0.07, tz = srand() * 0.34 - vz * 0.05 + s.sp.wind.z * 0.07, asp = rand(0.85, 1.5);
    s.sp.add(LIT, x + tx * w * asp * 0.8, y + w * asp * 0.72, z + tz * w * asp * 0.8, rand(0.45, 1.15), 2).vel(vx, 0, vz).size(w * 0.7, w * 0.95, 1).move(0).rgb(0.05, 0.04, 0.035).fade(0.95, 0.2, 0.55).fire(heat * rand(0.8, 1.15), 0.12, 0.4)
      .tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(22, 32), rand(0, 20)).along(tx, 1, tz, asp).soft(0.12);
  }
  private puff(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, dark: number, much: number) {
    const g = (0.3 - 0.22 * dark) * rand(0.8, 1.2), life = rand(4, 8);
    s.sp.add(LIT, x, y, z, life, 1).vel(vx + srand() * 0.25, rand(0.9, 1.9), vz + srand() * 0.25).size(rand(0.22, 0.4), rand(1.2, 2.3), 1.4).move(0.5, 0.7, 1, 0.6).rgb(g, g * 0.97, g * 0.93).rgbEnd(0.12 + g, 0.12 + g * 0.98, 0.12 + g * 0.96).fade(much, 0.08, 0.2).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.4);
  }

  update(s: FxStage, dt: number, v: VehicleState, def: GroundDef, t: number, d: number) {
    if (t > SMOULDER_S) return;
    const k = s.density * (d > 500 ? 0.5 : 1), vx = v.vel.x * 0.75, vz = v.vel.z * 0.75, dead = !v.alive, vig = smooth(0, 0.5, t) * (1 - smooth(OUT_S * 0.45, OUT_S, t));
    if (dead) this.melt(s, v, t);
    if (t < OUT_S) {
      this.tongue += dt * 62 * (0.25 + 0.75 * vig) * k;
      while (this.tongue > 1) {
        this.tongue--;
        if (dead && t < PUDDLE_S && Math.random() < 0.24) {
          const p = this.put(v, def, srand() * 0.75, 0, -0.75 + srand() * 0.8), px = p.x, pz = p.z;
          this.lick(s, px, s.map.height(px, pz, v.pos.y + 1) + 0.02, pz, 0, 0, 0.3 * (1 - (0.8 * t) / PUDDLE_S), 0.75);
          continue;
        }
        const q = TONGUES[Math.floor(Math.random() * TONGUES.length)], on = smooth(q.from, q.from + 1.5, t + 0.9) * (1 - smooth(q.till * 0.55, q.till, t));
        if (on < 0.06 || (!dead && q.from > 1)) continue;
        const p = this.put(v, def, q.at[0] + srand() * q.strew[0], q.at[1] + srand() * q.strew[1], q.at[2] + srand() * q.strew[2]), x = p.x, y = p.y, z = p.z;
        this.lick(s, x, y - 0.03, z, vx, vz, q.size * (0.3 + 0.7 * on), 0.93);
        if (d < 150 && Math.random() < 0.09) { frame(vx * 0.1 + s.sp.wind.x * 0.1, 1, vz * 0.1 + s.sp.wind.z * 0.1); sparks(s, x, y + 0.2, z, 1.5 / s.density, 3.2, 0.5, 1.5, 0.007, v.pos.y); }
      }
      const p = this.put(v, def, 0, 1.15, -0.6), x = p.x, y = p.y, z = p.z;
      s.li.flash(x, y + 0.4, z, 11 * vig * (1 + 0.3 * Math.sin(s.time * 11 + this.seed) + 0.2 * Math.sin(s.time * 27 + this.seed * 3)), 10, 5, s.cam, 1, 0.42, 0.12, v.id + 1);
      if (d < 120) s.ds.haze(x, y + 0.5, z, 0, 1, 0, 1.3, 0.8, 1.1 * vig);
    }
    const dark = 1 - smooth(4, 11, t), late = smooth(OUT_S * 0.6, OUT_S, t);
    this.smoke += dt * (dead ? 13 * (1 - late) + 2.6 * late * (1 - smooth(OUT_S + 30, SMOULDER_S, t)) : 11) * Math.max(0.35, k);
    while (this.smoke > 1) {
      this.smoke--;
      const q = TONGUES[Math.floor(Math.random() * 5)], up = (1 - late) * q.size * rand(0.8, 1.9), p = this.put(v, def, q.at[0] + srand() * q.strew[0], q.at[1] + 0.05, q.at[2] + srand() * q.strew[2]);
      this.puff(s, p.x, p.y + up, p.z, vx * 0.6, vz * 0.6, dead ? dark : 0.7, 0.16 + 0.34 * dark + 0.12 * (1 - late));
    }
  }
  private melt(s: FxStage, v: VehicleState, t: number) {
    if (this.bared) return;
    this.bared = true;
    const { x, y, z } = this.put(v, getDef(v.defId) as GroundDef, 0, 0, -0.55), kind = s.map.surface(x, z, y + 1), snow = kind === 'snow', ice = kind === 'ice', hard = kind === 'road';
    s.gd.bared(x, v.pos.y, z, snow ? 3.5 : ice ? 2.9 : hard ? 2 : 2.7, ice ? 0.5 : hard ? 0.6 : 0.95, snow ? [0.085, 0.066, 0.048] : ice ? [0.07, 0.1, 0.12] : [0.024, 0.021, 0.018], snow || ice, t);
  }
}
