import * as THREE from 'three';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { V3, VehicleId } from '../../core/types/ids.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { GROUND_TRAITS } from '../../content/traits.ts';
import { groupPose } from '../../core/math.ts';
import { axesOf, barrelModules, tornEnd } from '../vehicles/burst.ts';
import { getModel } from '../vehicles/index.ts';
import { AirscrewFx, PlywoodFire } from './airscrew.ts';
import { clods, explosion, fuelBall, glow, scrap, sparks } from './blasts.ts';
import { rand, srand } from './common.ts';
import { newTrail, type Trail, type TrailStyle } from './ribbons.ts';
import { Downwash } from './downwash.ts';
import { LIT } from './sprites.ts';
import { frame, groundOf, some, type FxStage } from './stage.ts';

interface Layout { engine: V3; fuel: V3; ring: V3; exhaust: readonly V3[]; nozzles: V3[]; tips: V3[]; contrail: V3[]; engineIdx: number[]; fuelIdx: number[]; tubes: { i: number; ends: V3[] }[]; }
const layouts = new Map<VehicleId, Layout>();
function tubesOf(def: GroundDef) {
  let k = 0;
  return barrelModules(def).map((i) => ({ i, ends: axesOf(def, i).map(([x, y]) => tornEnd(def, x, y, k++)) }));
}
const gust = (s: FxStage) => 1 + Math.min(1.4, Math.hypot(s.sp.wind.x, s.sp.wind.z) / 9);
const REEK_S = 24;
function layoutOf(def: VehicleDef) {
  const hit = layouts.get(def.id);
  if (hit) return hit;
  const idx = (t: ModuleType) => def.modules.flatMap((m, i) => (m.type === t ? [i] : []));
  const e = idx('engine'), f = idx('fuel'), len = def.dims[2], w = def.dims[0], h = def.dims[1];
  const em = def.modules[e[0]], fm = def.modules[f[0]];
  let l: Layout;
  if (def.kind === 'air') {
    const burner = (getModel(def.id).nodes ?? []).filter((n) => n.name === 'burner').map((n) => n.pivot);
    const nozzles = burner.length ? burner : def.engines;
    l = {
      tubes: [], engineIdx: e, fuelIdx: f, engine: em?.center ?? def.engines[0] ?? [0, 0, 0], fuel: fm?.center ?? [0, 0, -0.5], ring: [0, 0, 0], exhaust: [], nozzles,
      tips: [[def.wingSpan * 0.495, 0, -0.4], [-def.wingSpan * 0.495, 0, -0.4]],
      contrail: def.rotor ? [] : def.thrust.prop ? def.engines.map(([x, y, z]): V3 => [x, y, z - 4]) : nozzles,
    };
  } else {
    const pipes = GROUND_TRAITS[def.id].exhaust, engine: V3 = em && em.group === 'hull' ? [em.center[0], Math.max(em.center[1] + em.size[1] * 0.5, h * 0.42) + 0.15, em.center[2]] : [0, h * 0.55, -len * 0.3];
    l = {
      tubes: tubesOf(def), engineIdx: e, fuelIdx: f, engine, fuel: fm?.center ?? engine, ring: def.turret.pivot, nozzles: [], tips: [], contrail: [],
      exhaust: pipes === 'tail' ? [[w * 0.24, h * 0.42, -len * 0.5 - 0.05], [-w * 0.24, h * 0.42, -len * 0.5 - 0.05]] : pipes,
    };
  }
  layouts.set(def.id, l);
  return l;
}

const SMOKE_BLACK: TrailStyle = { width: 0.5, grow: 5.5, rate: 0.55, life: 6.5, r: 0.045, g: 0.042, b: 0.04, alpha: 0.85, heat: 0, step: 7 };
const SMOKE_GREY: TrailStyle = { width: 0.35, grow: 4, rate: 0.5, life: 5, r: 0.3, g: 0.295, b: 0.29, alpha: 0.5, heat: 0, step: 8 };
const FUEL: TrailStyle = { width: 0.16, grow: 2.6, rate: 0.5, life: 4, r: 0.86, g: 0.88, b: 0.9, alpha: 0.5, heat: 0, step: 8 };
const FLAME: TrailStyle = { width: 0.55, grow: 1.2, rate: 3, life: 0.4, r: 0.05, g: 0.04, b: 0.03, alpha: 0.95, heat: 1.35, step: 3 };
const VAPOUR: TrailStyle = { width: 0.05, grow: 0.42, rate: 1.4, life: 1.3, r: 0.95, g: 0.97, b: 1, alpha: 0.7, heat: 0, step: 5 };
const CONTRAIL: TrailStyle = { width: 0.8, grow: 11, rate: 0.32, life: 34, r: 0.95, g: 0.97, b: 1, alpha: 0.9, heat: 0, step: 45 };
const COOKOFF = 7.5;
const SUNLIT = [0.8, 0.74, 0.64];

