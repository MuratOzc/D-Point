import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { BufferGeometry, Material, Mesh, Object3D, WebGLRenderer } from 'three';
import { Mark } from '../../src/play/session/closed.ts';
import { cleanSettings } from '../../src/play/store.ts';
import { Halved } from '../../src/view/env/terrain/halved.ts';
import { RoadTrim } from '../../src/view/env/terrain/roads.ts';
import { FxSystem } from '../../src/view/fx/index.ts';
import { DRAWN, Pace } from '../../src/view/gpu/pace.ts';
import { LEVELS, PARTS, TIERS, TUNES, UPSCALING, cleanGraphics, preset, presetFor, qualityOf, type Graphics, type Part } from '../../src/view/gpu/quality.ts';
import { createMap, type GameMap } from '../helpers/maps.ts';

test('every preset names itself, holds only levels its page can show and shows more than the one below', () => {
  const drawn = (g: Graphics) => g.scale * (g.up === 'off' ? 1 : DRAWN[g.up][0]);
  const below: (Graphics | null)[] = [null, null];
  for (const t of TIERS) for (const large of [false, true]) {
    const g = preset(t, large), q = qualityOf(g);
    assert.equal(g.preset, t);
    for (const p of PARTS) assert.ok(LEVELS[p].includes(g[p]), `${t}: ${p} ${g[p]}`);
    for (const [k, [lo, hi]] of Object.entries(TUNES)) assert.ok(g[k as keyof typeof TUNES] >= lo && g[k as keyof typeof TUNES] <= hi, `${t}: ${k}`);
    assert.equal(q.tier, t);
    assert.ok(preset(t, true).scale < preset(t, false).scale, `${t}: a large window draws fewer pixels for each of its own`);
    const less = below[+large];
    below[+large] = g;
    if (!less) continue;
    const o = qualityOf(less);
    assert.ok(drawn(g) > drawn(less) && q.grass > o.grass && q.particles >= o.particles && q.shadowMap >= o.shadowMap, t);
  }
});

test('a new scene is needed for a level and never for a slider', () => {
  const g = preset('high'), q = qualityOf(g);
  for (const patch of [{ scale: 0.5 }, { floor: 0 }, { cap: 60 }, { bloom: 0 }, { shafts: false }, { sharpen: 2 }, { grain: 0 }, { brightness: 1.3 }, { preset: 'custom' }] as Partial<Graphics>[]) assert.equal(qualityOf({ ...g, ...patch }), q, JSON.stringify(patch));
  for (const p of PARTS) for (const l of LEVELS[p]) assert.equal(qualityOf({ ...g, [p]: l }) === q, l === g[p], `${p} ${l}`);
});

test('Phone is Low with small textures, stays chosen and ends with better textures', () => {
  const g = preset('phone'), q = qualityOf(g), low = qualityOf(preset('low'));
  assert.notEqual(q, low);
  assert.deepEqual({ ...q, key: '', phone: false }, { ...low, key: '', aa: true, gathers: false, pixelRatio: g.scale, levels: { ...low.levels, aa: 'high' } });
  for (const t of TIERS) assert.equal(qualityOf(preset(t)).phone, false, t);
  for (const kept of [g, { ...g, preset: 'auto' }, { ...g, preset: 'custom', grass: 'low' }]) assert.deepEqual(cleanGraphics(JSON.parse(JSON.stringify(kept))), kept);
  assert.equal(qualityOf({ ...g, textures: 'high' }).phone, false);
});

test('the mark of a running battle stays only when the page ends without a word', () => {
  const kept = new Map<string, string>(), keep = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } };
  const ends = (...steps: ((m: Mark) => void)[]) => { kept.clear(); const m = new Mark(keep); for (const f of steps) f(m); return new Mark(keep).take(); };
  const on = (m: Mark) => m.put(true), off = (m: Mark) => m.put(false), fail = (m: Mark) => m.fail();
  assert.equal(ends(), false);
  assert.equal(ends(on), true, 'cut off');
  assert.equal(ends(on, off), false, 'left, reloaded or in the background');
  assert.equal(ends(on, off, on), true, 'cut off after a look at another app');
  assert.equal(ends(on, fail, off), true, 'the card gave up and the player reloads');
  assert.equal(ends(fail, off), false, 'the card gave up in the menu');
  assert.equal(new Mark(keep).take(), false, 'it counts once');
});

