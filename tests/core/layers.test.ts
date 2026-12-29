import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const BELOW: Record<string, string[]> = { core: [], world: ['core'], content: ['core', 'world'], battle: ['core', 'world', 'content'], net: ['core', 'world', 'content', 'battle'] };
BELOW.server = [...BELOW.net!, 'net'];
BELOW.words = ['core', 'world', 'content', 'battle'];
BELOW.view = [...BELOW.server, 'words'];
BELOW.sound = BELOW.server;
BELOW.play = [...BELOW.view, 'view', 'sound'];
BELOW.menu = [...BELOW.play, 'play'];

const slash = (p: string) => p.replaceAll('\\', '/');
const files = (dir: string) => readdirSync(join(ROOT, dir), { recursive: true }).map((f) => `${dir}/${slash(String(f))}`).filter((f) => /\.tsx?$/.test(f));
const layerOf = (f: string) => { const [top, next] = f.split('/'); return top === 'src' ? next! : top!; };
const importsOf = (text: string) => [...text.matchAll(/(?:\bfrom|\bimport|\bimport\(|new URL\()\s*'(\.[^']+)'/g)].map((m) => m[1]!);

test('every folder of the source imports only from the layers below it', () => {
  const wrong: string[] = [];
  let seen = 0;
  for (const f of [...files('src'), ...files('server')]) {
    const own = layerOf(f);
    if (own === 'dev' || own === 'main.tsx') continue;
    assert.ok(BELOW[own], `${f} lies in no layer`);
    for (const to of importsOf(readFileSync(join(ROOT, f), 'utf8'))) {
      const target = slash(relative(ROOT, join(ROOT, dirname(f), to))), layer = layerOf(target);
      if (target.startsWith('..') || target === '') continue;
      seen++;
      if (layer !== own && !BELOW[own]!.includes(layer)) wrong.push(`${f} imports ${target}`);
    }
  }
  assert.ok(seen > 2000, `${seen}`);
  assert.deepEqual(wrong, []);
});
