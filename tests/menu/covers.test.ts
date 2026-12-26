import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const FILES = ['index.html', ...readdirSync(join(ROOT, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).map((f) => join('src', f))];
const HIDDEN = /(?:^|[;\s])(?:opacity:\s*0(?:\.0+)?%?|visibility:\s*hidden|display:\s*none|(?:transform:\s*)?scale(?:\(|:\s*)0\)?)\s*(?:;|$)/;
const COVERS = /(?:^|[;\s])inset:\s*0\s*(?:;|$)/;

function stuck(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, ''), leaves = new Set<string>(), rules = new Map<string, string>();
  const plain = text.replace(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)\s*\}/g, (_, name: string, frames: string) => {
    for (const [, at, body] of frames.matchAll(/([^{}]*)\{([^{}]*)\}/g)) if (/\bto\b|\b100%/.test(at) && HIDDEN.test(body)) leaves.add(name);
    return '';
  });
  for (const [, selectors, body] of plain.matchAll(/([^{};]+)\{([^{}]*)\}/g)) for (const s of selectors.split(',')) rules.set(s.trim(), `${rules.get(s.trim()) ?? ''};${body}`);
  return [...rules].filter(([, body]) => {
    const names = [...body.matchAll(/animation(?:-name)?:([^;]*)/g)].flatMap(([, v]) => v.split(/[\s,]+/));
    return COVERS.test(body) && !HIDDEN.test(body) && names.some((n) => leaves.has(n));
  }).map(([s]) => s);
}

test('a cover that only its animation takes away is found', () => {
  const lift = '@keyframes lift { from { opacity: 1; } to { opacity: 0; } }';
  assert.deepEqual(stuck(`.a::after { inset: 0; background: #000; animation: lift 1s forwards; } ${lift}`), ['.a::after']);
  assert.deepEqual(stuck(`.a { inset: 0; } ${lift} .a { animation: lift 1s forwards; }`), ['.a']);
  assert.deepEqual(stuck(`.a::after { inset: 0; opacity: 0; animation: lift 1s; } ${lift}`), []);
});
test('no page stays covered for players who have animations switched off', () => {
  assert.deepEqual(stuck(FILES.map((f) => readFileSync(join(ROOT, f), 'utf8')).join('\n')), []);
});
