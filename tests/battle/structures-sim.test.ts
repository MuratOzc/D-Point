import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { Crater } from '../../src/core/types/state.ts';
import type { MapProp } from '../../src/world/types.ts';
import type { V3, VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { ignite } from '../../src/battle/match/structures.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { classic, defineBuilding, raiseBuildings, type Building, type BuildingShape } from '../../src/world/structures/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, core, field, inputOf, of, run } from '../helpers/match-range.ts';

class Village extends Range {
  readonly buildings: Building[];
  readonly grid: PropGrid;
  readonly craters: Crater[] = [];
  reopened = 0;
  constructor(placed: { shape: BuildingShape; x: number; z: number; yaw?: number }[], extra: Partial<MapProp>[] = []) {
    super();
    for (const e of extra) this.props.push({ id: this.props.length, kind: 'hay', x: 0, y: 0, z: 0, yaw: 0, scale: 1, half: [1, 1, 1], crushT: 3, hp: 0.3, solid: true, variant: 0, ...e });
    this.buildings = raiseBuildings(this.props, placed.map((p) => ({ y: 0, yaw: 0, ...p })));
    this.grid = new PropGrid(this.props);
  }
  override raycastProps(from: Vector3, dir: Vector3, max: number, dead: ReadonlySet<number>, through: boolean | 'soft' = false) {
    const t = this.grid.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, dead, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal() };
  }
  override queryProps(x: number, z: number, r: number, out: MapProp[]) { return this.grid.query(x, z, r, out); }
  override applyCrater(c?: Crater) { if (c) this.craters.push(c); }
  reopen() { this.reopened++; }
}
const battle = (map: Village, seed = 3): MatchSim => {
  const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  sim.addPlayer('r', 'Red', false, 'red');
  return sim;
};
const HOUSE = classic('house', 0, [6, 4.9, 5]);
const standing = (sim: MatchSim, b: Building) => { let n = 0; for (let k = 0; k < b.count; k++) if (!sim.world.destroyed.has(b.first + k)) n++; return n; };
const blast = (sim: MatchSim, at: V3, tntKg: number) => explode(core(sim), new Vector3(...at), { tntKg, surface: 'grass', by: { playerId: 'x', vehicleId: -1, name: 'x', team: 'red', defId: 't34_85', weapon: 'x' }, shell: null, skip: -1, dist: 0 });

test('one tank shell makes a hole a storey high at most, and the house stands', () => {
  const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), b = map.buildings[0], v = field(sim, 'b', 'tiger1', 0, 80, Math.PI);
  const he = getDef('tiger1').weapons[0].ammo.find((a) => a.shell.type === 'HE')!.shell;
  launch(core(sim), { shell: he, by: blameOf(v, 'gun'), pos: new Vector3(2.7, 1.6, 40), vel: new Vector3(0, 0, -800), advance: 0 });
  const ev = run(sim, 4), solid = of(ev, 'prop').map((e) => map.props[e.propId]).filter((p) => p.kind !== 'glass_cell');
  assert.ok(solid.length >= 1 && solid.length <= 14, `${solid.length} solid pieces broke`);
  assert.ok(solid.every((p) => Math.hypot(p.x - 2.7, p.z - 5) < 5), 'the damage is where the shell hit');
  assert.ok(standing(sim, b) > b.count * 0.8);
});

test('solid shot goes in through one wall and out through another, a pistol calibre does not', () => {
  const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), v = field(sim, 'b', 'tiger1', 0, 80, Math.PI), c = core(sim);
  const ap = getDef('tiger1').weapons[0].ammo.find((a) => a.shell.type !== 'HE')!.shell, mg = getDef('tiger1').weapons.find((w) => w.ammo[0].shell.caliberMm < 10)!.ammo[0].shell;
  const leaves = (shell: typeof ap) => {
    const s = launch(c, { shell, by: blameOf(v, 'gun'), pos: new Vector3(-2.7, 1.5, 20), vel: new Vector3(0, 0, -780), advance: 0 }).s;
    run(sim, 0.1);
    return c.shells.has(s.id) && s.pos.z < -6;
  };
  assert.ok(!leaves(mg), 'the bullet stays in the wall');
  assert.ok(leaves(ap), 'the shot leaves at the back');
});

test('a heavy tank drives through a house and slows down, a light one sticks and has to push', () => {
  const drive = (id: VehicleId) => {
    const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), b = map.buildings[0], v = field(sim, 'b', id, 0.6, 24, Math.PI);
    let slowest = 99;
    v.vel.set(0, 0, -8);
    v.trackL = v.trackR = 8;
    run(sim, 9, () => { inputOf(sim, 'b').throttle = 1; if (v.pos.z < 8 && v.pos.z > -8) slowest = Math.min(slowest, -v.vel.z); });
    return { z: v.pos.z, slowest, broke: b.count - standing(sim, b), left: standing(sim, b) };
  };
  const tiger = drive('tiger1'), m18 = drive('m18');
  assert.ok(tiger.z < -12, `the Tiger is through: z ${tiger.z.toFixed(1)}`);
  assert.ok(tiger.slowest < 7 && tiger.slowest > 1, `slowest ${tiger.slowest.toFixed(1)} m/s`);
  assert.ok(tiger.broke > 12, `${tiger.broke} pieces`);
  assert.ok(m18.slowest < 0.3 && m18.z > -6, `the light tank sticks in the wall and is not through: z ${m18.z.toFixed(1)}, slowest ${m18.slowest.toFixed(1)}`);
});

