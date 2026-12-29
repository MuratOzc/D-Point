import { clamp, smooth } from '../../core/math.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { GameSession } from '../../battle/session.ts';
import type { RadioMsg, Spam } from '../../core/types/input.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId, ZoneId } from '../../core/types/ids.ts';
import { pushAssist, type Assist } from './assists.ts';
import { fallingNuke, nukeLeft } from './bombs.ts';
import type { HudFrame } from './frame.ts';
import { killLine, pushKill, type Kill } from './kills.ts';
import { alarm, note } from './marks.ts';
import { NOTE_S, type MapNote } from './map/mapDraw.ts';
import { C, teamColor } from '../../view/colours.ts';
import { T, type Pen } from './pen.ts';
import type { Room } from './small.ts';
import { Praise } from './praise.ts';
import { phrase, told } from '../../words/index.ts';

export const RADIO: Record<RadioMsg, string> = {
  attackA: 'Attack A', attackB: 'Attack B', attackD: 'Attack D', defendA: 'Defend A', defendB: 'Defend B', defendD: 'Defend D', cover: 'Cover me', yes: 'Yes', no: 'No',
  artillery: 'Artillery', follow: 'Follow me', letsGo: "Let's go", retreat: 'Fall back', watchMark: 'Watch the mark', repairMe: 'Need repair', towMe: 'Need a tow', goodShot: 'Good hit', thanks: 'Thanks', sorry: 'Sorry',
};
export const PAGES: readonly (readonly RadioMsg[])[] = [
  ['attackA', 'attackB', 'attackD', 'cover', 'repairMe', 'retreat'], ['defendA', 'defendB', 'defendD', 'follow', 'towMe', 'watchMark'], ['yes', 'no', 'thanks', 'sorry', 'goodShot', 'letsGo'], ['artillery'],
];
export interface OwnDeath { def: VehicleId; cause: DeathCause; killer: string | null; killerTeam: Team | null; killerDef: VehicleId | null; weapon: string; leftArea: boolean; }
interface Line { at: number; who: string; team: Team | null; text: string; all: boolean; }
interface Reward { at: number; bornAt: number; label: string; sp: number; score: number; n: number; }
interface Notice { at: number; text: string; tone: 'info' | 'good' | 'bad'; big: boolean; until?: number; site?: { id: ZoneId; owner: Team | null; control: number }; points?: number; }
const TOO_MUCH: Partial<Record<Spam, string>> = { chat: 'Too many messages', radio: 'Too much radio', mark: 'Too many marks', scout: 'Too many reports', tow: 'Too many cables', bail: 'You left too many vehicles' };
const SHOT_PAY = new Set(['Hit', 'Critical hit']);

export class Feeds {
  readonly kills: Kill[] = [];
  readonly chat: Line[] = [];
  readonly rewards: Reward[] = [];
  readonly assists: Assist[] = [];
  readonly notices: Notice[] = [];
  readonly notes: (MapNote & { at: number })[] = [];
  nuke: { stage: 'inbound' | 'released' | 'detonated'; team: Team; by: string; vehicleId: number | null; at: number; killed: number } | null = null;
  ownDeath: OwnDeath | null = null;
  readonly praise = new Praise();
  struck: { at: number; how: 'bounce' | 'hurt' | 'broke' | 'kill' } | null = null;
  readonly paid = new Map<number, number>();
  private shot: { id: number; at: number } | null = null;
  clock = 0;

