import { Quaternion, Vector3 } from 'three';
import { G, clamp, groupPose, v3, type GroupPose } from '../../core/math.ts';
import { folded } from '../../core/mount.ts';
import type { AirDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { ControlInput } from '../../core/types/input.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleState, WeaponState } from '../../core/types/state.ts';
import { chinLine, chinMuzzle } from '../air/chin.ts';
import { dropAngle, flightTime } from '../ballistics.ts';
import { explode } from './blast.ts';
import { CONVERGENCE_M, armed } from './consts.ts';
import { blameOf, emit, isAir, kmh, mountOf, notice, playerOf, type Core, type VehRt } from './core.ts';
import { stanceOf } from './film.ts';
import { applyReport } from './kill.ts';
import { aamWeapon } from './lock.ts';
import { releaseNuke } from './nuke.ts';
import { hangRockets } from './rails.ts';
import { launch } from './shells.ts';
import { kick } from './movement.ts';
import { resolveBlast } from '../damage/index.ts';

const pose: GroupPose = { pos: new Vector3(), quat: new Quaternion() }, originPose: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
const muzzle = new Vector3(), dir = new Vector3(), vel = new Vector3(), side = new Vector3(), up = new Vector3(), from = new Vector3(), carried = new Vector3();

const isGroundMgMount = (m: WeaponDef['mount']): boolean => m === 'coax' || m === 'roof' || m === 'hull';
export const isSecondary = (def: VehicleDef, w: WeaponDef): boolean => (def.kind === 'ground' ? isGroundMgMount(w.mount) || (w.kind === 'mg' && w !== def.weapons[0]) : w.mount === 'pylon');
export const isStore = (w: WeaponDef): boolean => w.mount === 'pylon' || w.kind === 'bombs' || w.kind === 'rockets' || w.kind === 'aam' || w.kind === 'atgm' || w.kind === 'nuke';
export function hung(w: WeaponDef, st: WeaponState): boolean[] {
  const n = w.muzzles.length, left = w.byHandS ? st.magazine : st.ammo.reduce((a, b) => a + b, 0);
  return w.muzzles.map((_, i) => (i - (st.muzzle % n) + n) % n < left);
}
const isAuto = (w: WeaponDef) => w.rpm !== undefined || (!w.byHandS && (w.magazine ?? 1) > 1);

export function carriedVelocity(v: VehicleState, def: VehicleDef, out: Vector3): Vector3 {
  return def.kind === 'ground' ? out.set(0, 0, 0) : out.copy(v.vel);
}

function pulls(rt: VehRt, i: number, w: WeaponDef, input: ControlInput) {
  if (isAir(rt.def)) return isStore(w) ? i === rt.v.activeWeapon && input.fireSecondary : input.fire;
  return isSecondary(rt.def, w) ? input.fireSecondary : i === rt.v.activeWeapon && input.fire;
}

export function startReload(st: WeaponState, seconds: number): void {
  st.reload = seconds;
  st.reloadTotal = seconds;
}
function chamber(st: WeaponState) {
  if (st.ammo[st.next] <= 0) {
    if (st.ammo[st.loaded] > 0) st.next = st.loaded;
    else {
      const other = st.ammo.findIndex((n) => n > 0);
      if (other < 0) return false;
      st.next = other;
    }
  }
  st.loaded = st.next;
  return true;
}
export const salvoOf = (w: WeaponDef, st: WeaponState): number => st.salvo ?? w.salvo ?? 1;
export function selectSalvo(rt: VehRt, weapon: number, count: number): boolean {
  const st = rt.v.weapons[weapon];
  if (!st || rt.burst[weapon] || !rt.def.weapons[weapon].salvos?.includes(count)) return false;
  st.salvo = count;
  return true;
}
const releaseGap = (w: WeaponDef, n: number) => (w.salvo ? Math.min(w.reloadS, Math.max(0.35, (w.reloadS * n) / w.salvo)) : w.reloadS);
const BELT_SWAP_S = 1.6;
export function selectAmmo(rt: VehRt, weapon: number, ammo: number): boolean {
  const w = rt.def.weapons[weapon], st = rt.v.weapons[weapon];
  if (!w || !st || !(st.ammo[ammo] > 0)) return false;
  if (st.next === ammo && st.loaded === ammo) return true;
  st.next = ammo;
  if (isAuto(w)) {
    if (st.loaded === ammo) return true;
    st.loaded = ammo;
    startReload(st, Math.max(st.reload, Math.min(w.reloadS || BELT_SWAP_S, BELT_SWAP_S)));
    if (w.magazine) st.magazine = Math.min(st.magazine, st.ammo[ammo]);
  } else if (st.reload > 0 && st.loaded !== ammo) {
    st.loaded = ammo;
    startReload(st, w.reloadS);
  }
  return true;
}

export const SHOWN_S = 2;
const UNSHOWN_S = 0.5, FRESH_S = 0.15;
export const awaitsShot = (rt: VehRt): boolean => { const st = rt.v.weapons[rt.v.activeWeapon]; return st.reload <= st.reloadTotal / 2; };
const shownBy = (c: Core, rt: VehRt, i: number) => rt.fired?.weapon === i && c.world.time - rt.fired.at < SHOWN_S;
function unseen(c: Core, rt: VehRt, i: number, dt: number) {
  if (!c.external || rt.v.bot || shownBy(c, rt, i)) return false;
  if (c.world.time - rt.poseAt < FRESH_S) rt.unshown = (rt.unshown ?? 0) + dt;
  return (rt.unshown ?? 0) < UNSHOWN_S;
}

function firingAny(rt: VehRt, i: number, input: ControlInput): boolean {
  const { v, def, fit } = rt;
  return def.weapons.some((dw, j) => {
    if (!pulls(rt, j, dw, input)) return false;
    const s = v.weapons[j];
    if (j === i) return s.magazine > 0;
    if (dw.mount === 'gun' && !dw.byHandS && !fit.canFire) return false;
    if (def.kind === 'ground' && isGroundMgMount(dw.mount) && fit.aim <= 0) return false;
    return s.ammo.some((n) => n > 0);
  });
}

export function stepWeapons(c: Core, rt: VehRt, input: ControlInput, dt: number): void {
  const { v, def, fit } = rt, live = armed(c.world);
  for (let i = 0; i < def.weapons.length; i++) {
    if (rt.dead) return;
    const w = def.weapons[i], st = v.weapons[i], trig = live && (pulls(rt, i, w, input) || shownBy(c, rt, i)), edge = trig && !rt.trigger[i];
    rt.trigger[i] = trig;
    if (w.byHandS) hangRockets(c, rt, i, w, st, live && firingAny(rt, i, input), dt);
    else if (st.reload > 0) {
      st.reload = Math.max(0, st.reload - dt * (w.mount === 'gun' ? fit.reload : 1));
      if (st.reload === 0) {
        if (w.magazine) st.magazine = Math.min(st.reloadTotal >= w.reloadS || st.magazine <= 0 ? w.magazine : st.magazine, st.ammo[st.loaded]);
        if (st.reloadTotal >= 1 && st.ammo[st.loaded] > 0) emit(c, { t: 'reloaded', vehicleId: v.id, weapon: i });
      }
    }
    rt.cool[i] = Math.max(rt.cool[i] - dt, trig || rt.burst[i] ? -dt : 0);
    if (rt.burst[i]) { ripple(c, rt, i, w, st, dt); continue; }
    if (trig) shoot(c, rt, i, w, st, edge, dt);
  }
  if (live && rt.nuke && input.fireSecondary && !rt.def.weapons.some((w) => w.kind === 'nuke')) releaseNuke(c, rt);
}

function shoot(c: Core, rt: VehRt, i: number, w: WeaponDef, st: WeaponState, edge: boolean, dt: number) {
  const { v, def, fit } = rt, main = w.mount === 'gun', secondaryMg = def.kind === 'ground' && isGroundMgMount(w.mount), turreted = main || secondaryMg;
  if (main && !w.byHandS && fit.aim > 0 && barrelHp(rt) <= 0) { if (edge && st.reload <= 0 && st.ammo[st.loaded] > 0) burstBarrel(c, rt, st, w); return; }
  if (main && !fit.canFire) { if (edge) notice(c, v.playerId, 'The gun cannot fire', 'bad'); return; }
  if (secondaryMg && fit.aim <= 0) { if (edge) notice(c, v.playerId, 'The gun cannot fire', 'bad'); return; }
  if (main && folded(def, v.gunPitch) > 0) { if (edge) notice(c, v.playerId, 'The launcher is folded. Stop and it comes up', 'bad'); return; }
  if (w.kind === 'nuke') { if (edge) releaseNuke(c, rt); return; }
  if (w.byHandS && st.magazine <= 0) { if (edge) notice(c, v.playerId, st.ammo[st.loaded] > 0 ? 'The rails are empty. Stand still and the commander hangs up new rockets' : `${w.name}: out of ammunition`, 'bad'); return; }
  if (st.reload > 0) return;
  if (st.ammo[st.loaded] <= 0) {
    if (!chamber(st)) { if (edge) notice(c, v.playerId, `${w.name}: out of ammunition`, 'bad'); return; }
    if (turreted && w.reloadS > 0) { startReload(st, w.reloadS); return; }
  }
  if (w.maxFireKmh !== undefined && kmh(v) > w.maxFireKmh) { if (edge) notice(c, v.playerId, `Slow below ${w.maxFireKmh} km/h to fire`, 'bad'); return; }
  if (isStore(w) && isAir(rt.def) && (!edge || v.grounded)) return;
  if (w.kind === 'aam' && !(v.lock && v.lock.progress >= 1 && aamWeapon(rt) === i)) { if (edge) notice(c, v.playerId, 'No lock', 'bad'); return; }
  if (turreted && w.kind !== 'aam' && !isSecondary(rt.def, w) && !isAuto(w) && unseen(c, rt, i, dt)) return;
  if (salvoOf(w, st) > 1) {
    rt.burst[i] = { left: Math.min(salvoOf(w, st), st.ammo[st.loaded]), timer: 0 };
    ripple(c, rt, i, w, st, dt);
    return;
  }
  if (!isAuto(w)) {
    fireRound(c, rt, i, w, st, 0, true);
    chamber(st);
    startReload(st, releaseGap(w, 1));
    return;
  }
  const gap = 60 / (w.rpm ?? 40);
  for (let n = 0; rt.cool[i] <= 0 && n < 3; n++) {
    fireRound(c, rt, i, w, st, clamp(-rt.cool[i], 0, dt), n === 0);
    rt.cool[i] += gap;
    if (w.magazine) st.magazine--;
    if (st.ammo[st.loaded] <= 0) { if (chamber(st)) startReload(st, w.reloadS || BELT_SWAP_S); return; }
    if (w.magazine && st.magazine <= 0) { chamber(st); startReload(st, w.reloadS); return; }
  }
}
function ripple(c: Core, rt: VehRt, i: number, w: WeaponDef, st: WeaponState, dt: number) {
  const b = rt.burst[i]!;
  b.timer -= dt;
  while (b.left > 0 && b.timer <= 0 && st.ammo[st.loaded] > 0) {
    fireRound(c, rt, i, w, st, 0, true);
    b.left--;
    b.timer += w.salvoGapS ?? 0.12;
    if (w.salvoGapS === 0) b.timer = 0;
  }
  if (b.left > 0 && st.ammo[st.loaded] > 0) return;
  rt.burst[i] = null;
  chamber(st);
  startReload(st, releaseGap(w, salvoOf(w, st)));
}

function barrelHp(rt: VehRt) {
  let hp = 1;
  rt.def.modules.forEach((m, k) => { if (m.type === 'barrel') hp = Math.min(hp, Math.max(0, rt.v.modules[k].hp) / (rt.v.modules[k].max || 1)); });
  return hp;
}
function burstBarrel(c: Core, rt: VehRt, st: WeaponState, w: WeaponDef) {
  const { v, def } = rt, shell = w.ammo[st.loaded].shell;
  groupPose(v, mountOf(def), 'gun', pose);
  dir.set(0, 0, 1).applyQuaternion(pose.quat);
  muzzle.copy(pose.pos).addScaledVector(dir, 0.6);
  st.ammo[st.loaded]--;
  chamber(st);
  startReload(st, w.reloadS * 1.5);
  const by = blameOf(v, 'Burst barrel');
  explode(c, muzzle, { tntKg: 0.25, surface: 'air', by, shell, skip: v.id, dist: 0 });
  def.modules.forEach((m, k) => { if (m.type === 'breech' || m.type === 'elevation') v.modules[k].hp = Math.max(0, v.modules[k].hp - v.modules[k].max * 0.55); });
  def.crew.forEach((m, k) => { if (m.role === 'gunner' || m.role === 'loader') v.crew[k].hp = Math.max(0, v.crew[k].hp - v.crew[k].max * c.rng.range(0.2, 0.7)); });
  const rep = resolveBlast(v, def, shell, muzzle, 0.15, { reportId: c.nextId++, time: c.world.time, shooter: v, dist: 0, rng: c.rng });
  if (rep) applyReport(c, rt, rep, by);
  notice(c, v.playerId, 'The barrel burst. Repair it before firing', 'bad');
}

export function harmonise(m: V3, shell: ShellDef, out: Vector3): Vector3 {
  const t = flightTime(shell, CONVERGENCE_M);
  return out.set(-m[0], 0.5 * G * t * t - m[1], CONVERGENCE_M - m[2]).normalize();
}

function scatter(c: Core, x: Vector3, mrad: number) {
  const len = x.length();
  if (mrad <= 0 || len < 1e-6) return;
  side.set(-x.z, 0, x.x);
  if (side.lengthSq() < 1e-6 * len * len) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(side, x).normalize();
  const s = (mrad / 2000) * len;
  x.addScaledVector(side, clamp(c.rng.gauss(), -2.2, 2.2) * s).addScaledVector(up, clamp(c.rng.gauss(), -2.2, 2.2) * s).setLength(len);
}

function stance(c: Core, rt: VehRt): Pick<VehicleState, 'pos' | 'quat' | 'turretYaw' | 'gunPitch' | 'spread'> {
  const f = rt.fired;
  rt.fired = undefined;
  rt.unshown = 0;
  return f && c.world.time - f.at < SHOWN_S ? f : rt.v;
}
const FAR_M = 800, CHIN_M = 3000, SLIM_M = 0.5;
function looksAt(c: Core, v: VehicleState, at: Vector3, d: Vector3, far = FAR_M) {
  const land = c.map.raycastTerrain(at, d, far), prop = c.map.raycastProps(at, d, far, c.world.destroyed);
  let reach = Math.min(land < 0 ? far : land, prop?.dist ?? far);
  const post = c.map.raycastProps(at, d, reach, c.world.destroyed, 'soft');
  if (post && !post.leaves && Math.max(post.prop.half[0], post.prop.half[2]) < SLIM_M) reach = post.dist;
  for (const { v: o, radius } of c.vehs.values()) {
    const x = o.pos.x - at.x, y = o.pos.y + 1 - at.y, z = o.pos.z - at.z, along = x * d.x + y * d.y + z * d.z;
    if (o !== v && along > radius && along < reach && x * x + y * y + z * z - along * along < (0.6 * radius) ** 2) reach = along;
  }
  return Math.max(10, reach);
}
function ranges(c: Core, v: VehicleState, d: Vector3, shell: ShellDef) {
  let reach = looksAt(c, v, v.pos, d, CHIN_M);
  for (const { v: o, radius } of c.vehs.values()) {
    if (o === v || !o.alive) continue;
    const far = o.pos.distanceTo(v.pos), t = flightTime(shell, far);
    for (const lead of [0, t]) {
      const x = o.pos.x + o.vel.x * lead - v.pos.x, y = o.pos.y + o.vel.y * lead - v.pos.y, z = o.pos.z + o.vel.z * lead - v.pos.z, along = x * d.x + y * d.y + z * d.z;
      if (along > radius && along < reach && x * x + y * y + z * z - along * along < (1.5 * radius) ** 2) reach = along;
    }
  }
  return reach;
}
function layChin(c: Core, v: VehicleState, g: NonNullable<NonNullable<AirDef['rotor']>['chin']>, m: V3, shell: ShellDef) {
  chinMuzzle(v, g, m, muzzle).applyQuaternion(v.quat).add(v.pos);
  chinLine(v, dir);
  dir.multiplyScalar(ranges(c, v, dir, shell)).add(v.pos).sub(muzzle);
  const flat = Math.hypot(dir.x, dir.z);
  dir.y += flat * Math.tan(dropAngle(shell, dir.length()));
  dir.normalize();
  const along = v.vel.dot(dir);
  dir.multiplyScalar(shell.velocity + along).sub(v.vel).normalize();
}
function fireRound(c: Core, rt: VehRt, i: number, w: WeaponDef, st: WeaponState, advance: number, loud: boolean) {
  const { v, def } = rt, shell = w.ammo[st.loaded].shell, m = w.muzzles[st.muzzle % Math.max(1, w.muzzles.length)] ?? [0, 0, 0] as const;
  st.muzzle = (st.muzzle + 1) % Math.max(1, w.muzzles.length);
  st.ammo[st.loaded]--;
  if (w.byHandS) st.magazine--;
  const main = w.mount === 'gun', secondaryMg = def.kind === 'ground' && isGroundMgMount(w.mount), turreted = main || secondaryMg, air = isAir(def);
  const at = main && !isAuto(w) ? stance(c, rt) : v;
  const originGroup = w.mount === 'gun' || w.mount === 'coax' ? 'gun' : w.mount === 'roof' ? 'turret' : 'hull';
  groupPose(at, mountOf(def), originGroup, originPose);
  muzzle.set(m[0], m[1], m[2]).applyQuaternion(originPose.quat).add(originPose.pos);
  const aimGroup = turreted ? 'gun' : 'hull';
  if (aimGroup === originGroup) { pose.pos.copy(originPose.pos); pose.quat.copy(originPose.quat); }
  else groupPose(at, mountOf(def), aimGroup, pose);
  const falls = w.kind === 'bombs', chin = def.kind === 'air' && def.rotor?.chin?.weapon === i ? def.rotor.chin : null;
  if (falls) dir.set(0, -1, 0);
  else if (air && !isStore(w)) harmonise(m, shell, dir);
  else dir.set(0, 0, 1);
  dir.applyQuaternion(pose.quat);
  if (chin) layChin(c, v, chin, m as V3, shell);
  if (secondaryMg) dir.multiplyScalar(looksAt(c, v, pose.pos, dir)).add(pose.pos).sub(muzzle).normalize();
  let mrad = turreted ? Math.hypot(w.dispersionMrad, at.spread) : w.dispersionMrad;
  if (main && !w.byHandS) {
    const hp = barrelHp(rt);
    if (hp < 0.6) mrad += 4 + 22 * (0.6 - hp);
  }
  const store = air && isStore(w);
  if (!store) scatter(c, dir, mrad);
  vel.copy(dir).multiplyScalar(shell.velocity).add(carriedVelocity(v, def, carried));
  if (store) scatter(c, vel, mrad);
  const p = playerOf(c, v), lag = c.history && p && !p.bot ? clamp(p.ping / 1000, 0, 0.4) : 0;
  launch(c, {
    shell, by: blameOf(v, shell.name), pos: muzzle, vel, advance, rewind: lag,
    from: main ? from.copy(pose.pos) : undefined,
    targetId: w.kind === 'aam' ? v.lock?.targetId ?? null : null,
    shot: { stance: stanceOf(at, v.vel), weapon: i, look: v.look },
  });
  if (loud) emit(c, { t: 'shot', vehicleId: v.id, weapon: i, shell, pos: v3(muzzle), dir: falls ? v3(vel.normalize()) : v3(dir) });
  if (def.kind === 'ground' && turreted) kick(v, def, shell, dir);
  v.invulnerableUntil = Math.min(v.invulnerableUntil, c.world.time);
  v.loudUntil = Math.max(v.loudUntil ?? 0, c.world.time + (shell.caliberMm >= 37 ? 5 : 2.5));
}
