import { clamp, smooth } from '../../core/math.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { GameSession } from '../../battle/session.ts';
import type { RadioMsg, Spam } from '../../core/types/input.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import { pushAssist, type Assist } from './assists.ts';
import { fallingNuke, nukeLeft } from './bombs.ts';
import type { HudFrame } from './frame.ts';
import { killLine, pushKill, type Kill } from './kills.ts';
import { NOTE_S, type MapNote } from './map/mapDraw.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import type { Room } from './small.ts';
import { CAUSE, Praise } from './praise.ts';

export { CAUSE };

export const RADIO: { msg: RadioMsg; text: string }[] = [
  { msg: 'attackA', text: 'Attack the A point!' }, { msg: 'attackB', text: 'Attack the B point!' }, { msg: 'attackD', text: 'Attack the D point!' },
  { msg: 'defendA', text: 'Defend the A point!' }, { msg: 'defendB', text: 'Defend the B point!' }, { msg: 'defendD', text: 'Defend the D point!' },
  { msg: 'cover', text: 'Cover me!' }, { msg: 'yes', text: 'Yes!' }, { msg: 'no', text: 'No!' },
  { msg: 'artillery', text: 'Artillery!' }, { msg: 'follow', text: 'Follow me!' }, { msg: 'letsGo', text: "Let's go!" }, { msg: 'retreat', text: 'Fall back!' }, { msg: 'watchMark', text: 'Watch the mark!' },
  { msg: 'repairMe', text: 'Need repairs!' }, { msg: 'towMe', text: 'Need a tow!' }, { msg: 'goodShot', text: 'Good hit!' }, { msg: 'thanks', text: 'Thanks!' }, { msg: 'sorry', text: 'Sorry!' },
];
export const WHEEL: readonly RadioMsg[] = ['attackA', 'attackB', 'attackD', 'defendA', 'defendB', 'defendD', 'artillery', 'cover', 'follow', 'retreat', 'towMe', 'repairMe', 'watchMark', 'letsGo', 'goodShot', 'sorry', 'thanks', 'no', 'yes'];
export interface OwnDeath { def: VehicleId; cause: DeathCause; killer: string | null; killerTeam: Team | null; killerDef: VehicleId | null; weapon: string; leftArea: boolean; }
interface Line { at: number; who: string; team: Team | null; text: string; all: boolean; }
interface Reward { at: number; bornAt: number; label: string; sp: number; score: number; n: number; }
interface Notice { at: number; text: string; tone: 'info' | 'good' | 'bad'; big: boolean; until?: number; }
const TOO_MUCH: Partial<Record<Spam, string>> = { chat: 'Too many messages', radio: 'Too much radio', mark: 'Too many marks', scout: 'Too many reports', tow: 'Too many cables', bail: 'You left too many vehicles' };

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
  struck: { at: number; how: 'bounce' | 'hurt' | 'kill' } | null = null;
  private lead = 0;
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
        this.praise.died(e.killerTeam === team ? null : e.killerName);
        this.ownDeath = { def: e.victimDef, cause: e.cause, killer: e.killerName === e.victimName ? null : e.killerName, killerTeam: e.killerTeam, killerDef: e.killerDef, weapon: e.weapon, leftArea: e.leftArea === true };
        break;
      }
      case 'hit': {
        const r = e.report;
        if (r.shooterId !== me?.vehicleId || r.victimId === r.shooterId) break;
        this.praise.hit(r, at);
        if (r.outcome !== 'splash' || r.parts.length) this.struck = { at, how: r.outcome === 'kill' ? 'kill' : r.parts.some((x) => x.after < x.before) ? 'hurt' : 'bounce' };
        break;
      }
      case 'reward': {
        if (e.to !== s.localPlayerId) break;
        if (e.fall) { pushAssist(this.assists, { at, shownAt: null, y: null, label: e.label, points: e.sp || e.score, team: team === 'blue' ? 'red' : 'blue', fall: e.fall }); break; }
        if (this.praise.earn(e.sp || e.score, at)) break;
        const old = this.rewards.find((r) => r.label === e.label && at - r.at < 1.2);
        if (old) { old.sp += e.sp; old.score += e.score; old.n++; old.at = at; } else this.rewards.unshift({ at, bornAt: at, label: e.label, sp: e.sp, score: e.score, n: 1 });
        if (this.rewards.length > 5) this.rewards.pop();
        break;
      }
      case 'notice': if ((e.to === null || e.to === s.localPlayerId) && !(this.nuke?.stage === 'inbound' && this.nuke.at === at)) say(e.text, e.tone); break;
      case 'wait': {
        const text = `${TOO_MUCH[e.what]}. Again in`, old = this.notices.findIndex((n) => n.text === text);
        if (old >= 0) this.notices.splice(old, 1);
        say(text, 'bad');
        this.notices.at(-1)!.until = at + e.s;
        break;
      }
      case 'zone': {
        const ours = e.team === team;
        if (ours && me && e.state === 'captured' && e.by.includes(me.name)) {
          let points = 0;
          for (let i = this.rewards.length - 1; i >= 0; i--) { const r = this.rewards[i]; if (r.at === at && r.label.startsWith(`Site ${e.zone}`)) { points += r.sp; this.rewards.splice(i, 1); } }
          this.praise.capture(e.zone, s.map.zones.find((z) => z.id === e.zone)?.label ?? '', points, s, at);
        } else if (e.state === 'captured') say(ours ? `Your team took site ${e.zone}` : `The enemy took site ${e.zone}`, ours ? 'good' : 'bad');
        else say(ours ? `Site ${e.zone} is no longer theirs` : `Site ${e.zone} is no longer yours`, ours ? 'good' : 'bad');
        const held = s.world.zones.reduce((n, z) => n + (z.owner === null ? 0 : z.owner === team ? 1 : -1), 0), lead = Math.sign(held);
        if (lead !== this.lead) say(lead > 0 ? 'You hold more sites. The enemy loses tickets' : lead < 0 ? 'They hold more sites. Your team loses tickets' : 'Sites are level. Nobody loses tickets', lead < 0 ? 'bad' : 'good');
        this.lead = lead;
        break;
      }
      case 'ping': if (e.team === team) this.note({ x: e.x, z: e.z, age: 0, at, kind: 'ping', team: e.team, by: e.by }); break;
      case 'mark': if (e.team === team) this.note({ x: e.pos[0], z: e.pos[2], age: 0, at, kind: e.why, team: e.team === 'blue' ? 'red' : 'blue', by: e.by, foe: { id: e.foe, def: e.def, y: e.pos[1] } }); break;
      case 'artillery': this.note({ x: e.x, z: e.z, age: 0, at, kind: 'artillery', r: e.r, team: e.team, by: e.by }); break;
      case 'radio': if (e.team === team) this.line({ at, who: e.by, team: e.team, text: RADIO.find((r) => r.msg === e.msg)?.text ?? '', all: false }); break;
      case 'chat': if (!e.teamOnly || e.team === team) this.line({ at, who: e.by, team: e.team, text: e.text, all: !e.teamOnly }); break;
      case 'nuke':
        if (e.stage === 'ready') { if (e.by === me?.name || e.by === s.localPlayerId) say('Nuclear bomber ready on the deploy screen', 'good', true); } else this.nuke = { stage: e.stage, team: e.team, by: e.by, vehicleId: e.vehicleId, at, killed: 0 };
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
  reset() { this.kills.length = this.chat.length = this.rewards.length = this.assists.length = this.notices.length = this.notes.length = 0; this.nuke = this.ownDeath = this.struck = null; this.lead = 0; this.praise.reset(); }
  tick(dt: number) {
    this.clock += dt;
    for (let i = this.notes.length - 1; i >= 0; i--) { const n = this.notes[i]; n.age = this.clock - n.at; if (n.age > NOTE_S[n.kind]) this.notes.splice(i, 1); }
    if (this.nuke && this.clock - this.nuke.at > (this.nuke.stage === 'inbound' ? 90 : 20)) this.nuke = null;
  }
}
const fade = (age: number, life: number) => clamp((life - age) / 0.8, 0, 1);

