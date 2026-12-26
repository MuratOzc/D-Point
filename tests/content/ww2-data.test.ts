import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import { centroid, plate, polyNormal } from '../../src/content/blueprint.ts';
import { WW2_GROUND } from '../../src/content/ww2/index.ts';

const OPEN_TOP = new Set(['m18', 'wirbelwind', 'm19']);
const SLED_BARE = ['breech', 'elevation', 'engine', 'fuel_top', 'gunner', 'propeller', 'traverse'], RAILS = ['rails_l', 'rails_r'];
const sledRing = (d: GroundDef): GroundDef['plates'] => {
  const [x, y, z] = d.turret.pivot, rim = Array.from({ length: 16 }, (_, i): V3 => { const a = (i / 16) * Math.PI * 2; return [x + Math.sin(a) * 0.43, y + 0.001, z + Math.cos(a) * 0.43]; });
  return [plate('ring_lid', 'hull', rim, { mm: 0 }, [x, 0, z])];
};
interface Face { id: string; vs: Vector3[]; n: Vector3; }
const frames = (d: GroundDef, yaw: number, pitch: number) => {
  const turret = new Matrix4().makeRotationY(yaw * DEG).setPosition(...d.turret.pivot);
  const gun = turret.clone().multiply(new Matrix4().compose(new Vector3(...d.gun.pivot), new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -pitch * DEG), new Vector3(1, 1, 1)));
  return { hull: new Matrix4(), turret, gun };
};
const lid = (d: GroundDef) => {
  if (d.airscrew) return sledRing(d);
  if (!OPEN_TOP.has(d.id)) return [];
  const walls = d.plates.filter((p) => p.group === 'turret' && p.material !== 'spaced').flatMap((p) => p.verts);
  const top = Math.max(...walls.map((v) => v[1])), rimVs = walls.filter((v) => v[1] > top - 0.1), y = Math.min(...rimVs.map((v) => v[1])) - 0.004;
  const rim = rimVs.map((v): V3 => [v[0] * 1.02, y, v[2] * 1.02]).sort((a, b) => Math.atan2(a[0], a[2]) - Math.atan2(b[0], b[2]));
  return [plate('lid', 'turret', rim, { mm: 0 }, [0, 0, 0])];
};
const pose = (d: GroundDef, yaw: number, pitch: number): Face[] => {
  const f = frames(d, yaw, pitch);
  return [...d.plates.filter((p) => p.material !== 'spaced' && !p.id.startsWith('mantlet')), ...lid(d)].map((p) => {
    const vs = p.verts.map((v) => new Vector3(...v).applyMatrix4(f[p.group]));
    return { id: p.id, vs, n: new Vector3(...polyNormal(vs.map((v): V3 => [v.x, v.y, v.z]))) };
  });
};
const cast = (faces: Face[], o: Vector3, dir: Vector3) => {
  let best: { id: string; t: number; out: boolean } | null = null;
  for (const f of faces) {
    const den = dir.dot(f.n);
    if (Math.abs(den) < 1e-7) continue;
    const t = f.vs[0].clone().sub(o).dot(f.n) / den;
    if (t < 1e-5 || (best && t >= best.t)) continue;
    const p = o.clone().addScaledVector(dir, t);
    if (f.vs.every((a, i) => f.vs[(i + 1) % f.vs.length].clone().sub(a).cross(p.clone().sub(a)).dot(f.n) > -1e-6)) best = { id: f.id, t, out: den > 0 };
  }
  return best;
};
const sphere = (n: number) => Array.from({ length: n }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963 + 0.1713;
  return new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
});