test('half a ground map holds the mean of every four points and redraws only what changed', () => {
  const n = 5, from = new Uint8Array(n * n * 4).map((_, i) => (i * 7) % 251), h = new Halved(from, n), at = (i: number, j: number, k: number) => from[(Math.min(j, n - 1) * n + Math.min(i, n - 1)) * 4 + k]!;
  const holds = () => { for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) assert.equal(h.data[(j * 3 + i) * 4 + k], (at(2 * i, 2 * j, k) + at(2 * i + 1, 2 * j, k) + at(2 * i, 2 * j + 1, k) + at(2 * i + 1, 2 * j + 1, k) + 2) >> 2); };
  assert.equal(h.n, 3);
  holds();
  from.fill(9, (3 * n + 1) * 4, (3 * n + 4) * 4);
  assert.deepEqual(h.draw({ i0: 1, j0: 3, i1: 3, j1: 3 }), { i0: 0, j0: 1, i1: 1, j1: 1 });
  holds();
});

test('each part follows its own level and "off" takes it away', () => {
  const g = preset('high'), off = (p: Part) => qualityOf({ ...g, [p]: 'off' });
  assert.equal(off('grass').grass, 0);
  assert.equal(off('clouds').clouds, false);
  assert.equal(off('ao').ao, false);
  assert.equal(off('aa').aa, false);
  for (const p of PARTS) {
    const q = qualityOf({ ...g, [p]: 'low' });
    assert.equal(q.levels[p], 'low');
    for (const o of PARTS) if (o !== p) assert.equal(q.levels[o], qualityOf(g).levels[o], `${p} changed ${o}`);
  }
  assert.equal(qualityOf({ ...g, distance: 'low' }).tier, 'low');
  assert.ok(qualityOf({ ...g, shadows: 'low' }).shadowMap < qualityOf(g).shadowMap);
  assert.ok(qualityOf({ ...g, effects: 'medium' }).particles < qualityOf(g).particles);
});

test('saved graphics come back as they were, whatever else is in the file', () => {
  const own: Graphics = { ...preset('medium'), preset: 'custom', grass: 'off', ao: 'high', scale: 0.85, cap: 90, floor: 45, floorSet: true, brightness: 1.25, shafts: false };
  assert.deepEqual(cleanGraphics(JSON.parse(JSON.stringify(own))), own);
  assert.deepEqual(cleanGraphics(own, 'low'), own);
  assert.deepEqual(cleanSettings({ graphics: own }).graphics, own);
  for (const raw of [undefined, null, 7, 'high', []]) assert.deepEqual(cleanGraphics(raw), { ...preset('high'), preset: 'auto' }, String(raw));
  const odd = cleanGraphics({ preset: 'best', textures: 'off', clouds: 'huge', scale: 99, bloom: -4, sharpen: NaN, grain: '1', floor: 61, cap: 1000, shafts: 'no', extra: 1 });
  assert.deepEqual(odd, { ...preset('high'), preset: 'auto', scale: TUNES.scale[1], bloom: TUNES.bloom[0] });
});

test('upscaling is a choice of its own, and older files keep what they had', () => {
  assert.deepEqual([...TIERS, 'phone' as const].map((t) => preset(t).up), ['performance', 'balanced', 'off', 'off', 'off']);
  const g = preset('high'), q = qualityOf(g);
  assert.deepEqual([q.gathers, qualityOf({ ...g, up: 'quality' }).gathers], [false, true]);
  for (const up of UPSCALING) if (up !== 'off') assert.equal(qualityOf({ ...g, up }), qualityOf({ ...g, up: 'quality' }), 'only the size differs');
  const upOf = (raw: Partial<Graphics>) => { const { up: _, ...old } = { ...g, ...raw }; return cleanGraphics(old).up; };
  assert.deepEqual([upOf({}), upOf({ preset: 'custom', aa: 'medium' }), upOf({ ...preset('medium'), preset: 'auto', aa: 'medium' })], ['off', 'balanced', 'balanced']);
  for (const up of UPSCALING) assert.equal(cleanGraphics({ ...preset('medium'), up }).up, up);
});

