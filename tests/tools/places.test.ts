import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

interface Place { (): void; idle(): void; busy(): boolean; taken(): string | null; }
interface Ask { root: string; who: string; say?: (x: string) => void; first?: boolean; grace?: number; left?: () => boolean; }
interface Scene { past: string[]; inLab?: string | null; online?: boolean; }
const part = <T>(name: string) => import(new URL(`../../tools/${name}.mjs`, import.meta.url).href) as Promise<T>;
const { slot } = await part<{ slot(name: string, o: Ask): Promise<Place | null> }>('slots');
const { alone, pipe } = await part<{ alone<T>(path: string, f: () => Promise<T>): Promise<T>; pipe(...parts: string[]): string }>('pipes');
const { Memory, claimPorts, doorOf, keyOf } = await part<{ Memory: new (key: string, home: string) => { read(now?: number): Scene | null; write(m: Scene): void; forget(): void }; claimPorts(key: string, who: string, given?: number): Promise<number>; doorOf(key: string): string; keyOf(root: string, name?: string): string }>('debug/pages');
const { Lost } = await part<{ Lost: new () => { was: object | null; notice: string; orders: string[]; lose(s: Scene, why: string): void; bars(l: string): boolean; begun(l: string): void } }>('debug/lost');

const SLOTS = new URL('../../tools/slots.mjs', import.meta.url).href, nap = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
async function inRoot(f: (root: string, ask: (who: string, more?: Partial<Ask>) => Promise<Place | null>) => Promise<void>) {
  const root = mkdtempSync(join(tmpdir(), 'dpoint-places-'));
  try { await f(root, (who, more) => slot('browser', { root, who, grace: 0, say: () => {}, ...more })); } finally { rmSync(root, { recursive: true, force: true }); }
}
const settled = async (p: Promise<unknown>, ms = 1500) => { let done = false; void p.then(() => { done = true; }); await nap(ms); return done; };

test('three have a place, the fourth is told who holds them and gets the one idle longest', () => inRoot(async (_, ask) => {
  const [a, b, c] = [(await ask('anna'))!, (await ask('ben'))!, (await ask('cleo'))!], said: string[] = [];
  const dora = ask('dora in D-Point/battle', { say: (x) => said.push(x) });
  assert.equal(await settled(dora), false);
  assert.match(said[0], /3 of 3 taken: anna, busy \| ben, busy \| cleo, busy/);
  b.idle();
  await nap(50);
  a.idle();
  while (!b.taken()) await nap(20);
  assert.equal(b.taken(), 'dora in D-Point/battle');
  assert.equal(b.busy(), false);
  assert.equal(a.busy(), true);
  assert.equal(c.busy(), true);
  assert.equal(await settled(dora, 500), false);
  b();
  const d = (await dora)!;
  assert.equal(d.busy(), true);
  assert.equal(b.busy(), false);
  for (const x of [a, c, d]) x();
}));

test('a page that was idle only for a moment, or works again, keeps its place', () => inRoot(async (_, ask) => {
  const all = [await ask('anna'), await ask('ben'), await ask('cleo')];
  let left = false;
  const dora = ask('dora', { grace: 5000, left: () => left });
  all[0]!.idle();
  assert.equal(await settled(dora), false);
  assert.equal(all[0]!.taken(), null);
  assert.equal(all[0]!.busy(), true);
  left = true;
  assert.equal(await dora, null);
  for (const x of all) x!();
}));

test('those who wait go in their order, and one place is not given to two', () => inRoot(async (root, ask) => {
  const all = [await ask('anna'), await ask('ben'), await ask('cleo')], got: string[] = [];
  const wait = (who: string) => ask(who).then((p) => { got.push(who); return p!; }), dora = wait('dora');
  await nap(50);
  const emil = wait('emil');
  await nap(700);
  all[1]!();
  const d = await dora;
  assert.equal(await settled(emil, 1000), false);
  assert.deepEqual(readdirSync(root).filter((f) => /^browser-\d$/.test(f)).length, 3);
  all[0]!();
  (await emil)();
  d();
  all[2]!();
  assert.deepEqual(got, ['dora', 'emil']);
}));

