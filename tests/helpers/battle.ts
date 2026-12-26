import type { BattleMap } from '../../src/world/types.ts';
import type { Blocs, Era, Team, VehicleClass } from '../../src/core/types/ids.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { BotBrain, type Difficulty } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';

export interface BattleOptions { map: BattleMap; era: Era; sleds?: boolean; blocs?: Blocs; seed: number; seconds: number; perTeam?: number; difficulty?: Difficulty | Record<Team, Difficulty>; tickets?: number; thinkEvery?: number; redFirst?: boolean; onTick?: (sim: MatchSim, brains: BotBrain[]) => void; }
export interface BattleStats {
  minutes: number;
  shots: number;
  gunShots: Record<Team, number>;
  gunHits: Record<Team, number>;
  shooters: number;
  bots: number;
  kills: Record<Team, number>;
  causes: Record<string, number>;
  spawns: Record<string, number>;
  captures: Record<string, number>;
  sitesTaken: number;
  worstStuck: number;
  stuckBots: number;
  airSpawns: number;
  airCrashes: number;
  airLosses: number;
  thinkMs: number;
  thinkP99Ms: number;
  thinkMaxMs: number;
  stepMs: number;
  tickets: Record<Team, number>;
  firstShotS: number;
  firstKillS: number;
  medianLifeS: number;
  killsPerMinute: number[];
  shotsPerMinute: number[];
}
const BIG_MM = 57;

