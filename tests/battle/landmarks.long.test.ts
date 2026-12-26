import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3, type Mesh, type MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { MapProp } from '../../src/world/types.ts';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef } from '../../src/content/index.ts';
import { drawShape } from '../../src/view/env/houses/draw.ts';
import { carrier, hang, type Fitting } from '../../src/view/env/houses/fit.ts';
import { FITTED, piecesOf } from '../../src/view/env/houses/fittings.ts';
import { NONE } from '../../src/view/env/houses/shell.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { blameOf } from '../../src/battle/match/core.ts';
import { launch } from '../../src/battle/match/shells.ts';
import { turretHalf } from '../../src/battle/ground/collide.ts';
import { groundSpec } from '../../src/battle/ground/spec.ts';
import { createMap } from '../helpers/maps.ts';
import { PropGrid } from '../../src/world/props/proptree.ts';
import { FITTED_SOLIDS } from '../../src/world/structures/fitted.ts';
import { loosened, raiseBuildings, type Building, type BuildingShape } from '../../src/world/structures/index.ts';
import { fixedWeather } from '../../src/world/weather.ts';
import { Range, core, field, inputOf, run } from '../helpers/match-range.ts';

const DIR = 'public/assets/houses/fit', MOST = [12000, 3000, 500] as const;
Object.assign(globalThis, { self: globalThis });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
async function pieces(name: string): Promise<Fitting[]> {
  const b = readFileSync(`${DIR}/${name}.glb`), g = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, ''), steps: { geometry: Mesh['geometry']; material: MeshStandardMaterial }[][] = [[], [], []];
  g.scene.traverse((o) => { const m = o as Mesh; if (m.isMesh) steps[Number(/_lod(\d)/.exec(m.name + (m.parent?.name ?? ''))![1])].push({ geometry: m.geometry, material: m.material as MeshStandardMaterial }); });
  return piecesOf(steps);
}

let known: Promise<Map<string, BuildingShape>> | undefined;
const shapes = () => known ??= (async () => {
  const out = new Map<string, BuildingShape>();
  for (const id of ['valley', 'city', 'coast', 'desert', 'snow'] as const) for (const b of (await createMap(id, 7)).buildings!) out.set(b.shape.name, b.shape);
  return out;
})();
const solidsOf = (shape: BuildingShape) => shape.cells.flatMap((q, i) => (q.form.t === 'block' && q.form.look === 'fitted' ? [i] : []));

test('ornaments of landmarks stay within 12,000 / 3,000 / 500 triangles and 5 MB together', async () => {
  assert.deepEqual(readdirSync(DIR).map((f) => f.replace('.glb', '')).sort(), [...FITTED].sort());
  assert.ok(readdirSync(DIR).reduce((a, f) => a + statSync(`${DIR}/${f}`).size, 0) < 5e6);
  for (const name of FITTED) {
    const all = await pieces(name);
    MOST.forEach((most, step) => {
      const tris = all.reduce((a, p) => a + p.steps[step].reduce((c, s) => c + s.index.length / 3, 0), 0);
      assert.ok(tris > 0 && tris <= most, `${name} step ${step}: ${tris} triangles, ${most} allowed`);
    });
  }
});

test('every ornament hangs on a wall or roof of a building that stands on a map', async () => {
  const loose: string[] = [], built = await shapes();
  for (const name of FITTED) {
    const shape = built.get(name);
    assert.ok(shape, `${name} stands on no map`);
    const shotAway = ([x, y, z]: Fitting['on']) => shape.lost.some((q) => Math.hypot(q.c[0] - x, q.c[1] - y, q.c[2] - z) < 6);
    for (const p of await pieces(name)) if (carrier(shape, p.on) === NONE && !shotAway(p.on)) loose.push(`${name} ${p.on.join(',')}`);
  }
  assert.deepEqual(loose, []);
});

