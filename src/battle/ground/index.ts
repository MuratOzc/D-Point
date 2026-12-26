import { Matrix4, Quaternion, Vector3 } from 'three';
import { G, approach, clamp, damp, smooth } from '../../core/math.ts';
import type { BattleMap } from '../../world/types.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { Fitness } from '../damage/index.ts';
import { PARK, airDrag, airscrew, skiHold, skiTurn, tyreRoll, underSkis, type Snowcraft } from './airscrew.ts';
import { hitProps } from './collide.ts';
import { hitVehicles, type Rammed } from './ram.ts';
import { footing, rise } from './footing.ts';
import { LUG, driveForce, driver } from './powertrain.ts';
import { groundSpec, surfaceUnder, turnRate, type GroundSpec, type Surface } from './spec.ts';
import { groundMem, type GroundMem } from './state.ts';
import { aimTurret } from './turret.ts';

export { aimTurret, gunFloor } from './turret.ts';

export interface GroundStep {
  crushed: number[];
  rammed: Rammed | null;
  drowned: boolean;
  landing: number;
}
const DROWN_S = 6;
const SWING = 0.4;
const F = new Vector3(), U = new Vector3(), L = new Vector3(), n = new Vector3(), ft = new Vector3(), lt = new Vector3(), nb = new Vector3();
const tz = new Vector3(), tx = new Vector3(), p = new Vector3(), r = new Vector3(), basis = new Matrix4(), dq = new Quaternion(), inv = new Quaternion();
const gaps = new Float64Array(32);
const BELLY_M = 0.15;
let heaps = 0;

function sample(v: VehicleState, spec: GroundSpec, map: BattleMap) {
  F.set(0, 0, 1).applyQuaternion(v.quat);
  U.set(0, 1, 0).applyQuaternion(v.quat);
  L.set(1, 0, 0).applyQuaternion(v.quat);
  tz.set(0, 0, 0);
  tx.set(0, 0, 0);
  spec.contacts.forEach((c, i) => {
    p.copy(v.pos).addScaledVector(L, c.x).addScaledVector(U, c.y).addScaledVector(F, c.z);
    const g = map.height(p.x, p.z, p.y) + (heaps ? Math.max(rise(p.x, p.z), rise(p.x - L.x * c.x * 0.5, p.z - L.z * c.x * 0.5) - BELLY_M, rise(p.x - L.x * c.x, p.z - L.z * c.x) - BELLY_M) : 0);
    gaps[i] = g - p.y;
    if (!c.main) return;
    p.y = g;
    tz.addScaledVector(p, c.z);
    tx.addScaledVector(p, c.x);
  });
  n.crossVectors(tz, tx).normalize();
  if (!(n.y > 0.05)) n.set(0, 1, 0);
}
function settle(v: VehicleState, spec: GroundSpec, m: GroundMem, map: BattleMap) {
  if (v.vel.lengthSq() < 0.01 && Math.abs(v.pos.y - map.height(v.pos.x, v.pos.z, v.pos.y)) < 2) {
    for (let i = 0; i < 4; i++) {
      sample(v, spec, map);
      ft.copy(F).addScaledVector(n, -F.dot(n)).normalize();
      v.quat.setFromRotationMatrix(basis.makeBasis(lt.crossVectors(n, ft), n, ft));
      let sum = 0;
      spec.contacts.forEach((c, k) => { if (c.main) sum += gaps[k]; });
      v.pos.y += sum / spec.contacts.filter((c) => c.main).length;
    }
    m.aim.copy(v.quat);
  }
  m.comp.fill(0);
  spec.contacts.forEach((c, i) => { m.comp[i] = c.main ? spec.sag : 0; });
}

