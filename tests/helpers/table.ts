import { Vector3 } from 'three';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { MapId, VehicleId } from '../../src/core/types/ids.ts';
import type { SpawnOptions } from '../../src/core/types/input.ts';
import type { VehicleState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { parseClientMsg, type ServerMsg } from '../../src/net/protocol.ts';
import { TICK, type MatchSim } from '../../src/battle/match/index.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { Room } from '../../server/room.ts';
import { printOf } from './maps.ts';
import { until } from './netkit.ts';

export const UP = new Vector3(0, 1, 0);
export interface Table { room: Room; sim: MatchSim; told: ServerMsg[][]; tick(s: number): void; spawn(i: number, def: VehicleId, opts?: Partial<SpawnOptions>): string | null; tank(i: number): VehicleState; }
export async function table(n: number, era: 'ww2' | 'modern' = 'ww2', map: MapId | null = 'valley'): Promise<Table> {
  const told: ServerMsg[][] = Array.from({ length: n }, () => []);
  const room = new Room({ id: 'test', name: 'Test', official: true, private: false, era, max: 8, map, first: 'valley', origin: null, warmupS: 0 }, {
    send: (cids, d) => { for (const c of cids) if (typeof d === 'string') told[c - 1].push(JSON.parse(d) as ServerMsg); }, drop: () => {}, info: () => {},
  });
  told.forEach((_, i) => room.join(i + 1, `P${i}`, null, 40, `ip${i}`));
  await until('the map', () => room.sim);
  told.forEach((_, i) => room.message(i + 1, { t: 'ready', match: 1, map: printOf(room.sim!.map.id) }));
  const sim = room.sim!, tank = (i: number) => sim.world.vehicles.get(sim.world.players.get(`p${i + 1}`)!.vehicleId!)!;
  for (const p of sim.world.players.values()) p.sp = 5000;
  return {
    room, sim, told, tank, tick: (s) => { for (let i = 0; i < Math.round(s / TICK); i++) room.tick(); },
    spawn: (i, def, opts = {}) => {
      told[i]!.length = 0;
      const m = parseClientMsg(JSON.stringify({ t: 'spawn', req: 1, def, opts: { point: getDef(def).kind === 'air' ? 'air' : 1, ...opts } }));
      if (!m) return 'not understood';
      room.message(i + 1, m);
      const no = told[i]!.find((x) => x.t === 'spawnFail');
      return no?.t === 'spawnFail' ? no.reason : null;
    },
  };
}
export function plain(sim: MatchSim, props: MapProp[]): void {
  const grid = new PropGrid(props);
  Object.assign(sim.map, {
    height: () => 10, normal: (_x: number, _z: number, out: Vector3) => out.copy(UP), raycastTerrain: () => -1,
    queryProps: (x: number, z: number, r: number, out: MapProp[]) => grid.query(x, z, r, out),
  } satisfies Partial<BattleMap>);
}
export const block = (id: number, x: number, z: number, hx: number, hz: number, more: Partial<MapProp> = {}): MapProp => ({
  id, kind: 'concrete_cell', x, y: 10, z, yaw: 0, scale: 1, half: [hx, 3, hz], crushT: Infinity, hp: 50, solid: true, variant: 0, part: { of: 0, cell: id }, ...more,
});