test('the file player leaves one place, the file first keeps all for those who may go first', () => inRoot(async (root, ask) => {
  mkdirSync(root, { recursive: true });
  writeFileSync(join(root, 'player'), '');
  const a = (await ask('anna'))!, ben = ask('ben');
  assert.equal(await settled(ben), false);
  a();
  (await ben)!();
  rmSync(join(root, 'player'));
  writeFileSync(join(root, 'first'), '');
  const cleo = ask('cleo');
  assert.equal(await settled(cleo), false);
  (await ask('dora', { first: true }))!();
  rmSync(join(root, 'first'));
  (await cleo)!();
}));

test('a killed process leaves neither its place nor its turn behind', () => inRoot(async (root, ask) => {
  const run = (who: string) => new Promise<ChildProcess>((ok) => {
    const kid = spawn(process.execPath, ['--input-type=module', '-e', `import { slot } from ${JSON.stringify(SLOTS)}; const [root, who] = process.argv.slice(1); await slot('browser', { root, who, say: () => console.log('waits') }); console.log('has it'); setInterval(() => {}, 1000);`, root, who], { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
    kid.stdout.once('data', () => ok(kid));
  });
  const kids = [await run('one'), await run('two'), await run('three'), await run('waiting')], mine = ask('anna');
  try {
    assert.equal(await settled(mine, 800), false);
    kids[3].kill('SIGKILL');
    kids[1].kill('SIGKILL');
    (await mine)!();
  } finally { for (const k of kids) k.kill('SIGKILL'); }
}));

test('a name has its own door and ports, and only one process stands behind a door', async () => {
  assert.equal(keyOf('C:/a', 'anna'), keyOf('c:/A', 'anna'));
  assert.equal(new Set([keyOf('C:/a'), keyOf('C:/a', 'anna'), keyOf('C:/a', 'ben'), keyOf('C:/b', 'anna')].map(doorOf)).size, 4);
  const key = keyOf('C:/a', `test ${process.pid}`), one = await claimPorts(key, 'anna'), two = await claimPorts(key, 'ben');
  assert.ok(Math.abs(one - two) >= 10);
  await assert.rejects(claimPorts(key, 'cleo', one), /belongs to anna/);
  let inside = 0, most = 0;
  await Promise.all([1, 2, 3, 4].map(() => alone(pipe('test', key), async () => { most = Math.max(most, ++inside); await nap(20); inside--; })));
  assert.equal(most, 1);
});

test('a lost scene is told until another begins, and nothing that needs it runs', () => {
  const l = new Lost();
  l.lose({ past: [] }, 'nobody cares');
  assert.equal(l.was, null);
  assert.throws(() => l.orders, /no scene was lost/);
  l.lose({ past: ['map city', 'cam me'] }, 'ben took the place');
  l.lose({ past: ['map snow'] }, 'later');
  assert.match(l.notice, /^YOUR SCENE IS GONE: ben took the place.*map city \| cam me/);
  assert.deepEqual(['shot a.png', 'eval 1', 'run 3', 'read', 'page pause'].map((x) => l.bars(x)), [true, true, true, true, true]);
  assert.deepEqual(['map snow', 'load last', 'screen phone', 'sheet a.jpg b.png', 'lab vehicle'].map((x) => l.bars(x)), [false, false, false, false, false]);
  assert.deepEqual(l.orders, ['map city', 'cam me']);
  l.begun('screen phone');
  assert.ok(l.was);
  l.begun('map snow');
  assert.equal(l.bars('shot a.png'), false);
});

test('what a caller had is remembered beyond its page for two hours', () => {
  const home = mkdtempSync(join(tmpdir(), 'dpoint-memory-'));
  try {
    const m = new Memory('a', home);
    m.write({ past: ['map city'] });
    assert.deepEqual(new Memory('a', home).read()!.past, ['map city']);
    assert.equal(new Memory('b', home).read(), null);
    assert.equal(m.read(Date.now() + 3 * 3600_000), null);
    m.forget();
    assert.equal(existsSync(join(home, 'a.json')), false);
  } finally { rmSync(home, { recursive: true, force: true }); }
});
