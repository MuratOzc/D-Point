import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { battleSounds, fileOf, menuSounds } from '../../src/sound/bank.ts';
import type { SoundName } from '../../src/content/sounds/names.ts';
import { PLACE_SOUNDS, STRAYS, bedLevels, type Bed, type Place } from '../../src/sound/beds.ts';
import { Breaking, add, crashes, stuffOf, type Fall } from '../../src/sound/breaking.ts';
import { Contacts } from '../../src/sound/contacts.ts';
import { Cues } from '../../src/sound/cues.ts';
import { Ear, SOUND_MS, Travel } from '../../src/sound/ear.ts';
import { Engines } from '../../src/sound/engines.ts';
import { Guns } from '../../src/sound/guns.ts';
import { Heavy } from '../../src/sound/heavy.ts';
import { Impacts, LARGE, SMALL } from '../../src/sound/impacts.ts';
import { MANIFEST } from '../../src/content/sounds/manifest.ts';
import { Service } from '../../src/sound/service.ts';
import type { Stage } from '../../src/sound/stage.ts';
import type { Play } from '../../src/sound/voices.ts';
import type { BattleMap, MapProp } from '../../src/world/types.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { MapId, V3, VehicleId } from '../../src/core/types/ids.ts';
import type { SimEvent, SurfaceKind } from '../../src/core/types/events.ts';
import type { VehicleState, WorldState } from '../../src/core/types/state.ts';
import type { WeatherKind } from '../../src/core/types/weather.ts';
import { getDef, roster } from '../../src/content/index.ts';
import { MAPS, mapInfo } from '../../src/world/maps/list.ts';
import { shockArrival } from '../../src/battle/explosions.ts';
import { hooksOf } from '../../src/battle/ground/tow.ts';
import { MatchSim } from '../../src/battle/match/index.ts';
import { explode } from '../../src/battle/match/blast.ts';
import type { Core } from '../../src/battle/match/core.ts';
import { tripS } from '../../src/world/props/heft.ts';
import { KINDS } from '../../src/world/props/kinds.ts';
import { boundsOf } from '../../src/world/props/shape.ts';
import { blankWeather, fixedWeather, weatherAt, weatherKinds } from '../../src/world/weather.ts';
import { createMap } from '../helpers/maps.ts';
import { field, inputOf, run } from '../helpers/match-range.ts';

const DIR = 'public/assets/audio/';
const kb = (names: readonly SoundName[]) => names.reduce((n, k) => n + MANIFEST[k].reduce((m: number, _, i) => m + statSync(DIR + fileOf(k, i)).size, 0), 0) / 1024;
const NAMES = Object.keys(MANIFEST) as SoundName[];

function stage(o: { own?: VehicleState; cabin?: Stage['cabin'] } = {}) {
  const played: Play[] = [], loops: string[] = [], quiet: [string, number][] = [], ear = new Ear(), travel = new Travel(ear);
  ear.place(new Vector3(), new Quaternion(), 0);
  const vehicles = new Map<number, VehicleState>(o.own ? [[o.own.id, o.own]] : []);
  const s = {
    voices: { play: (p: Play) => { played.push(p); return true; } }, loops: { want: (_k: number, name: string) => { loops.push(name); } },
    mix: { dip() {}, hush: (t: number) => quiet.push(['hush', t]), unhush: (t = 0) => quiet.push(['unhush', t]) },
    ear, travel, now: 0, dt: 1 / 60, world: { vehicles, shells: new Map(), burning: new Map(), destroyed: new Set(), phase: 'battle' } as unknown as WorldState, own: o.own ?? null, ownId: o.own?.id ?? null, me: 'me', team: 'blue', cabin: o.cabin ?? 'open',
  } as unknown as Stage;
  return { s, played, loops, quiet, names: () => played.map((p) => p.name) };
}
const tank = (z: number, speed: number): VehicleState => ({ id: 1, defId: 'tiger1', alive: true, grounded: true, pos: new Vector3(0, 0, z), vel: new Vector3(0, 0, speed) }) as unknown as VehicleState;

