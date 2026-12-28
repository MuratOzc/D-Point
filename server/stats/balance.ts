import type { Era, VehicleId } from '../../src/core/types/ids.ts';
import { isVehicleId, picked, roster } from '../../src/content/index.ts';
import type { Happening } from './lines.ts';
import { kindName, mapName, vehicleName } from './names.ts';

type Of<W extends Happening['what']> = Extract<Happening, { what: W }>;
const DRIVEN_S = 60, TOP = 3, MEETINGS = 10, ONE_SIDED = 0.7, PAIRS = 15;
export interface Foe { name: string; times: number; }
export interface VehicleRow { name: string; kind: string; secs: number; share: number; people: number; battles: number; decided: number; won: number; alone: number; kills: number; deaths: number; botKills: number; botDeaths: number; unaided: number; beats: Foe[]; losesTo: Foe[]; }
export interface PairRow { strong: string; strongKind: string; weak: string; weakKind: string; wins: number; losses: number; }
export interface EraRow { era: Era; vehicles: VehicleRow[]; unused: string[]; pairs: PairRow[]; }
export interface MapRow { name: string; battles: number; blue: number; red: number; draw: number; unfinished: number; secs: number | null; alone: number; }
export interface Balance { eras: EraRow[]; maps: MapRow[]; }

class Tally {
  secs = 0; battles = 0; decided = 0; won = 0; alone = 0; kills = 0; deaths = 0; botKills = 0; botDeaths = 0; unaided = 0;
  readonly who = new Set<string>();
  readonly beaten = new Map<VehicleId, number>();
  readonly lostTo = new Map<VehicleId, number>();
}
const add = <K>(m: Map<K, number>, k: K, n: number) => { m.set(k, (m.get(k) ?? 0) + n); };
const top = (m: Map<VehicleId, number>): Foe[] => [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([id, times]) => ({ name: vehicleName(id)!, times }));

function vehicles(fights: readonly Of<'battle'>[], alone: readonly Of<'solo'>[]) {
  const all = new Map<VehicleId, Tally>(), of = (id: VehicleId) => { let t = all.get(id); if (!t) all.set(id, t = new Tally()); return t; };
  for (const b of fights) {
    for (const m of b.people) {
      const used = new Map<VehicleId, number>();
      for (const [id, s] of Object.entries(m.used)) if (isVehicleId(id)) add(used, picked(id), s);
      for (const [id, s] of used) {
        const t = of(id);
        t.secs += s;
        t.who.add(m.who);
        if (s < DRIVEN_S) continue;
        t.battles++;
        if (b.winner && m.team) { t.decided++; if (m.team === b.winner) t.won++; }
      }
    }
    for (const [by, byBot, victim, victimBot, n] of b.duels ?? []) {
      if (!isVehicleId(victim) || (by !== null && !isVehicleId(by))) continue;
      const v = of(victim);
      if (victimBot) v.botDeaths += n; else v.deaths += n;
      if (by === null) { v.unaided += n; continue; }
      const k = of(by);
      if (byBot) k.botKills += n; else k.kills += n;
      add(v.lostTo, by, n);
      add(k.beaten, victim, n);
    }
  }
  for (const s of alone) if (isVehicleId(s.vehicle)) { const t = of(picked(s.vehicle)); t.secs += s.secs; t.alone++; t.who.add(s.who); }
  return all;
}
function pairsOf(all: Map<VehicleId, Tally>, ids: readonly VehicleId[]): PairRow[] {
  const out: PairRow[] = [];
  ids.forEach((a, i) => {
    for (const b of ids.slice(i + 1)) {
      const ab = all.get(a)?.beaten.get(b) ?? 0, ba = all.get(b)?.beaten.get(a) ?? 0, [strong, weak, wins, losses] = ab >= ba ? [a, b, ab, ba] : [b, a, ba, ab];
      if (wins + losses >= MEETINGS && wins / (wins + losses) >= ONE_SIDED) out.push({ strong: vehicleName(strong)!, strongKind: kindName(strong), weak: vehicleName(weak)!, weakKind: kindName(weak), wins, losses });
    }
  });
  return out.sort((x, y) => (y.wins - y.losses) - (x.wins - x.losses)).slice(0, PAIRS);
}
function mapsOf(fights: readonly Of<'battle'>[], alone: readonly Of<'solo'>[]): MapRow[] {
  const all = new Map<string, MapRow & { spans: number[] }>(), of = (id: string) => { let m = all.get(id); if (!m) all.set(id, m = { name: mapName(id), battles: 0, blue: 0, red: 0, draw: 0, unfinished: 0, secs: null, alone: 0, spans: [] }); return m; };
  for (const b of fights) {
    const m = of(b.map);
    m.battles++;
    if (b.end !== 'tickets' && b.end !== 'nuke' && b.end !== 'time') { m.unfinished++; continue; }
    m[b.winner ?? 'draw']++;
    m.spans.push(b.secs);
  }
  for (const s of alone) of(s.map).alone++;
  return [...all.values()].map(({ spans, ...m }) => ({ ...m, secs: spans.length ? spans.sort((a, b) => a - b)[Math.floor((spans.length - 1) / 2)]! : null })).sort((a, b) => b.battles + b.alone - a.battles - a.alone);
}

export function balanceOf(fights: readonly Of<'battle'>[], alone: readonly Of<'solo'>[]): Balance {
  const all = vehicles(fights, alone), eras: EraRow[] = [];
  for (const era of ['ww2', 'modern'] as const) {
    const ids = roster(era).map((d) => d.id), seen = ids.filter((id) => all.has(id)), secs = seen.reduce((n, id) => n + all.get(id)!.secs, 0);
    if (!seen.length) continue;
    const rows = seen.map((id): VehicleRow => {
      const { who, beaten, lostTo, ...t } = all.get(id)!;
      return { name: vehicleName(id)!, kind: kindName(id), ...t, share: secs ? t.secs / secs : 0, people: who.size, beats: top(beaten), losesTo: top(lostTo) };
    });
    eras.push({ era, vehicles: rows.sort((a, b) => b.secs - a.secs || b.botKills - a.botKills), unused: ids.filter((id) => !all.get(id)?.secs).map((id) => vehicleName(id)!), pairs: pairsOf(all, ids) });
  }
  return { eras, maps: mapsOf(fights, alone) };
}
