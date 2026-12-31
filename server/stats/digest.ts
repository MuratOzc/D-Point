import type { Team, VehicleId } from '../../src/core/types/ids.ts';
import { picked } from '../../src/content/index.ts';
import { balanceOf, type Balance } from './balance.ts';
import type { Fighter, Happening, Line, Refusal } from './lines.ts';
import { mapName, vehicleName } from './names.ts';

const SAME_VISIT_MS = 10 * 60_000, SOLO_MAX_MS = 90 * 60_000, SAME_TROUBLE_MS = 3_600_000, SILENT_MS = 150_000;
const HOUR = 3_600_000, DAY = 86_400_000;
const DAYS_SHOWN = 62, WEEKS_SHOWN = 80;

export interface Query {
  from: number;
  now: number;
  zone: string;
  run: string;
  people: number; visits: number; battles: number; log: number;
}
interface Rows<T> { total: number; rows: T[]; }
export interface PersonRow { name: string; also: string[]; first: number; last: number; isNew: boolean; here: boolean; visits: number; ms: number; online: number; solo: number; drills: number; wins: number; kills: number; deaths: number; vehicle: string | null; map: string | null; }
export interface VisitRow { name: string; from: number; ms: number; here: boolean; online: string[]; solo: string[]; drills: string[]; }
export interface FighterRow { name: string; team: Team | null; vehicle: string | null; score: number; kills: number; deaths: number; }
export interface BattleRow { from: number; secs: number; map: string; lobby: string | null; private: boolean; bots: number; end: string; winner: Team | null; best: string | null; people: FighterRow[]; }
export interface LogRow { at: number; kind: 'start' | 'stop' | 'lost' | 'error' | 'refused'; text: string; times: number; }
export interface Digest {
  since: number | null; broken: number;
  totals: { people: number; fresh: number; visits: number; ms: number; online: number; solo: number; drills: number; usualMs: number; longest: { ms: number; name: string; at: number } | null; most: { n: number; at: number } | null };
  unit: 'day' | 'week' | 'month';
  days: { day: string; people: number; visits: number }[];
  hours: { people: number; visits: number }[];
  /** People at the same time on average, Monday first, one number an hour; null where the hour has not come yet. */
  week: (number | null)[][];
  balance: Balance;
  people: Rows<PersonRow>; visits: Rows<VisitRow>; battles: Rows<BattleRow>; log: Rows<LogRow>;
}

type Of<W extends Happening['what']> = Extract<Happening, { what: W }>;
interface Run { from: number; last: number; stopped: boolean; retired: boolean; }
interface Stay { who: string; from: number; to: number | null; run: string; }
interface Fight { from: number; to: number; run: string; b: Of<'battle'>; }
interface Alone { from: number; to: number; b: Of<'solo'>; }
interface Visit { who: string; from: number; to: number; here: boolean; }

const WHY: Record<Refusal, string> = {
  full: 'Turned away: the server was full', address: 'Turned away: too many connections from one address', version: 'Turned away: page older than the server, had to reload',
  password: 'Wrong password on this page', flood: 'Not recorded: too many visits from one address',
};
const most = <K>(m: Map<K, number>) => { let best: K | null = null, n = 0; for (const [k, v] of m) if (v > n) { best = k; n = v; } return best; };
const add = <K>(m: Map<K, number>, k: K, n: number) => { m.set(k, (m.get(k) ?? 0) + n); };
const usedMost = (f: Pick<Fighter, 'used'>) => most(new Map(Object.entries(f.used)));

export function clockOf(zone: string): (t: number) => number {
  const show = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }), known = new Map<number, number>();
  return (t) => {
    const slot = Math.floor(t / 900_000) * 900_000;
    let off = known.get(slot);
    if (off === undefined) {
      const p = Object.fromEntries(show.formatToParts(slot).map((x) => [x.type, Number(x.value)])) as Record<string, number>;
      off = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - slot;
      known.set(slot, off);
    }
    return t + off;
  };
}

