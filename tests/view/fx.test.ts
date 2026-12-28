import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DirectionalLight, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { ShellDef } from '../../src/core/types/weapons.ts';
import type { SimEvent, SurfaceKind } from '../../src/core/types/events.ts';
import type { VehicleState, WorldState } from '../../src/core/types/state.ts';
import { getDef } from '../../src/content/index.ts';
import { air } from '../../src/view/env/air.ts';
import { QUALITY } from '../../src/view/gpu/quality.ts';
import { TILES } from '../../src/view/fx/bake.ts';
import { cave, crumble, thud, trickle } from '../../src/view/fx/calls.ts';
import { FxSystem } from '../../src/view/fx/index.ts';
import { blastSize, nukeAt, shockArrival } from '../../src/battle/explosions.ts';
import { weathered } from '../../src/view/fx/stage.ts';
import type { GameMap } from '../../src/world/map.ts';
import { makeVehicle } from '../helpers/dynamics.ts';

const SURFACES = Object.keys(weathered(0, 0)) as SurfaceKind[], UP: [number, number, number] = [0, 1, 0], STEP = 1 / 30;
const flat = (surface: SurfaceKind) => ({ height: () => 0, waterLevel: surface === 'water' ? 0.2 : -1, size: 1, surface: () => surface, props: [], zones: [], normal: (_x: number, _z: number, o: Vector3) => o.set(0, 1, 0) }) as unknown as GameMap;
const world = () => ({ time: 0, weather: { wind: [4, -2] }, vehicles: new Map(), players: new Map(), shells: new Map(), smokes: [], destroyed: new Set(), burning: new Map(), craters: [] }) as unknown as WorldState;
const shell = (caliberMm: number, tntKg: number) => ({ id: 't', name: 't', type: 'APHE', caliberMm, tntKg, massKg: 1, velocity: 800, tracer: true, drag: 0 }) as unknown as ShellDef;

function stage(surface: SurfaceKind) {
  const fx = new FxSystem(flat(surface), QUALITY.high), camera = new PerspectiveCamera(60, 16 / 9, 0.1, 9000), w = world(), sun = new Vector3(0.4, 0.8, 0.3).normalize();
  camera.position.set(0, 4, 30);
  camera.updateMatrixWorld();
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += STEP) { w.time += STEP; fx.update(STEP, camera, w, new Map(), sun); each?.(); } };
  run(STEP);
  return { fx, w, run, camera, fire: (e: SimEvent) => fx.onEvent(e, w, new Map()) };
}
const live = (fx: FxSystem) => (fx.stage.sp as unknown as { d: Float32Array }).d.subarray(0, fx.stage.sp.count * 48);