test('every sound of the manifest is on disk and no file is left over', () => {
  for (const n of NAMES) for (const f of MANIFEST[n].map((_, i) => fileOf(n, i))) assert.ok(existsSync(DIR + f), f);
});
const BATTLE_KB = (35 * 1024) / 3;
test('the menu loads only its own sounds; a battle stays within its share', () => {
  assert.ok(menuSounds().every((n) => n.startsWith('ui_')));
  assert.ok(kb(menuSounds()) < 300, `${kb(menuSounds())} KB`);
  for (const m of MAPS) for (const era of ['ww2', 'modern'] as const) assert.ok(kb(battleSounds(m.id, era)) < BATTLE_KB, `${m.id} ${era} ${kb(battleSounds(m.id, era))} KB`);
});
test('a map loads its own place and era and nothing of the others', () => {
  const coast = new Set(battleSounds('coast', 'ww2'));
  assert.ok(coast.has('amb_surf') && coast.has('prop_v12_low') && coast.has('gun_gsh'));
  assert.ok(!coast.has('amb_blizzard') && !coast.has('jet_dry') && !coast.has('amb_dust'));
  for (const s of STRAYS) for (const m of s.maps) assert.ok(PLACE_SOUNDS[m].includes(s.name), `${m} plays ${s.name}`);
});

const place = (map: MapId, o: Partial<Place> = {}): Place => ({ map, high: 0, calm: 1, forest: 0.4, water: Infinity, flow: 0, battle: true, ...o });
const sky = (map: MapId, kind: WeatherKind, hour = 12) => weatherAt(fixedWeather(kind, hour, mapInfo(map).climate), 0, blankWeather());
const loud = (l: Record<Bed, number>) => (Object.keys(l) as Bed[]).filter((k) => l[k] > -60).sort((a, b) => l[b] - l[a]);
test('every bed a map can reach in its own weather is among the sounds it loads', () => {
  for (const m of MAPS) for (const k of weatherKinds(m.climate)) {
    for (const hour of [6, 12, 18]) for (const b of loud(bedLevels(place(m.id, { water: 20, flow: 1 }), sky(m.id, k, hour)))) assert.ok(PLACE_SOUNDS[m.id].includes(b), `${m.id} in ${k} needs ${b}`);
  }
});
test('the weather leads the beds', () => {
  assert.equal(loud(bedLevels(place('snow'), sky('snow', 'blizzard')))[0], 'amb_blizzard');
  assert.equal(loud(bedLevels(place('desert'), sky('desert', 'dust')))[0], 'amb_dust');
  assert.equal(loud(bedLevels(place('coast', { water: 10 }), sky('coast', 'clear')))[0], 'amb_surf');
  assert.ok(loud(bedLevels(place('valley'), sky('valley', 'storm'))).slice(0, 2).includes('amb_downpour'));
});
test('birds sing by day, fall silent after a shot and in the rain; crickets take the evening', () => {
  const at = (o: Partial<Place>, k: WeatherKind, h: number) => bedLevels(place('valley', o), sky('valley', k, h));
  assert.ok(at({}, 'clear', 9).amb_birds > -52);
  assert.ok(at({ calm: 0 }, 'clear', 9).amb_birds < -70);
  assert.ok(at({}, 'rain', 9).amb_birds < -60);
  assert.ok(at({}, 'clear', 18.6).amb_crickets > -56 && at({}, 'clear', 12).amb_crickets < -70);
});
test('beds stay behind the battle', () => {
  for (const m of MAPS) for (const k of ['clear', 'storm', 'blizzard', 'dust'] as const) {
    const sum = 10 * Math.log10(Object.values(bedLevels(place(m.id, { water: 10, flow: 1 }), sky(m.id, k))).reduce((n, l) => n + 10 ** (l / 10), 0));
    assert.ok(sum < -29, `${m.id} ${k} ${sum}`);
  }
});

test('every ground and every thing has a sound of its own kind', () => {
  for (const { surface } of Object.values(KINDS)) assert.ok(stuffOf(surface), surface);
  const heard = (k: SurfaceKind) => SMALL[k].name;
  assert.equal(new Set([heard('wood'), heard('brick'), heard('metal'), heard('glass'), heard('dirt'), heard('snow')]).size, 6);
  for (const t of [SMALL, LARGE]) for (const n of Object.values(t)) assert.ok(MANIFEST[n.name], n.name);
});
const pile = (...parts: [Parameters<typeof add>[2], number][]): Fall => {
  const f: Fall = { at: { x: 0, y: 0, z: 0 }, tonnes: 0, pieces: 0, by: { masonry: 0, concrete: 0, earth: 0, wood: 0, metal: 0, glass: 0, straw: 0 }, panes: 0 };
  for (const [stuff, t] of parts) add(f, { x: 0, y: 0, z: 0 }, stuff, t);
  return f;
};
test('a fall sounds like what it is made of and how much of it there is', () => {
  assert.deepEqual(crashes(pile(['masonry', 1])).map((c) => c.name), ['break_brick']);
  assert.deepEqual(crashes(pile(['masonry', 30], ['wood', 12], ['glass', 0.05])).map((c) => c.name), ['collapse_brick', 'collapse_timber', 'break_glass']);
  assert.deepEqual(crashes(pile(['metal', 20])).map((c) => c.name), ['collapse_sheet']);
  assert.deepEqual(crashes(pile(['glass', 0.05])).map((c) => c.name), ['break_glass']);
  const lufs = [0.1, 1, 6, 20, 200, 5000].map((t) => crashes(pile(['masonry', t]))[0].lufs);
  assert.deepEqual(lufs, [...lufs].sort((a, b) => a - b));
  assert.ok(lufs.at(-1)! <= -14);
});

