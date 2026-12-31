import { Quaternion, Vector3 } from 'three';
import { DEG, groupPose } from '../core/math.ts';
import type { DeathCause, VehicleState } from '../core/types/state.ts';
import type { HitReport } from '../core/types/hits.ts';
import type { BattleSize, LobbyInfo } from '../core/types/lobby.ts';
import type { PartVolume } from '../core/types/armour.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';
import type { Era, MapId, VehicleId } from '../core/types/ids.ts';
import { getDef } from '../content/index.ts';
import { stepShell } from '../battle/ballistics.ts';
import type { BotBrain } from '../battle/bots/index.ts';
import type { Senses } from '../battle/bots/senses.ts';
import type { MatchSim } from '../battle/match/index.ts';
import { mountOf, type Core, type ShellRt } from '../battle/match/core.ts';
import { Trail, stanceOf } from '../battle/match/film.ts';
import { launch } from '../battle/match/shells.ts';

const UP = new Vector3(0, 1, 0);
const n1 = (x: number) => Math.round(x * 10) / 10;
const has = (text: string, part: string) => text.toLowerCase().includes(part.toLowerCase());

function roundOf(def: VehicleDef, name: string | undefined) {
  const all = def.weapons.flatMap((w, weapon) => w.ammo.map(({ shell }) => ({ weapon, shell }))), hit = name === undefined ? all[0] : all.find(({ shell }) => shell.id === name || shell.name === name) ?? all.find(({ shell }) => has(shell.name, name) || has(shell.id, name) || has(shell.type, name));
  if (!hit) throw new Error(`${def.id} has no round "${name}", only ${[...new Set(all.map((x) => x.shell.name))].join(', ')}`);
  return hit;
}
function mark(v: VehicleState, def: VehicleDef, text: string | undefined) {
  const c = text?.split(',').map(Number);
  if (!text || (c?.length === 3 && !c.some(Number.isNaN))) return (c ? new Vector3(c[0], c[1], c[2]) : new Vector3(0, def.dims[1] * 0.45, 0)).applyQuaternion(v.quat).add(v.pos);
  const parts: (PartVolume & { name: string })[] = [...def.crew, ...def.modules], p = parts.find((x) => x.id === text) ?? parts.find((x) => has(x.id, text) || has(x.name, text));
  if (!p) throw new Error(`${def.id} has no part "${text}", only ${parts.map((x) => x.id).join(' ')}`);
  const pose = groupPose(v, mountOf(def), p.group, { pos: new Vector3(), quat: new Quaternion() });
  return new Vector3(...p.center).applyQuaternion(pose.quat).add(pose.pos);
}
export interface Blow { on: VehicleState; by: VehicleState; gun: VehicleId; round?: string; at?: string; dir?: number; steep: number; dist?: number; }
export function strike(c: Core, { on, by, gun, round, at, dir, steep, dist }: Blow): ShellRt {
  const def = getDef(on.defId), { weapon, shell } = roundOf(getDef(gun), round), aim = mark(on, def, at), side = new Vector3(), away = by.pos.distanceTo(on.pos), far = dist ?? (away > 5 ? away : 300), near = Math.min(far, Math.hypot(...def.dims) / 2 + 1);
  if (dir === undefined && away > 5) side.copy(by.pos).sub(on.pos).normalize();
  else side.set(Math.sin((dir ?? 0) * DEG) * Math.cos(steep * DEG), Math.sin(steep * DEG), Math.cos((dir ?? 0) * DEG) * Math.cos(steep * DEG)).applyQuaternion(on.quat);
  const p = new Vector3(), v = new Vector3(0, 0, Math.max(shell.velocity, 60));
  let age = 0;
  for (; p.z < far - near && age < 60; age += 1 / 60) stepShell(p, v, shell, age, 1 / 60);
  const pos = aim.clone().addScaledVector(side, near), sh = launch(c, {
    shell, by: { playerId: by.playerId, vehicleId: by.id, name: by.name, team: by.team, defId: gun, weapon: shell.name }, pos, vel: side.clone().multiplyScalar(-v.length()).add(on.vel), advance: 0,
    shot: { stance: stanceOf(by, by.vel), weapon, ...(by.look && { look: by.look }) },
  });
  sh.guided = false;
  sh.s.age = age;
  sh.s.dist = far - near;
  sh.trail = new Trail(by.pos.clone().addScaledVector(UP, getDef(by.defId).dims[1] * 0.7));
  return sh;
}

