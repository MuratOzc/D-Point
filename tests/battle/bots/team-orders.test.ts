import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GroundDef } from '../../../src/core/types/vehicles.ts';
import type { Team, VehicleId } from '../../../src/core/types/ids.ts';
import { getDef } from '../../../src/content/index.ts';
import { BotBrain } from '../../../src/battle/bots/index.ts';
import { Orders, type Crew, type Order } from '../../../src/battle/bots/orders.ts';
import { TICK, type MatchSim } from '../../../src/battle/match/index.ts';
import { field, make } from '../../helpers/match-range.ts';

interface Side { sim: MatchSim; orders: Orders; crews: Crew[]; plan: () => Order[]; }
function side(ids: readonly VehicleId[], team: Team = 'blue', at = 1200): Side {
  const { sim } = make('ww2'), w = sim.world, orders = new Orders(team, w), s = team === 'blue' ? 1 : -1;
  const crews = ids.map((id, i): Crew => {
    sim.addPlayer(`c${i}`, `C ${i}`, true, team);
    const crew: Crew = { v: field(sim, `c${i}`, id, ((i - (ids.length - 1) / 2) * 60 + i * i) * s, at * s, team === 'blue' ? Math.PI : 0), def: getDef(id) as GroundDef, order: null };
    orders.crews.set(`c${i}`, crew);
    return crew;
  });
  return { sim, orders, crews, plan: () => { w.time += 2; orders.update(crews.map((c) => c.v).filter((v) => v.alive)); return crews.map((c) => c.order!); } };
}
const own = (sim: MatchSim, ...owners: (Team | null)[]) => owners.forEach((o, i) => { const z = sim.world.zones[i]; z.owner = o; z.control = o === 'blue' ? 1 : o ? -1 : 0; });
const takers = (l: Order[]) => l.filter((o) => o.job === 'take').length;
const MIXED: VehicleId[] = ['puma', 'stug3g', 'tiger1', 'jagdpanther', 'panzer4h', 'brummbar', 'panther_g', 'puma'];

test('fast crews go for the empty sites, one to each, while fixed guns cover', () => {
  const { crews, plan } = side(MIXED), orders = plan();
  const of = (id: VehicleId): Order[] => orders.filter((_, i) => crews[i]!.def.id === id);
  assert.ok(of('puma').every((o) => o.job === 'take') && new Set(of('puma').map((o) => o.site)).size === 2, JSON.stringify(of('puma')));
  assert.equal(new Set(orders.filter((o) => o.job === 'take').map((o) => o.site)).size, 3);
  for (const id of ['stug3g', 'jagdpanther', 'brummbar'] as const) assert.equal(of(id)[0]!.job, 'cover', id);
});

test('fixed guns go in themselves when nobody else is there', () => {
  const orders = side(['stug3g', 'brummbar', 'jagdpanther', 'stug3g', 'su100']).plan();
  assert.equal(new Set(orders.filter((o) => o.job === 'take').map((o) => o.site)).size, 3, JSON.stringify(orders));
});

test('the side that holds fewer sites sends more crews in than the one that holds more', () => {
  const s = side(MIXED);
  own(s.sim, 'red', 'red', 'blue');
  const behind = takers(s.plan());
  own(s.sim, 'blue', 'blue', 'red');
  const ahead = takers(s.plan());
  assert.ok(behind > ahead && ahead >= 2 && behind < MIXED.length, `${behind} behind, ${ahead} ahead`);
});

test('nobody drives alone into guns that are known; when they are forgotten the way is free', () => {
  const s = side(['tiger1', 'panther_g', 'panzer4h', 'panzer4h'], 'blue', 1600);
  own(s.sim, 'blue', 'red', 'blue');
  const foes = [0, 1, 2].map((i) => { s.sim.addPlayer(`f${i}`, `F ${i}`, false, 'red'); return field(s.sim, `f${i}`, 'm26', i * 30, -40, 0); });
  for (const f of foes) s.orders.sight(f.id, f.pos);
  const there = (l: Order[]) => l.filter((o) => o.job === 'take' && o.site === 1);
  assert.ok(there(s.plan()).length > 0 && there(s.plan()).every((o) => o.wait));
  s.crews.forEach((c, i) => c.v.pos.set(i * 20, 0, 400));
  assert.ok(there(s.plan()).every((o) => !o.wait), 'four at hand against three');
  s.crews.forEach((c, i) => c.v.pos.set(i * 20, 0, 1600));
  s.sim.world.time += 60;
  assert.ok(there(s.plan()).every((o) => !o.wait));
});

test('crews that wait for each other at a distance go in together once they are enough', () => {
  const s = side(['tiger1', 'panther_g', 'panzer4h', 'panzer4h'], 'blue', 1600);
  own(s.sim, 'blue', 'red', 'blue');
  const foes = [0, 1].map((i) => { s.sim.addPlayer(`f${i}`, `F ${i}`, false, 'red'); return field(s.sim, `f${i}`, 'm26', i * 30, -40, 0); });
  const plan = (): Order[] => { for (const f of foes) s.orders.sight(f.id, f.pos); return s.plan().filter((o) => o.job === 'take' && o.site === 1); };
  assert.ok(plan().length >= 2 && plan().every((o) => o.wait));
  s.crews.forEach((c, i) => c.v.pos.set(i * 60, 0, 900));
  assert.ok(plan().every((o) => !o.wait));
});

test('both sides get the same orders from the same place', () => {
  const plain = (l: Order[]): string => JSON.stringify(l.map((o) => [o.job, Math.abs(o.site - 1), o.wait]));
  assert.equal(plain(side(MIXED, 'blue').plan()), plain(side(MIXED, 'red').plan()));
});

test('four assault guns alone take empty sites', (t) => {
  const { sim } = make('ww2'), w = sim.world, ids = ['stug3g', 'brummbar', 'stug3g', 'jagdpanther'] as const;
  const brains = ids.map((id, i) => { sim.addPlayer(`g${i}`, `G ${i}`, true, 'blue'); field(sim, `g${i}`, id, i * 40 - 60, 700, Math.PI); return new BotBrain(`g${i}`, 'regular', 20 + i); });
  sim.addPlayer('r', 'Red', false, 'red');
  let at = -1;
  for (let n = 0; n < 300 / TICK && at < 0; n++) {
    if (n % 3 === 0) for (const b of brains) { const r = b.think(sim, 3 * TICK); sim.setInput(b.playerId, r.input); }
    sim.step(TICK);
    if (w.zones.every((z) => z.owner === 'blue')) at = w.time;
  }
  t.diagnostic(`all three after ${at.toFixed(0)} s`);
  assert.ok(at > 0, w.zones.map((z) => `${z.id} ${z.owner}`).join());
});
