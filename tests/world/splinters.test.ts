import assert from 'node:assert/strict';
import { test } from 'node:test';
import { edgesOf, type Edges } from '../../src/world/props/shape.ts';
import { createMap } from '../helpers/maps.ts';

const corners = (e: Edges, wider: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < e.length; i += 3) {
    const k = (i + 3) % e.length, w = e[i] * e[k + 1] - e[k] * e[i + 1], a = e[i + 2] + wider, b = e[k + 2] + wider;
    if (Math.abs(w) > 1e-9) out.push([(a * e[k + 1] - b * e[i + 1]) / w, (e[i] * b - e[k] * a) / w]);
  }
  return out;
};

test('an outline widened by half a tank grows no spikes', async () => {
  const wider = 2, most = wider * Math.SQRT2 + 0.05;
  for (const id of ['city', 'snow'] as const) {
    const m = await createMap(id, 7);
    let sharp = 0, worst = 0;
    for (const p of m.props) {
      if (p.part || !p.solid || p.crushT < 16) continue;
      for (const e of edgesOf(p, p.deck ? m.height(p.x, p.z, -Infinity) : p.y)) {
        const slim = corners(e, 0), wide = corners(e, wider);
        for (const [x, z] of wide) worst = Math.max(worst, Math.min(...slim.map(([a, b]) => Math.hypot(x - a, z - b))));
        sharp++;
      }
    }
    assert.ok(sharp > 1000, `${id}: only ${sharp} outlines`);
    assert.ok(worst <= most, `${id}: ${worst.toFixed(1)} m from the nearest corner`);
  }
});