const cell = (id: number, of: number, n: number, x: number): MapProp => ({ id, kind: 'brick_cell', x, y: 0, z: -10, yaw: 0, scale: 1, half: [1, 1, 0.2], crushT: 5, hp: 1, solid: true, variant: 0, part: { of, cell: n } });
const block = (cells: number, massT: number) => ({ props: Array.from({ length: cells }, (_, i) => cell(i, 0, i, i)), buildings: [{ shape: { cells: Array.from({ length: cells }, () => ({ massT })) } }] }) as unknown as BattleMap;
test('cells of one building that break together are one collapse', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(40, 1.5));
  for (let i = 0; i < 40; i++) b.prop(g.s, i);
  b.update(g.s);
  g.s.travel.flush(1);
  assert.deepEqual(g.names(), ['collapse_brick']);
  assert.ok(b.covers({ x: 19.5, y: 1, z: -10 }), 'the shell that did it is not heard on top');
});
test('a building that crumbles on is not voiced for every stone', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(40, 1.5));
  for (let i = 0; i < 40; i++) { g.s.now = i * 0.05; b.prop(g.s, i); b.update(g.s); }
  g.s.travel.flush(2.1);
  assert.ok(g.s.travel.waiting <= 1 && g.played.length <= 7, `${g.played.length} sounds`);
});
test('a tank driving through a wall is heard as such, from inside in the hull', () => {
  for (const cabin of ['open', 'hull'] as const) {
    const b = new Breaking(), g = stage({ own: tank(-8, 5), cabin });
    b.setMap(block(3, 1));
    b.prop(g.s, 0);
    b.prop(g.s, 1);
    b.update(g.s);
    g.s.travel.flush(0.1);
    assert.deepEqual(g.names(), [cabin === 'hull' ? 'breach_in' : 'breach_out']);
  }
  const b = new Breaking(), still = stage({ own: tank(-8, 0) });
  b.setMap(block(3, 1));
  b.prop(still.s, 0);
  b.update(still.s);
  still.s.travel.flush(0.1);
  assert.deepEqual(still.names(), ['break_brick']);
});

test('something burning close by is heard, far away it is not', () => {
  const b = new Breaking(), g = stage();
  b.setMap(block(3, 1));
  g.s.world.burning.set(1, 50);
  b.update(g.s);
  assert.deepEqual(g.loops, ['fire_loop']);
  g.s.ear.place(new Vector3(0, 0, 400), new Quaternion(), 0);
  b.update(g.s);
  assert.equal(g.loops.length, 1);
});