test('the single level of older versions becomes its preset', () => {
  for (const t of TIERS) assert.deepEqual(cleanSettings({ quality: t }).graphics, { ...preset(t), preset: t === 'high' ? 'auto' : t }, t);
  assert.equal(cleanSettings({ quality: 'medium', fov: 80 }).fov, 80);
  assert.equal(cleanSettings({ quality: 'epic' }).graphics.preset, 'auto');
});

test('the picture shrinks only below the frame rate to hold, and never when told not to', () => {
  const pace = (floor: number, cap: number, ms: number, seconds: number) => {
    const p = new Pace({ getContext: () => ({ getExtension: () => null }) } as unknown as WebGLRenderer);
    p.hold(floor, cap);
    Object.assign(p, { busy: 0 });
    for (let t = 1000; t < 1000 + seconds * 1000; t += ms) p.tick(t);
    return p.scale;
  };
  assert.equal(pace(0, 0, 60, 10), 1, 'never');
  assert.ok(pace(60, 0, 1000 / 40, 10) < 1, '40 frames where 60 are wanted');
  assert.equal(pace(30, 0, 1000 / 40, 10), 1, '40 frames where 30 are enough');
  assert.equal(pace(120, 60, 1000 / 60, 10), 1, 'the limit of the player is no reason to shrink');
  assert.ok(pace(120, 0, 1000 / 60, 10) < 1, '60 frames where 120 are wanted');
  assert.ok(pace(60, 0, 1000 / 20, 20) >= 0.55, 'there is a smallest size');
});

test('the resolution stays as it is until the player asks for less', () => {
  for (const t of [...TIERS, 'phone'] as const) assert.equal(preset(t).floor, 0, t);
  const { floorSet: _, ...old } = { ...preset('high'), preset: 'auto', floor: 60 }, floorOf = (raw: object) => { const g = cleanGraphics(raw); return [g.floor, g.floorSet]; };
  assert.deepEqual(floorOf(old), [0, false], 'the default of older versions');
  assert.deepEqual(floorOf({ ...old, preset: 'medium', floor: 45 }), [0, false]);
  assert.deepEqual(floorOf({ ...old, preset: 'custom' }), [60, true]);
  assert.deepEqual(floorOf({ ...old, preset: 'custom', floor: 0 }), [0, true]);
  assert.deepEqual(floorOf({ ...old, floor: 30, floorSet: true }), [30, true], 'chosen with a preset');
  const kept = presetFor('low', false, { ...preset('ultra'), floor: 45, floorSet: true, cap: 90 });
  assert.deepEqual([kept.floor, kept.floorSet, kept.cap, kept.grass], [45, true, 90, 'off']);
});

test('each kind of upscaling keeps to its own sizes, unless a frame rate has to be held', () => {
  const upscaled = (up: keyof typeof DRAWN, floor: number, ms: number, seconds = 30) => {
    const p = new Pace({ getContext: () => ({ getExtension: () => null }) } as unknown as WebGLRenderer);
    p.hold(floor, 0);
    Object.assign(p, { lines: 1200, up, gathers: true });
    for (let t = 1000; t < 1000 + seconds * 1000; t += ms) p.tick(t);
    return p;
  };
  for (const [up, [most, least]] of Object.entries(DRAWN) as [keyof typeof DRAWN, readonly [number, number]][]) {
    assert.equal(upscaled(up, 0, 1000 / 44).scale, least, up);
    assert.equal(upscaled(up, 0, 1000 / 60, 120).scale, most, up);
    assert.ok(upscaled(up, 60, 1000 / 44).scale < 0.5, up);
  }
  assert.equal(upscaled('balanced', 0, 1000 / 44).worn, false, 'Automatic stays on Medium at 44 frames');
  assert.ok(upscaled('balanced', 0, 1000 / 30).worn, 'but not at 30');
  assert.ok(upscaled('balanced', 60, 1000 / 44).worn);
});

test('levels that are gone become the one that looked the same', () => {
  const now = (raw: object) => cleanGraphics({ ...preset('high'), preset: 'custom', ...raw });
  assert.deepEqual(PARTS.map((p) => now(Object.fromEntries(PARTS.map((k) => [k, 'ultra'])))[p]), PARTS.map((p) => (p === 'grass' ? 'ultra' : 'high')));
  const old = now({ shadows: 'low', clouds: 'low', ao: 'low', aa: 'low' });
  assert.deepEqual([old.shadows, old.clouds, old.ao, old.aa], ['off', 'off', 'high', 'high']);
});