function substep(v: VehicleState, def: GroundDef, spec: GroundSpec, m: GroundMem, input: ControlInput, fit: Fitness, map: BattleMap, surf: Surface, h: number) {
  const blown = !!def.airscrew, skis = def.skis ? (surf as Snowcraft) : null;
  sample(v, spec, map);
  nb.copy(n).applyQuaternion(inv.copy(v.quat).invert());
  const w = v.angVel;
  let normal = 0, mx = 0, mz = 0, deep = 0;
  spec.contacts.forEach((c, i) => {
    const comp = gaps[i] * n.y + (c.main ? spec.sag : 0), rate = clamp((comp - m.comp[i]) / h, -3, 3);
    m.comp[i] = comp;
    if (comp <= 0) return;
    const over = c.main ? Math.max(0, comp - spec.jounce) : 0;
    const f = clamp((c.main ? spec.k : spec.k * 2.5) * comp + spec.c * rate + spec.k * 9 * over + (over > 0 ? spec.c * 2 * rate : 0), 0, 9);
    normal += f;
    mx += (c.y * nb.z - c.z * nb.y) * f;
    mz += (c.x * nb.y - c.y * nb.x) * f;
    if (c.main) deep = Math.max(deep, gaps[i]);
  });
  const load = Math.min(1.6, normal / G), stand = Math.min(1, load);

  ft.copy(F).addScaledVector(n, -F.dot(n)).normalize();
  lt.crossVectors(n, ft);
  const vn = v.vel.dot(n), u = v.vel.dot(ft), side = v.vel.dot(lt), speed = Math.abs(u);
  const gf = -G * ft.y, gl = -G * lt.y, grip = surf.grip * load * G;

  const canMove = fit.canMove, helm = canMove || (blown && fit.steer > 0), steer = helm ? clamp(input.steer, -1, 1) : 0, full = turnRate(def) * fit.steer * surf.turn;
  let throttle = canMove ? clamp(input.throttle, -1, 1) : 0;
  const top = spec.fwd[spec.fwd.length - 1], half = def.running.gauge / 2, pivots = !def.neutralSteer && !def.wheeled && !skis;
  if (pivots && throttle === 0 && Math.abs(steer) > 0.1 && speed < 2) throttle = clamp((full * 0.7 * half) / top, 0.02, 0.2);
  const pedal = driver(m, spec, u, throttle, input.brake || (!helm && m.led <= 0), h), parked = blown && throttle === 0 && speed < 1.1 && m.led <= 0 && m.nudged <= 0;
  if (parked) pedal.brake = Math.max(pedal.brake, PARK);

  let rate: number, snap: number;
  if (skis) {
    m.steer = approach(m.steer, steer * Math.min(1, fit.steer), (Math.abs(steer) > Math.abs(m.steer) ? 1.6 : 2.4) * h);
    rate = skiTurn(skis, m.steer, u, side);
    snap = 2.6;
  } else if (def.wheeled) {
    m.steer = approach(m.steer, steer, (Math.abs(steer) > Math.abs(m.steer) ? 1.7 : 2.6) * h);
    rate = u * m.steer * Math.min(1 / spec.minRadius, (spec.lateral * surf.grip) / 0.78 / Math.max(u * u, 1));
    snap = 6;
  } else {
    let max = Math.min(full * (1 - 0.45 * smooth(0, top, speed)), (spec.lateral * surf.grip) / 0.78 / Math.max(speed, 0.5));
    if (pivots) max = Math.min(max, 0.03 + speed / half);
    rate = steer * max * (1 - 0.35 * smooth(0.25, 0.6, Math.abs(ft.y)));
    snap = steer === 0 ? full * 2.6 : full * 1.5;
  }
  m.lug = damp(m.lug, m.taut > 0 ? Math.max(0, -m.tug * m.dir) : 0, 5, h);
  const pushes = (m.shove > 0 || m.lug > LUG) && steer === 0, leant = m.nudged > 0 || (m.led > 0 && m.taut > 0);
  if (leant && steer === 0 && !pushes) snap *= SWING;
  const twist = Math.max(snap, !leant ? 0.4 : v.alive ? 0.2 : 0.06);
  if (load > 0.1) w.y += clamp((rate - w.y) * (pushes ? 30 : skis ? 4 : 7), -twist, twist) * stand * h;

  const depth = Math.max(0, map.waterLevel - v.pos.y);
  const tyres = def.wheeled ? Math.min(0.85, 0.55 + 14 * Math.max(0, surf.roll - 0.024)) : 1;
  const rolling = (blown && !skis ? tyreRoll(surf, speed) : (surf.roll + surf.rollV * speed) * tyres) * G * load;
  const scrub = def.wheeled || skis ? 0.35 * Math.abs(w.y) * speed * 0.3 : (0.55 * G * load * def.running.contactLength * 0.25 * Math.abs(w.y) * spec.turnLoss) / Math.max(speed, 2.5);
  const lame = m.led > 0 && !canMove ? (tracksWhole(v, def) ? WRECK_ROLL : LAME_ROLL) * G * load : 0;
  const resist = rolling + lame + scrub + (500 * Math.min(depth, 2) * def.dims[0] * u * u) / spec.mass + (blown ? airDrag(def, u) : 0);
  const uphill = -gf * m.dir, idle = def.neutralSteer && speed < 1.5 ? 0.2 + 0.42 * Math.abs(steer) : 0;
  const raw = blown ? airscrew(m, def, u * m.dir, pedal.demand, resist + uphill, h) * (m.dir > 0 ? fit.drive : 1) : driveForce(m, spec, speed, pedal.demand, (resist + uphill + (m.shove > 0 ? m.press : 0) + m.lug) / Math.max(0.2, fit.drive), idle, h) * fit.drive;
  const drive = blown && m.dir > 0 ? raw : Math.min(raw, m.shove > 0 || m.lug > LUG ? grip : spec.launch + resist + Math.max(0, uphill), grip);

  let drag = resist + pedal.brake + (u * gf > 0 ? (Math.abs(gf) * pedal.brake) / spec.brake : 0);
  if (pedal.demand < 0.05 && speed > 0.05 && !blown) {
    drag += 0.22 * stand;
    if (u * gf > 0) drag = Math.max(drag, Math.min(Math.abs(gf) + 0.35, spec.brake * 0.8));
  }
  drag += clamp((speed / (u >= 0 ? top : spec.rev[spec.rev.length - 1]) - 1.02) * 12, 0, 2) * stand;
  const hold = v.alive ? grip * 1.05 : m.nudged > 0 || m.led > 0 ? grip * WRECK_SLIDE : grip;
  const u1 = approach(u + (m.dir * drive + gf) * h, 0, (v.alive ? Math.min(drag, grip) : m.led > 0 ? resist : hold) * h);
  const side1 = approach(side + gl * h, 0, (skis && v.alive ? skiHold(skis, load, Math.hypot(u, side), grip) : hold) * h);
  m.accF = damp(m.accF, clamp((u1 - u) / h, -12, 12), 16, h);
  m.accL = damp(m.accL, clamp((side1 - side) / h, -12, 12), 16, h);
  v.vel.copy(n).multiplyScalar(vn + (normal - G * n.y) * h).addScaledVector(ft, u1).addScaledVector(lt, side1);
  v.pos.addScaledVector(v.vel, h);
  if (deep > 0.3) v.pos.y += (deep - 0.3) * Math.min(1, 14 * h);

  const lean = spec.lean * spec.cg * stand;
  mx += lean * (-G * F.y - m.accF);
  mz -= 0.7 * lean * (-G * L.y - m.accL);
  w.x += (mx / spec.ix) * h;
  w.z += (mz / spec.iz) * h;
  const tilt = U.dot(n);
  if (tilt < 0.88) {
    r.crossVectors(U, n).applyQuaternion(inv);
    const k = (0.88 - tilt) * 60 * h;
    w.x += r.x * k - w.x * 2 * h;
    w.z += r.z * k - w.z * 2 * h;
  }
  const keep = 1 - (1 - stand) * 0.8 * h;
  w.x = clamp(w.x * (keep - 1.7 * stand * h), -2.5, 2.5);
  w.z = clamp(w.z * keep, -2.5, 2.5);
  w.y = clamp(w.y, -2.5, 2.5);
  v.quat.multiply(dq.set((w.x * h) / 2, (w.y * h) / 2, (w.z * h) / 2, 1).normalize()).normalize();

  const spin = canMove && !blown ? m.dir * clamp((raw - grip) * 0.35, 0, 1.6) * stand : 0;
  v.trackL = u1 - w.y * half + spin;
  v.trackR = u1 + w.y * half + spin;
  let landing = 0;
  if (normal > 0.1 * G) {
    if (m.air > 0.18) landing = Math.max(0, -vn);
    m.air = 0;
  } else m.air += h;
  return landing;
}