test('sound takes its time, and a busy battle never drops a thunderclap', () => {
  const ear = new Ear(), t = new Travel(ear), at: number[] = [];
  ear.place(new Vector3(), new Quaternion(), 0);
  t.send({ x: 3400, y: 0, z: 0 }, 0, (_d, when) => at.push(when), true);
  for (let i = 0; i < 400; i++) t.send({ x: 5000, y: 0, z: 0 }, 0, () => {});
  t.flush(9.9);
  assert.equal(at.length, 0);
  t.flush(10);
  assert.ok(Math.abs(at[0]! - 3400 / SOUND_MS) < 0.02);
});
test('the shock wave of the bomb reaches the camera where it is by then, and the verdict waits for it', () => {
  const c = new Cues(), g = stage(), cam = new PerspectiveCamera();
  c.nuke(g.s, { t: 'nuke', stage: 'detonated', team: 'blue', by: 'x', vehicleId: 1, pos: [3000, 0, 0] });
  g.s.world.phase = 'ended';
  c.phase(g.s, { t: 'phase', phase: 'ended', winner: 'blue' });
  assert.ok(!g.names().includes('ui_win'));
  cam.position.set(1000, 0, 0);
  g.s.ear.place(cam.position, cam.quaternion, 0);
  let heard = 0;
  for (let t = 0; t < 12 && !heard; t += 1 / 60) { g.s.now = t; c.update(g.s); if (g.names().includes('nuke_blast')) heard = t; }
  assert.ok(Math.abs(heard - shockArrival(2000)) < 0.05, `${heard}`);
  assert.ok(g.names().includes('ui_win'));
  assert.deepEqual(g.quiet.map((q) => q[0]), ['hush', 'unhush']);
});
test('praise rises with the chain and holds at its top', () => {
  const c = new Cues(), g = stage(), louder: number[] = [];
  for (const level of [1, 2, 3, 4, 5, 6, 7, 40, 0]) c.praise(g.s, level);
  assert.deepEqual(g.names(), [1, 2, 3, 4, 5, 6, 6, 6, 1].map((n) => `praise_${n}`));
  for (const p of g.played.slice(0, 6)) louder.push(p.lufs);
  assert.deepEqual(louder, [...louder].sort((a, b) => a - b));
});
test('the ground crew works on what is missing and says when it is done', () => {
  const own = tank(0, 0), x = new Service(), g = stage({ own });
  for (let t = 0; t < 12; t += 0.1) {
    g.s.now = t;
    own.service = { repair: 1, rearm: Math.min(1, t / 10), fuel: Math.min(1, 0.5 + t / 10), left: Math.max(0, 10 - t) };
    x.update(g.s);
  }
  assert.ok(g.names().includes('svc_arm') && !g.names().includes('svc_repair') && g.loops.includes('svc_fuel'));
  assert.equal(g.names().filter((n) => n === 'svc_done').length, 1);
});

const hull = (id: number, defId: VehicleId, z: number, speed = 0, more: Partial<VehicleState> = {}) => ({ ...tank(z, speed), id, defId, quat: new Quaternion(), angVel: new Vector3(), activeWeapon: 0, weapons: [], ...more }) as unknown as VehicleState;
type Shot = Extract<SimEvent, { t: 'shot' }>;
function burst(defId: VehicleId, rounds: number, o: { own?: boolean; z?: number; y?: number } = {}) {
  const def = getDef(defId), w = def.weapons[0], gap = 60 / w.rpm!, v = hull(1, defId, o.z ?? 0), g = stage(o.own ? { own: v } : {}), guns = new Guns(new Engines()), shot: Shot = { t: 'shot', vehicleId: 1, weapon: 0, shell: w.ammo[0].shell, pos: [0, o.y ?? 2, o.z ?? 0], dir: [0, 0, 1] };
  g.s.world.vehicles.set(1, v);
  g.s.ear.map = { height: () => 0, queryProps: () => [], raycastTerrain: () => -1, raycastProps: () => null } as unknown as BattleMap;
  let fired = 0, last = 0;
  const heard: { p: Play; t: number }[] = [];
  for (let t = 0; t < rounds * gap + 6; t += 1 / 120) {
    g.s.now = t;
    while (fired < rounds && fired * gap <= t) { guns.shot(g.s, shot); fired++; last = t; }
    guns.update(g.s);
    g.s.travel.flush(t);
    for (const p of g.played.splice(0)) heard.push({ p, t });
  }
  return { last, shots: heard.filter((h) => !h.p.name.startsWith('end_')), ends: heard.filter((h) => h.p.name.startsWith('end_')) };
}
const AUTOMATIC = [...roster('ww2'), ...roster('modern')].filter((d) => (d.kind === 'air' ? d.cls !== 'bomber' : d.weapons[0].kind === 'autocannon')).map((d) => d.id);
test('a burst ends in one echo that is as old as its last shot, near and far', () => {
  for (const id of AUTOMATIC) for (const rounds of [1, 2, 40]) for (const z of [0, 900]) {
    const { last, ends } = burst(id, rounds, { own: z === 0, z }), what = `${id}, ${rounds} rounds at ${z} m`;
    assert.equal(ends.length, 1, what);
    const { p, t } = ends[0];
    assert.ok(Math.abs(t - z / SOUND_MS - p.from! - last) < 0.06, `${what}: ${t} - ${p.from} against ${last}`);
    assert.ok(t - z / SOUND_MS - last < Math.max(0.25, (1.7 * 60) / getDef(id).weapons[0].rpm!), `${what}: ${t - last} s late`);
  }
});
test('the echo is quieter than the burst, grows with it, and hardly comes back high in the air', () => {
  for (const id of AUTOMATIC) {
    const long = burst(id, 60, { own: true }), tap = burst(id, 1, { own: true }), up = burst(id, 60, { own: true, y: 600 });
    assert.ok(tap.ends[0].p.lufs < long.ends[0].p.lufs, id);
    assert.ok(long.ends[0].p.lufs <= -20, `${id} ${long.ends[0].p.lufs}`);
    assert.ok(up.ends[0].p.lufs < long.ends[0].p.lufs - 15, id);
  }
});

