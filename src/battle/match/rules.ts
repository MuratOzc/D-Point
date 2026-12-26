import { Vector3 } from 'three';
import { DEG, G, approach } from '../../core/math.ts';
import type { Team } from '../../core/types/ids.ts';
import type { ZoneState } from '../../core/types/state.ts';
import { ARTY, ARTY_SHELL, BLEED, BOUNDARY_S, CAPTURE_DECAY_S, CAPTURE_S, LAST_S, RESTART_S, REWARD, SP } from './consts.ts';
import { emit, isAir, notice, playerOf, type Core, type VehRt } from './core.ts';
import { endMatch, killVehicle, reward } from './kill.ts';
import { launch } from './shells.ts';
import { freeRoam } from './size.ts';
import { cheapestGround } from './spawn.ts';

export function stepZones(c: Core, dt: number): void {
  const w = c.world;
  for (const z of w.zones) {
    z.blueIn = z.redIn = 0;
    for (const rt of c.vehs.values()) {
      const v = rt.v;
      if (rt.dead || isAir(rt.def) || (v.pos.x - z.x) ** 2 + (v.pos.z - z.z) ** 2 > z.radius * z.radius) continue;
      if (v.team === 'blue') z.blueIn++; else z.redIn++;
    }
    if (w.phase !== 'battle') continue;
    if (z.blueIn && z.redIn) continue;
    const n = z.blueIn || z.redIn, side: Team | null = z.blueIn ? 'blue' : z.redIn ? 'red' : null;
    if (!side) {
      const rest = z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0;
      z.control = approach(z.control, rest, dt / CAPTURE_DECAY_S);
      continue;
    }
    const goal = side === 'blue' ? 1 : -1, was = z.control;
    if (was === goal) continue;
    z.control = approach(was, goal, (Math.min(2, 1 + (n - 1) * 0.5) * dt) / CAPTURE_S);
    if (z.owner && z.owner !== side && was * goal < 0 && z.control * goal >= 0) {
      z.owner = null;
      announce(c, z, side, 'neutralized');
    } else if (z.control === goal && z.owner !== side) {
      z.owner = side;
      announce(c, z, side, 'captured');
    }
  }
  if (w.phase !== 'battle') return;
  let lead = 0;
  for (const z of w.zones) lead += z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0;
  if (lead) {
    const loser = lead > 0 ? 'red' : 'blue';
    w.tickets[loser] = Math.max(0, w.tickets[loser] - (BLEED[Math.abs(lead)] ?? BLEED[3]) * c.stakes.bleed * dt);
  }
}
function announce(c: Core, z: ZoneState, team: Team, state: 'captured' | 'neutralized') {
  const by: string[] = [];
  for (const rt of c.vehs.values()) {
    if (rt.dead || isAir(rt.def) || rt.v.team !== team || Math.hypot(rt.v.pos.x - z.x, rt.v.pos.z - z.z) > z.radius) continue;
    by.push(rt.v.name);
    const p = playerOf(c, rt.v), r = state === 'captured' ? REWARD.capture : REWARD.neutralize;
    if (p && state === 'captured') p.captures++;
    reward(c, rt.v.playerId, state === 'captured' ? `Site ${z.id} captured` : `Site ${z.id} neutralized`, r[0], r[1]);
  }
  emit(c, { t: 'zone', zone: z.id, team, by, state });
}

export function stepClock(c: Core, dt: number, onOver: () => void): void {
  const w = c.world, was = w.clock;
  if (freeRoam(w)) { w.clock += dt; return; }
  w.clock = Math.max(0, w.clock - dt);
  if (w.phase === 'warmup') {
    if (w.clock > 0) return;
    w.phase = 'battle';
    w.clock = w.lastsS;
    emit(c, { t: 'phase', phase: 'battle', winner: null });
  } else if (w.phase === 'battle') {
    for (const s of c.shells.values()) if (s.s.def.type === 'NUKE') return;
    const { blue, red } = w.tickets;
    if (blue <= 0 || red <= 0) endMatch(c, blue === red ? null : blue > red ? 'blue' : 'red', 'tickets', LAST_S + RESTART_S);
    else if (w.clock <= 0) endMatch(c, Math.ceil(blue) === Math.ceil(red) ? null : blue > red ? 'blue' : 'red', 'time', LAST_S + RESTART_S);
  } else if (was > 0 && w.clock <= 0) onOver();
}
export function stepIncome(c: Core, dt: number): void {
  const w = c.world, { trickle, idleCap } = c.stakes;
  if (w.phase === 'ended') return;
  const least = { blue: cheapestGround(w, 'blue'), red: cheapestGround(w, 'red') };
  for (const p of w.players.values()) {
    const basic = least[p.team];
    if (w.phase === 'battle' && p.sp < idleCap) p.sp = Math.min(idleCap, p.sp + trickle * dt);
    if (p.sp < basic && !(p.vehicleId !== null && w.vehicles.get(p.vehicleId)?.alive)) p.sp = Math.min(basic, p.sp + (basic / SP.floorS) * dt);
  }
}

export function stepBoundary(c: Core, rt: VehRt, dt: number): void {
  const { v } = rt, half = isAir(rt.def) ? c.map.airHalf : c.map.groundHalf;
  if (Math.abs(v.pos.x) <= half && Math.abs(v.pos.z) <= half) { rt.outS = 0; return; }
  const before = Math.ceil(BOUNDARY_S - rt.outS), left = (rt.outS += dt, Math.ceil(BOUNDARY_S - rt.outS));
  if (rt.outS >= BOUNDARY_S) { killVehicle(c, rt, isAir(rt.def) ? 'crash' : 'bailout', null, true); return; }
  if (rt.outS <= dt * 1.5 || (left !== before && left <= 5)) notice(c, v.playerId, `Return to the battle area: ${left} s`, 'bad');
}

const pos = new Vector3(), vel = new Vector3();
export function stepBarrages(c: Core): void {
  if (!c.barrages.length) return;
  const now = c.world.time;
  for (const b of c.barrages) {
    while (b.left > 0 && now >= b.startAt + ((ARTY.rounds - b.left) * ARTY.overS) / ARTY.rounds) {
      b.left--;
      const r = b.r * Math.sqrt(c.rng.next()), t = c.rng.next() * Math.PI * 2, x = b.x + Math.cos(t) * r, z = b.z + Math.sin(t) * r;
      const home = c.map.spawns[b.by.team].ground[0], az = Math.atan2(b.x - home.x, b.z - home.z), slope = 62 * DEG, fallS = 2.6;
      vel.set(Math.sin(az) * Math.cos(slope), -Math.sin(slope), Math.cos(az) * Math.cos(slope)).multiplyScalar(ARTY_SHELL.velocity);
      pos.set(x, c.map.height(x, z), z).addScaledVector(vel, -fallS);
      pos.y += 0.5 * G * fallS * fallS;
      launch(c, { shell: ARTY_SHELL, by: b.by, pos, vel, advance: 0 });
    }
  }
  c.barrages = c.barrages.filter((b) => b.left > 0);
}
export function stepFlares(c: Core, dt: number): void {
  if (!c.flares.length) return;
  for (const f of c.flares) {
    f.vel.multiplyScalar(1 / (1 + 0.9 * dt));
    f.vel.y -= G * dt;
    f.pos.addScaledVector(f.vel, dt);
  }
  c.flares = c.flares.filter((f) => c.world.time - f.bornAt < 5);
}
