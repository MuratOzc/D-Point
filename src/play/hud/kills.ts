import { clamp } from '../../core/math.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { ShellType } from '../../core/types/weapons.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { shown } from '../store.ts';
import { KILL_MARK, drawKillMark, type KillKind } from './glyphs.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';

type KillEvent = Extract<SimEvent, { t: 'kill' }>;
export interface Side { name: string; vehicle: string; team: Team | null; }
export interface Kill { at: number; killer: Side | null; victim: Side; kind: KillKind | null; text: string; helper: string | null; mine: boolean; died: boolean; helped: boolean; fit?: { key: string; line: Fit }; }

const LIFE_S = 9, SHOWN = 6;
const ALONE: Record<DeathCause, string> = {
  ammo: 'blew up', crew: 'lost the crew', fire: 'burned out', overpressure: 'killed by own blast', crash: 'crashed', breakup: 'broke up in the air', nuke: 'killed by own nuclear bomb', bailout: 'bailed out', drowned: 'drowned', fuel: 'blew up',
};
const CALLED: Record<string, KillKind> = { Artillery: 'artillery', Ramming: 'ram', Collision: 'ram', 'Falling wreck': 'ram' };
const ROUND: Partial<Record<ShellType, KillKind>> = { APDS: 'dart', APFSDS: 'dart', HEAT: 'heat', HE: 'he', HEVT: 'he', HESH: 'he' };

export function killKind(weapon: string, by: VehicleId): KillKind | null {
  const called = CALLED[weapon], def = getDef(by);
  if (called) return called;
  for (const w of def.weapons) for (const { shell } of w.ammo) {
    if (shell.name !== weapon) continue;
    switch (w.kind) {
      case 'mg': case 'autocannon': return 'gun';
      case 'rockets': return 'rocket';
      case 'atgm': case 'aam': return 'missile';
      case 'bombs': return 'bomb';
      case 'nuke': return 'nuke';
      case 'cannon': return ROUND[shell.type] ?? 'ap';
    }
  }
  return def.kind === 'air' && def.turrets?.some((t) => t.shell.name === weapon) ? 'gun' : null;
}
export function killLine(e: KillEvent, at: number, mine: boolean, died: boolean, foe: string | null = null): Kill {
  const helped = foe !== null && (e.assist === foe || e.others?.includes(foe) === true);
  const victim: Side = { name: e.victimName, vehicle: getDef(e.victimDef).short, team: e.victimTeam };
  if (e.killerName !== null && e.killerDef) return { at, killer: { name: e.killerName, vehicle: getDef(e.killerDef).short, team: e.killerTeam }, victim, kind: killKind(e.weapon, e.killerDef), text: e.weapon, helper: helped ? foe : e.assist, mine, died, helped };
  const own = e.leftArea || e.cause === 'nuke' ? null : killKind(e.weapon, e.victimDef);
  const kind = own ?? (e.leftArea ? null : e.cause === 'nuke' ? 'nuke' : e.cause === 'fire' ? 'fire' : null);
  const text = e.leftArea ? 'left the battle area' : own ? `killed by own ${own === 'artillery' ? 'artillery' : e.weapon}` : e.weapon === 'Burst barrel' ? 'killed by a burst barrel' : ALONE[e.cause];
  return { at, killer: null, victim, kind, text, helper: null, mine, died, helped };
}

const NAME = 15, CAR = 13.5, WORD = 14, AID = 13, MARK = 16, GAP = 9, NEAR = 5, NAME_LEAST = 96;
export interface Fit { killer: string; helper: string; victim: string; text: string; }
const markWide = (e: Kill) => (e.kind ? (KILL_MARK[e.kind].w * MARK) / 20 : 0);
export function fitKill(e: Kill, room: number, width: (s: string, size: number) => number): Fit {
  const aid = e.killer && e.helper ? `+ ${shown(e.helper)}` : '', killer = e.killer ? shown(e.killer.name) : '', victim = shown(e.victim.name), a = killer ? width(killer, NAME) : 0, b = width(victim, NAME);
  const cars = width(`(${e.victim.vehicle})`, CAR) + NEAR + (e.killer ? width(`(${e.killer.vehicle})`, CAR) + NEAR + GAP : 0), rest = room - cars - (e.kind ? markWide(e) + GAP : GAP), said = width(e.text, WORD) + (e.kind ? NEAR : 0);
  const text = e.killer && e.kind && rest - said < Math.min(a, NAME_LEAST) + Math.min(b, NAME_LEAST) ? '' : e.text, left = Math.max(0, rest - (text ? said : 0));
  if (a + b <= left) return { killer, helper: aid && a + b + NEAR + width(aid, AID) <= left && text === e.text ? aid : '', victim, text };
  const half = left / 2, roomA = a <= half ? a : b <= half ? left - b : half;
  return { helper: '', killer: a > roomA ? cut(killer, roomA, width) : killer, victim: b > left - roomA ? cut(victim, left - roomA, width) : victim, text };
}
function cut(name: string, room: number, width: (s: string, size: number) => number) {
  const l = Array.from(name);
  let s = '';
  do { l.pop(); s = `${l.join('').trimEnd()}…`; } while (l.length > 1 && width(s, NAME) > room);
  return s;
}

