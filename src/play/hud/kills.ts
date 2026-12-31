import { clamp } from '../../core/math.ts';
import type { DeathCause } from '../../core/types/state.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { Team, VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { shown } from '../store.ts';
import { KILL_MARK, drawHelp, drawKillMark, type KillKind } from './glyphs.ts';
import { C, teamColor } from '../../view/colours.ts';
import { REM, T, type Pen } from './pen.ts';
import { named, phrase, told } from '../../words/index.ts';

type KillEvent = Extract<SimEvent, { t: 'kill' }>;
export interface Side { name: string; vehicle: string; team: Team | null; }
export interface Kill { at: number; killer: Side | null; victim: Side; kind: KillKind | null; text: string; mine: boolean; died: boolean; helped: boolean; fit?: { key: string; line: Fit }; }

const LIFE_S = 9, SHOWN = 6;
const ALONE: Record<DeathCause, string> = {
  ammo: 'blew up', crew: 'lost the crew', fire: 'burned out', overpressure: 'killed by own blast', crash: 'crashed', breakup: 'broke up in the air', nuke: 'killed by own nuclear bomb', bailout: 'bailed out', drowned: 'drowned', fuel: 'blew up',
};
const CALLED: Record<string, KillKind> = { Artillery: 'artillery', Ramming: 'ram', Collision: 'ram', 'Falling wreck': 'ram' }, HEAVY_MM = 18;

export function killKind(weapon: string, by: VehicleId): KillKind | null {
  const called = CALLED[weapon], def = getDef(by);
  if (called) return called;
  for (const w of def.weapons) for (const { shell } of w.ammo) {
    if (shell.name !== weapon) continue;
    switch (w.kind) {
      case 'mg': return 'mg';
      case 'autocannon': return 'cannon';
      case 'rockets': return 'rocket';
      case 'atgm': case 'aam': return 'missile';
      case 'bombs': return 'bomb';
      case 'nuke': return 'nuke';
      case 'cannon': return 'shell';
    }
  }
  const turret = def.kind === 'air' ? def.turrets?.find((t) => t.shell.name === weapon) : undefined;
  return turret ? (turret.shell.caliberMm < HEAVY_MM ? 'mg' : 'cannon') : null;
}
export function killLine(e: KillEvent, at: number, mine: boolean, died: boolean, foe: string | null = null): Kill {
  const helped = foe !== null && (e.assist === foe || e.others?.includes(foe) === true);
  const victim: Side = { name: e.victimName, vehicle: getDef(e.victimDef).short, team: e.victimTeam };
  if (e.killerName !== null && e.killerDef) return { at, killer: { name: e.killerName, vehicle: getDef(e.killerDef).short, team: e.killerTeam }, victim, kind: killKind(e.weapon, e.killerDef), text: e.weapon, mine, died, helped };
  const own = e.leftArea || e.cause === 'nuke' ? null : killKind(e.weapon, e.victimDef);
  const kind = own ?? (e.leftArea ? null : e.cause === 'nuke' ? 'nuke' : e.cause === 'fire' ? 'fire' : null);
  const text = e.leftArea ? phrase`left the battle area` : own ? (own === 'artillery' ? phrase`killed by own artillery` : phrase`killed by own ${named(e.weapon)}`) : e.weapon === 'Burst barrel' ? phrase`killed by a burst barrel` : told(ALONE[e.cause]);
  return { at, killer: null, victim, kind, text, mine, died, helped };
}

export interface Fit { killer: string; victim: string; }
type Width = (s: string, face: 'text' | 'slim') => number;
export function fitKill(e: Kill, room: number, width: Width): Fit {
  const killer = e.killer ? shown(e.killer.name) : '', victim = shown(e.victim.name), a = killer ? width(killer, 'text') : 0, b = width(victim, 'text');
  if (a + b <= room) return { killer, victim };
  const half = room / 2, roomA = a <= half ? a : b <= half ? room - b : half, roomB = room - roomA;
  return { killer: a > roomA ? cut(killer, roomA, width) : killer, victim: b > roomB ? cut(victim, roomB, width) : victim };
}
function cut(name: string, room: number, width: Width) {
  const l = Array.from(name);
  let s = '';
  do { l.pop(); s = `${l.join('').trimEnd()}…`; } while (l.length > 1 && width(s, 'text') > room);
  return s;
}