class Fx {
  seen = 0;
  alive = true;
  dead = 0;
  readonly dust = [0, 0];
  exhaust = 0;
  smoke = 0;
  flame = 0;
  wash = 0;
  rpm = 0;
  readonly lx = [0, 0];
  readonly lz = [0, 0];
  readonly rx = [0, 0];
  readonly rz = [0, 0];
  readonly run = [false, false];
  readonly roll = [0, 0];
  readonly vapour: Trail[] = [newTrail(), newTrail()];
  readonly con: Trail[] = [newTrail(), newTrail(), newTrail(), newTrail()];
  readonly hurt = newTrail();
  readonly leak = newTrail();
  readonly burn = newTrail();
  crashed = false;
  touched = false;
  readonly reek: number[] = [];
  flaps = false;
  wisp = 0;
  readonly screw = new AirscrewFx();
  readonly rotor = new Downwash();
  readonly wood = new PlywoodFire();
  lit = 0;
  readonly seed = Math.random() * 10;
}
const gunPose = { pos: new THREE.Vector3(), quat: new THREE.Quaternion() };
const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _l = new THREE.Vector3(), _u = new THREE.Vector3();
const put = (v: VehicleState, p: V3) => _p.set(p[0], p[1], p[2]).applyQuaternion(v.quat).add(v.pos);
const health = (v: VehicleState, list: number[]) => {
  let h = 1;
  for (const i of list) h = Math.min(h, v.modules[i].hp / v.modules[i].max);
  return h;
};

export class VehicleFx {
  private readonly fx = new Map<number, Fx>();
  private tick = 0;

  update(s: FxStage, dt: number, vehicles: ReadonlyMap<number, VehicleState>, now: number, out: boolean) {
    this.tick++;
    if (dt <= 0) {
      for (const v of vehicles.values()) {
        const def = getDef(v.defId);
        if (v.alive && def.kind === 'air' && !def.thrust.prop) { _f.set(0, 0, 1).applyQuaternion(v.quat); this.jets(s, v, layoutOf(def), v.pos.distanceTo(s.cam), _f.x, _f.y, _f.z); }
      }
      return;
    }
    for (const v of vehicles.values()) {
      let f = this.fx.get(v.id);
      if (!f) { f = new Fx(); f.alive = v.alive; f.touched = v.gearDown; this.fx.set(v.id, f); }
      f.seen = this.tick;
      const def = getDef(v.defId), d = Math.hypot(v.pos.x - s.cam.x, v.pos.y - s.cam.y, v.pos.z - s.cam.z);
      if (!v.alive) f.dead = Math.max(f.dead + dt, now - v.diedAt);
      if (def.kind === 'air') { if (!out || !f.crashed) this.air(s, dt, v, def, f, d); }
      else if (v.alive) this.ground(s, dt, v, def, f, d);
      else if (!out) this.wreck(s, dt, v, def, f, d);
    }
    for (const [id, f] of this.fx) if (f.seen !== this.tick) this.fx.delete(id);
  }

  private ground(s: FxStage, dt: number, v: VehicleState, def: GroundDef, f: Fx, d: number) {
    const L = layoutOf(def), sp = s.sp;
    _f.set(0, 0, 1).applyQuaternion(v.quat);
    _l.set(1, 0, 0).applyQuaternion(v.quat);
    const fx = _f.x, fy = _f.y, fz = _f.z, lx = _l.x, lz = _l.z, load = Math.max(0, v.rpm - f.rpm) * 3 + Math.max(0, v.rpm - 0.55) * 0.9;
    f.rpm += (v.rpm - f.rpm) * Math.min(1, dt * 1.4);
    if (d < 420) {
      const { engine, fuel } = GROUND_TRAITS[def.id], turbine = engine === 'turbine', petrol = fuel === 'petrol';
      f.exhaust += dt * (turbine ? 3 : def.airscrew ? 1.6 : 4 + v.rpm * 9) * s.density * (d > 160 ? 0.45 : 1);
      while (f.exhaust > 1) {
        f.exhaust--;
        const e = L.exhaust[Math.floor(Math.random() * L.exhaust.length)], p = put(v, e), side = Math.abs(e[0]) > def.dims[0] * 0.4 ? Math.sign(e[0]) : 0, t = petrol ? 0.32 : rand(0.1, 0.22), jet = 1.6 + v.rpm * 4.5;
        sp.add(LIT, p.x, p.y, p.z, rand(0.8, 2.1), 0).vel(v.vel.x * 0.55 + (side ? lx * side : -fx) * jet, 0.6 + v.rpm, v.vel.z * 0.55 + (side ? lz * side : -fz) * jet).size(0.1, rand(0.6, 1.1) + load * 0.5, 2).move(2.6, 0.7, 1, 0.6)
          .rgb(t, t, t * (petrol ? 1.04 : 0.98)).fade(Math.min(0.75, (turbine ? 0.05 : petrol ? 0.12 : 0.17) + load * (turbine ? 0.05 : petrol ? 0.25 : 0.5)), 0.08, 0.1).tile('wisp').spin(srand());
      }
      if (d < 130) { const p = put(v, L.exhaust[0]); s.ds.haze(p.x, p.y, p.z, -fx * 0.35, 0.94, -fz * 0.35, turbine ? 1.5 : 0.8, turbine ? 1.3 : 0.5, turbine ? 1.5 : 0.7); }
    }
    else if (d < 2500 && load > 0.3 && !def.airscrew) {
      f.exhaust += dt * 4;
      while (f.exhaust > 1) {
        f.exhaust--;
        const p = put(v, L.exhaust[0]), t = rand(0.07, 0.14);
        sp.add(LIT, p.x, p.y, p.z, rand(2.5, 5), 1).vel(v.vel.x * 0.4 - fx * 2, rand(1, 2.2), v.vel.z * 0.4 - fz * 2).size(0.6, rand(1.8, 3), 1.8).move(1.4, 0.5, 1, 0.6).rgb(t, t, t).fade(Math.min(0.7, 0.25 + load * 0.4), 0.06, 0.15).tile('billow').spin(srand() * 0.6);
      }
    }
    if (def.airscrew) f.screw.update(s, dt, v, def, d);
    if (!def.skis) this.running(s, dt, v, def, f, d, fx, fy, fz, lx, lz);
    this.barrels(s, dt, v, def, L, f, d);
    const eng = health(v, L.engineIdx);
    if (eng < 0.55 && v.fire <= 0) {
      f.smoke += dt * (eng <= 0 ? 9 : 5) * s.density;
      while (f.smoke > 1) {
        f.smoke--;
        const p = put(v, L.engine), t = eng <= 0 ? 0.07 : 0.24;
        sp.add(LIT, p.x + srand() * 0.4, p.y, p.z + srand() * 0.4, rand(2, 4.4), 1).vel(v.vel.x * 0.4, rand(0.8, 1.8), v.vel.z * 0.4).size(0.22, rand(1.2, 2.2), 1.8).move(0.9, 0.55, 1, 0.8).rgb(t, t * 0.97, t * 0.93, 0.15).fade(eng <= 0 ? 0.8 : 0.45, 0.1, 0.2).tile(Math.random() < 0.6 ? 'billow' : 'wisp').spin(srand() * 0.5);
      }
    }
    if (v.fire > 0 && def.airscrew) f.wood.update(s, dt, v, def, (f.lit += dt), d);
    else if (v.fire > 0) this.fire(s, dt, v, f, d, L.engine, 0.75 + Math.min(0.5, v.fire * 0.05));
    else f.lit = 0;
  }

