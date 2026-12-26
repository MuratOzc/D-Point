import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import type { PropKind } from '../../src/world/types.ts';
import { BAKED } from '../../src/view/env/props/baked.ts';
import { MODELS } from '../../src/world/props/models.ts';

type Three = [number, number, number];
type Size = 'small' | 'row' | 'machine' | 'big';
type Budget = Record<Size, Three> & { kinds: Record<Exclude<Size, 'small'>, string[]> };
interface Gltf { nodes: { name?: string; mesh?: number }[]; meshes: { primitives: { indices: number; material?: number; attributes: Record<string, number> }[] }[]; accessors: { count: number }[]; materials?: { name?: string }[]; images?: unknown[]; }
const DIR = 'public/assets/props', budget = JSON.parse(readFileSync('tools/blender/budget.json', 'utf8')) as Budget;
const files = readdirSync(DIR), models = files.filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4));
const sizeOf = (kind: string): Size => (['row', 'machine', 'big'] as const).find((s) => budget.kinds[s].includes(kind)) ?? 'small';
function gltf(kind: string) {
  const b = readFileSync(`${DIR}/${kind}.glb`);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf;
}
function pixels(path: string): [number, number] {
  const b = readFileSync(path), kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >>> 14) & 0x3fff)]; }
  return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
}

test('no raw scan ships: every step stays under three times the aim of its class', () => {
  const over: string[] = [];
  for (const kind of models) {
    const g = gltf(kind), size = sizeOf(kind);
    for (const n of g.nodes) {
      if (n.mesh === undefined) continue;
      const m = /^v\d+x?_lod([0-2])$/.exec(n.name ?? '');
      assert.ok(m, `${kind}.glb: object "${n.name}" is not named v<n>_lod<0..2> or v<n>x_lod<0..2>`);
      const tris = g.meshes[n.mesh].primitives.reduce((a, p) => a + g.accessors[p.indices].count / 3, 0), most = 3 * budget[size][Number(m[1])];
      if (tris > most) over.push(`${kind} ${n.name}: ${tris} triangles, ${most} allowed for ${size}`);
    }
  }
  assert.deepEqual(over, []);
});

test('pictures are 1024 at most and none hides in a model', () => {
  for (const kind of models) assert.equal(gltf(kind).images?.length ?? 0, 0, `${kind}.glb carries pictures`);
  for (const f of files.filter((n) => n.endsWith('.webp'))) {
    const [w, h] = pixels(`${DIR}/${f}`);
    assert.ok(w === h && w <= 1024 && Number.isInteger(Math.log2(w)), `${f} is ${w} x ${h}`);
  }
});

test('every row has its files and its models', () => {
  for (const [kind, row] of Object.entries(BAKED) as [PropKind, NonNullable<(typeof BAKED)[PropKind]>][]) {
    const sheets = typeof row.sheets === 'object' ? row.sheets : [kind, `${kind}_b`, `${kind}_c`].slice(0, row.sheets ?? 1);
    assert.ok(sheets.length <= (typeof row.sheets === 'object' ? 8 : 3), `${kind}: ${sheets.length} sheets`);
    for (const s of sheets) for (const f of [`${s}.webp`, `${s}_n.webp`]) assert.ok(existsSync(`${DIR}/${f}`), `${kind}: ${f} is missing`);
    assert.ok(models.includes(kind), `${kind}.glb is missing`);
    const names = new Set(gltf(kind).nodes.map((n) => n.name));
    for (let v = 0; v < MODELS[kind]!.variants; v++) for (const s of names.has(`v${v}x_lod0`) ? ['', 'x'] : ['']) for (const l of [0, 1, 2]) assert.ok(names.has(`v${v}${s}_lod${l}`), `${kind}.glb: v${v}${s}_lod${l} is missing`);
    assert.ok(row.mid < row.far && row.far < row.end, `${kind}: distances ${row.mid}, ${row.far}, ${row.end}`);
  }
});