const NAME = T.t6, MARK = 15, GAP = 1.4 * REM, NEAR = 0.8 * REM, HIGH = 3.9 * REM, SCORE_HALF = 38 * REM;
function fitted(p: Pen, e: Kill, room: number, size: number, stacked: boolean): Fit {
  const key = `${p.k} ${room.toFixed()} ${p.ready} ${shown(e.victim.name)} ${e.killer && shown(e.killer.name)}`, width: Width = (s, face) => p.width(s, size, face) / p.k;
  if (e.fit?.key === key) return e.fit.line;
  const mark = e.kind ? (KILL_MARK[e.kind].w * MARK) / 20 + GAP : 0, cars = width(e.victim.vehicle, 'slim') + NEAR + (e.killer ? width(e.killer.vehicle, 'slim') + NEAR + GAP : width(e.text, 'slim') + GAP), line = fitKill(e, Math.max(60, room - mark - (e.helped ? MARK + GAP : 0) - (stacked ? 0 : cars) - GAP * 2), width);
  e.fit = { key, line };
  return line;
}
export function drawKills(p: Pen, kills: Kill[], now: number, small: number | null = null): void {
  const { k, r, w, c } = p, right = small ?? w - p.edge - 3 * r;
  let y = small === null ? 3 * r : 8;
  for (const e of kills.slice(0, small === null ? 4 : 2)) {
    const a = clamp((LIFE_S - now + e.at) / 0.8, 0, 1), own = e.mine || e.died;
    if (a <= 0) continue;
    c.globalAlpha = a;
    const high = small === null ? row(p, e, right, y) : stack(p, e, right, y);
    if (own) p.rect(right - (small === null ? 0.4 * r : 3), y, small === null ? 0.4 * r : 3, high, e.died ? C.red : C.signal);
    c.globalAlpha = 1;
    y = p.snap(y + high + (small === null ? 3.4 * k : 3));
  }
}
function row(p: Pen, e: Kill, right: number, y: number) {
  const { k } = p, line = fitted(p, e, (p.w / 2 - p.edge) / k - 3 * REM - SCORE_HALF, NAME, false), base = y + 22 * k, high = p.snap(HIGH * k), mark = e.kind ? (KILL_MARK[e.kind].w * MARK * k) / 20 : 0, aside = GAP * k, near = NEAR * k;
  const wide = (s: Side, name: string) => p.width(name, NAME) + near + p.width(s.vehicle, NAME, 'slim'), tail = e.killer ? wide(e.victim, line.victim) : p.width(e.text, NAME, 'slim'), first = e.killer ? wide(e.killer, line.killer) : wide(e.victim, line.victim), help = e.helped ? MARK * k + aside : 0, full = aside * 3 + first + tail + (mark ? mark + aside : 0) + help;
  p.plate(right - full, y, full, high, e.mine || e.died ? 'rgba(14,17,19,.88)' : C.plate);
  const put = (s: Side, name: string, x: number) => { p.text(name, x, base, NAME, teamColor(s.team), -1, 'text', 0); p.text(s.vehicle, x + p.width(name, NAME) + near, base, NAME, C.dim, -1, 'slim', 0); };
  let x = right - full + aside;
  put(e.killer ?? e.victim, e.killer ? line.killer : line.victim, x);
  x += first + aside;
  if (e.kind) { drawKillMark(p, e.kind, x, y + high / 2, MARK * k, C.paper); x += mark + aside; }
  if (help) drawHelp(p, right - aside - (MARK * k) / 2, y + high / 2, MARK * k, C.signal);
  if (e.killer) put(e.victim, line.victim, x); else p.text(e.text, x, base, NAME, C.dim, -1, 'slim', 0);
  return high;
}
function stack(p: Pen, e: Kill, right: number, y: number) {
  const { k } = p, size = 13.2 / k, line = fitted(p, e, 190 / k, size, true), mark = e.kind ? (KILL_MARK[e.kind].w * 12) / 20 : 0, high = 34;
  const half = (s: Side, name: string) => Math.max(p.width(name, size), p.width(s.vehicle, size, 'slim')), last = e.killer ? half(e.victim, line.victim) : p.width(e.text, size, 'slim'), first = e.killer ? half(e.killer, line.killer) : half(e.victim, line.victim), help = e.helped ? 18 : 0, full = first + last + mark + 14 + (mark ? 14 : 8) + help;
  p.plate(right - full, y, full, high, e.mine || e.died ? 'rgba(14,17,19,.88)' : C.plate);
  const put = (s: Side, name: string, x: number, align: number) => { p.text(name, x, y + 14, size, teamColor(s.team), align, 'text', 0); p.text(s.vehicle, x, y + 28.5, size, C.dim, align, 'slim', 0); };
  const x = right - full + 7;
  put(e.killer ?? e.victim, e.killer ? line.killer : line.victim, x, -1);
  if (e.kind) drawKillMark(p, e.kind, x + first + 7, y + high / 2, 12, C.paper);
  if (help) drawHelp(p, right - 13, y + high / 2, 12, C.signal);
  if (e.killer) put(e.victim, line.victim, right - 7 - help, 1); else p.text(e.text, right - 7 - help, y + 21, size, C.dim, 1, 'slim', 0);
  return high;
}
export function pushKill(kills: Kill[], k: Kill): void { kills.unshift(k); if (kills.length > SHOWN) kills.pop(); }
export function rehearseKills(p: Pen): void {
  const { c, w, k } = p, side = (team: Team): Side => ({ name: 'Name', vehicle: 'Tiger I', team });
  p.ready = true;
  c.save();
  c.translate(250 - w, 0);
  const kinds = Object.keys(KILL_MARK) as KillKind[], list = kinds.map((kind, i): Kill => ({ at: 0, killer: i % 2 ? side('blue') : null, victim: side('red'), kind, text: 'Round', mine: i === 1, died: i === 2, helped: i === 3 }));
  for (let i = 0; i < 10; i++) for (const from of [0, 4, 8]) { c.clearRect(w - 250, 0, 250, 180 * k); drawKills(p, list.slice(from, from + 4), i ? 0 : LIFE_S - 0.4); }
  c.restore();
}