test('every solid part carries its piece of the model and falls when its hold is gone', async () => {
  const built = await shapes();
  for (const [name, specs] of Object.entries(FITTED_SOLIDS)) {
    const shape = built.get(name)!, solids = solidsOf(shape), models = await pieces(name);
    assert.equal(solids.length, specs.length, name);
    for (const i of solids) {
      const q = shape.cells[i], mine = models.filter((p) => carrier(shape, p.on) === i), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (const p of mine) for (const m of p.steps[0]) m.pos.forEach((v, k) => { lo[k % 3] = Math.min(lo[k % 3], v); hi[k % 3] = Math.max(hi[k % 3], v); });
      const c = Math.abs(Math.cos(q.yaw)), n = Math.abs(Math.sin(q.yaw)), h = [q.h[0] * c + q.h[2] * n, q.h[1], q.h[0] * n + q.h[2] * c];
      for (let k = 0; k < 3; k++) assert.ok(lo[k] < q.c[k] - h[k] + 0.3 && hi[k] > q.c[k] + h[k] - 0.3, `${name} ${q.name}: the model does not fill its box`);
      if (q.c[1] - q.h[1] < 0.3) continue;
      assert.ok(q.sup.length > 0, `${name} ${q.name} hangs on nothing`);
      const alive = new Uint8Array(shape.cells.length).fill(1);
      for (const [j] of q.sup) alive[j] = 0;
      assert.ok(loosened(shape, alive, [0, 0], []).some((l) => l.cell === i), `${name} ${q.name} floats`);
    }
  }
});

test('a building is drawn with its ornaments, and a solid part has no other picture than its model', async () => {
  const built = await shapes();
  for (const name of FITTED) {
    const shape = built.get(name)!, solids = new Set(solidsOf(shape)), drawn = () => drawShape(shape, 'whole').pack().index.length;
    hang(name, []);
    const plain = drawn();
    assert.equal(drawShape({ ...shape, cells: shape.cells.filter((_, i) => !solids.has(i)) }, 'whole').pack().index.length, plain, `${name}: a solid part is drawn as a box`);
    hang(name, await pieces(name));
    assert.ok(drawn() > plain, `${name}: no ornaments`);
    hang(name, []);
  }
});

class Yard extends Range {
  readonly buildings: Building[];
  readonly grid: PropGrid;
  constructor(shape: BuildingShape) { super(); this.buildings = raiseBuildings(this.props, [{ shape, x: 0, y: 0, z: 0, yaw: 0 }]); this.grid = new PropGrid(this.props); }
  override raycastProps(from: Vector3, dir: Vector3, max: number, dead: ReadonlySet<number>, through: boolean | 'soft' = false) {
    const t = this.grid.cast(from.x, from.y, from.z, dir.x, dir.y, dir.z, max, dead, through === 'soft' ? 3 : through ? 1 : 0);
    return t < 0 ? null : { dist: t, out: this.grid.out, prop: this.props[this.grid.hit], normal: this.grid.normal() };
  }
  override queryProps(x: number, z: number, r: number, out: MapProp[]) { return this.grid.query(x, z, r, out); }
}
const HULL_M = 2.4;
const span = (q: MapProp, p: MapProp, a: number) => {
  const f = [Math.sin(a), Math.cos(a)] as const, c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = q.x - p.x, dz = q.z - p.z, along = dx * f[0] + dz * f[1], across = dx * f[1] - dz * f[0];
  const u = Math.abs(f[0] * c - f[1] * s) * q.half[0] + Math.abs(f[0] * s + f[1] * c) * q.half[2], w = Math.abs(f[1] * c + f[0] * s) * q.half[0] + Math.abs(f[1] * s - f[0] * c) * q.half[2];
  return { near: along - u, far: along + u, left: across - w, right: across + w };
};
function approach(map: Yard, p: MapProp, halfW: number, low: number, high: number) {
  let best = { a: 0, before: [] as number[] }, most = -Infinity;
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8, own = span(p, p, a), before: number[] = [];
    let gap = 3;
    for (const q of map.props) {
      if (q === p || !q.solid || q.y > high || q.y + 2 * q.half[1] < low) continue;
      const o = span(q, p, a), ahead = o.near - own.near;
      if (o.right <= -halfW || o.left >= halfW || o.far < -12) continue;
      if (ahead < 0.02) before.push(q.id); else gap = Math.min(gap, ahead);
    }
    const worth = gap - 10 * before.length;
    if (worth > most + 1e-6) { most = worth; best = { a, before }; }
  }
  return best;
}
const yard = (shape: BuildingShape): { map: Yard; sim: MatchSim } => {
  const map = new Yard(shape), sim = new MatchSim({ era: 'ww2', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 });
  sim.addPlayer('b', 'Blue', false, 'blue');
  sim.addPlayer('r', 'Red', false, 'red');
  return { map, sim };
};

