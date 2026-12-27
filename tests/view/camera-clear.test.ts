import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Euler, Matrix4, Vector3 } from 'three';
import { DEG } from '../../src/core/math.ts';
import { GROUND_TRAITS } from '../../src/content/traits.ts';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import { GroundView, reachOf } from '../../src/play/camera/groundView.ts';
import '../../src/view/vehicles/made/make.ts';
import { getModel } from '../../src/view/vehicles/index.ts';
import { makeVehicle } from '../helpers/dynamics.ts';
import { DT, GROUND, arena } from '../helpers/gunner.ts';

const CELL = 0.1, CLEAR = 0.25, R = Math.ceil(CLEAR / CELL);
const key = (x: number, y: number, z: number) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;

function cells(def: GroundDef, pitch: number, highest: number): Set<number> {
  const out = new Set<number>(), { turret: { pivot: t }, gun: { pivot: g } } = def, a = new Vector3(), b = new Vector3(), c = new Vector3(), p = new Vector3(), m = new Matrix4();
  for (const [name, part] of getModel(def.id).groups) {
    m.identity();
    if (name === 'turret') m.makeTranslation(...t); else if (name !== 'hull') m.makeRotationFromEuler(new Euler(-pitch, 0, 0)).setPosition(t[0] + g[0], t[1] + g[1], t[2] + g[2]);
    for (const geo of part.values()) {
      const at = geo.getAttribute('position'), { index } = geo, n = index?.count ?? at.count;
      for (let i = 0; i < n; i += 3) {
        [a, b, c].forEach((v, k) => v.fromBufferAttribute(at, index ? index.getX(i + k) : i + k).applyMatrix4(m));
        if (Math.max(a.y, b.y, c.y) < 1) continue;
        const s = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / CELL));
        for (let u = 0; u <= s; u++) for (let w = 0; w <= s - u; w++) {
          p.copy(a).multiplyScalar(s - u - w).addScaledVector(b, u).addScaledVector(c, w).divideScalar(s);
          if (p.y <= highest) out.add(key(Math.floor(p.x / CELL), Math.floor(p.y / CELL), Math.floor(p.z / CELL)));
        }
      }
    }
  }
  return out;
}
const touches = (set: Set<number>, p: Vector3) => {
  const [x, y, z] = p.toArray().map((v) => Math.floor(v / CELL));
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) for (let k = -R; k <= R; k++) {
    if (Math.hypot((x + i + 0.5) * CELL - p.x, (y + j + 0.5) * CELL - p.y, (z + k + 0.5) * CELL - p.z) < CLEAR && set.has(key(x + i, y + j, z + k))) return true;
  }
  return false;
};

for (const def of GROUND) test(`${def.id}: no part comes into the outside camera, from the hatch to the farthest place and on the way between them`, () => {
  const v = makeVehicle(def), view = new GroundView(new Vector3(0, 0, 1), new Vector3(0, 0, 1), arena), pos = new Vector3(), { far } = reachOf(def), bad: string[] = [];
  const all = cells(def, 0, Infinity), up = Math.max(0, def.gun.elevMax) * DEG;
  view.reset(v, def);
  for (const [pitch, solid] of [[0, cells(def, 0, GROUND_TRAITS[def.id].crownM)], [up, cells(def, up, GROUND_TRAITS[def.id].crownM)]] as const) {
    v.gunPitch = pitch;
    for (let i = 0; i <= 24; i++) for (let yaw = 0; yaw < 360; yaw += 30) for (const tilt of [-50, -20, 0, 15, 35, 65]) {
      view.camDist = (i / 24) ** 1.5 * far;
      (view as unknown as { wish: number }).wish = view.camDist;
      view.look.set(Math.sin(yaw * DEG) * Math.cos(tilt * DEG), Math.sin(tilt * DEG), Math.cos(yaw * DEG) * Math.cos(tilt * DEG));
      view.turn('chase', 0, 0, 1, v, def, DT);
      view.place('chase', v, def, 1, pos, v.quat.clone());
      if (touches(i ? solid : all, pos)) bad.push(`${view.camDist.toFixed(1)} m, ${yaw}/${tilt} deg, gun ${(pitch / DEG).toFixed(0)}: ${pos.toArray().map((x) => x.toFixed(2)).join(', ')}`);
    }
  }
  assert.equal(bad.length, 0, `${bad.length} places, ${bad.slice(0, 6).join(' | ')}`);
});
