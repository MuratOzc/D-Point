import { Vector3 } from 'three';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, ZoneId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState, WorldState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { RESTART_S } from '../../battle/match/consts.ts';
import type { RadioMode, Speaker } from './desk.ts';
import { HQ, LINES, ROUND_OUT, crewVoice, mateVoice, type LineId } from './lines.ts';

export type Ask = (line: LineId, speaker: Speaker, now: number) => boolean;

const BOT_WEIGHT = -26, REACH_M = 2600, HQ_FAR = 0.35;
const ARTY_NEAR_M = 250, ARTY_OWN_M = 700, PLANE_M = 3200;
const MISSILE_M = 2200, MISSILE_MISS_M = 14;
const VERDICT_S = 2.6;
const TAKING = 0.92, EARLY_S = 90, AHEAD = 0.15, EVEN = 0.05, FEW = 0.15;
const LOADED_S = 5;

const step = new Vector3(), dir = new Vector3();
const foe = (t: Team) => (t === 'blue' ? 'red' : 'blue');
const isAir = (v: VehicleState) => getDef(v.defId).kind === 'air';

interface Before { id: number; fire: boolean; parts: number[]; crew: number[]; ammo: number[][]; repairing: boolean; towed: boolean; }

export class Watch {
  mode: RadioMode = 'all';
  silent = false;
  private readonly ask: Ask;
  private before: Before | null = null;
  private readonly planes = new Set<number>();
  private readonly missiles = new Set<number>();
  private readonly owners = new Map<ZoneId, Team | null>();
  private state: 'even' | 'winning' | 'losing' = 'even';
  private few: Record<Team, boolean> = { blue: false, red: false };
  private startedAt = 0;
  private verdict: { line: LineId; at: number } | null = null;

  constructor(ask: Ask) { this.ask = ask; }

  private team(line: LineId, now: number) {
    return this.ask(line, { part: 'hq', voice: HQ, far: HQ_FAR }, now);
  }
  private crew(line: LineId, v: VehicleState, seed: number, now: number) {
    if (this.mode !== 'all') return false;
    const { crew } = getDef(v.defId), seat = LINES[line].by!.map((r) => crew.findIndex((c, i) => c.role === r && (v.crew[i]?.hp ?? 0) > 0)).find((i) => i >= 0);
    return seat !== undefined && this.ask(line, { part: 'crew', voice: crewVoice(seat, v.name, seed), far: 0 }, now);
  }