export function runBattle(o: BattleOptions): BattleStats {
  const sim = new MatchSim({ era: o.era, sleds: o.sleds, blocs: o.blocs, map: o.map, weather: fixedWeather('clear', 12), seed: o.seed, tickets: o.tickets }), w = sim.world, per = o.perTeam ?? 10, every = o.thinkEvery ?? 3, costs: number[] = [];
  const level = (t: Team) => (typeof o.difficulty === 'object' ? o.difficulty[t] : o.difficulty ?? 'regular');
  const brains: BotBrain[] = [];
  for (let i = 0; i < per * 2; i++) {
    const team = (i % 2 === 1) !== !!o.redFirst ? 'red' : 'blue';
    sim.addPlayer(`bot${i}`, `Bot ${i}`, true, team);
    brains.push(new BotBrain(`bot${i}`, level(team), o.seed * 100 + i));
  }
  const s: BattleStats = {
    minutes: o.seconds / 60, shots: 0, gunShots: { blue: 0, red: 0 }, gunHits: { blue: 0, red: 0 }, shooters: 0, bots: brains.length, kills: { blue: 0, red: 0 }, causes: {}, spawns: {}, captures: {},
    sitesTaken: 0, worstStuck: 0, stuckBots: 0, airSpawns: 0, airCrashes: 0, airLosses: 0, thinkMs: 0, thinkP99Ms: 0, thinkMaxMs: 0, stepMs: 0, tickets: { ...w.tickets }, firstShotS: -1, firstKillS: -1, medianLifeS: 0, killsPerMinute: [], shotsPerMinute: [],
  };
  const fired = new Set<string>(), stuck = new Set<string>(), taken = new Set<string>(), hitShots = new Set<string>(), lives: number[] = [], who = new Map<number, VehicleState>();
  const ticks = Math.round(o.seconds / TICK), minutes = Math.ceil(o.seconds / 60);
  s.killsPerMinute = Array<number>(minutes).fill(0);
  s.shotsPerMinute = Array<number>(minutes).fill(0);
  const minute = (): number => Math.min(minutes - 1, Math.floor(w.time / 60));
  for (let n = 0; n < ticks && w.phase !== 'ended'; n++) {
    const t0 = performance.now();
    for (let i = 0; i < brains.length; i++) {
      const b = brains[i], p = w.players.get(b.playerId)!, v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
      if (!v?.alive) {
        if (w.time >= p.respawnAt) { const c = b.chooseSpawn(sim); sim.spawn(b.playerId, c.defId, c.opts); }
        continue;
      }
      if ((n + i) % every) continue;
      const r = b.think(sim, every * TICK);
      sim.setInput(b.playerId, r.input);
      for (const a of r.actions) sim.act(b.playerId, a);
      const jam = b.debug.stuckFor;
      if (jam > s.worstStuck) s.worstStuck = jam;
      if (jam > 20) stuck.add(b.playerId);
    }
    const t1 = performance.now();
    sim.step(TICK);
    const t2 = performance.now();
    s.thinkMs += t1 - t0;
    costs.push(t1 - t0);
    s.stepMs += t2 - t1;
    o.onTick?.(sim, brains);
    for (const e of sim.drainEvents()) {
      if (e.t === 'spawn') {
        const v = w.vehicles.get(e.vehicleId)!, d = getDef(v.defId);
        who.set(v.id, v);
        s.spawns[d.cls] = (s.spawns[d.cls] ?? 0) + 1;
        if (d.kind === 'air') s.airSpawns++;
      } else if (e.t === 'shot') {
        s.shots++;
        if (s.firstShotS < 0) s.firstShotS = w.time;
        const v = who.get(e.vehicleId);
        if (v) { fired.add(v.playerId); if (e.shell.caliberMm >= BIG_MM && getDef(v.defId).kind === 'ground') { s.gunShots[v.team]++; s.shotsPerMinute[minute()]++; } }
      } else if (e.t === 'hit') {
        const v = who.get(e.report.shooterId);
        const key = `${e.report.shooterId}:${Math.round(e.report.time * 4)}`;
        if (v && e.report.outcome !== 'splash' && e.report.shellType !== 'MG' && getDef(v.defId).kind === 'ground' && !hitShots.has(key) && getDef(v.defId).weapons[0]!.ammo[0]!.shell.caliberMm >= BIG_MM) { hitShots.add(key); s.gunHits[v.team]++; }
      } else if (e.t === 'kill') {
        s.causes[e.cause] = (s.causes[e.cause] ?? 0) + 1;
        const v = who.get(e.victimId), air = getDef(e.victimDef).kind === 'air';
        if (v) lives.push(w.time - v.bornAt);
        if (e.killerTeam && e.killerTeam !== e.victimTeam) { s.kills[e.killerTeam]++; s.killsPerMinute[minute()]++; if (s.firstKillS < 0) s.firstKillS = w.time; }
        if (air) { s.airLosses++; if ((e.cause === 'crash' || e.cause === 'breakup') && e.killerId === null) s.airCrashes++; }
      } else if (e.t === 'zone' && e.state === 'captured') {
        const k = `${e.zone}:${e.team}`;
        s.captures[k] = (s.captures[k] ?? 0) + 1;
        taken.add(e.zone);
      }
    }
  }
  lives.sort((a, b) => a - b);
  costs.sort((a, b) => a - b);
  s.thinkP99Ms = costs[Math.floor(costs.length * 0.99)] ?? 0;
  s.thinkMaxMs = costs.at(-1) ?? 0;
  s.medianLifeS = lives[Math.floor(lives.length / 2)] ?? 0;
  s.shooters = fired.size;
  s.stuckBots = stuck.size;
  s.sitesTaken = taken.size;
  s.tickets = { ...w.tickets };
  s.thinkMs /= ticks;
  s.stepMs /= ticks;
  return s;
}
const VEHICLE_ORDER: VehicleClass[] = ['medium', 'heavy', 'mbt', 'td', 'ifv', 'spaa', 'fighter', 'attacker', 'bomber'];
export function describe(label: string, s: BattleStats): string {
  const r = (n: number, d = 1) => n.toFixed(d), acc = (t: Team) => `${r((100 * s.gunHits[t]) / Math.max(1, s.gunShots[t]), 0)}%`;
  return [
    `${label}: ${s.shooters}/${s.bots} bots fired, ${s.shots} rounds, first shot ${r(s.firstShotS)} s, first kill ${r(s.firstKillS)} s, median life ${r(s.medianLifeS, 0)} s`,
    `  kills blue ${s.kills.blue} red ${s.kills.red}  tank gun hits/shots blue ${s.gunHits.blue}/${s.gunShots.blue} (${acc('blue')}) red ${s.gunHits.red}/${s.gunShots.red} (${acc('red')})  tickets ${r(s.tickets.blue, 0)}/${r(s.tickets.red, 0)}`,
    `  sites taken ${s.sitesTaken} ${JSON.stringify(s.captures)}  causes ${JSON.stringify(s.causes)}`,
    `  spawns ${VEHICLE_ORDER.map((c) => `${c}:${s.spawns[c] ?? 0}`).join(' ')}  air crashes ${s.airCrashes}/${s.airSpawns}, losses ${s.airLosses}`,
    `  kills/min ${s.killsPerMinute.join(' ')}  tank rounds/min ${s.shotsPerMinute.join(' ')}`,
    `  stuck >20 s: ${s.stuckBots}, worst ${r(s.worstStuck, 0)} s  think ${r(s.thinkMs, 3)} ms avg ${r(s.thinkP99Ms, 2)} p99, sim step ${r(s.stepMs, 3)} ms`,
  ].join('\n');
}