const roomOf = (p: Pen) => Math.min(660, (p.w / 2) / p.k - 26 - 262);
export function drawKills(p: Pen, kills: Kill[], now: number, small: number | null = null): void {
  const { k, w, c } = p, right = small ?? w - 26 * k, room = small === null ? roomOf(p) : (right - w / 2) / k - 104;
  let y = (small === null ? 40 : 26) * k;
  for (const e of small === null ? kills : kills.slice(0, 3)) {
    const a = clamp((LIFE_S - now + e.at) / 0.8, 0, 1);
    if (a <= 0) continue;
    const key = `${k} ${room} ${p.ready} ${shown(e.victim.name)} ${e.killer && shown(e.killer.name)} ${e.helper && shown(e.helper)}`;
    if (e.fit?.key !== key) e.fit = { key, line: fitKill(e, room, (s, size) => p.width(s, size) / k) };
    const { line } = e.fit;
    c.globalAlpha = a;
    let q = right;
    const put = (s: string, size: number, color: string, gap: number) => { p.text(s, q, y, size, color, 1); q -= p.width(s, size) + gap * k; };
    const side = (s: Side, name: string, gap: number) => {
      put(`(${s.vehicle})`, CAR, teamColor(s.team), NEAR);
      put(name, NAME, teamColor(s.team), gap);
    };
    const mark = (gap: number) => { if (!e.kind) return; q -= markWide(e) * k; drawKillMark(p, e.kind, q, y - 5 * k, MARK * k, C.amber); q -= gap * k; };
    if (e.killer) {
      side(e.victim, line.victim, GAP);
      if (line.text) put(line.text, WORD, C.amber, e.kind ? NEAR : GAP);
      mark(GAP);
      if (line.helper) { c.globalAlpha = a * 0.8; put(line.helper, AID, teamColor(e.killer.team), NEAR); c.globalAlpha = a; }
      side(e.killer, line.killer, 0);
    } else {
      put(line.text, WORD, C.amber, e.kind ? NEAR : GAP);
      mark(GAP);
      side(e.victim, line.victim, 0);
    }
    const own = e.mine || e.died;
    if (own) p.rect(right + 8 * k, y - 16 * k, 3 * k, 22 * k, e.died ? C.red : C.paper);
    else if (e.helped) p.rect(right + 8 * k, y - 13 * k, 2 * k, 16 * k, C.dim);
    p.back(q - 7 * k, y - 16 * k, right - q + 15 * k, 22 * k, own ? 0.62 : e.helped ? 0.34 : 0);
    c.globalAlpha = 1;
    y += 23 * k;
  }
}
export function pushKill(kills: Kill[], k: Kill): void { kills.unshift(k); if (kills.length > SHOWN) kills.pop(); }
export function rehearseKills(p: Pen): void {
  const { c, w, k } = p, side = (team: Team): Side => ({ name: 'Name', vehicle: 'Tiger I', team });
  p.ready = true;
  c.save();
  c.translate(250 - w, 0);
  const kinds = Object.keys(KILL_MARK) as KillKind[], list = kinds.map((kind, i): Kill => ({ at: 0, killer: i % 2 ? side('blue') : null, victim: side('red'), kind, text: 'Round', helper: i % 4 === 1 ? 'Name' : null, mine: i === 1, died: i === 2, helped: i === 3 }));
  for (let i = 0; i < 10; i++) for (const from of [0, SHOWN]) { c.clearRect(w - 250, 0, 250, 40 * k + 23 * k * SHOWN); drawKills(p, list.slice(from, from + SHOWN), i ? 0 : LIFE_S - 0.4); }
  c.restore();
}
