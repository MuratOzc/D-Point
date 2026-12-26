import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { GroundDef } from '../../src/core/types/vehicles.ts';
import type { GroundId, MapId } from '../../src/core/types/ids.ts';
import type { MapProp, PropKind } from '../../src/world/types.ts';
import { GROUND_IDS, getGround } from '../../src/content/index.ts';
import { stepGround } from '../../src/battle/ground/index.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import { createMap, type GameMap } from '../helpers/maps.ts';
import { REMAINS } from '../../src/world/props/remains.ts';
import { FIT, makeVehicle, testMap } from '../helpers/dynamics.ts';
import { TREE_KINDS, build, topples, type Placed } from '../helpers/props.ts';

const { flattened } = await import('../../src/view/env/props/press.ts');
const DT = 1 / 30, GAP = 140, TANKS = (['m18', 'tiger1'] as GroundId[]).map(getGround), seen = new Set<PropKind>();
const ALOFT = new Set<PropKind>(['bridge', 'stonearch', 'icesheet', 'gatearch', 'sabat', 'awning', 'railtunnel']);
const BELLY = Math.min(...[...GROUND_IDS.ww2, ...GROUND_IDS.modern].map((d) => getGround(d).running.clearance));
const _m = new THREE.Matrix4(), _p = [0, 1, 2].map(() => new THREE.Vector3()), _q = new THREE.Vector3(), CORNERS = 5;

function inside(it: Placed, v: ReturnType<typeof makeVehicle>, def: GroundDef) {
  const { mesh } = it.model.batch, at = mesh.geometry.getAttribute('position'), index = mesh.geometry.index!, { start, count } = mesh.getGeometryRangeAt(it.model.steps[0])!, s = it.model.batch.flat.value.image.data as Float32Array, k = it.id[0] * 4, [w, h, l] = def.dims;
  mesh.getMatrixAt(it.id[0], _m);
  _m.premultiply(new THREE.Matrix4().compose(v.pos, v.quat, new THREE.Vector3(1, 1, 1)).invert());
  let deep = 0;
  for (let i = start; i < start + count; i += 3) {
    let lo = Infinity, hi = -Infinity;
    for (let j = 0; j < 3; j++) { const p = _p[j].fromBufferAttribute(at, index.getX(i + j)); p.y = flattened(p.x, p.y, p.z, s[k], s[k + 1], s[k + 2], s[k + 3]); p.applyMatrix4(_m); lo = Math.min(lo, p.z); hi = Math.max(hi, p.z); }
    if (lo > l / 2 || hi < -l / 2) continue;
    for (let a = 0; a <= CORNERS; a++) for (let b = 0; a + b <= CORNERS; b++) {
      _q.copy(_p[0]).multiplyScalar(a / CORNERS).addScaledVector(_p[1], b / CORNERS).addScaledVector(_p[2], 1 - (a + b) / CORNERS);
      if (Math.abs(_q.x) < w / 2 - 0.05 && Math.abs(_q.z) < l / 2 - 0.3 && _q.y < h) deep = Math.max(deep, _q.y - def.running.clearance);
    }
  }
  return deep;
}

for (const id of ['desert', 'city', 'coast', 'snow', 'valley'] as MapId[]) test(`${id}: every wreck has its height in the simulation and gives way under a hull`, async (t) => {
  const real = await createMap(id, 7), one = new Map<PropKind, MapProp>(), missing: string[] = [], held: string[] = [], said: string[] = [];
  for (const p of real.props) if (!p.part && !p.deck && !TREE_KINDS.has(p.kind) && !one.has(p.kind)) one.set(p.kind, p);
  const props = [...one.values()].map((p, i): MapProp => ({ ...p, id: i, x: (i - one.size / 2) * GAP, y: 0, z: 0, yaw: 0.4, lean: undefined }));
  const map = testMap({ props }), { view, items, look } = await build(Object.assign(map, { id, climate: real.climate, origin: (p: MapProp) => p }) as unknown as GameMap), cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 9000), gone = new Set(props.map((p) => p.id));
  const dir: [number, number, number] = [Math.cos(0.4), 0, -Math.sin(0.4)], wrecks = items.filter((it) => it.wreck && !ALOFT.has(it.p.kind) && !seen.has(it.p.kind));
  for (const it of wrecks) view.destroy(it.p.id, dir);
  for (let i = 0; i < 400; i++) look(cam, [], 1 / 15);
  for (const it of wrecks) {
    seen.add(it.p.kind);
    const remains = REMAINS[it.p.kind], long = topples(it.p) ? it.p.half[1] : 0;
    if (!remains) { missing.push(it.p.kind); continue; }
    let worst = 0, rose = 0;
    for (const def of TANKS) for (const [k, yaw] of (long ? [[0, 1.9], [0.8, 1.9], [1.2, 0.2]] : [[0, 1.9], [0, 0.2]]) as [number, number][]) {
      const run = 20, v = makeVehicle(def, { x: it.p.x + dir[0] * long * k - Math.sin(yaw) * run, z: dir[2] * long * k - Math.cos(yaw) * run, yaw, speed: 7 }), input = neutralInput();
      v.trackL = v.trackR = 7;
      input.throttle = 1;
      for (let s = 0, n = 0; s < (2 * run) / 6; s += DT, n++) {
        stepGround(v, def, input, FIT, map, gone, [], 0, DT);
        look(cam, [v], DT);
        rose = Math.max(rose, v.pos.y);
        if (n % 6 === 0) worst = Math.max(worst, inside(it, v, def));
      }
    }
    said.push(`${it.p.kind} ${worst.toFixed(2)}/${rose.toFixed(2)}`);
    if (worst > 0.2) held.push(`${it.p.kind} stands ${worst.toFixed(2)} m inside a hull`);
    if (rose > remains[0] + 0.35) held.push(`${it.p.kind} throws a tank ${rose.toFixed(2)} m up`);
    const s = it.model.batch.flat.value.image.data as Float32Array, low = s[it.id[0] * 4 + 3];
    if (low > 0 && !long && Math.sqrt(low * it.model.high) * it.wreckSize[1] > remains[0] + BELLY) held.push(`${it.p.kind}: flat, but higher than a belly`);
  }
  view.dispose();
  t.diagnostic(`in a hull / lifted by, m: ${said.join(', ')}`);
  assert.deepEqual({ missing, held }, { missing: [], held: [] });
});