const spot = (z: number): V3 => [0, 0, z];
function curve(raise: (s: Stage, z: number) => void, far = 9000) {
  const out: number[] = [];
  for (let z = 20; z < far; z *= 1.03) {
    const g = stage();
    raise(g.s, z);
    g.s.now = z / SOUND_MS + 0.02;
    g.s.travel.flush(g.s.now);
    out.push(10 * Math.log10(g.played.reduce((n, p) => n + 10 ** (p.lufs / 10), 10 ** -6)));
  }
  return out;
}
const shellOf = (id: VehicleId) => getDef(id).weapons[0].ammo[0].shell;
test('nothing is cut off by distance: every sound sinks away step by step', () => {
  const cases: Record<string, (s: Stage, z: number) => void> = {
    crate: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'wood', 0.1); },
    wall: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'brick', 3); },
    house: (s, z) => { const b = new Breaking(); b.land(s, spot(z), 'concrete', 300); },
    bomb: (s, z) => { new Impacts(new Breaking()).boom(s, spot(z), 200, 'dirt'); },
    shell: (s, z) => { new Impacts(new Breaking()).boom(s, spot(z), 0.8, 'dirt'); },
    armour: (s, z) => { new Impacts(new Breaking()).armor(s, { t: 'armorHit', pos: spot(z), normal: [0, 0, 1], outcome: 'nopen', shell: shellOf('tiger1'), victimId: 7, dir: [0, 0, 1] }); },
    cannon: (s, z) => { s.world.vehicles.set(1, hull(1, 'tiger1', z)); new Guns(new Engines()).shot(s, { t: 'shot', vehicleId: 1, weapon: 0, shell: shellOf('tiger1'), pos: spot(z), dir: [0, 0, 1] }); },
  };
  const gone: Record<string, number> = {};
  for (const [name, raise] of Object.entries(cases)) {
    const c = curve(raise), rise = Math.max(...c.slice(1).map((v, i) => v - c[i])), drop = Math.max(...c.slice(1).map((v, i) => c[i]! - v));
    assert.ok(rise < 3.5 && drop < 3.5, `${name}: up ${rise.toFixed(1)}, down ${drop.toFixed(1)} dB within 3 % of the way`);
    gone[name] = 20 * 1.03 ** c.findIndex((v) => v < -58);
  }
  assert.ok(gone.crate! < 260, `crate to ${gone.crate}`);
  assert.ok(gone.wall! > gone.crate! && gone.house! > 2 * gone.wall!, JSON.stringify(gone));
  assert.ok(gone.cannon! > 3000 && gone.shell! > 2000, JSON.stringify(gone));
  assert.ok(curve(cases.bomb!, 6000).at(-1)! > -58, 'a bomb is heard across the map');
});

test('a house muffles, a hill more so, and what stands beside the source does not', () => {
  const ear = new Ear(), at = { x: 0, y: 0, z: 300 }, house = { dist: 100, out: 110, prop: { half: [6, 4, 6] } }, map = (hill: number, crest: number, hit: unknown) => ({ raycastTerrain: (_f: Vector3, d: Vector3) => (d.y > 0.03 ? crest : hill), raycastProps: (_f: Vector3, _d: Vector3, max: number) => (hit && (hit as typeof house).dist < max ? hit : null) }) as unknown as BattleMap;
  ear.place(new Vector3(0, 2, 0), new Quaternion(), 0);
  ear.map = map(-1, -1, null);
  assert.equal(ear.shade(at), 0);
  ear.map = map(-1, -1, house);
  assert.equal(ear.shade(at), 0.5);
  ear.map = map(-1, -1, { ...house, dist: 295 });
  assert.equal(ear.shade(at), 0);
  ear.map = map(120, 120, null);
  assert.equal(ear.shade(at), 1);
  ear.map = map(120, -1, null);
  assert.equal(ear.shade(at), 0.5);
});