function blockCliff(v: VehicleState, spec: GroundSpec, map: BattleMap) {
  F.set(0, 0, 1).applyQuaternion(v.quat);
  const s = v.vel.dot(F) >= 0 ? 1 : -1;
  p.copy(v.pos).addScaledVector(F, s * spec.halfL);
  if (map.height(p.x, p.z, p.y) - p.y < 1.1) return;
  map.normal(p.x, p.z, r, p.y);
  if (r.y > 0.76) return;
  r.y = 0;
  r.normalize();
  const closing = -v.vel.dot(r);
  if (closing > 0) v.vel.addScaledVector(r, closing);
}

export function stepGround(v: VehicleState, def: GroundDef, input: ControlInput, fit: Fitness, map: BattleMap, destroyed: ReadonlySet<number>, others: Iterable<VehicleState>, elevation: number, dt: number): GroundStep {
  const spec = groundSpec(def), m = groundMem(v, spec), { crushed, landing } = roll(v, def, spec, m, input, fit, map, destroyed, dt);
  const rammed = hitVehicles(v, spec, others, input.throttle, dt);
  m.drown = map.waterLevel - v.pos.y > spec.deck ? m.drown + dt : Math.max(0, m.drown - dt * 2);
  v.gear = m.dir < 0 ? -1 : m.gear + 1;
  v.rpm = clamp(m.engine, 0, 1);
  v.throttle = input.throttle;
  v.stick.set(input.brake ? 1 : 0, input.steer, 0);
  aimTurret(v, def, input, fit, elevation, dt);
  return { crushed, rammed, drowned: m.drown >= DROWN_S, landing };
}
function roll(v: VehicleState, def: GroundDef, spec: GroundSpec, m: GroundMem, input: ControlInput, fit: Fitness, map: BattleMap, destroyed: ReadonlySet<number>, dt: number) {
  m.shove = Math.max(0, m.shove - dt);
  m.nudged = Math.max(0, m.nudged - dt);
  if (m.nudged <= 0) m.press = 0;
  m.led = Math.max(0, m.led - dt);
  m.taut = Math.max(0, m.taut - dt);
  heaps = footing(v, spec.halfL, map, destroyed);
  if (Number.isNaN(m.comp[0])) settle(v, spec, m, map);
  const kind = map.surface(v.pos.x, v.pos.z, v.pos.y), surf = def.skis ? underSkis(kind) : surfaceUnder(def, kind);
  const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6)), h = dt / steps;
  let landing = 0;
  for (let i = 0; i < steps; i++) landing = Math.max(landing, substep(v, def, spec, m, input, fit, map, surf, h));
  blockCliff(v, spec, map);
  const crushed = hitProps(v, def, spec, m, map, destroyed, input.throttle, dt);
  v.grounded = m.air < 0.1;
  m.x = v.pos.x;
  m.y = v.pos.y;
  m.z = v.pos.z;
  return { crushed, landing };
}