  onEvent(e: SimEvent, s: GameSession) {
    const me = s.world.players.get(s.localPlayerId), at = this.clock, team = me?.team ?? 'blue';
    const say = (text: string, tone: Notice['tone'], big = false) => { this.notices.push({ at, text, tone, big }); if (this.notices.length > 3) this.notices.shift(); };
    switch (e.t) {
      case 'kill': {
        const gone = this.notes.findIndex((n) => n.foe?.id === e.victimId);
        if (gone >= 0) this.notes.splice(gone, 1);
        const mine = (e.killerId !== null && me?.vehicleId === e.killerId) || (e.killerName === me?.name && e.killerTeam === team), strike = this.nuke?.stage === 'inbound' && e.victimName === this.nuke.by && e.victimTeam === this.nuke.team;
        pushKill(this.kills, killLine(e, at, mine, e.victimName === me?.name && e.victimTeam === team, e.victimTeam !== team && me ? me.name : null));
        this.praise.kill(e, s, mine && e.victimTeam !== team, strike, at);
        if (strike) this.nuke = null;
        if (e.cause === 'nuke' && this.nuke) this.nuke.killed++;
        if (e.victimName !== me?.name || e.victimTeam !== team) break;
        this.praise.died(e.killerName);
        this.ownDeath = { def: e.victimDef, cause: e.cause, killer: e.killerName === e.victimName ? null : e.killerName, killerTeam: e.killerTeam, killerDef: e.killerDef, weapon: e.weapon, leftArea: e.leftArea === true };
        break;
      }
      case 'hit': {
        const r = e.report;
        if (r.shooterId !== me?.vehicleId || r.victimId === r.shooterId) break;
        this.praise.hit(r, at);
        this.shot = { id: r.id, at };
        if (r.outcome !== 'splash' || r.parts.length) this.struck = { at, how: r.outcome === 'kill' ? 'kill' : r.parts.some((x) => x.killed) ? 'broke' : r.parts.some((x) => x.after < x.before) ? 'hurt' : 'bounce' };
        break;
      }
      case 'reward': {
        if (e.to !== s.localPlayerId) break;
        if (e.fall) { pushAssist(this.assists, { at, shownAt: null, y: null, label: e.label, points: e.sp || e.score, team: team === 'blue' ? 'red' : 'blue', fall: e.fall }); break; }
        if (SHOT_PAY.has(e.label) && this.shot && at - this.shot.at < 0.3) { this.paid.set(this.shot.id, (this.paid.get(this.shot.id) ?? 0) + (e.sp || e.score)); break; }
        if (this.praise.earn(e.sp || e.score, at)) break;
        const old = this.rewards.find((r) => r.label === e.label && at - r.at < 1.2);
        if (old) { old.sp += e.sp; old.score += e.score; old.n++; old.at = at; } else this.rewards.unshift({ at, bornAt: at, label: e.label, sp: e.sp, score: e.score, n: 1 });
        if (this.rewards.length > 5) this.rewards.pop();
        break;
      }
      case 'notice': if (!e.text.startsWith('Return to the battle area') && (e.to === null || e.to === s.localPlayerId) && !(this.nuke?.stage === 'inbound' && this.nuke.at === at)) say(told(e.text), e.tone); break;
      case 'wait': {
        const text = told(TOO_MUCH[e.what]!), old = this.notices.findIndex((n) => n.text === text);
        if (old >= 0) this.notices.splice(old, 1);
        say(text, 'bad');
        this.notices.at(-1)!.until = at + e.s;
        break;
      }
      case 'zone': {
        const ours = e.team === team, taken = e.state === 'captured';
        let points = 0;
        if (ours && taken && me && e.by.includes(me.name)) for (let i = this.rewards.length - 1; i >= 0; i--) { const r = this.rewards[i]; if (r.at === at && r.label.startsWith(`Site ${e.zone}`)) { points += r.sp; this.rewards.splice(i, 1); } }
        say(taken ? (ours ? phrase`We took ${e.zone}` : phrase`They took ${e.zone}`) : ours ? phrase`They lost ${e.zone}` : phrase`We lost ${e.zone}`, ours ? 'good' : 'bad');
        Object.assign(this.notices.at(-1)!, { site: { id: e.zone, owner: taken ? e.team : null, control: taken ? (e.team === 'blue' ? 1 : -1) : 0 }, ...(points && { points }) });
        break;
      }
      case 'ping': if (e.team === team) this.note({ x: e.x, z: e.z, age: 0, at, kind: 'ping', team: e.team, by: e.by }); break;
      case 'mark': if (e.team === team) this.note({ x: e.pos[0], z: e.pos[2], age: 0, at, kind: e.why, team: e.team === 'blue' ? 'red' : 'blue', by: e.by, foe: { id: e.foe, def: e.def, y: e.pos[1] } }); break;
      case 'artillery': this.note({ x: e.x, z: e.z, age: 0, at, kind: 'artillery', r: e.r, team: e.team, by: e.by }); break;
      case 'radio': if (e.team === team) this.line({ at, who: e.by, team: e.team, text: told(RADIO[e.msg]), all: false }); break;
      case 'chat': if (!e.teamOnly || e.team === team) this.line({ at, who: e.by, team: e.team, text: e.text, all: !e.teamOnly }); break;
      case 'nuke':
        if (e.stage === 'ready') { if (e.by === me?.name || e.by === s.localPlayerId) say(phrase`Nuclear bomber ready on the deploy screen`, 'good', true); }
        else if (e.stage === 'stopped') { this.nuke = null; say(phrase`${e.by} stopped the nuclear bomb`, e.team === team ? 'bad' : 'good', true); }
        else this.nuke = { stage: e.stage, team: e.team, by: e.by, vehicleId: e.vehicleId, at, killed: 0 };
        break;
      case 'phase': if (e.phase === 'battle') { const own = this.ownDeath; this.reset(); this.ownDeath = own; } else if (e.phase === 'warmup') this.reset(); break;
    }
  }
  tell(text: string, tone: Notice['tone']) { if (this.notices.some((n) => n.text === text && this.clock - n.at < 1)) return; this.notices.push({ at: this.clock, text, tone, big: false }); if (this.notices.length > 3) this.notices.shift(); }
  private note(n: MapNote & { at: number }) {
    const old = n.foe ? this.notes.findIndex((q) => q.foe?.id === n.foe!.id) : n.kind === 'ping' ? this.notes.findIndex((q) => q.kind === 'ping' && q.by === n.by) : -1;
    if (old >= 0) this.notes.splice(old, 1);
    this.notes.push(n);
    if (this.notes.length > 40) this.notes.shift();
  }
  private line(l: Line) { this.chat.push(l); if (this.chat.length > 7) this.chat.shift(); }
  reset() { this.kills.length = this.chat.length = this.rewards.length = this.assists.length = this.notices.length = this.notes.length = 0; this.nuke = this.ownDeath = this.struck = this.shot = null; this.paid.clear(); this.praise.reset(); }
  tick(dt: number) {
    this.clock += dt;
    for (let i = this.notes.length - 1; i >= 0; i--) { const n = this.notes[i]; n.age = this.clock - n.at; if (n.age > NOTE_S[n.kind]) this.notes.splice(i, 1); }
    if (this.nuke && this.clock - this.nuke.at > (this.nuke.stage === 'inbound' ? 90 : this.nuke.stage === 'released' ? 45 : 20)) this.nuke = null;
  }
}
const fade = (age: number, life: number) => clamp((life - age) / 0.8, 0, 1);

