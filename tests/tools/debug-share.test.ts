import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { orderLike } from '../../src/dev/debug/nearest.ts';
import { put, text } from '../../tools/made.ts';

const part = <T>(name: string) => import(new URL(`../../tools/debug/${name}.mjs`, import.meta.url).href) as Promise<T>;
interface Fake { past: string[]; screenAs: unknown[]; scale?: number; card: string; inLab: string | null; labStale?: boolean; net: null; sides: object[]; said: string[]; made: string[][]; screens: unknown[][]; }
interface Seat { sit(who: string): Promise<void>; again(line: string, starts: boolean): Promise<void>; note(): void; owed: boolean; }
const { Seats, caller } = await part<{ Seats: new (stage: object, port: string, now?: () => number) => Seat; caller(given?: string, env?: object): string }>('seats');
const { filesOf } = await part<{ filesOf(names: string[], out: string): string[] }>('pictures');
const { helpOn } = await part<{ helpOn(word: string): string }>('help');
const { kindOf } = await part<{ kindOf(line: string): { n: number } }>('forecast');

const PORT = `test-${process.pid}`;
function fake(): Fake & object {
  const f = { past: [] as string[], screenAs: ['1600x900', {}] as unknown[], card: 'full', inLab: null, net: null, sides: [], said: [] as string[], made: [] as string[][], screens: [] as unknown[][],
    say(x: string) { f.said.push(x); }, again(l: string[]) { f.made.push(l); return Promise.resolve(); }, screen(...a: unknown[]) { f.screens.push(a); f.screenAs = a; return Promise.resolve(); } };
  return f;
}

test('every caller finds its own battle and screen again, also on a new page', async () => {
  try {
    const f = fake(), seats = new Seats(f, PORT);
    await seats.sit('anna');
    f.past = ['map city', 'cam me'];
    seats.note();
    await seats.sit('ben');
    assert.deepEqual(f.past, []);
    assert.equal(seats.owed, false);
    f.screenAs = ['phone', {}];
    f.past = ['map snow'];
    seats.note();
    await seats.sit('anna');
    assert.deepEqual([f.past, f.screens.at(-1)], [['map city', 'cam me'], ['1600x900', {}]]);
    await seats.again('names vehicles', false);
    assert.equal(f.made.length, 0);
    await seats.again('shot a.png', false);
    await seats.again('shot b.png', false);
    assert.deepEqual(f.made, [['map city', 'cam me']]);
    assert.match(f.said.at(-1)!, /YOUR BATTLE AGAIN, another caller/);
    const next = fake(), later = new Seats(next, PORT);
    await later.sit('ben');
    await later.again('run 1', false);
    assert.deepEqual([next.made, next.screens], [[['map snow']], [['phone', {}]]]);
    const own = fake(), begun = new Seats(own, PORT);
    await begun.sit('ben');
    await begun.again('map city', true);
    assert.deepEqual(own.made, []);
    const old = fake(), much = new Seats(old, PORT, () => Date.now() + 5 * 3600_000);
    await much.sit('ben');
    assert.deepEqual(old.past, []);
  } finally { rmSync(join(tmpdir(), 'dpoint-seats', `${PORT}.json`), { force: true }); }
});

test('a conversation has a name of its own, a given one goes before it', () => {
  assert.equal(caller('anna', {}), 'anna');
  assert.notEqual(caller(undefined, { CLAUDE_CODE_SESSION_ID: 'a' }), caller(undefined, { CLAUDE_CODE_SESSION_ID: 'b' }));
  assert.equal(caller(undefined, { T3CODE_THREAD_ID: 'a', CLAUDE_CODE_SESSION_ID: 'x' }), caller(undefined, { T3CODE_THREAD_ID: 'a', CLAUDE_CODE_SESSION_ID: 'y' }));
});

test('pictures for a sheet are found by name and pattern, in the order of their numbers', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-pictures-'));
  try {
    for (const n of [1, 2, 10]) writeFileSync(join(dir, `a${n}.jpg`), '');
    assert.deepEqual(filesOf(['a*.jpg'], dir).map((f) => f.slice(-7).replace(/^.*[\\/]/, '')), ['a1.jpg', 'a2.jpg', 'a10.jpg']);
    assert.throws(() => filesOf(['b.jpg'], dir), /no picture b\.jpg/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a wrong order names the right one, help knows single orders, waiting for a script is not foretold', () => {
  const known = ['map', 'end', 'eval', 'cam', 'weather'];
  assert.equal(orderLike('finish', known), ', but end');
  assert.equal(orderLike('wether', known), ', but weather');
  assert.equal(orderLike('qqqq', known), '');
  assert.match(helpOn('cam'), /^scene +cam <spot>/);
  assert.ok(helpOn('cam').split('\n').length < 6);
  assert.throws(() => helpOn('zebra'), /no topic and no order "zebra"/);
  assert.equal(kindOf('eval await x').n, 0);
});

test('a made file replaces the one before and leaves nothing beside it', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-put-'));
  try { put(join(dir, 'a.bin'), 'one'); put(join(dir, 'a.bin'), 'two'); assert.equal(text(join(dir, 'a.bin')), 'two'); assert.throws(() => put(join(dir, 'none', 'a.bin'), 'x')); } finally { rmSync(dir, { recursive: true, force: true }); }
});
