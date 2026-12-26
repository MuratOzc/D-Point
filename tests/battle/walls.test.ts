import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { Crater } from '../../src/core/types/state.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { MapProp, PropHit } from '../../src/world/types.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { Holes, type Hole } from '../../src/world/structures/holes.ts';
import { createMap } from '../helpers/maps.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { skinTo } from '../../src/world/props/shape.ts';
import { raiseBuildings } from '../../src/world/structures/index.ts';
import { toWorld } from '../../src/world/structures/place.ts';
import { pushT } from '../../src/world/structures/rules.ts';
import type { BuildingShape, Cell } from '../../src/world/structures/types.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, core, field, run } from '../helpers/match-range.ts';

const MAPS: readonly MapId[] = ['city', 'valley', 'snow', 'coast', 'desert'];
const shapes = new Map<string, BuildingShape>();
for (const m of await Promise.all(MAPS.map((id) => createMap(id, 7)))) for (const b of m.buildings ?? []) shapes.set(b.shape.name, b.shape);
const bunker = (s: BuildingShape): boolean => /bunker/.test(s.name);
const thick = (q: Cell) => 2 * Math.min(...q.h);
const walls = (s: BuildingShape) => s.cells.map((q, k) => ({ q, k })).filter(({ q }) => q.part === 'wall' || q.part === 'gable');
const speed = (massT: number, crushT: number) => { for (let v = 0; v < 40; v += 0.1) if (pushT(massT, v) >= crushT) return v * 3.6; return Infinity; };

test('every wall of every building gives way to a vehicle at a speed it reaches there', () => {
  const [light, heavy] = (['centauro', 'm1a2'] as const).map((id) => (getDef(id) as GroundDef).massT) as [number, number], bad: string[] = [];
  let n = 0;
  for (const s of shapes.values()) if (!bunker(s)) for (const { q } of walls(s)) {
    n++;
    const most = q.mat === 'concrete' || thick(q) > 0.69 || q.crushT > 38 ? 66 : 31;
    if (speed(light, q.crushT) > most || speed(heavy, q.crushT) > (most > 31 ? 30 : 7)) bad.push(`${s.name} ${q.name} ${q.mat} ${thick(q).toFixed(2)} m: ${speed(light, q.crushT).toFixed(0)} and ${speed(heavy, q.crushT).toFixed(0)} km/h`);
  }
  assert.ok(n > 5000, `${n} pieces`);
  assert.deepEqual(bad.slice(0, 12), []);
});

class Site extends Range {
  buildings: ReturnType<typeof raiseBuildings>;
  readonly grid: PropGrid;
  readonly cut: Crater[] = [];
  constructor(shape: BuildingShape) { super(); this.buildings = raiseBuildings(this.props, [{ shape, x: 0, y: 0, z: 0, yaw: 0 }]); this.grid = new PropGrid(this.props); }
  override raycastProps(f: Vector3, d: Vector3, max: number, dead: ReadonlySet<number>, through: boolean | 'soft' = false): PropHit | null {
    const t = this.grid.cast(f.x, f.y, f.z, d.x, d.y, d.z, max, dead, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal() };
  }
  override queryProps(x: number, z: number, r: number, out: MapProp[]) { return this.grid.query(x, z, r, out); }
  override applyCrater(c?: Crater) { if (c?.wall) { this.cut.push(c); this.grid.holes.cut(c, this as unknown as Parameters<Holes['cut']>[1]); } }
  holesIn(id: number): readonly Hole[] { return this.grid.holes.in(id); }
  reopen() {}
}
const round = (id: string, type: ShellDef['type']) => getDef(id as Parameters<typeof getDef>[0]).weapons[0].ammo.map((a) => a.shell).find((s, i) => s.type === type || (type === 'AP' && i === 0))!;