test('no tank drives through a solid part: it breaks it and loses speed, or it stands in front of it', async () => {
  const built = await shapes(), stopped: string[] = [], broken: string[] = [];
  for (const name of Object.keys(FITTED_SOLIDS)) for (const i of solidsOf(built.get(name)!)) for (const id of ['m18', 'tiger1'] as VehicleId[]) {
    const { map, sim } = yard(built.get(name)!), p = map.props[map.buildings[0].first + i], def = getDef(id), what = `${id} ${name} ${built.get(name)!.cells[i].name}`;
    if (def.kind !== 'ground' || p.y > HULL_M) continue;
    const spec = groundSpec(def), { a, before: gone } = approach(map, p, spec.halfW, 0.5, HULL_M);
    for (const q of gone) sim.world.destroyed.add(q);
    const back = spec.halfL + 1.5 - span(p, p, a).near, v = field(sim, 'b', id, p.x - Math.sin(a) * back, p.z - Math.cos(a) * back, a), speed = () => v.vel.x * Math.sin(a) + v.vel.z * Math.cos(a), dead = sim.world.destroyed;
    v.vel.set(Math.sin(a) * 6, 0, Math.cos(a) * 6);
    v.trackL = v.trackR = 6;
    const front = p.y < spec.deck ? spec.halfL : def.turret.pivot[2] + turretHalf(def);
    let before = 6, after = NaN, deepest = 0;
    run(sim, 1.5, () => {
      inputOf(sim, 'b').throttle = 1;
      const into = (v.pos.x - p.x) * Math.sin(a) + (v.pos.z - p.z) * Math.cos(a) + front - span(p, p, a).near;
      if (dead.has(p.id)) { after = speed(); return true; }
      before = speed();
      deepest = Math.max(deepest, into);
      return false;
    });
    assert.ok(deepest < 0.7, `${what}: the hull is ${deepest.toFixed(2)} m inside`);
    if (dead.has(p.id)) { broken.push(what); assert.ok(after < before, `${what}: ${before.toFixed(2)} -> ${after.toFixed(2)} m/s`); }
    else { stopped.push(what); assert.ok(speed() < 1.5, `${what}: still drives at ${speed().toFixed(1)} m/s`); }
  }
  assert.ok(stopped.some((w) => w.startsWith('m18')) && broken.some((w) => w.startsWith('tiger1')) && broken.some((w) => w.startsWith('m18')), `${stopped.length} stopped, ${broken.length} broken`);
});

test('a shell hits a solid part, and a few of them break it', async () => {
  const built = await shapes(), he = getDef('tiger1').weapons[0].ammo.find((a) => a.shell.type === 'HE')!.shell;
  for (const name of Object.keys(FITTED_SOLIDS)) for (const i of solidsOf(built.get(name)!)) {
    const { map, sim } = yard(built.get(name)!), p = map.props[map.buildings[0].first + i], y = p.y + p.half[1], { a, before } = approach(map, p, 0.05, y - 0.05, y + 0.05), what = `${name} ${built.get(name)!.cells[i].name}`;
    for (const q of before) sim.world.destroyed.add(q);
    const dir = new Vector3(Math.sin(a), 0, Math.cos(a)), from = new Vector3(p.x, y, p.z).addScaledVector(dir, -9), by = blameOf(field(sim, 'r', 'tiger1', 200, 200, 0), 'gun');
    assert.equal(map.raycastProps(from, dir, 20, sim.world.destroyed)?.prop.id, p.id, what);
    for (let n = 0; n < 6 && !sim.world.destroyed.has(p.id); n++) { launch(core(sim), { shell: he, by, pos: from.clone(), vel: dir.clone().multiplyScalar(700), advance: 0 }); run(sim, 0.1); }
    assert.ok(sim.world.destroyed.has(p.id), `${what} takes every shell`);
  }
});