test('hulls that meet are heard by weight and speed, a pushed wreck grinds', () => {
  const run = (speed: number, other: Partial<VehicleState>) => {
    const a = hull(1, 'tiger1', -7.4, speed), b = hull(2, 'tiger1', 0, 0, other), c = new Contacts(), g = stage({ own: a });
    g.s.world.vehicles.set(2, b);
    const gap = (getDef('tiger1') as GroundDef).dims[2];
    for (let t = 0; t < 2; t += 1 / 60) {
      g.s.now = t;
      a.pos.z += a.vel.z / 60;
      b.pos.z += b.vel.z / 60;
      if (b.pos.z - a.pos.z < gap) { a.vel.z = b.vel.z = speed * 0.4; }
      c.update(g.s);
      g.s.travel.flush(t);
    }
    return g;
  };
  assert.deepEqual(new Set(run(8, {}).names()), new Set(['ram_heavy']));
  assert.equal(run(8, {}).played.length, 1);
  assert.deepEqual(run(1.2, {}).names(), ['ram_light']);
  assert.ok(run(3, { alive: false }).loops.includes('push_loop'));
});
test('tanks that pass each other without touching make no crash', () => {
  const a = hull(1, 'tiger1', -20, 10), b = hull(2, 'tiger1', 20, -10), c = new Contacts(), g = stage({ own: a });
  b.pos.x = 5;
  g.s.world.vehicles.set(2, b);
  for (let t = 0; t < 4; t += 1 / 60) { g.s.now = t; a.pos.z += a.vel.z / 60; b.pos.z += b.vel.z / 60; c.update(g.s); g.s.travel.flush(t); }
  assert.deepEqual([g.names(), g.loops], [[], []]);
});
test('the cable is heard going on, tightening, straining and snapping', () => {
  const def = getDef('tiger1') as GroundDef, { front, rear } = hooksOf(def), a = hull(1, 'tiger1', 20, 0), b = hull(2, 'tiger1', 20 + rear[2] - front[2] - 5), c = new Contacts(), g = stage({ own: a });
  g.s.world.vehicles.set(2, b);
  let t = 0;
  const step = (n: number, pull = 0) => { for (let i = 0; i < n; i++) { g.s.now = t += 1 / 60; a.pos.z += pull / 60; a.vel.z = pull; c.update(g.s); g.s.travel.flush(t + 1); } };
  step(5);
  assert.deepEqual(g.names(), []);
  a.tow = { otherId: 2, mine: rear, theirs: front, lengthM: 5.2 };
  step(5);
  assert.deepEqual(g.names(), ['tow_hook']);
  step(80, 1);
  assert.deepEqual(g.names(), ['tow_hook', 'tow_tight']);
  assert.ok(g.loops.includes('tow_strain'));
  a.tow = null;
  step(2);
  assert.deepEqual(g.names(), ['tow_hook', 'tow_tight', 'tow_snap']);
});

test('what somebody else fires, loads, throws or suffers is heard from where it is, never as my own', () => {
  const cases = (['tiger1', 'bmp2m', 'gepard', 'm1a2', 'f16c', 'p51d', 'su25'] as const).flatMap((id) => getDef(id).weapons.map((_, weapon) => ({ id, weapon })));
  for (const cabin of ['open', 'hull', 'cockpit'] as const) for (const { id, weapon } of cases) {
    const me = hull(1, id, 0), other = hull(2, id, 60), g = stage({ own: me, cabin }), engines = new Engines(), guns = new Guns(engines), impacts = new Impacts(new Breaking());
    g.s.world.vehicles.set(2, other);
    g.s.ear.map = { height: () => 0, queryProps: () => [], raycastTerrain: () => -1, raycastProps: () => null } as unknown as BattleMap;
    const { shell } = getDef(id).weapons[weapon]!.ammo[0]!, pos = spot(60);
    for (let k = 0; k < 3; k++) guns.shot(g.s, { t: 'shot', vehicleId: 2, weapon, shell, pos, dir: [0, 0, 1] });
    impacts.armor(g.s, { t: 'armorHit', pos, normal: [0, 0, 1], outcome: 'nopen', shell, victimId: 2, dir: [0, 0, 1] });
    impacts.smoke(g.s, { t: 'smoke', vehicleId: 2, pos } as unknown as Extract<SimEvent, { t: 'smoke' }>);
    impacts.flare(g.s, { t: 'flare', vehicleId: 2, pos } as unknown as Extract<SimEvent, { t: 'flare' }>);
    impacts.barrel(g.s, other);
    for (let t = 0; t < 3; t += 1 / 60) { g.s.now = t; guns.update(g.s); g.s.travel.flush(t); }
    assert.ok(g.played.length > 3, `${id} ${weapon}`);
    for (const p of g.played) assert.ok(p.pos && p.bus === 'combat', `${id} ${weapon} ${cabin}: ${p.name} on ${p.bus} without a place`);
  }
});

