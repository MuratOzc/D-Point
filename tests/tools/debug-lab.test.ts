import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { flickers, patchFaults, pops, textFaults } from '../../src/dev/debug/boxes.ts';

const part = <T>(name: string) => import(new URL(`../../tools/debug/${name}.mjs`, import.meta.url).href) as Promise<T>;
const { unroll, cropOf, columns } = await part<{ unroll(l: string[]): { line: string; name: string | null; first?: boolean }[]; cropOf(t: string, w: number, h: number): object; columns(n: number, asked?: string): number }>('sheets');
const { leaves } = await part<{ leaves(now: number, last: number, line: object, dice: () => number): number }>('online');
const { SITUATIONS, situation } = await part<{ SITUATIONS: object; situation(name: string, o: object): string[] }>('situations');
const { keep, kept } = await part<{ keep(home: string, n: string, l: string[]): void; kept(home: string, n: string): string[] }>('saved');
const { ownersText } = await part<{ ownersText(now: object, old?: object): string }>('numbers');

const W = 100, H = 60, SCREEN = { left: 0, top: 0, right: W, bottom: H };
const picture = (at: (x: number, y: number) => [number, number, number]) => { const d = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) d.set([...at(i % W, Math.floor(i / W)), 255], i * 4); return d; };
const text = (words: string, x: number, y: number, w = 30) => ({ text: words, x, y, w, h: 10, size: 10 });
const grey = (...v: number[]) => v.map((x) => new Uint8ClampedArray(100).fill(x));

test('a patch without a material is found, a small dark spot and a dark night are not', () => {
  const block = (c: [number, number, number], n: number) => picture((x, y) => (x < n && y < n ? c : [90, 120, 60]));
  assert.match(patchFaults(block([0, 0, 0], 25), W, H)[0]!, /^black patch, 10\.4 %/);
  assert.match(patchFaults(block([255, 0, 255], 25), W, H)[0]!, /^pink/);
  assert.match(patchFaults(block([255, 255, 255], 25), W, H)[0]!, /^white/);
  assert.deepEqual(patchFaults(block([0, 0, 0], 15), W, H), []);
  assert.deepEqual(patchFaults(picture((x) => (x < 50 ? [2, 2, 3] : [20, 20, 30])), W, H), []);
});

test('texts over each other and over the edge are found, a shadow is not', () => {
  assert.equal(textFaults([text('Crew', 10, 10), text('Speed', 15, 12)], SCREEN).length, 1);
  assert.equal(textFaults([text('Ammunition', 85, 10)], SCREEN).length, 1);
  assert.deepEqual(textFaults([text('Crew', 10, 10), text('Crew', 11, 11), text('Speed', 10, 30)], SCREEN), []);
});

test('flicker is back and forth, popping is one step, a slow change is neither', () => {
  assert.equal(flickers(grey(10, 80, 10, 80, 10), 10).share, 1);
  assert.equal(flickers(grey(10, 40, 70, 100, 130), 10).share, 0);
  assert.deepEqual(pops(grey(10, 10, 90, 90, 90)), [1, 0]);
  assert.deepEqual(pops(grey(10, 40, 70, 100, 130)), [0, 0]);
});

test('each gives the orders after it once per choice', () => {
  assert.deepEqual(unroll(['map city', 'each q=low,high w=a|b', 'map city q={q} weather={w}', 'shot', 'sheet a.jpg']).map((x) => x.line), [
    'map city', ...['low', 'high'].flatMap((q) => ['a', 'b'].flatMap((w) => [`map city q=${q} weather=${w}`, 'shot'])), 'sheet a.jpg']);
  assert.deepEqual(unroll(['shot x.jpg', 'each q=low,high', 'shot', 'sheet a.jpg']).map((x) => !!x.first), [false, true, false, false]);
  assert.throws(() => unroll(['each q=low', 'veh {paint}']), /\{paint\} has no choices/);
  assert.throws(() => unroll(['each q']), /each <name>=/);
  assert.deepEqual(cropOf('10%,0,50%,100', 200, 100), { x: 20, y: 0, width: 100, height: 100 });
  assert.throws(() => cropOf('150,0,100,50', 200, 100), /leaves the picture/);
  assert.deepEqual([2, 4, 6, 12].map((n) => columns(n)), [2, 2, 3, 4]);
});

test('a slow line keeps the order and sends lost pieces again', () => {
  const line = { delay: 100, jitter: 0, loss: 1 };
  assert.equal(leaves(0, 0, line, () => 0.5), 50);
  const lost = leaves(0, 0, line, () => 0);
  assert.ok(lost > 150);
  assert.equal(leaves(10, lost, line, () => 0.5), lost);
});

test('situations begin with a map, a saved one comes back', () => {
  for (const name of Object.keys(SITUATIONS)) assert.match(situation(name, {})[0]!, /^map \w+ veh=\w+ q=low/);
  assert.match(situation('duel', { map: 'snow', veh: 'm26' })[0]!, /^map snow veh=m26/);
  assert.throws(() => situation('party', {}), /no scene "party", only duel/);
  const name = `test-${process.pid}`;
  try {
    keep(name, 'a', ['map city', 'run 2']);
    assert.deepEqual(kept(name, 'a'), ['map city', 'run 2']);
    assert.throws(() => kept(`${name}-other`, 'a'), /nothing is saved/);
    assert.throws(() => keep(name, 'last', ['map city']), /last is the name/);
  } finally { rmSync(join(tmpdir(), 'dpoint-saved', name), { recursive: true, force: true }); }
  assert.throws(() => kept(name, 'a'), /nothing is saved/);
});

test('owners stand by size, beside an older build with the difference', () => {
  const o = (trees: number, mb: number) => ({ owners: [{ name: 'roads', meshes: 1, triangles: 1e5, mb: 1 }, { name: 'trees', meshes: 2, triangles: trees, mb: 2 }], pictures: [{ name: 'sky', mb }] });
  const alone = ownersText(o(2e6, 4)), both = ownersText(o(2e6, 4), o(1e6, 4));
  assert.ok(alone.indexOf('trees') < alone.indexOf('roads') && !alone.includes('+'));
  assert.match(both, /trees .*2\.00 M triangles +\+1\.00/);
  assert.match(both, /sky .*4\.0 MB +=/);
});