test('a card that is too slow is noticed while the resolution stays', () => {
  const after = (floor: number, cap: number, ...parts: [ms: number, seconds: number][]) => {
    const p = new Pace({ getContext: () => ({ getExtension: () => null }) } as unknown as WebGLRenderer);
    p.hold(floor, cap);
    let t = 1000;
    for (const [ms, seconds] of parts) for (const end = t + seconds * 1000; t < end; t += ms) p.tick(t);
    return p;
  };
  const slow = after(0, 0, [25, 10]);
  assert.equal(slow.scale, 1);
  assert.ok(slow.worn, `${slow.strain} s`);
  assert.equal(after(0, 0, [1000 / 60, 20]).worn, false, 'fast enough');
  assert.equal(after(0, 30, [1000 / 30, 20]).worn, false, 'the limit of the player is no strain');
  assert.equal(after(0, 0, [25, 8], [1000 / 60, 90]).worn, false, 'a slow start of a good battle');
  assert.ok(after(60, 0, [60, 20]).worn, 'the smallest picture is still too slow');
});

test('on a phone the picture keeps three quarters of its size and waits while shaders are built', () => {
  const page = globalThis as { matchMedia?: unknown }, was = page.matchMedia, programs: number[] = [];
  page.matchMedia = () => ({ matches: true });
  try {
    const run = (seconds: number, building: boolean) => {
      const p = new Pace({ info: { programs }, getContext: () => ({ getExtension: () => null }) } as unknown as WebGLRenderer);
      p.hold(60, 0);
      for (let t = 1000; t < 1000 + seconds * 1000; t += 50) { if (building) programs.push(1); p.tick(t); }
      return p.scale;
    };
    assert.equal(run(20, false), 0.76, 'the smallest size');
    assert.equal(run(20, true), 1, 'slow only for the shaders');
    assert.equal(run(0.9, false), 1, 'one slow moment');
  } finally { page.matchMedia = was; }
});

test('the effects of an old scene leave no geometry and no material behind', () => {
  const map = { height: () => 0, waterLevel: -1, size: 1, zones: [] } as unknown as GameMap;
  for (const t of TIERS) {
    const fx = new FxSystem(map, qualityOf(preset(t))), left = new Map<BufferGeometry | Material, string>();
    const watch = (x: BufferGeometry | Material, name: string) => { left.set(x, name); (x as BufferGeometry).addEventListener('dispose', () => { left.delete(x); }); };
    for (const [i, root] of ([fx.group, ...fx.nested] as Object3D[]).entries()) root.traverse((o) => {
      const { geometry, material } = o as Mesh;
      if (geometry) watch(geometry, `${i} geometry`);
      for (const m of [material ?? []].flat()) watch(m, `${i} ${m.type}`);
    });
    assert.ok(left.size > 12, t);
    fx.dispose();
    assert.deepEqual([...left.values()], [], t);
  }
});

test('kerbs, rails and ballast turn their upper sides to the sky', async () => {
  for (const id of ['valley', 'snow', 'city', 'coast'] as const) {
    const bars = new RoadTrim(await createMap(id)).group.children.filter((m): m is THREE.Mesh => m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh)), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    assert.ok(bars.length > 0, id);
    let wrong = 0, inward = 0, flat = 0;
    for (const { geometry: g } of bars) for (let i = 0, p = g.getAttribute('position'), q = g.getAttribute('normal'), x = g.getIndex()!; i < x.count; i += 3) {
      a.fromBufferAttribute(p, x.getX(i)); b.fromBufferAttribute(p, x.getX(i + 1)).sub(a); c.fromBufferAttribute(p, x.getX(i + 2)).sub(a);
      n.crossVectors(b, c).normalize();
      if (n.dot(a.fromBufferAttribute(q, x.getX(i))) < 0) inward++;
      if (Math.abs(n.y) > 0.8) { flat++; if (n.y < 0) wrong++; }
    }
    assert.ok(flat > 100, `${id}: ${flat} flat faces`);
    assert.equal(wrong, 0, `${id}: ${wrong} of ${flat} upper sides look down`);
    assert.equal(inward, 0, `${id}: ${inward} faces are lit from the wrong side`);
  }
});