  private barrels(s: FxStage, dt: number, v: VehicleState, def: GroundDef, L: Layout, f: Fx, d: number) {
    L.tubes.forEach(({ i, ends }, k) => {
      const out = v.modules[i].hp <= 0, was = f.reek[k];
      if (!out) { f.reek[k] = -1; return; }
      if (was === undefined) { f.reek[k] = 0; return; }
      if (was === 0 || d > 1200) { f.reek[k] = Math.max(0, was); return; }
      groupPose(v, { turret: def.turret.pivot, gun: def.gun.pivot }, 'gun', gunPose);
      _u.set(0, 0, 1).applyQuaternion(gunPose.quat);
      const c = Math.max(0.3, def.weapons[0].ammo[0].shell.caliberMm / 100), left = was < 0 ? REEK_S : Math.max(0, was - dt);
      f.reek[k] = left;
      if (was < 0) for (const e of ends) {
        const p = _p.set(...e).applyQuaternion(gunPose.quat).add(gunPose.pos), x = p.x, y = p.y, z = p.z;
        glow(s, x, y, z, 1.5 * c, 7, 0.08, 1, 0.7, 0.4);
        frame(_u.x, _u.y + 0.2, _u.z);
        sparks(s, x, y, z, (40 * c) / ends.length, 26, 0.9, 0.9, 0.012);
        scrap(s, x, y, z, some((7 * c) / ends.length), 9, 0.1 * c, v.vel.x, 1.5, v.vel.z, 0.6);
        for (let n = some((12 * c * s.density) / ends.length); n > 0; n--) s.sp.add(LIT, x + srand() * 0.1, y + srand() * 0.1, z + srand() * 0.1, rand(1, 2.6), 1).vel(_u.x * rand(1, 7) + srand() * 2, _u.y * 4 + srand() * 1.5 + 0.5, _u.z * rand(1, 7) + srand() * 2).size(0.16 * c, rand(0.8, 1.5) * c, 2.4).move(3, 0.4, 1, 0.6).rgb(0.16, 0.15, 0.145).fade(0.7, 0.02, 0.2).tile(n & 1 ? 'billow' : 'wisp').spin(srand());
      }
      const q = left / REEK_S;
      f.wisp += dt * (2 + 9 * q * q) * s.density * (d > 200 ? 0.5 : 1);
      while (f.wisp > 1) {
        f.wisp--;
        const e = ends[Math.floor(Math.random() * ends.length)], p = _p.set(e[0] + srand() * 0.03, e[1] + srand() * 0.03, e[2] - 0.05).applyQuaternion(gunPose.quat).add(gunPose.pos), t = 0.2 + 0.16 * (1 - q);
        s.sp.add(LIT, p.x, p.y, p.z, rand(1.8, 3.6), 0).vel(v.vel.x * 0.9 + _u.x * 0.25, 0.35 + _u.y * 0.2, v.vel.z * 0.9 + _u.z * 0.25).size(0.05 * c + 0.03, rand(0.35, 0.75), 1.5).move(1.1, 0.5, 1, 0.7).rgb(t, t * 0.98, t * 0.95).fade(0.16 + 0.42 * q, 0.1, 0.25).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
      }
    });
  }
  private running(s: FxStage, dt: number, v: VehicleState, def: GroundDef, f: Fx, d: number, fx: number, fy: number, fz: number, lx: number, lz: number) {
    if (!v.grounded || d > 3000) { f.run[0] = f.run[1] = false; return; }
    const surf = s.map.surface(v.pos.x, v.pos.z, v.pos.y + 1), g = groundOf(s, surf), sp = s.sp, half = def.running.contactLength * 0.5, tw = def.running.trackWidth * 0.5, inWater = v.pos.y < s.map.waterLevel - 0.15;
    // Far dust leaves `density` out: low quality must show a driving tank as well as ultra does.
    const near = d < 250, rate = near ? s.density : d < 900 ? 0.5 : 0.32, bulk = near ? 1 : d < 900 ? 2.2 : 3.4, [r, gr, b] = near ? g.dust : (g.dust.map((c, i) => c + (SUNLIT[i] - c) * 0.6) as [number, number, number]);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1, tv = i === 0 ? v.trackL : v.trackR, av = Math.abs(tv), ox = lx * side * def.running.gauge * 0.5, oz = lz * side * def.running.gauge * 0.5, back = tv >= 0 ? -1 : 1;
      if (av > 0.8) {
        f.dust[i] += dt * Math.min(17, av * 1.6) * Math.min(1, g.loose + (inWater ? 1 : 0)) * rate;
        while (f.dust[i] > 1) {
          f.dust[i]--;
          const a = Math.random() < 0.72 ? half * back * rand(0.85, 1.15) : rand(-half, half), x = v.pos.x + ox + fx * a + srand() * tw, z = v.pos.z + oz + fz * a + srand() * tw, y = s.map.height(x, z, v.pos.y + 1), k = Math.min(1, av / 14);
          if (inWater) {
            sp.add(LIT, x, s.map.waterLevel + 0.2, z, rand(0.5, 1), 0).vel(-fx * tv * 0.3 + srand(), rand(1.5, 3.5), -fz * tv * 0.3 + srand()).size(0.25, 0.8).move(1, -8).rgb(0.75, 0.8, 0.82).fade(0.6, 0.05, 0.3).tile('splash').along(0, 1, 0, 1.2);
            continue;
          }
          sp.add(LIT, x, y + 0.2, z, rand(1.6, 4.6) * (0.6 + 0.7 * k) * Math.sqrt(bulk) * (near ? 1 : 1.25), 0).vel(fx * tv * 0.22 + srand() * 0.8 + ox * 0.5, rand(0.3, 1.5) * (0.4 + k), fz * tv * 0.22 + srand() * 0.8 + oz * 0.5).size((0.45 + 0.45 * k) * bulk, (1.3 + 2.6 * k) * rand(0.7, 1.25) * bulk, 2).move(1.5, 0.12, 1, 0.5)
            .rgb(r, gr, b, 0.1).fade((0.2 + 0.5 * k) * Math.min(1, g.loose * (near ? 1.1 : 1.6)), 0.1, 0.18).tile(Math.random() < 0.3 * k * g.loose ? 'billow2' : Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.5);
          if (d < 90 && (s.wet > 0.4 ? av > 2.5 : av > 5 && Math.random() < 0.3)) {
            frame(fx * back * 0.8, 0.7 - fy, fz * back * 0.8);
            clods(s, x, y + 0.15, z, (1 + 2 * s.wet) / s.density, 2 + av * 0.4, 0.5, 0.035 + 0.015 * s.wet, g.soil[0], g.soil[1], g.soil[2]);
          }
        }
      }
      if (d < 1300 && !inWater) {
        const cx = v.pos.x + ox, cz = v.pos.z + oz, w = tw * 1.04, ax = cx + lx * w, az = cz + lz * w, bx = cx - lx * w, bz = cz - lz * w;
        if (!f.run[i]) { f.run[i] = true; f.lx[i] = ax; f.lz[i] = az; f.rx[i] = bx; f.rz[i] = bz; }
        const step = Math.hypot((ax + bx - f.lx[i] - f.rx[i]) / 2, (az + bz - f.lz[i] - f.rz[i]) / 2);
        if (step > 6) f.run[i] = false;
        else if (step > (d < 120 ? 0.8 : d < 500 ? 1.7 : 5)) {
          const v0 = f.roll[i], v1 = v0 + step;
          s.gd.track(v.pos.y, f.lx[i], f.lz[i], f.rx[i], f.rz[i], ax, az, bx, bz, v0, v1, Math.min(0.95, 0.4 + g.loose * 0.5) * (def.wheeled ? 0.7 : 1) * (1 + 0.2 * s.wet), g.soil);
          f.roll[i] = v1 % 628; f.lx[i] = ax; f.lz[i] = az; f.rx[i] = bx; f.rz[i] = bz;
        }
      }
    }
  }

  private flames(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, spread: number, size: number, heat: number) {
    const w = size * rand(0.75, 1.7), a = Math.random() * 6.283, r = spread * Math.sqrt(Math.random()), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, tx = srand() * 0.1 - vx * 0.06 + s.sp.wind.x * 0.05, tz = srand() * 0.1 - vz * 0.06 + s.sp.wind.z * 0.05;
    s.sp.add(LIT, px + tx * w * 0.9, y + w * 0.86, pz + tz * w * 0.9, rand(0.9, 2), 2).vel(vx, 0, vz).size(w * 0.85, w * 1.1, 1).move(0).rgb(0.05, 0.04, 0.035).fade(1, 0.22, 0.6).fire(heat * rand(0.95, 1.3), 0.12, 0.35).tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(20, 28), rand(0, 20)).along(tx, 1, tz, rand(0.95, 1.25)).soft(0.3);
  }
  private soot(s: FxStage, x: number, y: number, z: number, vx: number, vz: number, up: number, size: number, growth: number, life: number, ember: number) {
    const sm = rand(0.6, 1.35);
    size *= Math.max(1, Math.sqrt(0.6 / s.density));
    s.sp.add(LIT, x, y, z, life, 2).vel(vx, up, vz).size(size * 0.62, size * growth, 1.3).move(0.32, 1.45, 0.95, 0.6).rgb(0.055 * sm, 0.044 * sm, 0.034 * sm).rgbEnd(0.115 * sm, 0.1 * sm, 0.084 * sm).fade(1.15, 0.035, 0.3).fire(ember * 1.4, 2.6).tile(life < 7 ? (Math.random() < 0.5 ? 'blast' : 'blast2') : Math.random() < 0.5 ? 'billow' : 'billow2', 0, life < 7 ? 9 : 0).spin(srand() * 0.18);
  }
  private flicker(s: FxStage, id: number, seed: number, x: number, y: number, z: number, k: number, range: number) {
    s.li.flash(x, y, z, k * (1 + 0.33 * Math.sin(s.time * 12 + seed) + 0.24 * Math.sin(s.time * 29 + seed * 3)), range, 5, s.cam, 1, 0.42, 0.12, id + 1);
  }
  private fire(s: FxStage, dt: number, v: VehicleState, f: Fx, d: number, at: V3, size: number) {
    const p = put(v, at), x = p.x, y = p.y, z = p.z, k = s.density * (d > 700 ? 0.4 : 1);
    f.flame += dt * 5 * k;
    while (f.flame > 1) {
      f.flame--;
      this.flames(s, x, y, z, v.vel.x * 0.8, v.vel.z * 0.8, size * 0.9, size, 1);
      if (Math.random() < 0.4) { frame(0, 1, 0); sparks(s, x, y + 0.3, z, 1.5 / s.density, 4.5, 0.6, 1.4, 0.01); }
    }
    f.smoke += dt * 5.5 * Math.max(0.28, k) * gust(s);
    while (f.smoke > 1) { f.smoke--; const w = size * rand(0.5, 0.9); const lx = v.vel.x * 0.5, lz = v.vel.z * 0.5, low = size * rand(0.9, 1.6); this.soot(s, x + srand() * size * 0.5, y + size * rand(1, 1.9), z + srand() * size * 0.5, lx, lz, rand(2, 3.4), w, rand(4, 6.5), rand(6, 11), rand(0.16, 0.34)); if (d < 700) this.soot(s, x + srand() * size * 0.7, y + low, z + srand() * size * 0.7, lx, lz, rand(1.6, 2.6), w * 1.15, rand(2, 3), rand(2, 3.6), rand(0.5, 0.95)); }
    this.flicker(s, v.id, f.seed, x, y + 1.9 * size, z, 62 * size, 17);
    if (d < 160) s.ds.haze(x, y + size, z, 0, 1, 0, 2.6 * size, 1.5 * size, 1.3);
  }

  private wreck(s: FxStage, dt: number, v: VehicleState, def: GroundDef, f: Fx, d: number) {
    const L = layoutOf(def), t = f.dead, ammo = v.deathCause === 'ammo';
    if (v.deathCause === 'drowned') return;
    if (def.airscrew) { f.wood.update(s, dt, v, def, t, d); return; }
    if (ammo && t < COOKOFF) { this.cookoff(s, dt, v, L, f, d, t); return; }
    const age = ammo ? t - COOKOFF : t, vig = age < 40 ? 1 : Math.max(0.16, 1 - (age - 40) / 40), sz = ammo ? 0.95 : 0.8, k = s.density * (d > 600 ? 0.6 : 1);
    const p = put(v, ammo ? L.ring : L.engine), x = p.x, y = p.y - (ammo ? 0.25 : 0), z = p.z;
    if (vig > 0.25) {
      f.flame += dt * 5 * vig * k;
      while (f.flame > 1) {
        f.flame--;
        this.flames(s, x, y, z, 0, 0, sz * 1.15, sz * (0.7 + vig * 0.55), 0.95);
        if (Math.random() < 0.25) { frame(0, 1, 0); sparks(s, x, y + 0.4, z, 2 / s.density, 6, 0.5, 1.8, 0.01, v.pos.y); }
      }
      this.flicker(s, v.id, f.seed, x, y + 2, z, 75 * vig, 18);
      if (d < 160) s.ds.haze(x, y + 1, z, 0, 1, 0, 2.6, 1.5, 1.3 * vig);
    }
    const thick = Math.max(vig, 0.5);
    const windy = gust(s);
    f.smoke += dt * (2.4 + 2.6 * vig) * Math.max(0.28, k) * windy;
    while (f.smoke > 1) {
      f.smoke--;
      const w = sz * rand(0.95, 1.4) * (0.65 + 0.35 * vig) * (d > 600 ? 1.35 : 1), low = y + 0.6 + vig * rand(0.1, 1);
      this.soot(s, x + srand() * 0.4, low + 0.3, z + srand() * 0.4, srand() * 0.3, srand() * 0.3, rand(3, 5), w, rand(8, 13), rand(24, 42) / windy ** 0.7, rand(0.3, 0.6) * thick);
      if (d < 900) this.soot(s, x + srand() * 0.6, low, z + srand() * 0.6, srand() * 0.3, srand() * 0.3, rand(1.7, 2.8), w * 1.05, rand(2.2, 3.4), rand(3, 5.5), rand(0.45, 0.85) * thick);
    }
  }
  private cookoff(s: FxStage, dt: number, v: VehicleState, L: Layout, f: Fx, d: number, t: number) {
    const p = put(v, L.ring), x = p.x, y = p.y, z = p.z, sp = s.sp, pulse = 0.78 + 0.22 * Math.sin(t * 17 + f.seed) * Math.sin(t * 7.3), pw = Math.min(1, t * 6 + 0.4) * Math.min(1, (COOKOFF - t) / 2.6) * pulse;
    _u.set(0, 1, 0).applyQuaternion(v.quat);
    const ux = _u.x, uy = _u.y, uz = _u.z;
    f.flame += dt * 18 * s.density * (d > 900 ? 0.5 : 1);
    while (f.flame > 1) {
      f.flame--;
      const w = rand(2, 4.4) * (0.35 + 0.65 * pw), tx = ux + srand() * 0.1, tz = uz + srand() * 0.1, asp = rand(1.2, 1.7), up = rand(4, 9) * pw;
      sp.add(LIT, x + tx * w * asp * 0.9, y - 0.2 + uy * w * asp * 0.9, z + tz * w * asp * 0.9, rand(0.3, 0.55), 3).vel(tx * up, uy * up, tz * up).size(w * 0.9, w * 1.1, 1).move(1).rgb(0.07, 0.06, 0.05).fade(1.1, 0.12, 0.45).fire(rand(1.45, 1.95), 0.8, 0.3).tile(Math.random() < 0.5 ? 'flame' : 'flame2', rand(44, 60), rand(0, 20)).along(tx, uy, tz, asp).soft(0.4);
      if (Math.random() < 0.5) { frame(ux, uy, uz); sparks(s, x, y + 0.5, z, 3 / s.density, 26 * pw, 0.35, 1.5, 0.014, v.pos.y); }
    }
    f.smoke += dt * 9 * s.density;
    while (f.smoke > 1) {
      f.smoke--;
      const w = rand(0.8, 1.4), sm = rand(0.7, 1.3);
      sp.add(LIT, x + srand(), y + (5 * pw + rand(0, 3)) * Math.min(1, t * 0.7), z + srand(), rand(7, 13), 2).vel(srand(), rand(7, 12) * (0.4 + pw * 0.6), srand()).size(w, w * rand(3.2, 4.8), 1.8).move(0.5, 1.1, 1, 0.9).rgb(0.10 * sm, 0.092 * sm, 0.084 * sm).rgbEnd(0.22 * sm, 0.21 * sm, 0.2 * sm).fade(1, 0.05, 0.25).fire(rand(0.9, 1.4), 3.2).tile(Math.random() < 0.5 ? 'blast' : 'blast2', 0, 8).spin(srand() * 0.3);
    }
    sp.glowNow(x, y + 2.4 * pw, z, 5.5 * pw, 1, 0.5, 0.2, 0.45, 1);
    this.flicker(s, v.id, f.seed, x, y + 3, z, 1300 * pw * pw, 48);
    s.kick(0.05 * pw, d, 0.7);
  }

  private air(s: FxStage, dt: number, v: VehicleState, def: AirDef, f: Fx, d: number) {
    const L = layoutOf(def), sp = s.sp, rb = s.rb, speed = v.vel.length();
    _f.set(0, 0, 1).applyQuaternion(v.quat);
    const fx = _f.x, fy = _f.y, fz = _f.z, gy = Math.max(s.map.height(v.pos.x, v.pos.z), s.map.waterLevel), alt = v.pos.y - gy, eng = health(v, L.engineIdx), fuel = health(v, L.fuelIdx), falling = !v.alive && alt > 3 && !f.crashed;
    if (f.flaps && v.flaps === undefined && d < 1500) for (const n of getModel(def.id).nodes ?? []) if (n.name === 'flap') {
      const p = put(v, n.pivot), x = p.x, y = p.y, z = p.z;
      scrap(s, x, y, z, 7, 7, 0.55, v.vel.x * 0.85, v.vel.y * 0.85, v.vel.z * 0.85, 0);
    }
    f.flaps = v.flaps !== undefined;
    if (!v.alive && !f.crashed && alt <= 3) {
      f.crashed = true;
      if (f.dead < 3 || falling) this.crash(s, v, def, gy);
    }
    if (f.crashed) {
      rb.end(f.burn); rb.end(f.hurt); rb.end(f.leak);
      for (const t of f.vapour) rb.end(t);
      for (const t of f.con) rb.end(t);
      const vig = 1 - f.dead / 70;
      if (vig > 0 && gy > s.map.waterLevel) this.pool(s, dt, f, v.pos.x, gy, v.pos.z, vig, d, v.id);
      return;
    }
    if (v.fire > 0 || falling) this.torch(s, dt, v, L, f, speed, d);
    else {
      rb.end(f.burn);
      if (eng < 0.6) { const p = put(v, L.engine); rb.extend(f.hurt, p.x, p.y, p.z, eng < 0.25 ? SMOKE_BLACK : SMOKE_GREY, 1.15 - eng); } else rb.end(f.hurt);
      if (fuel < 0.7) { const p = put(v, L.fuel); rb.extend(f.leak, p.x, p.y, p.z, FUEL, 1.2 - fuel); } else rb.end(f.leak);
    }
    if (!v.alive) return;

    const prop = def.thrust.prop, high = Math.min(1, Math.max(0, (v.pos.y - 3300) / 900)), vap = speed > 70 ? Math.min(1, Math.max(0, v.gLoad - (prop ? 4.6 : 5.2)) / 2.5) * (1 + 0.3 * s.wet) : 0;
    for (let i = 0; i < 2; i++) {
      if (vap > 0.05 && d < 3000) { const p = put(v, L.tips[i]); rb.extend(f.vapour[i], p.x, p.y, p.z, VAPOUR, vap); } else rb.end(f.vapour[i]);
    }
    for (let i = 0; i < L.contrail.length; i++) {
      if (high > 0.02 && v.throttle > 0.3) { const p = put(v, L.contrail[i]); rb.extend(f.con[i], p.x, p.y, p.z, CONTRAIL, high); } else rb.end(f.con[i]);
    }
    if (vap > 0.35 && !prop && d < 900) for (let i = 0; i < 6; i++) {
      const p = put(v, L.tips[0]);
      _u.set(1, 0, 0).applyQuaternion(v.quat).multiplyScalar(-def.wingSpan * (0.17 + i * 0.13));
      sp.puffNow(i & 1 ? 'wisp' : 'wisp2', s.time * 23 + i * 3, p.x + _u.x - fx * srand() * 0.4, p.y + _u.y + 0.45, p.z + _u.z - fz * srand() * 0.4, def.wingSpan * 0.15, i * 2 + s.time * 7, 0.95, 0.97, 1, (vap - 0.3) * 0.8, 0.8);
    }
    if (!prop && d < 6000) this.jets(s, v, L, d, fx, fy, fz);
    if (prop && d < 900 && v.throttle > 1) {
      f.exhaust += dt * 9 * s.density;
      while (f.exhaust > 1) {
        f.exhaust--;
        const p = put(v, L.engine);
        sp.add(LIT, p.x + srand() * 0.5, p.y, p.z + srand() * 0.5, 0.7, 0).vel(v.vel.x * 0.4, v.vel.y * 0.4, v.vel.z * 0.4).size(0.15, 0.8).move(2.5, 0, 1).rgb(0.08, 0.08, 0.08).fade(0.22, 0.05, 0.2).tile('wisp');
      }
    }
    if (def.rotor) {
      f.rotor.update(s, dt, v, def, alt - def.gearHeight, d);
      if (d < 420 && v.rpm > 0.3) for (const e of def.engines) { const p = put(v, e); s.ds.haze(p.x, p.y, p.z, -fx * 0.8, 0.35, -fz * 0.8, 2.4, 0.5, 0.9); }
    } else if (alt < 14 && d < 900 && (v.throttle > 0.3 || speed > 45)) {
      const surf = s.map.surface(v.pos.x, v.pos.z), g = groundOf(s, surf), str = (1 - alt / 14) * (prop ? 0.7 + v.throttle * 0.5 : 0.5 + v.throttle);
      f.wash += dt * 15 * str * (surf === 'water' ? 1 : Math.min(1, g.loose)) * s.density * (surf === 'road' || surf === 'concrete' ? 0.25 : 1);
      while (f.wash > 1) {
        f.wash--;
        const b = rand(3, 13), x = v.pos.x - fx * b + srand() * def.wingSpan * 0.32, z = v.pos.z - fz * b + srand() * def.wingSpan * 0.32;
        sp.add(LIT, x, Math.max(s.map.height(x, z), s.map.waterLevel) + 0.4, z, rand(1.4, 3.4), 0).vel(-fx * rand(4, 14) + srand() * 4, rand(0.6, 3), -fz * rand(4, 14) + srand() * 4).size(0.9, rand(2.6, 5), 2).move(1.8, 0.1, 1, 0.8).rgb(g.dust[0], g.dust[1], g.dust[2], 0.1).fade(0.36 * Math.min(1, str), 0.08, 0.15).tile(Math.random() < 0.5 ? 'wisp' : 'wisp2').spin(srand() * 0.6);
      }
    }
    if (v.gearDown && alt < def.gearHeight + 0.35 && speed > 38 && !f.touched) {
      f.touched = true;
      for (let i = some(16 * s.density); i > 0; i--) sp.add(LIT, v.pos.x + srand() * 2.4, gy + 0.3, v.pos.z + srand() * 2.4, rand(0.8, 2), 1).vel(v.vel.x * 0.25, rand(0.5, 2), v.vel.z * 0.25).size(0.4, rand(1.2, 2.4), 2).move(2, 0.3, 1).rgb(0.62, 0.62, 0.64).fade(0.55, 0.04, 0.2).tile('wisp').spin(srand());
    } else if (alt > def.gearHeight + 4) f.touched = false;
  }
  private jets(s: FxStage, v: VehicleState, L: Layout, d: number, fx: number, fy: number, fz: number) {
    const sp = s.sp;
    for (const n of L.nozzles) {
      const p = put(v, n), x = p.x, y = p.y, z = p.z;
      if (v.afterburner) {
        const fl = 0.92 + 0.08 * Math.sin(s.time * 91 + n[0]);
        sp.burnerNow(x, y, z, -fx, -fy, -fz, 6.2 * fl, 0.53, 3.4, 1.35, 0.42, 1.25 * fl, 6);
        sp.glowNow(x - fx * 0.8, y - fy * 0.8, z - fz * 0.8, 2.3, 1, 0.5, 0.2, 1.4 * fl, 2.2);
        sp.glowNow(x, y, z, 0.65, 1, 0.72, 0.45, 9 * fl, 1);
        if (d < 400) s.li.flash(x - fx * 3, y - fy * 3, z - fz * 3, 170, 22, 14, s.cam, 1, 0.55, 0.25, v.id + 1);
      } else if (v.throttle > 0.4) sp.glowNow(x, y, z, 0.42, 1, 0.42, 0.16, 0.9 * v.throttle, 0.8);
      if (d < 420) s.ds.haze(x, y, z, -fx, -fy, -fz, v.afterburner ? 9 : 5, v.afterburner ? 1.5 : 0.95, v.afterburner ? 2.2 : 1.1);
    }
  }
  private torch(s: FxStage, dt: number, v: VehicleState, L: Layout, f: Fx, speed: number, d: number) {
    const p = put(v, L.engine), x = p.x, y = p.y, z = p.z, sp = s.sp, vx = v.vel.x, vy = v.vel.y, vz = v.vel.z;
    s.rb.extend(f.burn, x, y, z, FLAME);
    s.rb.extend(f.hurt, x, y, z, SMOKE_BLACK);
    s.rb.end(f.leak);
    const fr = Math.min(110, 16 + speed * 0.5) * s.density, sr = Math.min(84, 8 + speed * 0.42) * s.density * Math.min(1, 1800 / (d + 1));
    f.flame += dt * fr;
    while (f.flame > 1) {
      f.flame--;
      const b = f.flame / fr, w = rand(0.5, 1.1);
      sp.add(LIT, x - vx * b, y - vy * b, z - vz * b, rand(0.14, 0.34), 3).vel(vx * 0.86, vy * 0.86, vz * 0.86).size(w * 0.6, w * 1.4, 2).move(1.6, 1, 0, 3).rgb(0.05, 0.04, 0.035).fade(0.8, 0.1, 0.25).fire(rand(1.5, 2.1), 4.5, 0.25).tile(Math.random() < 0.6 ? 'wisp' : 'blast', 0, 2).spin(srand() * 2);
    }
    f.smoke += dt * sr;
    while (f.smoke > 1) {
      f.smoke--;
      const b = f.smoke / sr, w = rand(0.8, 1.3), sm = rand(0.7, 1.3);
      sp.add(LIT, x - vx * b, y - vy * b, z - vz * b, rand(2.4, 5.5), 2).vel(vx * 0.35, vy * 0.35, vz * 0.35).size(w * 0.95, w * rand(3, 5), 4).move(1.4, 0.5, 1, 0.7).rgb(0.04 * sm, 0.034 * sm, 0.027 * sm).rgbEnd(0.13 * sm, 0.12 * sm, 0.106 * sm).fade(0.95, 0.03, 0.2).fire(rand(0.7, 1.1), 14).tile(Math.random() < 0.5 ? 'blast' : 'blast2', 0, 9).spin(srand() * 0.4);
    }
    this.flicker(s, v.id, f.seed, x, y, z, 260, 30);
  }
  private crash(s: FxStage, v: VehicleState, def: AirDef, gy: number) {
    const x = v.pos.x, z = v.pos.z;
    if (gy <= s.map.waterLevel) { explosion(s, x, gy, z, 30, 'water'); return; }
    fuelBall(s, x, gy + 1, z, 4.5 + Math.sqrt(def.massKg) * 0.05, v.vel.x * 0.12, 2, v.vel.z * 0.12);
    explosion(s, x, gy, z, 12, s.map.surface(x, z));
    scrap(s, x, gy + 0.5, z, 34, 24, 0.5, v.vel.x * 0.3, 4, v.vel.z * 0.3, 0.7);
    glow(s, x, gy + 3, z, 26, 2, 0.3);
  }
  private pool(s: FxStage, dt: number, f: Fx, x: number, y: number, z: number, vig: number, d: number, id: number) {
    const k = s.density * (d > 1200 ? 0.55 : 1);
    f.flame += dt * 9 * vig * k;
    while (f.flame > 1) { f.flame--; this.flames(s, x, y, z, 0, 0, 3.2 * (0.4 + vig * 0.6), 1.55 * (0.5 + 0.5 * vig), 1); }
    f.smoke += dt * (2.5 + 3 * vig) * k;
    while (f.smoke > 1) { f.smoke--; this.soot(s, x + srand() * 2, y + rand(1.5, 4), z + srand() * 2, 0, 0, rand(3, 5.5), rand(1.6, 2.7), rand(5, 7.5), rand(15, 26), rand(0.3, 0.65) * vig); }
    this.flicker(s, id, f.seed, x, y + 2.5, z, 340 * vig, 30);
  }
}