test('the first round of a main gun leaves a hole in every wall, and high explosive a wider one', () => {
  const rounds = [['T-34 AP', round('t34_85', 'AP'), 0.2], ['Centauro dart', round('centauro', 'APFSDS'), 0.2], ['T-34 HE', round('t34_85', 'HE'), 0.5]] as const, bad: string[] = [];
  let shots = 0;
  for (const shape of shapes.values()) {
    if (bunker(shape)) continue;
    const kinds = new Map<string, { q: Cell; k: number }>();
    for (const w of walls(shape)) if (w.q.form.t === 'panel' && !w.q.form.holes.length && w.q.h[0] > 0.5 && w.q.h[1] > 0.5 && thick(w.q) < 1.1) { const key = `${w.q.mat} ${thick(w.q).toFixed(1)} ${Math.round(w.q.h[0] * w.q.h[1])}`; if (!kinds.has(key)) kinds.set(key, w); }
    for (const [name, shell, least] of rounds) for (const { q, k } of kinds.values()) {
      const map = new Site(shape), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 });
      sim.addPlayer('b', 'Blue', false, 'blue');
      const v = field(sim, 'b', 'tiger1', 400, 400, 0), { n } = shape.walls[(q.form as { wall: number }).wall], off = Math.min(...q.h) + 0.7, id = map.props[k].id;
      const pos = new Vector3(q.c[0] + n[0] * off, q.c[1], q.c[2] + n[1] * off), into = new Vector3(-n[0], 0, -n[1]);
      if (map.raycastProps(pos, into, 2, sim.world.destroyed)?.prop.id !== id) continue;
      launch(core(sim), { shell, by: blameOf(v, 'gun'), pos, vel: into.clone().multiplyScalar(shell.velocity), advance: 0 });
      run(sim, 0.05);
      shots++;
      const hole = Math.max(0, ...map.cut.filter((c) => c.wall!.id === id).map((c) => c.radius));
      if (!sim.world.destroyed.has(id) && hole < (q.mat === 'concrete' && thick(q) > 0.45 ? Math.min(least, 0.35) : least)) bad.push(`${shape.name} ${q.name} ${q.mat} ${thick(q).toFixed(2)} m, ${name}: ${hole.toFixed(2)} m`);
    }
  }
  assert.ok(shots > 300, `${shots} shots`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${shots}`);
});

test('the first round of a main gun breaks a crater out of everything solid, on its skin, and stays outside; drums are round', () => {
  const rounds = [['T-34 AP', round('t34_85', 'AP')], ['Centauro dart', round('centauro', 'APFSDS')], ['T-34 HE', round('t34_85', 'HE')]] as const, bad: string[] = [], seen = new Set<string>();
  let shots = 0;
  for (const shape of shapes.values()) for (const [k, q] of shape.cells.entries()) {
    if (q.form.t !== 'block' || Math.min(...q.h) < 0.15 || q.h[1] < 0.4) continue;
    const kind = `${q.mat} ${q.form.look} ${q.h.map((h) => h.toFixed(1))}`;
    if (seen.has(kind)) continue;
    seen.add(kind);
    for (const [name, shell] of rounds) {
      const map = new Site(shape), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 }), p = map.props[k]!;
      sim.addPlayer('b', 'Blue', false, 'blue');
      const v = field(sim, 'b', 'tiger1', 400, 400, 0), a = p.yaw + (q.h[0] < q.h[2] ? Math.PI / 2 : 0) + 0.25, into = new Vector3(-Math.sin(a), 0, -Math.cos(a)), pos = new Vector3(p.x, p.y + p.half[1], p.z).addScaledVector(into, -Math.hypot(p.half[0], p.half[2]) - 0.3);
      if (map.raycastProps(pos, into, 20, sim.world.destroyed)?.prop.id !== p.id) continue;
      launch(core(sim), { shell, by: blameOf(v, 'gun'), pos, vel: into.clone().multiplyScalar(shell.velocity), advance: 0 });
      run(sim, 0.05);
      shots++;
      const c = map.cut.find((o) => o.wall!.id === p.id);
      if (sim.world.destroyed.has(p.id)) continue;
      if (!c || c.radius < 0.2) bad.push(`${shape.name} ${kind}, ${name}: ${c?.radius ?? 'nothing'}`);
      else if (Math.abs(skinTo(p, c.x, c.wall!.y, c.z)) > 0.12) bad.push(`${shape.name} ${kind}, ${name}: crater ${skinTo(p, c.x, c.wall!.y, c.z).toFixed(2)} m off the skin`);
      if (map.holesIn(p.id).length) bad.push(`${shape.name} ${kind}: open`);
    }
    const p = new Site(shape).props[k];
    if (p.drum === 'y' && skinTo(p, p.x + p.half[0] * 0.95, p.y + p.half[1], p.z + p.half[2] * 0.95) < 0.2 * p.half[0]) bad.push(`${shape.name} ${kind}: has corners`);
  }
  assert.ok(shots > 60, `${shots} shots`);
  assert.deepEqual(bad.slice(0, 12), [], `${bad.length} of ${shots}`);
});

test('the rubble of a fallen house is ground to stand on, until the next battle', async () => {
  for (const id of ['desert', 'city'] as const) {
    const map = await createMap(id, 7), houses = (map.buildings ?? []).filter((b) => !b.rubble && b.shape.grounds.some((g) => !g.round && g.w > 9 && g.d > 8)).slice(0, 25);
    assert.ok(houses.length > 15, `${id}: ${houses.length} houses`);
    for (const b of houses) {
      const g = b.shape.grounds.find((o) => !o.round && o.w > 9 && o.d > 8)!, [x, z] = toWorld(b, g.x, g.z), from = new Vector3(x, b.y + 3, z);
      assert.ok(Math.abs(map.height(x, z, b.y) - b.y) < 0.01, `${id} ${b.shape.name}: level floor before`);
      map.applyCrater({ x, z, radius: 4.5, depth: -0.9 });
      const h = map.height(x, z, b.y), seen = from.y - map.raycastTerrain(from, new Vector3(0, -1, 0), 10);
      assert.ok(h > b.y + 0.2 && Math.abs(h - seen) < 0.1, `${id} ${b.shape.name}: stands ${(h - b.y).toFixed(2)} m over the floor, the hill is drawn at ${(seen - b.y).toFixed(2)}`);
      map.clearCraters!();
      assert.ok(Math.abs(map.height(x, z, b.y) - b.y) < 0.01, `${id} ${b.shape.name}: level floor afterwards`);
    }
  }
});
