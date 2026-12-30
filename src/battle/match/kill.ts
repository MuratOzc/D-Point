import { v3 } from '../../core/math.ts';
import type { DeathCause, PlayerState } from '../../core/types/state.ts';
import type { HitReport } from '../../core/types/hits.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team } from '../../core/types/ids.ts';
import { BLOC } from '../../content/blocs.ts';
import { NUKE_KILLS } from '../../content/index.ts';
import { ASSIST_SHARE, CAUSE_LABEL, CREDIT_S, RESPAWN_S, REWARD, SP, TICKET_LOSS } from './consts.ts';
import { emit, isAir, notice, playerOf, type Blame, type Core, type ShellRt, type VehRt } from './core.ts';
import { remember, tellDeath } from './film.ts';
import { markFoe } from './marks.ts';
import { startWreck } from './wrecks.ts';

type Fall = Extract<SimEvent, { t: 'reward' }>['fall'];
export function reward(c: Core, playerId: string, label: string, sp: number, score: number, fall?: Fall): void {
  const p = c.world.players.get(playerId);
  if (!p || c.world.phase !== 'battle') return;
  p.sp = Math.min(SP.max, p.sp + Math.round(sp));
  p.score += Math.round(score);
  emit(c, { t: 'reward', to: playerId, label, sp: Math.round(sp), score: Math.round(score), ...(fall && { fall }) });
}
export function endMatch(c: Core, winner: Team | null, reason: 'tickets' | 'nuke' | 'time', restartS: number): void {
  const w = c.world;
  if (w.phase === 'ended') return;
  w.phase = 'ended';
  w.winner = winner;
  w.endReason = reason;
  w.clock = restartS;
  emit(c, { t: 'phase', phase: 'ended', winner });
}

export function applyReport(c: Core, rt: VehRt, rep: HitReport, by: Blame, sh?: ShellRt): void {
  const { v, def } = rt;
  emit(c, { t: 'hit', report: rep });
  let amount = 0, killed = 0;
  for (const p of rep.parts) {
    const max = (p.kind === 'crew' ? v.crew[p.index]?.max : v.modules[p.index]?.max) || 1;
    amount += (Math.max(0, p.before - Math.max(0, p.after)) / max) * (p.kind === 'crew' ? 0.35 : 0.2);
    if (!p.killed) continue;
    killed++;
    const type = p.kind === 'module' ? def.modules[p.index]?.type : undefined;
    if (type === 'track_l' || type === 'track_r') emit(c, { t: 'track', vehicleId: v.id, side: type === 'track_l' ? 'l' : 'r' });
  }
  const lethal = rep.outcome === 'kill' || rep.deathCause !== null;
  if (lethal) amount = Math.max(amount, 0.5);
  if (amount > 0) remember(c, rt, rep, by, sh);
  const enemy = by.team !== v.team;
  if (enemy && amount > 0) {
    const e = rt.damage.get(by.playerId) ?? { by, amount: 0, at: 0 };
    if (c.world.time - e.at > CREDIT_S) e.amount = 0;
    e.by = by;
    e.amount += Math.min(1, amount);
    e.at = c.world.time;
    rt.damage.set(by.playerId, e);
    rt.lastHitBy = e;
    if (v.fire > 0 && !rt.fireBy) rt.fireBy = by;
  }
  if (lethal) { killVehicle(c, rt, rep.deathCause ?? 'crew', by); return; }
  if (rep.outcome !== 'splash' || amount > 0) markFoe(c, rt, 'hit', by);
  if (!enemy || amount <= 0) return;
  const now = c.world.time;
  if (now - (rt.rewardAt.get(by.playerId) ?? -9) < 1.5) return;
  rt.rewardAt.set(by.playerId, now);
  if (killed) reward(c, by.playerId, 'Critical hit', REWARD.critical[0] + amount * 30, REWARD.critical[1]);
  else reward(c, by.playerId, 'Hit', REWARD.hit[0] + amount * 30, REWARD.hit[1]);
  if (rt.scout && rt.scout.until > now && rt.scout.by !== by.playerId) reward(c, rt.scout.by, 'Scout assist', REWARD.scoutAssist[0] / 3, REWARD.scoutAssist[1] / 3);
}

function lastDamager(c: Core, rt: VehRt) {
  const e = rt.lastHitBy;
  return e && c.world.time - e.at <= CREDIT_S ? e.by : null;
}
export const ticketLoss = (rt: VehRt): number => TICKET_LOSS[rt.def.cls];

