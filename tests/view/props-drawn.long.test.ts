import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import type { MapId } from '../../src/core/types/ids.ts';
import { TREE_KINDS, raise } from '../helpers/props.ts';

const share = (a: number) => (a > 1.5 ? 3 - a : a);

for (const id of ['valley', 'city', 'desert', 'snow', 'coast'] as MapId[]) test(`${id}: every prop within its range is drawn whole, and never stands between two steps`, async () => {
  const { map, view, items, look } = await raise(id), cam = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 9000), m4 = new THREE.Matrix4(), at = new THREE.Vector3(), lost = new Map<string, number>();
  const miss = (what: string) => { lost.set(what, (lost.get(what) ?? 0) + 1); };
  for (const p of map.props) if (!p.part && !p.floe && !TREE_KINDS.has(p.kind) && !view.has(p.id)) miss(`${p.kind}: nobody draws it`);
  const spots = [...Object.values(map.spawns).map((t) => t.ground[0]), ...map.zones], check = (when: string, still = true, some = items, late = 0) => {
    for (const { p, id: two, model, gone } of some) {
      const d = Math.hypot(p.x - cam.position.x, p.y - cam.position.y, p.z - cam.position.z) * (Math.tan((cam.fov * Math.PI) / 360) / Math.tan((31 * Math.PI) / 180)), { mesh } = model.batch;
      if (gone || d > model.at.at(-1)! * 0.95 - late) continue;
      const colors = (mesh as unknown as { _colorsTexture: THREE.DataTexture })._colorsTexture.image.data as Float32Array;
      const shown = two.filter((i) => mesh.getVisibleAt(i)), sum = shown.reduce((n, i) => n + share(colors[i * 4 + 3]), 0);
      if (!mesh.visible || Math.abs(sum - 1) > 1e-6) { miss(`${p.kind} ${when}: ${shown.length} steps show ${sum.toFixed(2)} of it`); continue; }
      if (still && shown.length > 1) miss(`${p.kind} ${when}: stands half dissolved`);
      for (const i of shown) {
        const g = mesh.getGeometryIdAt(i);
        if (!model.steps.includes(g) || !(mesh.getGeometryRangeAt(g)!.count > 0)) miss(`${p.kind} ${when}: wrong or empty model`);
        mesh.getMatrixAt(i, m4);
        if (!(Math.abs(m4.determinant()) > 1e-6) || at.setFromMatrixPosition(m4).distanceTo(new THREE.Vector3(p.x, p.y, p.z)) > 3) miss(`${p.kind} ${when}: not where it stands`);
      }
    }
  };
  const stand = (x: number, z: number, up = 3) => { cam.position.set(x, map.height(x, z) + up, z); look(cam); };
  for (const s of spots) { stand(s.x, s.z); check('after a jump'); }
  for (let i = 0; i < 90; i++) { stand(spots[0].x + i * 0.4, spots[0].z + i * 0.3); if (i % 10 === 9) check('while driving', false, items, 30); }
  const wait = () => { for (let i = 0; i < 100; i++) look(cam); };
  wait();
  check('standing still');
  let changes = 0;
  for (const it of items.filter((_, n) => n % Math.ceil(items.length / 25) === 0)) for (const edge of it.model.at.slice(0, -1)) {
    const d = edge + Math.hypot(it.p.half[0], it.p.half[2]), one = [it];
    for (const k of [0.96, 1, 1.04]) { stand(it.p.x + d * k, it.p.z); wait(); check('at the edge of a step', true, one); }
    for (let x = d * 1.06; x > d * 0.94 - 30; x -= 0.5) { stand(it.p.x + x, it.p.z); check('passing the edge of a step', false, one); if (it.id.every((i) => it.model.batch.mesh.getVisibleAt(i))) changes++; }
  }
  assert.ok(changes > 0, 'a change of step dissolves');
  for (const fov of [9, 62]) { cam.fov = fov; look(cam); check(`at ${fov} degrees`); }
  view.dispose();
  assert.deepEqual([...lost].map(([what, n]) => `${what} (${n})`), []);
});
