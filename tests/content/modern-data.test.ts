import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODERN_GROUND } from '../../src/content/modern/index.ts';
import { centroid, polyNormal } from '../../src/content/blueprint.ts';
import { Rng } from '../../src/core/math.ts';
import type { ArmorPlate, PartVolume } from '../../src/core/types/armour.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { V3 } from '../../src/core/types/ids.ts';

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const STRUCTURE = new Set(['rha', 'cast', 'composite']);
const EXTERNAL = new Set(['barrel', 'track_l', 'track_r', 'optics', 'radar', 'launcher']);

const offset = (d: GroundDef, g: string): V3 => (g === 'hull' ? [0, 0, 0] : g === 'turret' ? d.turret.pivot : add(d.turret.pivot, d.gun.pivot));
interface Face { p: ArmorPlate; n: V3; vs: readonly V3[]; }
interface Hit { t: number; facing: number; p: ArmorPlate; }
function firstHit(faces: Face[], o: V3, dir: V3): Hit | null {
  let best: Hit | null = null;
  for (const { p, n, vs } of faces) {
    const dn = dot(n, dir);
    if (Math.abs(dn) < 1e-9) continue;
    const t = dot(n, sub(vs[0], o)) / dn;
    if (t < 1e-6 || (best && t >= best.t)) continue;
    const q: V3 = [o[0] + dir[0] * t, o[1] + dir[1] * t, o[2] + dir[2] * t];
    if (vs.every((v, i) => dot(cross(sub(vs[(i + 1) % vs.length], v), sub(q, v)), n) >= -1e-6)) best = { t, facing: dn, p };
  }
  return best;
}

for (const d of MODERN_GROUND) {
  const armour: Face[] = d.plates.filter((p) => STRUCTURE.has(p.material) && !p.hidden).map((p) => {
    const vs = p.verts.map((v) => add(v, offset(d, p.group)));
    return { p, n: polyNormal(vs), vs };
  });

  test(`${d.id}: plates are planar, convex, uniquely named`, () => {
    const ids = d.plates.map((p) => p.id);
    assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
    for (const p of d.plates) {
      const n = polyNormal(p.verts), c = centroid(p.verts);
      for (const [i, v] of p.verts.entries()) {
        assert.ok(Math.abs(dot(n, sub(v, c))) < 0.004, `${p.id} not planar`);
        const a = p.verts[(i + 1) % p.verts.length]!, b = p.verts[(i + 2) % p.verts.length]!;
        assert.ok(dot(cross(sub(a, v), sub(b, a)), n) > -1e-6, `${p.id} not convex`);
      }
      assert.ok(p.thicknessMm > 0, p.id);
    }
  });

  test(`${d.id}: crew compartment is watertight with outward normals`, () => {
    const rng = new Rng(7), leaks = new Set<string>();
    for (const c of d.crew) {
      const o = add(c.center, offset(d, c.group));
      for (let i = 0; i < 4000; i++) {
        const y = rng.range(-1, 1), a = rng.range(0, Math.PI * 2), r = Math.sqrt(1 - y * y);
        const dir: V3 = [Math.cos(a) * r, y, Math.sin(a) * r];
        const h = firstHit(armour, o, dir);
        if (!h) leaks.add(`${c.id} open along ${dir.map((v) => v.toFixed(1))}`);
        else if (h.facing < 0 && h.p.group !== 'gun') leaks.add(`${c.id}: ${h.p.id} faces inward`);
      }
    }
    assert.deepEqual([...leaks], []);
  });

  test(`${d.id}: crew and internal modules sit inside the armour`, () => {
    const dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const problems: string[] = [];
    const check = (v: PartVolume): void => {
      const o = offset(d, v.group), k = v.shape && v.shape !== 'box' ? 0.35 : 0.5;
      for (const sx of [-k, k]) for (const sy of [-k, k]) for (const sz of [-k, k]) {
        const q = add(o, [v.center[0] + sx * v.size[0], v.center[1] + sy * v.size[1], v.center[2] + sz * v.size[2]]);
        const open = dirs.find((dir) => !firstHit(armour, q, dir));
        if (open) problems.push(`${v.id} corner ${q.map((n) => n.toFixed(2))} open along ${open}`);
      }
    };
    d.crew.forEach(check);
    d.modules.filter((m) => !EXTERNAL.has(m.type)).forEach(check);
    assert.deepEqual(problems, []);
  });

  test(`${d.id}: weapons, ammunition and stats are consistent`, () => {
    const main = d.weapons[0]!;
    for (const m of main.muzzles) assert.ok(Math.abs(m[2] - d.gun.barrelLength) < 0.01, 'muzzle at barrel end');
    const rounds = d.modules.reduce((s, m) => s + (m.type === 'ammo' ? m.rounds ?? 0 : 0), 0);
    assert.equal(rounds, main.ammo.reduce((s, a) => s + a.count, 0), 'rack rounds match load');
    assert.ok(d.cost >= 110 && d.cost <= 300);
    for (const t of ['engine', 'transmission', 'fuel', 'ammo', 'breech', main.kind === 'atgm' ? 'launcher' : 'barrel', 'traverse', 'elevation', 'optics', 'track_l', 'track_r'] as const) assert.ok(d.modules.some((m) => m.type === t), t);
    for (const w of d.weapons) for (const { shell } of w.ammo) {
      assert.ok(shell.pen.every((p, i, a) => !i || (p[0] > a[i - 1]![0] && p[1] < a[i - 1]![1])), shell.id);
    }
    for (const p of d.plates) for (const v of p.verts) {
      const w = add(v, offset(d, p.group));
      assert.ok(Math.abs(w[0]) <= d.dims[0] / 2 + 0.12, `${p.id} wider than dims (${w[0].toFixed(2)})`);
      assert.ok(w[1] > 0.3, `${p.id} below belly`);
    }
  });
}
