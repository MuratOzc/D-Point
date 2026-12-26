/** Bot duels for the cost of a vehicle: node tools/vehicle/duels.mts <id> <foe>[,<foe>...] [--n 300] [--maps valley,snow,desert] [--procs 2] [--level regular] [--json out.json]. Both places swapped; planes against planes too. */
import { availableParallelism } from 'node:os';
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { Quaternion, Vector3 } from 'three';
import type { MapId, VehicleId } from '../../src/core/types/ids.ts';
import { getDef, startsForward } from '../../src/content/index.ts';
import { BotBrain } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { createMap, type GameMap } from '../../tests/helpers/maps.ts';

interface Job { map: MapId; foe: VehicleId; range: number; k: number; swap: boolean; }
interface Result extends Job { won: boolean | null; secs: number; shots: number; hits: number; pens: number; foeShots: number; foeHits: number; foePens: number; }
const GROUND_M = [250, 500, 800, 1200], AIR_M = [1500, 2500], HELI_M = [700, 1200, 1800], hovers = (id: VehicleId): boolean => startsForward(getDef(id)) && getDef(id).kind === 'air', LIMIT_S = { ground: 150, air: 180 } as const, UP = new Vector3(0, 1, 0), eye = new Vector3(), mark = new Vector3(), slope = new Vector3();

type Place = [x: number, z: number, yaw: number, tx: number, tz: number];
function place(map: GameMap, range: number, k: number, air: boolean): Place | null {
  for (let i = 0; i < 6000; i++) {
    const x = Math.sin(i * 12.9898 + k * 1.7) * 1100, z = Math.sin(i * 78.233 + k * 3.1) * 1100, yaw = Math.sin(i * 37.7 + k) * Math.PI, tx = x + Math.sin(yaw) * range, tz = z + Math.cos(yaw) * range;
    if (Math.abs(tx) > 1300 || Math.abs(tz) > 1300) continue;
    if (air) return [x, z, yaw, tx, tz];
    eye.set(x, map.height(x, z) + 2.2, z); mark.set(tx, map.height(tx, tz) + 1.4, tz);
    if (eye.y > map.waterLevel + 4 && mark.y > map.waterLevel + 3 && map.normal(x, z, slope).y > 0.985 && map.normal(tx, tz, slope).y > 0.985 && map.visible(eye, mark, new Set())) return [x, z, yaw, tx, tz];
  }
  return null;
}
function fight(map: GameMap, id: VehicleId, job: Job, [x, z, yaw, tx, tz]: Place, level: 'regular'): Result {
  const pair = job.swap ? [job.foe, id] : [id, job.foe], air = getDef(id).kind === 'air', sim = new MatchSim({ era: getDef(id).era, map, weather: fixedWeather('clear', 12), seed: job.k, warmupS: 0 }), w = sim.world, seats = ['a', 'b'];
  seats.forEach((s, i) => { sim.addPlayer(s, s, true, i ? 'red' : 'blue'); w.players.get(s)!.sp = 3000; const e = sim.spawn(s, pair[i]!, air && !hovers(pair[i]!) ? { point: 'air' } : { point: 1 }); if (e) throw new Error(e); });
  const vs = seats.map((s) => w.vehicles.get(w.players.get(s)!.vehicleId!)!), height = Math.max(map.height(x, z), map.height(tx, tz), map.waterLevel) + (hovers(id) ? 45 : 1100);
  ([[x, z, yaw], [tx, tz, yaw + Math.PI]] as const).forEach(([px, pz, a], i) => {
    const v = vs[i]!, speed = air ? v.vel.length() : 0;
    v.pos.set(px, air ? height : map.height(px, pz), pz); v.quat.copy(new Quaternion().setFromAxisAngle(UP, a)); v.vel.set(Math.sin(a) * speed, 0, Math.cos(a) * speed); v.angVel.set(0, 0, 0); v.invulnerableUntil = 0;
    if (air) { v.grounded = false; v.rpm = 1; }
  });
  const brains = seats.map((s, i) => new BotBrain(s, level, job.k * 100 + i)), tally = [[0, 0, 0], [0, 0, 0]], of = (v: number): number[] => tally[v === vs[0]!.id ? 0 : 1]!;
  let n = 0;
  for (; n < LIMIT_S[air ? 'air' : 'ground'] / TICK && vs[0]!.alive && vs[1]!.alive; n++) {
    seats.forEach((s, i) => { if ((n + i) % 3) return; const q = brains[i]!.think(sim, 3 * TICK); sim.setInput(s, q.input); for (const a of q.actions) if (a.type !== 'artillery') sim.act(s, a); });
    sim.step(TICK);
    for (const e of sim.drainEvents()) {
      if (e.t === 'shot' && e.weapon === 0) of(e.vehicleId)[0]!++;
      if (e.t === 'hit' && (air || e.report.shellType !== 'MG') && e.report.shooterId !== e.report.victimId) { const t = of(e.report.shooterId); t[1]!++; if (e.report.outcome === 'pen' || e.report.outcome === 'kill') t[2]!++; }
    }
  }
  const me = job.swap ? 1 : 0, [shots, hits, pens] = tally[me]!, [foeShots, foeHits, foePens] = tally[1 - me]!;
  return { ...job, won: vs[0]!.alive === vs[1]!.alive ? null : vs[me]!.alive, secs: n * TICK, shots: shots!, hits: hits!, pens: pens!, foeShots: foeShots!, foeHits: foeHits!, foePens: foePens! };
}