export class Archive {
  broken = 0;
  private since: number | null = null;
  private readonly runs = new Map<string, Run>();
  private readonly stays = new Map<string, Stay>();
  private readonly fights = new Map<string, Fight>();
  private readonly alone = new Map<string, Alone>();
  private readonly log: LogRow[] = [];
  private readonly names = new Map<string, { name: string; all: Set<string> }>();

  take(text: string) {
    if (!text.trim()) return;
    try {
      const l = JSON.parse(text) as Line, at = Date.parse(l.at);
      if (!Number.isFinite(at) || typeof l.run !== 'string') throw new Error('no line of ours');
      this.sort(l, at);
    } catch { this.broken++; }
  }
  private sort(l: Line, at: number) {
    const run = this.runs.get(l.run) ?? { from: at, last: at, stopped: false, retired: false };
    this.runs.set(l.run, run);
    run.last = Math.max(run.last, at);
    this.since = Math.min(this.since ?? at, at);
    switch (l.what) {
      case 'start': this.log.push({ at, kind: 'start', text: 'Server started', times: 1 }); break;
      case 'stop': run.stopped = true; this.log.push({ at, kind: 'stop', text: 'Server stopped as asked', times: 1 }); break;
      case 'retired': run.retired = true; break;
      case 'alive': break;
      case 'came': this.stays.set(`${l.run} ${l.visit}`, { who: l.who, from: at, to: null, run: l.run }); this.called(l.who, l.name); break;
      case 'renamed': { const s = this.stays.get(`${l.run} ${l.visit}`); if (s) this.called(s.who, l.name); break; }
      case 'left': { const s = this.stays.get(`${l.run} ${l.visit}`); if (s) s.to = at; break; }
      case 'battle': { const from = Date.parse(l.from); if (!Array.isArray(l.people) || !Number.isFinite(from)) throw new Error('no battle'); for (const m of l.people) if (!this.names.has(m.who)) this.called(m.who, m.name); this.fights.set(`${l.run} ${l.battle}`, { from, to: at, run: l.run, b: l }); break; }
      case 'solo': { const key = `${l.who} ${l.battle}`, was = this.alone.get(key); this.alone.set(key, { from: was?.from ?? (l.end === 'open' ? at : at - l.secs * 1000), to: at, b: l }); this.called(l.who, l.name); break; }
      case 'error': this.trouble({ at, kind: 'error', text: l.text, times: l.times }); break;
      case 'refused': this.trouble({ at, kind: 'refused', text: WHY[l.why], times: l.times }); break;
      default: throw new Error('unknown line');
    }
  }
  private called(who: string, name: string) {
    const n = this.names.get(who) ?? { name, all: new Set() };
    n.name = name;
    if (n.all.size < 20) n.all.add(name);
    this.names.set(who, n);
  }
  private trouble(row: LogRow) {
    for (let i = this.log.length - 1; i >= Math.max(0, this.log.length - 6); i--) {
      const last = this.log[i];
      if (last.kind === 'start' || last.kind === 'stop') break;
      if (last.text === row.text && row.at - last.at < SAME_TROUBLE_MS) { last.at = row.at; last.times += row.times; return; }
    }
    this.log.push(row);
  }

  private goesOn(id: string, q: Query) { const r = this.runs.get(id); return id === q.run || (!!r?.retired && !r.stopped && q.now - r.last < SILENT_MS); }
  private visits(q: Query): Visit[] {
    const by = new Map<string, Visit[]>(), stay = (who: string, from: number, to: number, here: boolean) => { const v = { who, from, to: Math.max(from, to), here }, l = by.get(who); if (l) l.push(v); else by.set(who, [v]); };
    for (const s of this.stays.values()) stay(s.who, s.from, s.to ?? (this.goesOn(s.run, q) ? q.now : this.runs.get(s.run)!.last), s.to === null && this.goesOn(s.run, q));
    for (const s of this.alone.values()) { const open = s.b.end === 'open' && q.now - s.from < SOLO_MAX_MS; stay(s.b.who, s.from, open ? q.now : s.to, open); }
    const all: Visit[] = [];
    for (const list of by.values()) {
      list.sort((a, b) => a.from - b.from);
      let last: Visit | null = null;
      for (const v of list) {
        if (last && v.from - last.to <= SAME_VISIT_MS) { last.to = Math.max(last.to, v.to); last.here ||= v.here; }
        else all.push(last = { ...v });
      }
    }
    return all.sort((a, b) => b.from - a.from);
  }
  private name(who: string) { return this.names.get(who)?.name ?? 'Unknown'; }