export const brief = (r: HitReport): object => ({
  by: `${r.shooterName} ${r.shooterDef}`, on: `${r.victimName} ${r.victimDef}`, round: r.shell, m: Math.round(r.distM), outcome: r.outcome, ...(r.deathCause && { cause: r.deathCause }), ...(r.spawnProtected && { spawnProtected: true }),
  plates: r.plates.map((p) => `${p.name} ${n1(p.thicknessMm)} mm at ${Math.round(p.angleDeg)} deg = ${Math.round(p.effectiveMm)}, round had ${Math.round(p.penMm)}: ${p.result}`),
  lost: r.parts.filter((p) => p.killed).map((p) => p.name), hurt: r.parts.filter((p) => !p.killed && p.after < p.before).map((p) => `${p.name} ${n1(p.before)} to ${n1(p.after)}`),
});
export function short(e: SimEvent): object {
  if (e.t === 'hit') return { t: e.t, ...brief(e.report) };
  if (e.t === 'film') return { t: e.t, to: e.to, by: `${e.film.by.name} ${e.film.by.def}`, cause: e.film.cause, lateS: e.film.lateS };
  if (e.t === 'ruins') return { t: e.t, props: e.props.length, craters: e.craters.length };
  return 'shell' in e && e.shell ? { ...e, shell: e.shell.name } : e;
}

export interface Words { by?: string; veh?: string; on?: string; onveh?: string; with?: string; cause?: string; help?: string; foe?: string; sp?: string; tone?: string; }
let nobody = 9000;
export function tale(sim: MatchSim, me: string, kind: string, text: string, o: Words): SimEvent {
  const { players, vehicles } = sim.world, own = players.get(me)!, foe = own.team === 'blue' ? 'red' : 'blue', killers = o.foe ? foe : own.team;
  const who = (name: string | undefined, veh: string | undefined, other: string): { id: number; name: string; def: VehicleId } => {
    const p = name === 'me' ? own : null, v = p?.vehicleId == null ? undefined : vehicles.get(p.vehicleId);
    return { id: v?.id ?? ++nobody, name: p?.name ?? name ?? other, def: veh ? getDef(veh as VehicleId).id : v?.defId ?? (sim.world.era === 'ww2' ? 'tiger1' : 'leopard2a7') };
  };
  if (kind === 'kill') {
    const a = o.by === 'none' ? null : who(o.by, o.veh, 'Kestrel'), b = who(o.on, o.onveh, 'Ossian');
    return { t: 'kill', victimId: b.id, victimName: b.name, victimTeam: killers === 'blue' ? 'red' : 'blue', victimDef: b.def, killerId: a?.id ?? null, killerName: a?.name ?? null, killerTeam: a && killers, killerDef: a?.def ?? null, weapon: o.with ?? (a ? getDef(a.def).weapons[0].ammo[0].shell.name : ''), cause: (o.cause ?? 'crew') as DeathCause, assist: o.help ? (o.help === 'me' ? own.name : o.help) : null, pos: [0, 0, 0] };
  }
  if (kind === 'reward') { const sp = Number(o.sp ?? 80); return { t: 'reward', to: me, label: text || 'Target destroyed', sp, score: sp }; }
  if (kind === 'notice') return { t: 'notice', to: me, text, tone: (o.tone ?? 'info') as 'info' | 'good' | 'bad' };
  if (kind === 'chat') return { t: 'chat', text, by: o.by ?? 'Kestrel', team: killers, teamOnly: false };
  throw new Error('say kill, reward, notice or chat');
}

export interface Mind { brain: BotBrain; target: number | null; }
export function think(sim: MatchSim, { brain, target }: Mind, dt: number): ReturnType<BotBrain['think']> {
  const pilot = brain['pilot'] as unknown as { senses: Senses } | null, v = target === null ? undefined : sim.world.vehicles.get(target);
  if (pilot && target !== null) {
    const { contacts } = pilot.senses, now = sim.world.time;
    for (const id of contacts.keys()) if (id !== target) contacts.delete(id);
    if (v?.alive) {
      const k = contacts.get(target) ?? { id: target, v, air: getDef(v.defId).kind === 'air', topOnly: false, since: now, shotMeAt: -99, pos: new Vector3(), vel: new Vector3(), seen: true, detect: 1, seenAt: now, checkedAt: now, nextCheck: now + 1 };
      Object.assign(k, { seen: true, detect: 1, seenAt: now, checkedAt: now, nextCheck: now + 1 });
      k.pos.copy(v.pos);
      k.vel.copy(v.vel);
      contacts.set(target, k);
    }
  }
  return brain.think(sim, dt);
}

const room = { map: null, players: 3, max: 20, bots: 'mixed', tickets: { blue: 812, red: 640 }, phase: 'battle', clock: 700 } as const;
const battle = (id: string, era: Era, size: BattleSize, playing: MapId, players: number, clock: number, phase: LobbyInfo['phase'] = 'battle'): LobbyInfo => ({ ...room, id, name: `${size} v ${size}`, host: 'Official', official: true, era, size, playing, players, max: size * 2, clock, phase, sides: { blue: [], red: [] } });
export const LOBBIES: LobbyInfo[] = [
  battle('a', 'ww2', 32, 'valley', 51, 698), battle('b', 'ww2', 12, 'snow', 17, 1084), battle('c', 'ww2', 6, 'city', 9, 251),
  battle('d', 'modern', 32, 'desert', 64, 1287), battle('e', 'modern', 12, 'coast', 20, 42, 'warmup'), battle('f', 'modern', 6, 'city', 4, 467),
  { ...battle('ev', 'ww2', 12, 'snow', 14, 912), name: 'Sleds only, 12 v 12', sleds: true },
];