  onEvent(e: SimEvent, w: WorldState, me: string | null, now: number) {
    const p = me === null ? undefined : w.players.get(me);
    if (e.t === 'phase') { this.phase(e.phase, e.winner, p?.team ?? null, now); return false; }
    if (e.t === 'nuke' && e.stage === 'detonated') { this.silent = true; return false; }
    if (e.t === 'nuke' && e.stage === 'stopped') { this.silent = false; return false; }
    if (this.mode === 'off' || this.silent || !p) return false;
    const { team } = p, own = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
    if (e.t === 'radio') {
      if (e.team !== team || w.phase === 'ended') return false;
      const self = e.by === p.name, from = [...w.players.values()].find((x) => x.name === e.by && x.team === team);
      return this.ask(e.msg, { part: 'mate', voice: mateVoice(e.by), far: self ? 0 : this.distance(w, from?.vehicleId ?? null, own), ...(self ? { sent: 'self' } : from?.bot ? { weight: BOT_WEIGHT } : { sent: 'mate' }) }, now);
    }
    if (w.phase !== 'battle') return false;
    switch (e.t) {
      case 'zone': {
        const was = this.owners.get(e.zone) ?? null;
        this.owners.set(e.zone, e.state === 'captured' ? e.team : null);
        if (e.team === team) return e.state === 'captured' && this.team(`took${e.zone}`, now);
        return was === team && this.team(`lost${e.zone}`, now);
      }
      case 'artillery': {
        const d = own?.alive ? Math.hypot(own.pos.x - e.x, own.pos.z - e.z) : Infinity;
        if (e.team !== team) return !!own && d < ARTY_NEAR_M && !isAir(own) && this.team('artyFoe', now);
        return (e.by === p.name || d < ARTY_OWN_M) && this.team('artyOwn', now);
      }
      case 'nuke':
        if (e.vehicleId !== null) this.planes.add(e.vehicleId);
        if (e.stage === 'released') { this.silent = true; return false; }
        return e.stage === 'inbound' && this.team(e.team === team ? 'nukeOwn' : 'nukeFoe', now);
      case 'hit': {
        const r = e.report;
        if (!own?.alive || r.victimId !== own.id || r.shooterId === own.id || r.shellType === 'MG' || r.spawnProtected) return false;
        if (r.outcome === 'pen') return this.crew('through', own, w.weatherPlan.seed, now);
        return (r.outcome === 'nopen' || r.outcome === 'ricochet') && this.crew('held', own, w.weatherPlan.seed, now);
      }
      case 'kill': return !!own?.alive && e.killerId === own.id && e.victimTeam !== team && this.crew('kill', own, w.weatherPlan.seed, now);
      case 'reloaded': {
        const k = own && getDef(own.defId).weapons[e.weapon];
        if (own?.alive && e.vehicleId === own.id && k?.kind === 'cannon' && own.weapons[e.weapon].reloadTotal >= LOADED_S) this.crew('loaded', own, w.weatherPlan.seed, now);
        return false;
      }
      default: return false;
    }
  }
  private phase(phase: WorldState['phase'], winner: Team | null, team: Team | null, now: number) {
    if (phase === 'ended') {
      this.verdict = winner && team ? { line: winner === team ? 'victory' : 'defeat', at: now + VERDICT_S } : null;
      return;
    }
    this.reset();
    if (phase !== 'battle' || !team) return;
    this.startedAt = now;
    if (this.mode !== 'off') this.team('start', now);
  }
  private distance(w: WorldState, id: number | null, own: VehicleState | undefined) {
    const v = id === null ? undefined : w.vehicles.get(id);
    return v && own ? Math.min(1, Math.hypot(v.pos.x - own.pos.x, v.pos.z - own.pos.z) / REACH_M) : 0.5;
  }