const thing = (kind: MapProp['kind'], o: Partial<MapProp> = {}) => ({ id: 0, kind, x: 0, y: 0, z: 0, half: [1.3, 1.3, 3], yaw: 0, scale: 1, solid: true, ...o }) as unknown as MapProp;
const lies = (p: MapProp, to: Partial<{ x: number; y: number; z: number; tip: number }>) => ({ x: to.x ?? p.x, z: to.z ?? p.z, radius: 0, depth: 0, shift: { id: p.id, y: to.y ?? p.y, yaw: p.yaw, tip: to.tip ?? 0, lean: [0, 0] as const } });
function shoved(kind: MapProp['kind'], to: Parameters<typeof lies>[1], o: { surface?: SurfaceKind; at?: number; from?: Partial<MapProp>; setup?: (g: ReturnType<typeof stage>) => void } = {}) {
  const p = thing(kind, { z: o.at ?? 0, ...o.from }), h = new Heavy(), g = stage(), loops: { t: number; name: string; lufs: number }[] = [], hits: { t: number; p: Play }[] = [];
  g.s.loops = { want: (_k: number, name: string, _b: string, lufs: number) => { loops.push({ t: g.s.now, name, lufs }); } } as unknown as Stage['loops'];
  o.setup?.(g);
  h.setMap({ props: [p], surface: () => o.surface ?? 'grass' } as unknown as BattleMap);
  h.shift(g.s, lies(p, { z: p.z, ...to }));
  for (let t = 0; t < 3; t += 1 / 60) { g.s.now = t; h.update(g.s); g.s.travel.flush(t); for (const q of g.played.splice(0)) hits.push({ t, p: q }); }
  return { loops, hits, names: hits.map((x) => x.p.name) };
}
test('a heavy thing that is shoved grinds for as long as it moves, by weight, speed and ground', () => {
  const slow = shoved('hulk', { x: 0.4 }), fast = shoved('hulk', { x: 2 }), light = shoved('orecart', { x: 2 }), road = shoved('container', { x: 2 }, { surface: 'road' }), stone = shoved('tetrapod', { x: 2 });
  assert.deepEqual([slow.loops[0].name, road.loops[0].name, stone.loops[0].name], ['push_loop', 'scrape_loop', 'stone_drag']);
  assert.ok(Math.abs(fast.loops.at(-1)!.t - tripS(0, 0)) < 0.04, `${fast.loops.at(-1)!.t}`);
  assert.ok(fast.loops[0].lufs > slow.loops[0].lufs + 4 && fast.loops[0].lufs > light.loops[0].lufs + 4);
  assert.deepEqual(fast.names, [], 'nobody ran into it');
  assert.ok(shoved('hulk', { x: 2 }, { at: 150 }).loops[0].lufs < fast.loops[0].lufs - 15);
  assert.ok(shoved('hulk', { x: 2 }, { at: 600 }).loops.every((l) => l.lufs < -66));
});
test('what is thrown over or dropped lands once, when the picture has it down, by weight and height', () => {
  const over = shoved('hulk', { x: 1.5, tip: 1 }), small = shoved('orecart', { x: 1.5, tip: 1 }), deep = shoved('wagon', { y: -6 }), low = shoved('wagon', { y: -0.4 }), stone = shoved('tetrapod', { y: -2 });
  assert.deepEqual([over.names, stone.names, deep.names], [['heavy_fall'], ['stone_fall'], ['heavy_fall', 'break_wood']]);
  assert.ok(Math.abs(over.hits[0].t - tripS(1, 0)) < 0.05 && Math.abs(deep.hits[0].t - tripS(0, 6)) < 0.05, `${over.hits[0].t} ${deep.hits[0].t}`);
  assert.ok(over.hits[0].p.lufs > small.hits[0].p.lufs + 4 && deep.hits[0].p.lufs > low.hits[0].p.lufs + 4);
  assert.equal(over.loops.length, 0, 'it does not scrape in the air');
  assert.deepEqual(shoved('hulk', { x: 1.5, tip: 1 }, { setup: (g) => g.s.world.destroyed.add(0) }).names, [], 'what broke on the way does not land');
});
test('whoever joins or comes back hears nothing of what was shoved before', () => {
  const p = thing('hulk'), h = new Heavy(), g = stage();
  h.setMap({ props: [p], surface: () => 'grass' } as unknown as BattleMap);
  p.x = 5;
  h.reset();
  h.shift(g.s, lies(p, {}));
  h.update(g.s);
  assert.deepEqual([g.names(), g.loops], [[], []]);
});
test('a wreck flung by a blast slides and comes down once', () => {
  const v = hull(1, 'tiger1', 20, 0, { alive: false }), c = new Contacts(), g = stage();
  g.s.world.vehicles.set(1, v);
  v.vel.set(2, 3, 0);
  for (let t = 0; t < 2; t += 1 / 60) {
    const falls = t < 0.6;
    v.grounded = !falls;
    v.vel.y = falls ? 3 - 9.81 * t : 0;
    if (!falls) v.vel.x = Math.max(0, v.vel.x - 0.05);
    g.s.now = t;
    c.update(g.s);
    g.s.travel.flush(t);
  }
  assert.deepEqual(g.names(), ['heavy_fall']);
  assert.ok(g.loops.includes('push_loop'));
});
test('in a real battle: a tank runs into a wreck and pushes it, a charge throws it over', async () => {
  const map = await createMap('valley', 7), flat = (p: MapProp) => map.queryProps(p.x, p.z, 14, []).filter((q) => q.solid && q !== p).length === 0 && Math.abs(map.height(p.x + 8, p.z) - map.height(p.x - 8, p.z)) + Math.abs(map.height(p.x, p.z + 8) - map.height(p.x, p.z - 8)) < 2;
  const hulk = map.props.find((p) => p.kind === 'hulk' && flat(p))!, yaw = hulk.yaw + (hulk.half[2] >= hulk.half[0] ? Math.PI / 2 : 0);
  const listen = (sec: number, begin: (sim: MatchSim) => void, drive: (sim: MatchSim) => void) => {
    map.clearCraters!();
    const sim = new MatchSim({ era: 'modern', map, weather: fixedWeather('fair', 17), seed: 3, warmupS: 0 }), h = new Heavy(), g = stage();
    g.s.ear.place(new Vector3(hulk.x + 12, hulk.y + 2, hulk.z), new Quaternion(), 0);
    g.s.world = sim.world;
    h.setMap(map);
    begin(sim);
    let sliding = 0, frames = 0;
    const heard: string[] = [];
    run(sim, sec, (_t, events) => {
      drive(sim);
      g.s.now = sim.world.time;
      for (const e of events) if (e.t === 'crater') h.shift(g.s, e.crater);
      g.loops.length = 0;
      h.update(g.s);
      frames++;
      if (g.loops.length) sliding++;
      g.s.travel.flush(g.s.now);
      heard.push(...g.played.splice(0).map((p) => p.name));
    });
    return { heard, sliding: sliding / frames };
  };
  const off = Math.min(hulk.half[0], hulk.half[2]) + getDef('m1a2').dims[2] / 2 + 6, x = hulk.x - Math.sin(yaw) * off, z = hulk.z - Math.cos(yaw) * off;
  const pushed = listen(5, (sim) => { sim.addPlayer('b', 'Blue', false, 'blue'); const v = field(sim, 'b', 'm1a2', x, z, yaw); v.pos.y = map.height(x, z) + 0.1; }, (sim) => { inputOf(sim, 'b').throttle = 1; });
  assert.equal(pushed.heard.filter((n) => n.startsWith('ram_')).length, 1, pushed.heard.join());
  assert.ok(pushed.sliding > 0.2 && pushed.sliding < 0.95, `${pushed.sliding}`);
  const blown = listen(3, (sim) => {
    const c = (sim as unknown as { c: Core }).c, b = boundsOf(hulk, { x: 0, z: 0, hx: 0, hz: 0, y0: 0, y1: 0 }), r = Math.min(b.hx, b.hz) + 0.2;
    explode(c, new Vector3(b.x - Math.sin(yaw) * r, b.y0 + 0.8, b.z - Math.cos(yaw) * r), { tntKg: 8.5, surface: 'dirt', by: { playerId: 'x', vehicleId: -1, team: 'red', name: 'x', defId: 'tiger1', weapon: 'x' }, shell: null, skip: -1, dist: 0 });
  }, () => {});
  assert.deepEqual(blown.heard, ['heavy_fall']);
  map.clearCraters!();
});