export function killVehicle(c: Core, rt: VehRt, cause: DeathCause, by: Blame | null, leftArea = false): void {
  if (rt.dead) return;
  const { v, def } = rt, w = c.world, struck = by;
  rt.dead = true;
  if (!by || by.vehicleId === v.id) by = (cause === 'fire' && rt.fireBy) || lastDamager(c, rt);
  const foe = by && by.team !== v.team ? by : null;
  v.alive = false;
  v.diedAt = w.time;
  v.deathCause = cause;
  v.lock = null;
  v.repair.kind = 'none';
  v.repair.left = v.repair.total = 0;
  v.afterburner = false;
  v.spottedUntil = 0;
  const victim = playerOf(c, v), killer = foe ? w.players.get(foe.playerId) : undefined;
  let sum = 0;
  for (const e of rt.damage.values()) if (w.time - e.at <= CREDIT_S) sum += e.amount;
  const helpers = [...rt.damage.values()].filter((e) => e.by.playerId !== foe?.playerId && w.time - e.at <= CREDIT_S && e.amount > Math.max(sum, 0.4) * ASSIST_SHARE).sort((a, b) => b.amount - a.amount).map((e) => e.by);
  emit(c, {
    t: 'kill', victimId: v.id, victimName: v.name, victimTeam: v.team, victimDef: v.defId,
    killerId: by?.vehicleId ?? null, killerName: by?.name ?? null, killerTeam: by?.team ?? null, killerDef: by?.defId ?? null,
    weapon: by ? by.weapon : leftArea ? 'Left the battle area' : struck ? struck.weapon : CAUSE_LABEL[cause], cause, assist: helpers[0]?.name ?? null, pos: v3(v.pos),
    ...(helpers.length > 1 ? { others: helpers.slice(1).map((h) => h.name) } : {}),
    ...(leftArea ? { leftArea } : {}),
  });
  tellDeath(c, rt, cause, leftArea);
  if (victim) victim.respawnAt = w.time + RESPAWN_S;
  if (w.phase === 'battle') {
    if (victim) victim.deaths++;
    w.tickets[v.team] = Math.max(0, w.tickets[v.team] - ticketLoss(rt));
    const fall: Fall = { id: v.id, name: v.name, def: v.defId, by: foe && { name: foe.name, def: foe.defId } };
    const share = def.cost * (isAir(def) ? REWARD.airCostShare : REWARD.killCostShare);
    if (foe) {
      const air = isAir(def);
      if (killer) {
        killer.kills++;
        if (air) killer.airKills++;
        reward(c, foe.playerId, air ? 'Aircraft destroyed' : 'Target destroyed', (air ? REWARD.airKill : REWARD.kill)[0] + share, (air ? REWARD.airKill : REWARD.kill)[1]);
        if (!air && w.zones.some((z) => Math.hypot(z.x - v.pos.x, z.z - v.pos.z) < z.radius + 25)) reward(c, foe.playerId, 'Site support', REWARD.support[0], REWARD.support[1]);
        unlockNuke(c, killer, foe.vehicleId);
      }
      if (rt.scout && rt.scout.until > w.time && rt.scout.by !== foe.playerId) reward(c, rt.scout.by, 'Scout assist', REWARD.scoutAssist[0], REWARD.scoutAssist[1], fall);
    }
    for (const h of helpers) {
      const p = w.players.get(h.playerId);
      if (p) p.assists++;
      reward(c, h.playerId, 'Assist', REWARD.assist[0], REWARD.assist[1], fall);
    }
  }
  if (rt.nuke) {
    rt.nuke = false;
    if (w.phase === 'battle') {
      notice(c, null, `The strike aircraft${w.blocs ? ` of ${BLOC[w.blocs[v.team]].the}` : ''} was brought down`, 'info');
      if (killer) reward(c, killer.id, 'Strike stopped', 200, 300);
    }
  }
  startWreck(c, rt);
}

function unlockNuke(c: Core, p: PlayerState, vehicleId: number) {
  if (c.world.groundOnly || p.kills !== NUKE_KILLS || p.nukeReady || p.nukeUsed) return;
  p.nukeReady = true;
  emit(c, { t: 'nuke', stage: 'ready', team: p.team, by: p.name, vehicleId, pos: null });
  notice(c, p.id, 'Nuclear strike ready. Deploy the strike aircraft from the spawn screen', 'good');
}