test('a heavy bomb brings the house down in steps, leaves rubble as cover and opens the ground for path finding', () => {
  const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), b = map.buildings[0];
  blast(sim, [2, 0.5, 7], 250);
  const first = b.count - standing(sim, b);
  run(sim, 4);
  const later = b.count - standing(sim, b), mounds = map.craters.filter((c) => c.depth < 0);
  assert.ok(first > 10 && later > first, `${first} at once, ${later} after the collapse`);
  assert.ok(later > b.count * 0.55, `${later} of ${b.count}`);
  assert.ok(mounds.length >= 1 && mounds.every((c) => c.depth >= -1.2 && c.radius >= 2.6), JSON.stringify(mounds));
  assert.deepEqual(sim.world.craters.filter((c) => c.depth < 0), mounds);
  assert.ok(map.reopened >= 1);
});

test('a town in ruins does not use up the craters of the bombs that come after', () => {
  const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), w = sim.world;
  for (let i = 0; i < 260; i++) w.craters.push({ x: 400 + (i % 20) * 9, z: Math.floor(i / 20) * 9, radius: 5, depth: -0.6 });
  blast(sim, [-300, 0, 0], 100);
  blast(sim, [400, 0, 0], 100);
  assert.deepEqual(w.craters.filter((c) => c.depth > 0).map((c) => c.x), [-300, 400]);
});

test('the same battle breaks the same pieces', () => {
  const play = () => {
    const map = new Village([{ shape: HOUSE, x: 0, z: 0, yaw: 0.7 }, { shape: classic('barn', 0, [9, 4.4, 6.2]), x: 26, z: 4 }]), sim = battle(map, 11);
    blast(sim, [6, 1, 5], 12);
    blast(sim, [17, 1, 4], 25);
    run(sim, 5);
    return [...sim.world.destroyed];
  };
  const a = play();
  assert.ok(a.length > 20);
  assert.deepEqual(a, play());
});

test('fire spreads in timber and hay, and what has burned falls', () => {
  const map = new Village([{ shape: classic('barn', 0, [9, 4.4, 6.2]), x: 0, z: 0 }], [{ kind: 'hay', x: 12, z: 0 }]), sim = battle(map), b = map.buildings[0];
  const low = b.shape.cells.findIndex((q) => q.mat === 'timber' && q.part === 'wall');
  ignite(core(sim), b.first + low);
  const ev = run(sim, 80), burnt = of(ev, 'burn');
  assert.ok(burnt.length > 3, `${burnt.length} caught fire`);
  assert.ok(sim.world.destroyed.has(b.first + low));
  assert.ok([...sim.world.burning.keys()].every((id) => !sim.world.destroyed.has(id)), 'nothing burns after it has fallen');
});

test('a new battle starts with whole houses', () => {
  const map = new Village([{ shape: HOUSE, x: 0, z: 0 }]), sim = battle(map), b = map.buildings[0];
  blast(sim, [2, 0.5, 7], 250);
  run(sim, 1);
  sim.restart();
  run(sim, 2);
  assert.equal(standing(sim, b), b.count);
  blast(sim, [2, 0.5, 7], 250);
  run(sim, 4);
  assert.ok(standing(sim, b) < b.count * 0.45, 'and they come down again');
});

test('twelve thousand cells cost next to nothing at rest, and a carpet of bombs stays inside the budget', () => {
  const town = defineBuilding({ name: 'row', size: [16, 12], storeys: 3, wall: 'brick', roof: 'gable', front: { doors: ['door'] } }), placed: { shape: BuildingShape; x: number; z: number }[] = [];
  for (let n = 0; n * town.cells.length < 12_000; n++) placed.push({ shape: town, x: (n % 10) * 26 - 120, z: Math.floor(n / 10) * 24 - 60 });
  const map = new Village(placed), sim = battle(map);
  run(sim, 0.5);
  const cost = (ticks: number, each: (i: number) => void) => {
    let sum = 0, worst = 0;
    for (let i = 0; i < ticks; i++) { const t = performance.now(); each(i); sim.step(TICK); const d = performance.now() - t; sum += d; worst = Math.max(worst, d); sim.drainEvents(); }
    return { mean: sum / ticks, worst };
  };
  const rest = cost(600, () => {}), bombs = cost(600, (i) => { if (i % 12 === 0) blast(sim, [((i * 37) % 240) - 120, 1, ((i * 53) % 200) - 60], 120); });
  console.log(`# ${map.props.length} cells: at rest ${rest.mean.toFixed(3)} ms per tick, 5 bombs a second ${bombs.mean.toFixed(3)} ms, worst ${bombs.worst.toFixed(1)} ms, ${sim.world.destroyed.size} gone`);
  assert.ok(rest.mean < 0.3, `${rest.mean} ms at rest`);
  assert.ok(bombs.mean < 1.5, `${bombs.mean} ms under bombs`);
});