test('a kill cam that hides older smoke draws the fire of its own shot in every picture', () => {
  const { fx, w, camera, fire } = stage('dirt'), { sp } = fx.stage, sun = new Vector3(0, 1, 0), drawn = (gaps: typeof sp.gaps) => { sp.gaps = gaps; sp.build(camera); return sp.drawn; };
  fire({ t: 'explosion', pos: [0, 1, 0], tntKg: 5, surface: 'dirt' });
  let ran = 0, most = 0;
  for (let i = 0; i < 240; i++) {
    const dt = 0.25 / (55 + (i % 11));
    ran += dt;
    fx.update(dt, camera, w, new Map(), sun);
    const all = drawn([]);
    most = Math.max(most, all);
    assert.equal(drawn([{ x: 0, z: 0, r: 24, age: ran }]), all, `picture ${i}`);
    assert.ok(all < 10 || drawn([{ x: 0, z: 0, r: 24, age: ran - 0.01 }]) < all, `older smoke stays hidden in picture ${i}`);
  }
  assert.ok(most > 20, `${most} puffs`);
});
test('the shock front reaches a point when it is said to', () => {
  for (const d of [300, 1200, 2900, 6000]) assert.ok(Math.abs(nukeAt(shockArrival(d)).shockM - d) < 1, `${d} m: ${nukeAt(shockArrival(d)).shockM}`);
  assert.equal(shockArrival(0), 0);
});
test('the nuclear cloud only ever climbs and widens, and its frame holds it', () => {
  let was = nukeAt(0);
  for (let t = 0.1; t < 480; t += 0.1) {
    const n = nukeAt(t);
    assert.ok(n.heightM >= was.heightM && n.ringM >= was.ringM && n.shockM > was.shockM, `at ${t.toFixed(1)} s`);
    assert.ok(n.topM > n.heightM && n.halfM > n.ringM);
    was = n;
  }
  assert.ok(was.topM > 2500 && was.topM < 4000, `${was.topM} m`);
});
test('more explosive makes a bigger, longer blast', () => {
  const sizes = [0.1, 1, 10, 250, 1000].map((k) => blastSize(k));
  for (let i = 1; i < sizes.length; i++) for (const k of ['fireM', 'columnM', 'dustM', 'fireS', 'riseS'] as const) assert.ok(sizes[i][k] > sizes[i - 1][k], `${k} at step ${i}`);
  assert.ok(blastSize(10, 'water').columnM > blastSize(10).columnM && blastSize(10, 'air').columnM < blastSize(10).columnM);
});
test('rain binds the dust, snow turns open ground white and leaves walls alone', () => {
  const dry = weathered(0, 0), wet = weathered(1, 0), snow = weathered(0, 1);
  assert.ok(wet.dirt.loose < dry.dirt.loose * 0.3 && wet.dirt.soil[0] < dry.dirt.soil[0]);
  for (const k of ['dirt', 'grass', 'road', 'rock', 'sand'] as const) assert.ok(snow[k].dust[2] > 0.8 && snow[k].below === 'dirt', k);
  assert.deepEqual(snow.brick, dry.brick);
  assert.deepEqual(wet.water, dry.water);
});
test('the films lie end to end and the sheets have room for them', () => {
  let at = 0;
  for (const [name, t] of Object.entries(TILES)) { assert.equal(t.at, at, name); at += t.n; }
  assert.ok(at <= 256);
  for (const name of ['right', 'top', 'front', 'left', 'under', 'behind', 'heat', 'alpha', 'flow']) {
    const b = readFileSync(new URL(`../../public/assets/fx/${name}.webp`, import.meta.url)), lossy = b.subarray(12, 16).toString() === 'VP8 ';
    assert.ok(lossy, `${name}: ${b.subarray(12, 16)}`);
    assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], name === 'flow' ? [2048, 1024] : [4096, 4096], name);
  }
});
for (const surface of SURFACES) test(`explosions and hits on ${surface} stay finite, within the pool, and clear away`, () => {
  const { fx, run, fire } = stage(surface);
  for (const tntKg of [0.02, 0.6, 5, 250]) fire({ t: 'explosion', pos: [tntKg % 7, 0, 0], tntKg, surface });
  for (const [mm, tnt] of [[7.6, 0], [30, 0.02], [120, 0.1]]) fire({ t: 'impact', pos: [2, 0, 1], normal: UP, surface, shell: shell(mm, tnt), dir: [0.6, -0.3, 0.7] } as SimEvent);
  let most = 0;
  run(8, () => { most = Math.max(most, fx.stage.sp.count); });
  const d = live(fx);
  assert.ok(most > 40 && most <= fx.stage.sp.max, `${most} sprites`);
  assert.ok(d.every(Number.isFinite), 'a sprite is not finite');
  run(42);
  assert.equal(fx.stage.sp.count, 0, `${fx.stage.sp.count} sprites never end`);
});
test('a shell in snow throws white snow and the dark earth below it', (t) => {
  t.after(() => { air.cover = 0; });
  air.cover = 1;
  const { fx, run, fire } = stage('grass'), sp = fx.stage.sp, seen: number[] = [], rgb = sp.rgb.bind(sp);
  sp.rgb = (r, g, b, j) => { seen.push((r + g + b) / 3); return rgb(r, g, b, j); };
  fire({ t: 'explosion', pos: [0, 0, 0], tntKg: 5, surface: 'grass' });
  run(0.1);
  assert.ok(seen.some((k) => k > 0.7 && k < 1), 'no snow');
  assert.ok(seen.filter((k) => k < 0.2).length > 5, 'no earth');
});
test('cloud over the sun darkens the effects as it darkens the ground', (t) => {
  const was = air.sun.clone();
  t.after(() => { air.sun.copy(was); });
  const { fx, run } = stage('grass'), u = (fx as unknown as { u: { uSunCol: { value: Vector3 } } }).u;
  new Scene().add(new DirectionalLight(0xffffff, 5), fx.group);
  air.sun.setRGB(4, 4, 4);
  run(0.1);
  const clear = u.uSunCol.value.x;
  air.sun.setRGB(0.06, 0.06, 0.06);
  run(0.1);
  assert.ok(clear > 1 && u.uSunCol.value.x < clear * 0.05, `${clear} then ${u.uSunCol.value.x}`);
});
test('a fast gun beside your own eye does not flood the cockpit with light', () => {
  const flash = (mine: boolean) => {
    const { fx, w } = stage('grass'), def = getDef('f16c'), gun = def.weapons.findIndex((k) => k.kind === 'autocannon' || k.kind === 'mg');
    w.vehicles.set(5, { id: 5, defId: 'f16c', pos: new Vector3(0, 4, 32), vel: new Vector3() } as unknown as VehicleState);
    w.players.set('local', { id: 'local', vehicleId: mine ? 5 : 6 } as never);
    let sum = 0;
    for (let i = 0; i < 60; i++) {
      for (let k = 0; k < 3; k++) fx.onEvent({ t: 'shot', vehicleId: 5, weapon: gun, shell: { ...shell(20, 0.01), type: 'APCR' }, pos: [1, 4, 28], dir: [0, 0, -1] } as SimEvent, w, new Map());
      fx.stage.li.update(STEP);
      sum += fx.stage.li.lights.reduce((a, l) => a + l.intensity, 0);
    }
    return sum / 60;
  };
  assert.ok(flash(true) < flash(false) * 0.2, `${flash(true)} against ${flash(false)}`);
});
test('falling buildings throw dust through the calls others make', () => {
  const { fx, run } = stage('concrete');
  const box = { x: 0, y: 3, z: 0, half: [5, 3, 4] as [number, number, number], yaw: 0.4 };
  crumble('brick', box, [1, 0, 0], 1);
  thud('concrete', 3, 0, 0, 2, 12);
  trickle('brick', 0, 5, 0, 2);
  cave('brick', box, 3);
  run(1.5);
  assert.ok(fx.stage.sp.count > 30, `${fx.stage.sp.count} sprites`);
  assert.ok(live(fx).every(Number.isFinite));
});
test('a far blast is felt when its sound arrives, not before', () => {
  const { fx, run, fire } = stage('dirt');
  fire({ t: 'explosion', pos: [0, 0, -650], tntKg: 500, surface: 'dirt' });
  run(1.6);
  const early = fx.shake;
  run(1);
  assert.ok(early < 0.004, `${early} m before the sound`);
  assert.ok(fx.shake > early, `${fx.shake} m after it`);
});
test('the bomb blinds, shakes when the front passes, and is over after minutes', () => {
  const { fx, run, fire } = stage('grass');
  fire({ t: 'nuke', stage: 'detonated', team: 'blue', by: '', vehicleId: null, pos: [0, 300, -1500] });
  run(0.2);
  assert.equal(fx.flash, 1);
  run(2.6);
  const before = fx.shake;
  run(1.2);
  assert.ok(before < 0.3 && fx.shake > 0.7, `${before} then ${fx.shake}`);
  assert.ok(live(fx).every(Number.isFinite));
  run(180);
  assert.ok(fx.nuke.t > 180 && fx.nuke.mesh.visible && fx.flash < 0.01);
  run(310);
  assert.ok(fx.nuke.t < 0 && !fx.nuke.mesh.visible);
});
test('the shock front of the bomb blows out the smoke, and nothing burns on through its cloud', () => {
  const { fx, w, run, camera, fire } = stage('grass'), props = fx.stage.map.props as unknown as object[];
  camera.position.y = 600;
  camera.updateMatrixWorld();
  for (let i = 0; i < 20; i++) { props.push({ id: i, x: i * 6 - 60, y: 0, z: 0, yaw: 0, half: [2, 1.5, 0.3] }); w.burning.set(i, 40); }
  run(8);
  assert.ok(fx.stage.sp.count > 10, `${fx.stage.sp.count} sprites`);
  fire({ t: 'nuke', stage: 'detonated', team: 'blue', by: '', vehicleId: null, pos: [0, 300, -1000] });
  run(1.5);
  assert.ok(fx.stage.sp.count > 0, 'it hangs until the front arrives');
  run(2);
  assert.equal(fx.stage.sp.count, 0);
});
test('a whole burning village stays within the pool, and nothing more rises once it is out', () => {
  const { fx, w, run } = stage('grass'), props = fx.stage.map.props as unknown as object[];
  for (let i = 0; i < 300; i++) { props.push({ id: i, x: (i % 20) * 6 - 60, y: 0, z: -Math.floor(i / 20) * 8, yaw: 0, half: [2, 1.5, 0.3] }); w.burning.set(i, 40); }
  run(30);
  const lit = fx.stage.sp.count;
  assert.ok(lit > 150 && lit < fx.stage.sp.max * 0.4, `${lit} of ${fx.stage.sp.max} sprites`);
  assert.ok(live(fx).every(Number.isFinite));
  w.burning.clear();
  run(30);
  assert.equal(fx.stage.sp.count, 0);
});
test('the rehearsal behind the loading screen draws every layer and leaves nothing in the battle', () => {
  const { fx, run } = stage('grass'), shown = () => fx.group.children.map((o) => o.visible), before = shown();
  fx.rehearse();
  run(STEP);
  assert.equal(shown().filter(Boolean).length, before.filter(Boolean).length + 3, 'cloud, shadow and coarse pass are drawn too');
  assert.ok(fx.stage.sp.count === 0 && fx.flash === 0 && fx.shake === 0 && fx.nuke.t < 0);
  (fx as unknown as { rehearsed: boolean }).rehearsed = true;
  run(STEP);
  assert.deepEqual(shown(), before);
});
test('under a roof the marks of tracks and blasts lie on the floor, not on the hill above', () => {
  const fx = new FxSystem({ ...flat('dirt'), height: (_x: number, _z: number, y = Infinity) => (y < 8 ? 0 : 40) } as unknown as GameMap, QUALITY.high), w = world(), camera = new PerspectiveCamera(60, 16 / 9, 0.1, 9000), sun = new Vector3(0, 1, 0);
  const v = makeVehicle(getDef('tiger1')); w.vehicles.set(1, v); camera.position.set(0, 3, 20); camera.updateMatrixWorld();
  v.grounded = true; v.trackL = v.trackR = v.vel.z = 8;
  for (let i = 0; i < 60; i++) { w.time += STEP; v.pos.z += 8 * STEP; fx.update(STEP, camera, w, new Map(), sun); }
  fx.onEvent({ t: 'explosion', pos: [0, 0.1, 0], tntKg: 5, surface: 'dirt' }, w, new Map());
  const { pos, info } = fx.stage.gd as unknown as { pos: Float32Array; info: Float32Array }, seen = new Set<number>();
  for (let i = 0; i < pos.length / 3; i++) if (info[i * 4 + 3]) { seen.add(info[i * 4]); assert.ok(pos[i * 3 + 1] < 1, `kind ${info[i * 4]} at ${pos[i * 3 + 1]} m`); }
  assert.deepEqual([...seen].sort(), [0, 1, 3]);
});
test('a shell that bursts high on a wall does not scorch the ground, and brick dust does not lie there red', () => {
  const marks = (up: number): number[][] => {
    const { fx, fire } = stage('brick'), out: number[][] = [], gd = fx.stage.gd;
    gd.scorch = (_x, _y, _z, _r, k, c) => { out.push([0, k, ...c]); };
    gd.dusting = (_x, _y, _z, _r, r, g, b, k) => { out.push([3, k, r, g, b]); };
    fire({ t: 'explosion', pos: [0, up, 0], tntKg: 1, surface: 'brick' });
    return out;
  };
  const low = marks(0.1), high = marks(6);
  assert.deepEqual([low.map((m) => m[0]).sort(), high.map((m) => m[0])], [[0, 3], [3]]);
  for (const [, , r, , b] of low) assert.ok(r / b < 1.5, `red ${r}, blue ${b}`);
});