  sum(q: Query): Digest {
    const every = this.visits(q), visits = every.filter((v) => v.to >= q.from);
    const fights = [...this.fights.values()].filter((f) => f.to >= q.from).sort((a, b) => b.from - a.from), single = [...this.alone.values()].filter((s) => s.to >= q.from).sort((a, b) => b.from - a.from), alone = single.filter((s) => !s.b.drill), drills = single.filter((s) => s.b.drill);
    const first = new Map<string, number>();
    for (const v of every) first.set(v.who, Math.min(first.get(v.who) ?? Infinity, v.from));
    const spans = visits.map((v) => v.to - v.from).sort((a, b) => a - b), long = visits.reduce<Visit | null>((a, v) => (!a || v.to - v.from > a.to - a.from ? v : a), null);
    const people = this.people(q, visits, fights, alone, drills, first), log = this.troubles(q);
    const battles = [...fights.map((f) => this.fightRow(f, q)), ...alone.map((s) => this.aloneRow(s, q))].sort((a, b) => b.from - a.from);
    return {
      since: this.since, broken: this.broken,
      totals: {
        people: people.length, fresh: people.filter((p) => p.isNew).length, visits: visits.length, ms: spans.reduce((a, b) => a + b, 0), online: fights.length, solo: alone.length, drills: drills.length,
        usualMs: spans.length ? spans[Math.floor((spans.length - 1) / 2)] : 0, longest: long && { ms: long.to - long.from, name: this.name(long.who), at: long.from }, most: this.crowd(visits, q),
      },
      ...this.calendar(visits, q), week: this.week(visits, q), balance: balanceOf(fights.map((f) => f.b), alone.map((s) => s.b)),
      people: { total: people.length, rows: people.slice(0, q.people) },
      visits: { total: visits.length, rows: visits.slice(0, q.visits).map((v) => this.visitRow(v, fights, alone, drills)) },
      battles: { total: battles.length, rows: battles.slice(0, q.battles) },
      log: { total: log.length, rows: log.slice(0, q.log) },
    };
  }
  private people(q: Query, visits: Visit[], fights: Fight[], alone: Alone[], drills: Alone[], first: Map<string, number>) {
    const all = new Map<string, { row: PersonRow; used: Map<string, number>; maps: Map<string, number> }>();
    const of = (who: string, at: number) => {
      let p = all.get(who);
      if (!p) {
        const n = this.names.get(who), from = first.get(who) ?? at;
        p = { row: { name: this.name(who), also: [...(n?.all ?? [])].filter((x) => x !== n!.name), first: from, last: at, isNew: q.from > 0 && from >= q.from, here: false, visits: 0, ms: 0, online: 0, solo: 0, drills: 0, wins: 0, kills: 0, deaths: 0, vehicle: null, map: null }, used: new Map(), maps: new Map() };
        all.set(who, p);
      }
      p.row.last = Math.max(p.row.last, at);
      return p;
    };
    for (const v of visits) { const { row } = of(v.who, v.to); row.visits++; row.ms += v.to - v.from; row.here ||= v.here; }
    for (const f of fights) for (const m of f.b.people) {
      const { row, used, maps } = of(m.who, f.from);
      row.online++;
      if (m.team && m.team === f.b.winner) row.wins++;
      row.kills += m.kills;
      row.deaths += m.deaths;
      for (const [id, s] of Object.entries(m.used)) add(used, picked(id as VehicleId), s);
      add(maps, f.b.map, 1);
    }
    for (const s of alone) { const { row, used, maps } = of(s.b.who, s.from); row.solo++; add(used, picked(s.b.vehicle), s.b.secs); add(maps, s.b.map, 1); }
    for (const s of drills) of(s.b.who, s.from).row.drills++;
    for (const { row, used, maps } of all.values()) { const map = most(maps); row.vehicle = vehicleName(most(used)); row.map = map && mapName(map); }
    return [...all.values()].map((p) => p.row).sort((a, b) => Number(b.here) - Number(a.here) || b.last - a.last);
  }
  private crowd(visits: Visit[], q: Query) {
    const steps = visits.flatMap((v) => [[Math.max(v.from, q.from), 1], [v.to, -1]] as [number, number][]).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    let n = 0, best: { n: number; at: number } | null = null;
    for (const [at, d] of steps) { n += d; if (n > (best?.n ?? 0)) best = { n, at }; }
    return best;
  }
  private calendar(visits: Visit[], q: Query): Pick<Digest, 'unit' | 'days' | 'hours'> {
    const local = clockOf(q.zone), begin = q.from || (this.since ?? q.now), firstDay = Math.floor(local(begin) / DAY), lastDay = Math.floor(local(q.now) / DAY), span = lastDay - firstDay + 1;
    const unit = span <= DAYS_SHOWN ? 'day' : span <= WEEKS_SHOWN * 7 ? 'week' : 'month';
    const start = (day: number) => { const d = new Date(day * DAY); return unit === 'day' ? day : unit === 'week' ? day - ((d.getUTCDay() + 6) % 7) : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / DAY; };
    interface Slot { who: Set<string>; visits: number }
    const slot = (): Slot => ({ who: new Set(), visits: 0 }), days = new Map<number, Slot>(), hours = Array.from({ length: 24 }, slot), into = (s: Slot, v: Visit): void => { s.who.add(v.who); s.visits++; };
    for (let d = firstDay; d <= lastDay; d++) if (!days.has(start(d))) days.set(start(d), slot());
    for (const v of visits) {
      const from = Math.max(v.from, begin), seen = new Set<number>(), hit = new Set<number>();
      for (let d = Math.floor(local(from) / DAY); d <= Math.min(lastDay, Math.floor(local(v.to) / DAY)); d++) seen.add(start(d));
      for (let t = from; hit.size < 24; t += HOUR) { const at = Math.min(t, v.to); hit.add(Math.floor(local(at) / HOUR) % 24); if (t >= v.to) break; }
      for (const d of seen) { const s = days.get(d); if (s) into(s, v); }
      for (const h of hit) into(hours[h]!, v);
    }
    const count = (s: Slot): { people: number; visits: number } => ({ people: s.who.size, visits: s.visits });
    return { unit, days: [...days].map(([d, s]) => ({ day: new Date(d * DAY).toISOString().slice(0, 10), ...count(s) })), hours: hours.map(count) };
  }
  private week(visits: Visit[], q: Query): Digest['week'] {
    const local = clockOf(q.zone), begin = q.from || (this.since ?? q.now), grid = () => Array.from({ length: 7 }, () => Array<number>(24).fill(0)), here = grid(), passed = grid();
    const into = (g: number[][], from: number, to: number) => {
      for (let t = from; t < to;) {
        const l = local(t), end = Math.min(to, t + HOUR - (l % HOUR));
        g[(Math.floor(l / DAY) + 3) % 7]![Math.floor(l / HOUR) % 24]! += end - t;
        t = end;
      }
    };
    into(passed, begin, q.now);
    for (const v of visits) into(here, Math.max(v.from, begin), Math.min(v.to, q.now));
    return here.map((d, i) => d.map((ms, h) => (passed[i]![h] ? ms / passed[i]![h]! : null)));
  }
  private visitRow(v: Visit, fights: Fight[], alone: Alone[], drills: Alone[]): VisitRow {
    const here = (x: { from: number; to: number }): boolean => x.from <= v.to && x.to >= v.from, own = (s: Alone): boolean => s.b.who === v.who && here(s);
    return {
      name: this.name(v.who), from: v.from, ms: v.to - v.from, here: v.here,
      online: fights.filter((f) => here(f) && f.b.people.some((m) => m.who === v.who)).map((f) => mapName(f.b.map)).reverse(),
      solo: alone.filter(own).map((s) => mapName(s.b.map)).reverse(),
      drills: drills.filter(own).map((s) => vehicleName(s.b.vehicle)!).reverse(),
    };
  }
  private fightRow({ from, run, b }: Fight, q: Query): BattleRow {
    const row = (m: Fighter): FighterRow => ({ name: m.name, team: m.team, vehicle: vehicleName(usedMost(m)), score: m.score, kills: m.kills, deaths: m.deaths });
    const people = b.people.map(row).sort((x, y) => y.score - x.score), open = b.end === 'open' && this.goesOn(run, q);
    return { from, secs: b.secs, map: mapName(b.map), lobby: b.lobby, private: b.private, bots: b.bots, end: b.end === 'open' && !open ? 'crash' : b.end, winner: b.winner, best: people[0] && people[0].score > 0 ? people[0].name : null, people };
  }
  private aloneRow({ from, b }: Alone, q: Query): BattleRow {
    const end = b.end === 'open' && q.now - from > SOLO_MAX_MS ? 'unknown' : b.end;
    return { from, secs: b.secs, map: mapName(b.map), lobby: null, private: false, bots: 0, end, winner: null, best: null, people: [{ name: b.name, team: null, vehicle: vehicleName(b.vehicle), score: 0, kills: b.kills, deaths: b.deaths }] };
  }
  private troubles(q: Query): LogRow[] {
    const lost = [...this.runs].filter(([id, r]) => !r.stopped && !this.goesOn(id, q)).map(([, r]): LogRow => ({ at: r.last, kind: 'lost', text: 'Server ended without a goodbye: a crash, a power cut, or it was killed. This was its last sign of life', times: 1 }));
    return [...lost, ...this.log.toReversed()].filter((l) => l.at >= q.from).sort((a, b) => b.at - a.at);
  }

