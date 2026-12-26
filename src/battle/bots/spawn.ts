import type { Rng } from '../../core/math.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { VehicleClass, VehicleId } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { enlisted, getDef, isSled, nukeCarrier, startsForward } from '../../content/index.ts';
import type { MatchSim } from '../match/index.ts';
import { loadout, mainGun, needsStores } from '../match/loadout.ts';
import { spawnCost } from '../match/spawn.ts';
import { foe, type Board } from './board.ts';
import type { Difficulty } from './skill.ts';

export interface SpawnMemory { lastId: VehicleId | null; airLosses: number; favourite: number; saves: 'fighter' | 'attacker' | 'bomber' | 'helicopter' | null; }
export interface SpawnPick { defId: VehicleId; opts: SpawnOptions; }
const AIR_CAP = 3, FEW = 4, FEW_FLY = 0.3;

export function pickSpawn(sim: MatchSim, board: Board, playerId: string, difficulty: Difficulty, rng: Rng, mem: SpawnMemory): SpawnPick {
  const w = sim.world, p = w.players.get(playerId)!, list = enlisted(w, p.team), ground = list.filter((d) => d.kind === 'ground' && !isSled(d)), mates = [...w.vehicles.values()].filter((v) => v.alive && v.team === p.team);
  const count = (f: (d: VehicleDef) => boolean) => mates.reduce((n, v) => n + (f(getDef(v.defId)) ? 1 : 0), 0);
  const ofClass = (cls: VehicleClass) => count((d) => d.cls === cls);
  const affordable = (id: VehicleId, stores: 'guns' | 'full' = 'full', point: 'air' | 'runway' = 'runway') => spawnCost(getDef(id), { point: startsForward(getDef(id)) ? 1 : point, stores }, p) <= p.sp;

  if (w.phase === 'warmup') { mem.airLosses = 0; mem.saves = null; }
  if (p.nukeReady && !p.nukeUsed && difficulty === 'veteran' && rng.chance(0.4)) return { defId: nukeCarrier(w, p.team), opts: { point: 'air', nuke: true } };

  const point = () => {
    let best = 1, score = -1e9;
    sim.map.spawns[p.team].ground.forEach((s, i) => {
      let v = rng.next() * 0.9;
      for (const m of mates) if (Math.hypot(m.pos.x - s.x, m.pos.z - s.z) < 90) v -= 0.35;
      if (v > score) { score = v; best = i; }
    });
    return best;
  };
  const load = difficulty === 'recruit' ? rng.range(0.7, 1) : rng.range(0.5, 0.75);
  const groundOpts = (id: VehicleId): SpawnOptions => { const d = getDef(id); return { point: point(), ammo: loadout(d, {})[mainGun(d)].map((n) => Math.max(1, Math.round(n * load))) }; };

  if (w.sleds) {
    const ids = list.map((d) => d.id), can = ids.filter((id) => affordable(id)), id = can.length ? rng.pick(can) : ids[0];
    return { defId: id, opts: groundOpts(id) };
  }

  const enemyAir = board.air[foe(p.team)], flak = ofClass('spaa'), planes = count((d) => d.kind === 'air');
  const spaas = ground.filter((d) => d.cls === 'spaa' && affordable(d.id)).map((d) => d.id), spaa = spaas.length > 1 ? rng.pick(spaas) : spaas[0];
  if (spaa && ((flak === 0 && enemyAir.length > 0 && rng.chance(0.5)) || (flak === 1 && enemyAir.length > 2 && rng.chance(0.15)))) return { defId: spaa, opts: { point: point() } };

  const want = w.phase === 'warmup' ? 1.2 : enemyAir.length >= planes ? 2.6 : 1.8;
  let crowd = 0;
  for (const q of w.players.values()) if (q.team === p.team) crowd++;
  if (planes < Math.min(Math.max(AIR_CAP, crowd * 0.2), Math.max(1, crowd * 0.3)) && mem.airLosses < 4 && rng.chance((want - planes) * 0.3 * (crowd < FEW ? FEW_FLY : 1))) {
    let best: VehicleId | null = null, score = -1e9;
    for (const d of list) {
      const { id } = d;
      if (d.kind !== 'air' || !affordable(id, d.cls === 'fighter' ? 'guns' : 'full') || (difficulty === 'cook' && d.cls !== 'fighter')) continue;
      const s = rng.next() * 1.3 - ofClass(d.cls) * 0.8 - count((x) => x.id === id) * 0.5 + (d.cls === 'fighter' ? enemyAir.length * 0.35 : d.cls === 'attacker' || d.cls === 'helicopter' ? 0.25 : 0.3) + (d.cls === mem.saves ? 0.6 : 0);
      if (s > score) { score = s; best = id; }
    }
    if (best) {
      const d = getDef(best), light = d.kind === 'air' && !d.rotor && !needsStores(d) && (difficulty === 'cook' || !affordable(best) || (d.cls === 'fighter' && enemyAir.length > 0));
      mem.saves = null;
      if (startsForward(d)) return { defId: best, opts: { point: point(), stores: 'full' } };
      const stores = light ? 'guns' : 'full';
      return { defId: best, opts: { point: affordable(best, stores, 'air') ? 'air' : 'runway', stores } };
    }
  }
  if (!mem.saves && w.phase === 'battle' && mem.airLosses < 4 && rng.chance(0.45)) mem.saves = rng.pick(list.some((d) => d.cls === 'helicopter') ? (['fighter', 'attacker', 'helicopter', 'bomber'] as const) : (['fighter', 'attacker', 'attacker', 'bomber'] as const));

  const dearest = Math.max(...ground.map((d) => d.cost)), types = (cls: VehicleClass) => ground.filter((d) => d.cls === cls).length;
  let best: VehicleId | null = null, score = -1e9;
  ground.forEach((d, i) => {
    const { id } = d;
    if (d.cls === 'spaa' || !affordable(id)) return;
    let s = rng.next() * 1.2 - count((x) => x.id === id) * 0.5 - (ofClass(d.cls) / types(d.cls)) * 0.3 + (d.cost / dearest) * 0.6;
    if (i === mem.favourite % ground.length) s += 0.5;
    if (id === mem.lastId) s -= 0.3;
    if (s > score) { score = s; best = id; }
  });
  best ??= ground.reduce((a, b) => (a.cost <= b.cost ? a : b)).id;
  return { defId: best, opts: groundOpts(best) };
}