export function drawChat(p: Pen, fd: Feeds, open: boolean, room: Room['chat'] | null = null): void {
  const { k, r, h, c } = p, x = room?.x ?? 3 * r, size = T.t5 * (room ? 0.84 : 1), high = (room ? 26 : 32) * k;
  let y = room?.y ?? h - (open ? 34.6 : 34) * r;
  for (let i = fd.chat.length - 1; i >= (room ? Math.max(0, fd.chat.length - 2) : 0); i--) {
    const l = fd.chat[i], a = open ? 1 : fade(fd.clock - l.at, 12);
    if (a <= 0) break;
    c.globalAlpha = a;
    const who = p.width(l.who, size), all = l.all ? p.width(phrase`to all`, T.t6, 'slim') + 14 * k : 8 * k;
    p.plate(x, y - high * 0.74, who + all + p.width(l.text, size) + 18 * k, high, C.plate);
    p.text(l.who, x + 9 * k, y, size, teamColor(l.team), -1, 'text', 0);
    if (l.all) p.text(phrase`to all`, x + who + 16 * k, y, T.t6, C.dim, -1, 'slim', 0);
    p.text(l.text, x + 9 * k + who + all, y, size, C.paper, -1, 'text', 0);
    c.globalAlpha = 1;
    y -= high + 4 * k;
  }
}
export function drawNuke(p: Pen, f: HudFrame, fd: Feeds, y: number): number {
  const n = fd.nuke, { r } = p;
  if (!n || n.stage === 'detonated') return y;
  const ours = n.team === f.me.team, mine = ours && n.by === f.me.name, bomb = n.stage === 'released' ? fallingNuke(f.session.world) : null, bomber = n.vehicleId === null ? undefined : f.session.world.vehicles.get(n.vehicleId), from = f.vehicle?.pos ?? f.camera.position;
  const away = bomber && !mine ? `, ${(Math.hypot(bomber.pos.x - from.x, bomber.pos.z - from.z) / 1000).toFixed(1)} km` : '';
  if (n.stage === 'released') return alarm(p, y, ours ? phrase`Our nuclear bomb is falling` : phrase`Enemy nuclear bomb is falling`, ours ? (bomb ? phrase`${Math.ceil(nukeLeft(bomb))} s` : '') : (bomb ? phrase`Shoot it down, ${Math.ceil(nukeLeft(bomb))} s` : phrase`Shoot it down`), teamColor(n.team)) + 0.2 * r;
  return alarm(p, y, mine ? phrase`You carry the nuclear bomb` : ours ? phrase`Our nuclear bomber` : phrase`Enemy nuclear bomber`, mine ? phrase`Drop it over the battle` : ours ? phrase`Protect ${n.by}` + away : phrase`Shoot down ${n.by}` + away, teamColor(n.team));
}
export function drawAlarms(p: Pen, f: HudFrame, fd: Feeds, top: number): number {
  const v = f.vehicle, y = drawNuke(p, f, fd, top);
  return v && f.def?.kind === 'ground' && fd.notes.some((q) => q.kind === 'artillery' && Math.hypot(q.x - v.pos.x, q.z - v.pos.z) <= q.r! + 126) ? alarm(p, y, phrase`Artillery`, phrase`Move`) : y;
}
export function drawNotices(p: Pen, fd: Feeds, top: number, busy: boolean): number {
  const { c } = p;
  let y = top, n = 0;
  const line = (a: number, draw: () => number) => { if (a <= 0 || n >= (busy ? 1 : 2)) return; c.globalAlpha = a; y = draw(); c.globalAlpha = 1; n++; };
  for (let i = fd.notices.length - 1; i >= 0; i--) {
    const q = fd.notices[i];
    if (fd.clock < (q.until ?? Infinity)) line(fade(fd.clock - q.at, q.big ? 7 : 4), () => note(p, y, q.until === undefined ? q.text : phrase`${q.text}. Again in ${Math.ceil(q.until - fd.clock)} s`, q.site ?? null, q.points ? `+${q.points}` : '', q.big ? C.signal : C.paper));
  }
  for (const r of fd.rewards) line(fade(fd.clock - r.at, 4) * smooth(0, 0.12, fd.clock - r.bornAt), () => note(p, y, r.n > 1 ? `${told(r.label)} × ${r.n}` : told(r.label), null, `+${Math.round(r.sp || r.score)}`));
  return y;
}