const WRECK_SLIDE = 0.4;
const WRECK_ROLL = 0.05, LAME_ROLL = 0.18;
const tracksWhole = (v: VehicleState, def: GroundDef) => def.modules.every((k, i) => (k.type !== 'track_l' && k.type !== 'track_r') || v.modules[i].hp > 0);
const ASLEEP_S = 1, STILL_MS = 0.03;
const LIMP: ControlInput = { throttle: 0, steer: 0, brake: true, aim: new Vector3(0, 0, 1), pitch: 0, roll: 0, yaw: 0, zeroM: 0, fire: false, fireSecondary: false, freeLook: false };
const DEAD: Fitness = { drive: 0, steer: 0, traverse: 0, elevate: 0, reload: 0, aim: 0, canFire: false, canMove: false, canSee: false };
export function stepHulk(v: VehicleState, def: GroundDef, map: BattleMap, destroyed: ReadonlySet<number>, wrecks: Iterable<VehicleState>, dt: number): number[] {
  const spec = groundSpec(def), m = groundMem(v, spec), floor = map.height(v.pos.x, v.pos.z, v.pos.y);
  v.rpm = 0;
  if (m.still > ASLEEP_S && m.nudged <= 0 && m.taut <= 0 && v.vel.lengthSq() < STILL_MS ** 2 && v.angVel.lengthSq() < STILL_MS ** 2 && Math.abs(floor - m.floor) < 0.02) {
    v.vel.set(0, 0, 0);
    v.angVel.set(0, 0, 0);
    v.trackL = v.trackR = 0;
    return [];
  }
  const broke = roll(v, def, spec, m, LIMP, DEAD, map, destroyed, dt).crushed;
  hitVehicles(v, spec, wrecks, 0, dt);
  m.floor = map.height(v.pos.x, v.pos.z, v.pos.y);
  m.still = v.vel.length() < STILL_MS && v.angVel.length() < STILL_MS ? m.still + dt : 0;
  return broke;
}

export const recoilImpulse = (shell: ShellDef): number => shell.massKg * shell.velocity * 1.45;

export function kickHull(v: VehicleState, def: GroundDef, impulseDir: Vector3, impulse: number): void {
  const spec = groundSpec(def), dv = impulse / spec.mass, t = def.turret.pivot, g = def.gun.pivot;
  const s = Math.sin(v.turretYaw), c = Math.cos(v.turretYaw);
  p.set(t[0] + g[0] * c + g[2] * s, t[1] + g[1], t[2] + g[2] * c - g[0] * s);
  r.copy(impulseDir).applyQuaternion(inv.copy(v.quat).invert()).multiplyScalar(dv);
  v.angVel.x += clamp((p.y * r.z - p.z * r.y) / spec.ix, -0.45, 0.45);
  v.angVel.z += clamp((p.x * r.y - p.y * r.x) / spec.iz, -0.45, 0.45);
  v.vel.addScaledVector(impulseDir, dv * 0.6);
  v.spread = Math.min(40, v.spread + dv * (def.gun.stabilizer === 'full' ? 4 : def.gun.stabilizer === 'vertical' ? 12 : 16));
}