  csv(q: Query, comma: ',' | ';') {
    const local = clockOf(q.zone), time = (t: number) => new Date(local(t)).toISOString().slice(0, 19).replace('T', ' ');
    const cell = (v: string | number | null) => { const s = typeof v === 'number' ? String(Math.round(v)) : v ?? '', safe = typeof v === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",;\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; };
    type Row = { at: number; cells: (string | number | null)[] };
    const rows: Row[] = [], put = (at: number, ...cells: Row['cells']) => { rows.push({ at, cells: [time(at), ...cells] }); };
    const blank = (n: number) => Array<null>(n).fill(null);
    for (const v of this.visits(q)) put(v.from, 'visit', this.name(v.who), v.who, (v.to - v.from) / 1000, ...blank(11));
    for (const f of this.fights.values()) for (const m of f.b.people) put(f.from, 'battle online', m.name, m.who, f.b.secs, mapName(f.b.map), f.b.lobby, f.b.bots, m.team, f.b.end, f.b.winner === null ? null : m.team === f.b.winner ? 'won' : 'lost', vehicleName(usedMost(m)), m.score, m.kills, m.deaths, null);
    for (const { from, b } of this.alone.values()) put(from, b.drill ? 'test drive' : 'battle alone', b.name, b.who, b.secs, mapName(b.map), null, null, null, b.end, b.end === 'won' || b.end === 'lost' ? b.end : null, vehicleName(b.vehicle), null, b.kills, b.deaths, null);
    for (const l of this.troubles({ ...q, from: 0 })) put(l.at, 'log', null, null, null, ...blank(10), l.times > 1 ? `${l.text} (${l.times} times)` : l.text);
    const head = ['time', 'what', 'name', 'person', 'seconds', 'map', 'lobby', 'bots', 'side', 'end', 'result', 'vehicle', 'score', 'kills', 'deaths', 'text'];
    return `\ufeff${[head, ...rows.sort((a, b) => a.at - b.at).map((r) => r.cells)].map((r) => r.map(cell).join(comma)).join('\r\n')}\r\n`;
  }
}