if (isMainThread) {
  const args = process.argv.slice(2), opt = (k: string, d: string): string => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]!; };
  const n = Number(opt('n', '300')), maps = opt('maps', 'valley,snow,desert').split(',') as MapId[], procs = Math.min(Number(opt('procs', '2')), availableParallelism()), level = opt('level', 'regular'), json = opt('json', ''), [id, foeList] = args as [VehicleId, string];
  if (!foeList) throw new Error('usage: node tools/vehicle/duels.mts <id> <foe>[,<foe>...] [--n 300] [--maps valley,snow,desert] [--procs 2] [--level regular] [--json out.json]');
  const foes = foeList.split(',') as VehicleId[], air = getDef(id).kind === 'air';
  for (const f of foes) if (getDef(f).kind !== getDef(id).kind || getDef(f).era !== getDef(id).era) throw new Error(`${f} and ${id} do not fight each other here`);
  const ranges = hovers(id) ? HELI_M : air ? AIR_M : GROUND_M, rounds = Math.ceil(n / (maps.length * ranges.length * 2)), jobs: Job[] = [], t0 = performance.now();
  for (let k = 1; k <= rounds; k++) for (const foe of foes) for (const map of maps) for (const range of ranges) for (const swap of [false, true]) jobs.push({ map, foe, range, k, swap });
  const rows = (await Promise.all(Array.from({ length: procs }, (_, i) => new Promise<Result[]>((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { id, level, maps, jobs: jobs.filter((_, j) => (j >> 1) % procs === i) } });
    w.on('message', done); w.on('error', fail);
  })))).flat();
  if (json) writeFileSync(json, JSON.stringify(rows));
  const pct = (a: number, b: number): string => `${Math.round((100 * a) / Math.max(1, b))} %`, sum = (r: Result[], k: 'shots' | 'hits' | 'pens' | 'foeShots' | 'foeHits' | 'foePens'): number => r.reduce((s, x) => s + x[k], 0);
  const line = (name: string, r: Result[]): void => {
    const won = r.filter((x) => x.won).length, lost = r.filter((x) => x.won === false).length, p = won / Math.max(1, won + lost), margin = 1.96 * Math.sqrt((p * (1 - p)) / Math.max(1, won + lost));
    console.log(`${name.padEnd(30)} ${String(r.length).padStart(4)} duels, won ${won} lost ${lost} undecided ${r.length - won - lost}: ${Math.round(100 * p)} % +-${Math.round(100 * margin)}, median ${Math.round(r.map((x) => x.secs).sort((a, b) => a - b)[r.length >> 1]!)} s, hits ${pct(sum(r, 'hits'), sum(r, 'shots'))} / ${pct(sum(r, 'foeHits'), sum(r, 'foeShots'))}, through ${pct(sum(r, 'pens'), sum(r, 'hits'))} / ${pct(sum(r, 'foePens'), sum(r, 'foeHits'))}`);
  };
  for (const foe of foes) {
    const mine = rows.filter((r) => r.foe === foe);
    line(`${id} (${getDef(id).cost}) v ${foe} (${getDef(foe).cost})`, mine);
    for (const r of ranges) line(`  ${r} m`, mine.filter((x) => x.range === r));
    for (const m of maps) line(`  ${m}`, mine.filter((x) => x.map === m));
    for (const s of [false, true]) line(`  ${s ? 'second' : 'first'} place`, mine.filter((x) => x.swap === s));
  }
  console.log(`share of wins without the undecided ones, 95 % margin; ${((performance.now() - t0) / 1000).toFixed(0)} s`);
} else {
  const { id, level, maps, jobs } = workerData as { id: VehicleId; level: 'regular'; maps: MapId[]; jobs: Job[] }, built = new Map<MapId, GameMap>(), out: Result[] = [], air = getDef(id).kind === 'air';
  for (const m of maps) built.set(m, await createMap(m, 42));
  for (const j of jobs) { const map = built.get(j.map)!, spot = place(map, j.range, j.k, air); if (spot) out.push(fight(map, id, j, spot, level)); }
  parentPort!.postMessage(out);
}
