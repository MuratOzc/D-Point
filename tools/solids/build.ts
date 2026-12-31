// node tools/solids/build.ts [kind ...]   cuts the solid shapes of the props from their models and writes src/world/props/solids.data.ts
import { fork } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { PropKind } from '../../src/world/types.ts';
import { MODELS } from '../../src/world/props/models.ts';
import { meshesOf } from '../../tests/helpers/meshes.ts';
import { cut, wrap, type CutOptions } from './cut.ts';

const OUT = new URL('../../src/world/props/solids.data.ts', import.meta.url), WORKERS = 3;
const USUAL: CutOptions = { cell: [0.03, 0.1], gap: 0.045, most: 32, corners: 13 };
const OTHER: Partial<Record<string, Partial<CutOptions>>> = {
  piperack: { most: 96, gap: 0.03 }, quaycrane: { most: 96, gap: 0.03 }, derrick: { most: 150, gap: 0.03 }, pylon: { most: 90, gap: 0.03 }, trestle: { most: 80, gap: 0.03 }, watertank: { most: 64, gap: 0.03 }, avfence: { most: 40 }, conveyor: { most: 64, gap: 0.03 },
  pumpjack: { most: 56 }, hedgehog: { most: 24, gap: 0.03 }, barricade: { most: 48 }, stubwall: { most: 48, gap: 0.03 }, shard: { most: 48, gap: 0.03 }, trawler: { most: 48 }, blacktent: { most: 48 }, camonet: { most: 48 }, lorry: { most: 40 },
  ship: { cell: [0.2, 0.3], most: 160, gap: 0.2 }, bridge: { cell: [0.1, 0.16], most: 160, gap: 0.04, window: 0.15 }, stonearch: { cell: [0.1, 0.16], most: 48, gap: 0.06 }, stonepier: { cell: [0.1, 0.2], most: 12, gap: 0.08 }, railtunnel: { cell: [0.1, 0.14], most: 260, gap: 0.08, window: 0.2 }, tunnel: { cell: [0.1, 0.2], most: 32, gap: 0.08 }, flare: { cell: [0.1, 0.16], most: 200 }, column: { cell: [0.08, 0.14], most: 56 },
};
// Keep open steel bridge trusses as individual beams so axis-aligned cuts do not seal them into solid walls.
function bridgeTruss(t: Float64Array): [number, number, number][][] | null {
  const n = t.length / 9, parent = new Int32Array(n).fill(-1), vmap = new Map<string, number>();
  const find = (a: number): number => (parent[a]! < 0 ? a : (parent[a] = find(parent[a]!)));
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const o = i * 9 + k * 3, key = `${Math.round(t[o]! * 100)},${Math.round(t[o + 1]! * 100)},${Math.round(t[o + 2]! * 100)}`, prev = vmap.get(key);
    if (prev !== undefined) { const a = find(i), b = find(prev); if (a !== b) parent[a] = b; } else vmap.set(key, i);
  }
  const comps = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const r = find(i), l = comps.get(r); if (l) l.push(i); else comps.set(r, [i]); }
  const lower: number[] = [], upper: [number, number, number][][] = [];
  for (const tris of comps.values()) {
    let y1 = -Infinity;
    for (const i of tris) for (let k = 0; k < 3; k++) y1 = Math.max(y1, t[i * 9 + k * 3 + 1]!);
    if (y1 > 1.25) {
      if (tris.length <= 2) continue;
      const pts: [number, number, number][] = [];
      for (const i of tris) for (let k = 0; k < 3; k++) pts.push([t[i * 9 + k * 3]!, t[i * 9 + k * 3 + 1]!, t[i * 9 + k * 3 + 2]!]);
      const w = wrap(pts, 12);
      if (w) upper.push(w);
    } else for (const i of tris) for (let k = 0; k < 9; k++) lower.push(t[i * 9 + k]!);
  }
  return upper.length > 30 ? [...cut(Float64Array.from(lower), { cell: [0.12, 0.2], most: 60, gap: 0.05, corners: 13 }), ...upper] : null;
}
const pack = (looks: readonly (readonly number[])[]): string => Buffer.from(Int16Array.from(looks.flat()).buffer).toString('base64');
async function shape(kind: string, v: number): Promise<number[]> {
  const { whole } = await meshesOf(kind), t = whole[v]!, same = whole.findIndex((s) => s.length === t.length && s.every((x, i) => Math.abs(x - t[i]!) < 0.005));
  if (same < v) return [-same - 1];
  const parts = (kind === 'bridge' ? bridgeTruss(t) : null) ?? cut(t, { ...USUAL, ...OTHER[kind] });
  return [parts.length, ...parts.flatMap((p) => [p.length, ...p.flat().map((x) => Math.round(x * 100))])];
}

type Job = [kind: string, v: number];
if (process.send) {
  process.on('message', async (job: Job | null) => { if (!job) process.exit(0); process.send!([...job, await shape(...job)]); });
  process.send(null);
} else {
  const want = process.argv.slice(2), kinds = Object.keys(MODELS).filter((k) => !want.length || want.includes(k)), weight = (k: string): number => OTHER[k]?.most ?? USUAL.most;
  const todo = kinds.sort((a, b) => weight(b) - weight(a)).flatMap((k) => Array.from({ length: MODELS[k as PropKind]!.variants }, (_, v): Job => [k, v])), looks = new Map<string, number[][]>(kinds.map((k) => [k, []]));
  await Promise.all(Array.from({ length: Math.min(WORKERS, todo.length) }, () => new Promise<void>((done) => {
    const w = fork(fileURLToPath(import.meta.url));
    w.on('message', (m: [string, number, number[]] | null) => { if (m) looks.get(m[0])![m[1]] = m[2]; w.send(todo.shift() ?? null); });
    w.on('exit', () => done());
  })));
  const made = new Map<string, string>(want.length ? [...readFileSync(OUT, 'utf8').matchAll(/^ {2}(\w+): '(.*)',$/gm)].map((m) => [m[1]!, m[2]!]) : []);
  for (const [k, l] of looks) { made.set(k, pack(l)); console.log(k, l.map((q) => q[0]).join(' ')); }
  writeFileSync(OUT, `/** Written by tools/solids/build.ts from public/assets/props/*.glb. */\nexport const SOLID_DATA: Readonly<Record<string, string>> = {\n${[...made].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, s]) => `  ${k}: '${s}',`).join('\n')}\n};\n`);
}