  update(w: WorldState, me: string | null, now: number) {
    const p = me === null ? undefined : w.players.get(me);
    if (this.verdict && p && now >= this.verdict.at && !(w.endReason === 'nuke' && w.clock > RESTART_S)) {
      this.silent = false;
      if (this.mode !== 'off') this.team(this.verdict.line, now);
      this.verdict = null;
    }
    const v = p?.vehicleId == null ? undefined : w.vehicles.get(p.vehicleId), own = v?.alive ? v : null;
    if (!p || this.mode === 'off' || this.silent || w.phase !== 'battle') { this.before = own && this.look(w, own); return; }
    this.sites(w, p.team, now);
    this.tickets(w, p.team, now);
    this.sky(w, p.team, own, now);
    if (own) this.ownTank(w, own, now); else this.before = null;
  }
  private sites(w: WorldState, team: Team, now: number) {
    for (const z of w.zones) {
      if (!this.owners.has(z.id)) this.owners.set(z.id, z.owner);
      const [ours, theirs] = team === 'blue' ? [z.blueIn, z.redIn] : [z.redIn, z.blueIn], held = z.control * (team === 'blue' ? 1 : -1);
      if (z.owner === team && theirs > 0 && !ours && held < TAKING) this.team(`under${z.id}`, now);
    }
  }
  private tickets(w: WorldState, team: Team, now: number) {
    if (!w.stake || now - this.startedAt < EARLY_S) return;
    const other = foe(team), lead = (w.tickets[team] - w.tickets[other]) / w.stake;
    for (const [side, line] of [[team, 'fewOurs'], [other, 'fewTheirs']] as const) {
      if (!this.few[side] && w.tickets[side] <= w.stake * FEW && this.team(line, now)) this.few[side] = true;
    }
    if (Math.abs(lead) < EVEN) this.state = 'even';
    const next = lead > AHEAD ? 'winning' : lead < -AHEAD ? 'losing' : this.state;
    if (next === this.state || next === 'even' || this.few.blue || this.few.red) return;
    if (this.team(next, now)) this.state = next;
  }
  private sky(w: WorldState, team: Team, own: VehicleState | null, now: number) {
    for (const v of w.vehicles.values()) {
      if (!v.alive || this.planes.has(v.id) || !isAir(v)) continue;
      if (v.team === team) {
        this.planes.add(v.id);
        if (v !== own) this.team('airOwn', now);
      } else if (own && v.pos.distanceTo(own.pos) < PLANE_M) {
        this.planes.add(v.id);
        this.team('airFoe', now);
      }
    }
  }
  private look(w: WorldState, v: VehicleState): Before {
    let towed = false;
    for (const o of w.vehicles.values()) if (o.tow?.otherId === v.id) towed = true;
    return { id: v.id, fire: v.fire > 0, parts: v.modules.map((m) => m.hp), crew: v.crew.map((c) => c.hp), ammo: v.weapons.map((k) => [...k.ammo]), repairing: v.repair.kind === 'repair', towed };
  }
  private ownTank(w: WorldState, v: VehicleState, now: number) {
    const a = this.before, b = this.look(w, v), def = getDef(v.defId);
    this.before = b;
    if (!a || a.id !== v.id) return;
    const say = (line: LineId) => this.crew(line, v, w.weatherPlan.seed, now);
    if (def.kind === 'ground' && def.era === 'modern') this.incoming(w, v, say);
    if (b.fire && !a.fire) say('fire');
    def.crew.forEach((c, i) => { if (a.crew[i] > 0 && b.crew[i] <= 0 && (c.role === 'gunner' || c.role === 'driver')) say(`${c.role}Out`); });
    let mended = false;
    def.modules.forEach((m, i) => {
      if (a.parts[i] <= 0 && b.parts[i] > 0) mended = true;
      if (a.parts[i] <= 0 || b.parts[i] > 0) return;
      if (m.type === 'barrel') say('barrel');
      if ((m.type === 'track_l' || m.type === 'track_r') && !(def.kind === 'ground' && def.skis)) say(def.kind === 'ground' && def.wheeled ? 'wheel' : 'track');
    });
    if (mended && a.repairing && !b.repairing) say('repaired');
    if (b.towed && !a.towed) say('towed');
    this.rounds(def, a, b, say);
  }
  private rounds(def: VehicleDef, a: Before, b: Before, say: (line: LineId) => boolean) {
    if (def.kind !== 'ground') return;
    def.weapons.forEach((k, i) => {
      if (k.kind === 'mg') return;
      k.ammo.forEach(({ shell }, j) => {
        const line = ROUND_OUT[shell.type];
        if (line && a.ammo[i][j] > 0 && b.ammo[i][j] <= 0) say(line);
      });
    });
  }
  private incoming(w: WorldState, v: VehicleState, say: (line: LineId) => boolean) {
    for (const s of w.shells.values()) {
      if (s.team === v.team || !s.def.guidance || s.def.guidance.kind === 'none' || this.missiles.has(s.id)) continue;
      step.copy(v.pos).sub(s.pos);
      const d = step.length(), along = step.dot(dir.copy(s.vel).normalize());
      if (d > MISSILE_M || along <= 0 || (s.targetId !== v.id && Math.sqrt(Math.max(0, d * d - along * along)) > MISSILE_MISS_M)) continue;
      this.missiles.add(s.id);
      say('missile');
    }
  }
  delay(sec: number) {
    this.startedAt += sec;
    if (this.verdict) this.verdict.at += sec;
  }
  reset() {
    this.before = this.verdict = null;
    this.silent = false;
    this.state = 'even';
    this.few = { blue: false, red: false };
    for (const m of [this.planes, this.missiles, this.owners]) m.clear();
  }
}