test('a mark on a wall goes with the part it is on, and only with that', () => {
  const st = stage('road'), cell = (id: number, x: number) => ({ id, kind: 'brick_cell', x, y: 0, z: 0, yaw: Math.PI / 2, scale: 1, half: [0.3, 1.5, 1], crushT: 9, hp: 1, solid: true }), props = st.fx.stage.map.props as unknown[];
  props.push(cell(0, -4), cell(1, 4));
  const on = () => (st.fx.stage.pk as unknown as { list: unknown[] }).list.filter(Boolean).length, hit = (x: number, surface: SurfaceKind) => { st.fire({ t: 'impact', pos: [x, 1, 0.3], normal: [0, 0, 1], dir: [0, 0, -1], surface, shell: shell(30, 0) } as unknown as SimEvent); };
  hit(-4, 'brick');
  hit(4, 'brick');
  hit(4, 'grass');
  assert.equal(on(), 2);
  st.fire({ t: 'prop', propId: 1, dir: [0, 0, -1] } as unknown as SimEvent);
  assert.equal(on(), 1);
  props.length = 0;
});

test('every stuff answers a bullet in its own way', () => {
  const count = (surface: SurfaceKind) => {
    const st = stage(surface), before = st.fx.stage.sp.count;
    for (let i = 0; i < 20; i++) st.fire({ t: 'impact', pos: [0, 1, 0], normal: [0, 0, 1], dir: [0, 0, -1], surface, shell: shell(7.9, 0) } as unknown as SimEvent);
    const d = live(st.fx), types = Array.from({ length: st.fx.stage.sp.count - before }, (_, i) => d[(before + i) * 48 + 28]);
    return { dust: types.filter((t) => t === 0).length, sparks: types.filter((t) => t === 2).length, bits: (st.fx.stage.bits as unknown as { count?: number }).count ?? 0 };
  };
  const brick = count('brick'), wood = count('wood'), metal = count('metal');
  assert.ok(brick.dust > metal.dust, `${brick.dust} ${metal.dust}`);
  assert.ok(metal.sparks > 3 * brick.sparks, `${metal.sparks} ${brick.sparks}`);
  assert.equal(wood.sparks, 0);
});
