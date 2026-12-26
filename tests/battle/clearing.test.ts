import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import type { PropHit, PropKind } from '../../src/world/types.ts';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import { getDef } from '../../src/content/index.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { PLANTS, type PlantKind } from '../../src/world/props/plants.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, aimAt, core, field, inputOf, of, run } from '../helpers/match-range.ts';

class Glade extends Range {
  private readonly grid: PropGrid;
  constructor(plants: readonly [kind: PlantKind, z: number, scale: number][]) {
    super();
    plants.forEach(([kind, z, scale], id) => { Object.assign(this.add(kind, 0, z, PLANTS[kind].half.map((h) => h * scale) as [number, number, number], 1, PLANTS[kind].crushT), { id, scale }); });
    this.grid = new PropGrid(this.props);
  }
  override raycastProps(from: Vector3, dir: Vector3, max: number, dead: ReadonlySet<number>, through: boolean | 'soft' = false): PropHit | null {
    const t = this.grid.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, dead, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal(), leaves: this.grid.leaves };
  }
}
const TREES = (Object.keys(PLANTS) as PlantKind[]).filter((k) => PLANTS[k].crown);
const stage = (map: Glade): MatchSim => { const sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 }); sim.addPlayer('b', 'B', false, 'blue'); return sim; };

test('the coaxial machine gun fells every tree quickly, whether it hits the trunk or the branches', () => {
  for (const kind of TREES) for (const scale of [0.9, 1.34]) for (const leaves of [false, true]) {
    const map = new Glade([[kind, 0, scale]]), sim = stage(map), v = field(sim, 'b', 'tiger1', 0, -150, 0), [r, lo, hi] = PLANTS[kind].crown!;
    const at = leaves ? new Vector3(0.45 * r * scale, ((lo + hi) / 2) * scale, 0) : new Vector3(0, 1.6, 0);
    run(sim, 3, () => { aimAt(sim, v, at, 0.0007); });
    inputOf(sim, 'b').fireSecondary = true;
    let from = -1, took = Infinity;
    run(sim, 5, (_, ev) => { aimAt(sim, v, at, 0.0007); if (from < 0 && ev.some((e) => e.t === 'shot')) from = sim.world.time; if (sim.world.destroyed.has(0)) { took = sim.world.time - from; return true; } });
    assert.ok(took > 0.2 && took < 2.5, `${kind} x ${scale}, ${leaves ? 'branches' : 'trunk'}: ${took.toFixed(2)} s`);
  }
});

test('a bullet wears every crown it flies through once, and a big shell in the leaves alone does not fell a tree', () => {
  const kinds: PropKind[] = ['birch', 'oak', 'pine'], map = new Glade([['birch', 0, 1], ['oak', 12, 1], ['pine', 24, 1]]), sim = stage(map), v = field(sim, 'b', 'tiger1', 0, -150, 0), c = core(sim);
  const shoot = (shell: ShellDef) => { launch(c, { shell, by: blameOf(v, 'x'), pos: new Vector3(1.2, 8.5, -40), vel: new Vector3(0, 0, shell.velocity), advance: 0 }); run(sim, 0.4); };
  const [bullet, ap] = [getDef('tiger1').weapons[1].ammo[0].shell, getDef('tiger1').weapons[0].ammo[0].shell];
  shoot(bullet);
  const once = kinds.map((_, i) => c.wear.get(i)!);
  assert.ok(once.every((w) => w > 0.05 && w < 0.34), once.join());
  shoot(bullet);
  kinds.forEach((k, i) => assert.ok(Math.abs(c.wear.get(i)! - 2 * once[i]) < 0.02, `${k}: ${once[i]} and ${c.wear.get(i)}`));
  shoot(ap);
  assert.equal(sim.world.destroyed.size, 0);
  shoot(ap); shoot(ap);
  assert.equal(sim.world.destroyed.size, 3);
  assert.equal(of(run(sim, 0.1), 'prop').length, 0);
});