for (const d of WW2_GROUND) {
  test(`${d.id}: plates are flat, convex, unique and face outwards`, () => {
    const ids = d.plates.map((p) => p.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate ids: ${ids.filter((x, i) => ids.indexOf(x) !== i).join()}`);
    const faces = pose(d, 0, 0);
    for (const p of d.plates) {
      const n = polyNormal(p.verts), c = centroid(p.verts), len = p.verts.length;
      assert.ok(p.thicknessMm > 0, `${p.id} thickness`);
      p.verts.forEach((v, i) => {
        const off = (v[0] - c[0]) * n[0] + (v[1] - c[1]) * n[1] + (v[2] - c[2]) * n[2];
        assert.ok(Math.abs(off) < 1e-4, `${p.id} not planar (${(off * 1000).toFixed(1)} mm)`);
        const a = new Vector3(...p.verts[(i + 1) % len]).sub(new Vector3(...v)), b = new Vector3(...p.verts[(i + 2) % len]).sub(new Vector3(...p.verts[(i + 1) % len]));
        assert.ok(a.length() > 1e-3, `${p.id} degenerate edge`);
        assert.ok(a.cross(b).dot(new Vector3(...n)) > -1e-5, `${p.id} not convex`);
      });
      if (p.group !== 'hull' || p.material === 'spaced') continue;
      const dir = new Vector3(...n), from = new Vector3(...c).addScaledVector(dir, -0.004);
      const back = cast(faces.filter((f) => f.id !== p.id), from, dir.clone().negate());
      assert.ok(back?.out, `${p.id} faces inwards (behind it: ${back?.id})`);
    }
  });
  test(`${d.id}: crew and modules are enclosed by armour in every pose`, () => {
    const hullIds = new Set(d.plates.filter((p) => p.group === 'hull').map((p) => p.id));
    const dirs = sphere(160), bad = new Map<string, string>();
    for (const [yaw, pitch] of d.turret.yawLimit ? [[0, 0], [d.turret.yawLimit[1], 0]] : [[0, 0], [33, d.gun.elevMin], [90, d.gun.elevMax], [180, 0], [251, 0]]) {
      const faces = pose(d, yaw, pitch), f = frames(d, yaw, pitch);
      for (const v of [...d.crew, ...d.modules]) {
        if (/^(track_|barrel|optics)/.test(v.id)) continue;
        if (v.group === 'gun' && pitch > 30) continue;
        for (let k = 0; k < 9; k++) {
          const s = k === 8 ? [0, 0, 0] : [k & 1 ? 0.47 : -0.47, k & 2 ? 0.47 : -0.47, k & 4 ? 0.47 : -0.47];
          const o = new Vector3(v.center[0] + v.size[0] * s[0], v.center[1] + v.size[1] * s[1], v.center[2] + v.size[2] * s[2]).applyMatrix4(f[v.group]);
          for (const dir of dirs) {
            const hit = cast(faces, o, dir);
            if (!hit) bad.set(v.id, `yaw ${yaw} pitch ${pitch}: ray escapes from ${o.toArray().map((x) => x.toFixed(2))} along ${dir.toArray().map((x) => x.toFixed(2))}`);
            else if (!hit.out && !d.glides && !(v.group !== 'hull' && hullIds.has(hit.id)) && !hit.id.startsWith('cupola') && !(k < 8 && v.group !== 'hull')) bad.set(v.id, `yaw ${yaw} pitch ${pitch}: outside ${hit.id} at ${o.toArray().map((x) => x.toFixed(2))}`);
          }
        }
      }
    }
    if (d.airscrew) { assert.deepEqual([...bad.keys()].sort(), (d.weapons.some((w) => w.byHandS) ? [...SLED_BARE, ...RAILS] : SLED_BARE).sort(), [...bad].map(([k, m]) => `${k}: ${m}`).join('\n')); return; }
    assert.equal(bad.size, 0, [...bad].map(([k, m]) => `${k}: ${m}`).join('\n'));
  });
  test(`${d.id}: gun, ammunition and shells agree`, () => {
    const main = d.weapons[0], tube = d.modules.find((m) => m.type === 'barrel')!;
    for (const m of main.muzzles) assert.equal(m[2], d.gun.barrelLength);
    assert.ok(Math.abs(tube.center[2] + tube.size[2] / 2 - d.gun.barrelLength) < 1e-6);
    const hand = d.weapons.find((w) => w.byHandS), racks = d.modules.filter((m) => m.type === 'ammo'), sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
    if (d.airscrew) assert.equal(sum(racks.map((m) => m.rounds ?? 0)), hand ? hand.ammo[0].count - hand.magazine! : 0, 'drums of rifle rounds do not blow up a hull, spare rockets do');
    else assert.equal(sum(racks.map((m) => m.rounds ?? 0)), sum(main.ammo.map((a) => a.count)));
    assert.equal(new Set(racks.map((m) => m.order)).size, racks.length);
    for (const w of d.weapons) for (const { shell } of w.ammo) {
      shell.pen.forEach((p, i) => { if (i) assert.ok(p[0] > shell.pen[i - 1][0] && p[1] < shell.pen[i - 1][1], shell.id); });
      assert.ok(shell.drag > 1e-5 && shell.drag < 5e-3, `${shell.id} drag ${shell.drag}`);
    }
    for (const t of ['engine', 'transmission', 'radiator', 'fuel', 'breech', 'traverse', 'elevation', 'optics', 'track_l', 'track_r']) assert.equal(d.modules.some((m) => m.type === t), !(d.airscrew && t === 'radiator'), t);
    if (d.airscrew) assert.equal(d.cost, hand ? 55 : 40); else if (d.glides) assert.equal(d.cost, 0); else assert.ok(d.cost >= 110 && d.cost <= 300);
    assert.ok(d.tips.length >= 2 && d.tips.length <= 3);
  });
}
