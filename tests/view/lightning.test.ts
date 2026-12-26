import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOOT_Y, boltChannel, type Strand } from '../../src/view/env/sky/channel.ts';

const BASE = 850;
const bolts = Array.from({ length: 200 }, (_, i) => boltChannel(Math.sin(i * 2.4) * (500 + i * 30), Math.cos(i * 2.4) * (500 + i * 30), BASE));
const point = (s: Strand, i: number) => [s.at[i * 3], s.at[i * 3 + 1], s.at[i * 3 + 2]];

test('the same strike has the same bolt for every player, another strike another one', () => {
  assert.deepEqual(boltChannel(812.4, -1530.2, BASE).strands.map((s) => [...s.at]), boltChannel(812.4, -1530.2, BASE).strands.map((s) => [...s.at]));
  assert.equal(new Set(bolts.map((b) => b.strands[0].at[300])).size, bolts.length);
});

test('a bolt reaches the ground or stays at the clouds, and its branches fade out above the ground', () => {
  const ground = bolts.filter((b) => b.ground).length / bolts.length;
  assert.ok(ground > 0.5 && ground < 0.85, `${ground}`);
  for (const b of bolts) for (const s of b.strands) {
    const end = point(s, s.at.length / 3 - 1);
    if (s.limb) { assert.ok(s.bright(1) === 0 && end[1] >= 34.9); continue; }
    if (b.ground) assert.equal(end[1], FOOT_Y);
    else for (let i = 0; i < s.at.length / 3; i++) assert.ok(s.at[i * 3 + 1] > BASE - 500);
  }
});

test('no part of a channel runs straight', () => {
  for (const b of bolts) {
    const [s] = b.strands, n = s.at.length / 3 - 1, step = n / 16;
    for (let i = 0; i < n; i += step) {
      const a = point(s, i), e = point(s, i + step), d = e.map((v, k) => v - a[k]), long = Math.hypot(...d);
      let off = 0;
      for (let j = i + 1; j < i + step; j++) { const p = point(s, j).map((v, k) => v - a[k]), t = p.reduce((sum, v, k) => sum + v * d[k], 0) / long ** 2; off = Math.max(off, Math.hypot(...p.map((v, k) => v - d[k] * t))); }
      assert.ok(off > long * 0.02, `${off} of ${long}`);
    }
  }
});
