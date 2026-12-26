import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const part = <T>(name: string) => import(new URL(`../../tools/debug/${name}.mjs`, import.meta.url).href) as Promise<T>;
type Kind = { key: string; n: number; guess: number };
const { Watch, Fault, placeIn, shaderFault } = await part<{ Watch: new (page: object, o: object) => { during<T>(f: () => Promise<T>): Promise<T> }; Fault: ErrorConstructor; placeIn(stack: string, where: (url: string, line: number) => string): string; shaderFault(text: string): string }>('watch');
const { Forecast, kindOf } = await part<{ Forecast: new () => { known: object; warn(kinds: Kind[]): string | null }; kindOf(line: string): Kind }>('forecast');
const { screenOf } = await part<{ screenOf(name: string, o?: object): { size: number[]; touch: boolean; notch: number[] } }>('hands');
const { ALL, HELP } = await part<{ ALL: string; HELP: string }>('help');

test('a script error ends the order that runs, with its place in the code', async () => {
  const page = new EventEmitter(), said: string[] = [], watch = new Watch(page, { say: (x: string) => said.push(x) }), never = () => new Promise<void>(() => {});
  const ends = assert.rejects(watch.during(never), (e: Error) => e instanceof Fault && e.message === 'script error: x is not defined at src/play/life.ts:12');
  page.emit('pageerror', Object.assign(new Error('x is not defined'), { stack: 'ReferenceError: x is not defined\n    at f (http://localhost:1/node_modules/three.js:9:1)\n    at g (http://localhost:1/src/play/life.ts:12:7)' }));
  await ends;
  assert.equal(await watch.during(() => Promise.resolve(3)), 3);
  page.emit('pageerror', new Error('between two orders'));
  await assert.rejects(watch.during(never), /between two orders/);
  assert.deepEqual(said, []);
});

test('a shader that does not compile is one line', () => {
  const text = 'THREE.WebGLProgram: Shader Error 0 - VALIDATE_STATUS false\n\nMaterial Name: smoke\nMaterial Type: ShaderMaterial\n\nProgram Info Log: Fragment shader is not compiled.\nFRAGMENT\n\nERROR: 0:94: \'nope\' : undeclared identifier\n\n  93: void main() {\n> 94:   c += nope;\n  95: }';
  assert.equal(shaderFault(text), "the shader smoke does not compile: ERROR: 0:94: 'nope' : undeclared identifier   in: c += nope;");
  assert.equal(placeIn('at f (http://localhost:1/node_modules/three.js:9:1)', () => 'x'), '');
});

test('long calls are told before they start', () => {
  const f = new Forecast();
  f.known = {};
  assert.equal(f.warn([kindOf('map city'), kindOf('shot a.png')]), null);
  assert.match(f.warn([kindOf('film a.mp4 s=30'), kindOf('live 5')])!, /^about 160 s for 2 parts/);
});

test('screens have the size, the touch and the notch of what they are named after', () => {
  assert.deepEqual(screenOf('phone'), { size: [844, 390], dpr: 2, touch: true, notch: [47, 0, 47, 21] });
  assert.deepEqual(screenOf('700x300', { touch: '1', notch: '1,2,3,4' }).notch, [1, 2, 3, 4]);
  assert.throws(() => screenOf('fridge'), /no screen "fridge", only phone/);
});

test('the help names every order and the short one stays short', () => {
  const dir = new URL('../../src/dev/debug/', import.meta.url), here = readdirSync(dir).flatMap((f) => [...readFileSync(new URL(f, dir), 'utf8').matchAll(/^ {4}(\w+): \{ opts: '([^']*)'/gm)].map((m) => m[1]));
  const tool = [...readFileSync(new URL('../../tools/debug/stage.mjs', import.meta.url), 'utf8').matchAll(/verb === '(\w+)'/g)].map((m) => m[1]);
  assert.ok(here.length > 30 && tool.length > 12);
  assert.deepEqual([...new Set([...here, ...tool])].filter((x) => x !== 'scale' && !new RegExp(`\\b${x}\\b`).test(ALL)), []);
  assert.ok(HELP.split('\n').length < 26);
});