export function drawChat(p: Pen, fd: Feeds, open: boolean, room: Room['chat'] | null = null): void {
  const { k, h, c } = p, x = room?.x ?? 26 * k;
  let y = room?.y ?? h - 262 * k;
  for (let i = fd.chat.length - 1; i >= (room ? Math.max(0, fd.chat.length - 2) : 0); i--) {
    const l = fd.chat[i], a = open ? 1 : fade(fd.clock - l.at, 12);
    if (a <= 0) break;
    c.globalAlpha = a;
    p.text(l.who, x, y, 15, teamColor(l.team));
    const wd = p.width(l.who, 15), all = l.all ? p.width('to all', 13) + 12 * k : 8 * k;
    p.back(x - 7 * k, y - 15 * k, wd + all + p.width(l.text, 15) + 14 * k, 21 * k);
    if (l.all) { p.text('to all', x + wd + 6 * k, y, 13, C.dim); } p.text(l.text, x + wd + all, y, 15, C.paper);
    c.globalAlpha = 1;
    y -= 21 * k;
  }
}
export function drawRewards(p: Pen, fd: Feeds, aside = 290): void {
  const { k, w, h, c } = p, x = w / 2 + aside * k;
  let y = h * 0.6;
  for (const r of fd.rewards) {
    const age = fd.clock - r.at, a = fade(age, 4), pop = 1 - smooth(0, 0.16, fd.clock - r.bornAt);
    if (a <= 0) continue;
    c.globalAlpha = a * (1 - pop);
    const s = `+${Math.round(r.sp || r.score)}`, q = x + pop * 26 * k;
    p.text(s, q + 54 * k, y, 21, C.signal, 1, 'head');
    const label = r.n > 1 ? `${r.label} × ${r.n}` : r.label;
    p.text(label, q + 63 * k, y - k, 15, C.paper);
    p.back(q + 48 * k - p.width(s, 21, 'head'), y - 18 * k, p.width(s, 21, 'head') + p.width(label, 15) + 22 * k, 24 * k);
    c.globalAlpha = 1;
    y += 25 * k * (1 - pop);
  }
}
export function drawNotices(p: Pen, f: HudFrame, fd: Feeds, top: number): void {
  const { k, w, c } = p, me = f.me;
  let y = top;
  const n = fd.nuke;
  if (n && n.stage !== 'detonated') {
    const ours = n.team === me.team, mine = ours && n.by === me.name, bomb = n.stage === 'released' ? fallingNuke(f.session.world) : null, bomber = n.vehicleId === null ? undefined : f.session.world.vehicles.get(n.vehicleId), from = f.vehicle?.pos ?? f.camera.position;
    const away = bomber && !mine ? `, ${(Math.hypot(bomber.pos.x - from.x, bomber.pos.z - from.z) / 1000).toFixed(1)} km away` : '';
    const head = n.stage === 'inbound' ? (mine ? 'You carry the nuclear bomb' : ours ? 'Your nuclear bomber is on its way' : 'Enemy nuclear bomber on its way') : ours ? 'Your nuclear bomb is falling' : 'Enemy nuclear bomb is falling';
    const sub = n.stage === 'inbound' ? (mine ? 'Release it over the battle and your team wins' : ours ? `Protect ${n.by}${away}` : `Shoot ${n.by} down${away}`) : ours ? 'It wins the battle' : 'It ends the battle. Nothing stops it now';
    const bw = Math.max(p.width(head, bomb ? 30 : 40, 'head'), p.width(sub, 17)) + 24 * k, over = bomb ? 62 * k : 0;
    c.clearRect(w / 2 - bw / 2, y - 24 * k, bw, 67 * k + over);
    if (bomb) {
      const left = nukeLeft(bomb), whole = Math.ceil(left), pop = 1 - smooth(0, 0.35, whole - left);
      p.text(String(whole), w / 2, y + 46 * k, 76 + Math.round(pop * 4) * 4, left < 5.5 ? C.signal : teamColor(n.team), 0, 'head', 5);
      y += 62 * k;
    }
    c.globalAlpha = 0.86 + 0.14 * Math.cos(fd.clock * 7);
    p.text(head, w / 2, y + 12 * k, bomb ? 30 : 40, teamColor(n.team), 0, 'head', 4);
    c.globalAlpha = 1;
    p.text(sub, w / 2, y + 35 * k, 17, C.paper, 0);
    p.back(w / 2 - bw / 2, y - 24 * k - over, bw, 67 * k + over, 0.74);
    y += 70 * k;
  }
  const v = f.vehicle;
  if (v && f.def?.kind === 'ground') for (const q of fd.notes) {
    if (q.kind !== 'artillery') continue;
    const d = Math.hypot(q.x - v.pos.x, q.z - v.pos.z);
    if (d > q.r! + 126) continue;
    p.text('Artillery on your position', w / 2, y + 8 * k, 30, q.team === me.team ? C.paper : C.red, 0, 'head', 4);
    p.text('Move', w / 2, y + 28 * k, 16, C.paper, 0);
    y += 54 * k;
    break;
  }
  for (const q of fd.notices) {
    const a = fade(fd.clock - q.at, q.big ? 7 : 4.5), text = q.until === undefined ? q.text : `${q.text} ${Math.ceil(q.until - fd.clock)} s`;
    if (a <= 0 || fd.clock >= (q.until ?? Infinity)) continue;
    c.globalAlpha = a;
    p.text(text, w / 2, y, q.big ? 32 : 25, q.tone === 'bad' ? C.red : C.paper, 0, 'head', 3.6);
    const nw = p.width(text, q.big ? 32 : 25, 'head');
    p.back(w / 2 - nw / 2 - 10 * k, y - (q.big ? 27 : 21) * k, nw + 20 * k, (q.big ? 35 : 28) * k);
    c.globalAlpha = 1;
    y += (q.big ? 38 : 30) * k;
  }
}
