import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BAKED } from '../../src/view/env/props/baked.ts';
import { around, inspect, type Soup } from '../helpers/faces.ts';

const MOST = [0.01, 0.03, 0.08] as const;
Object.assign(globalThis, { self: globalThis });
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

async function load(kind: string) {
  const b = readFileSync(new URL(`../../public/assets/props/${kind}.glb`, import.meta.url));
  return loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
}
function soup(node: THREE.Object3D): Soup & { box: THREE.Box3 } {
  const pos: number[] = [], idx: number[] = [], look: number[] = [], names: string[] = [], v = new THREE.Vector3(), box = new THREE.Box3();
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const p = o.geometry.getAttribute('position'), ix = o.geometry.index!, at = pos.length / 3, name = (o.material as THREE.Material).name;
    if (!names.includes(name)) names.push(name);
    for (let i = 0; i < p.count; i++) { box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); pos.push(v.x, v.y, v.z); }
    for (let i = 0; i < ix.count; i++) idx.push(at + ix.getX(i));
    for (let i = 0; i < ix.count; i += 3) look.push(names.indexOf(name));
  });
  return { pos, idx, look, box };
}

for (const kind of Object.keys(BAKED)) test(`${kind}: no missing and no flickering faces`, async () => {
  const { scene } = await load(kind), size = new THREE.Vector3(), bad: string[] = [];
  scene.updateMatrixWorld(true);
  for (const node of scene.children) {
    const s = soup(node), most = MOST[Number(node.name.at(-1))];
    if (!s.idx.length || most === undefined) continue;
    const { x, y, z } = s.box.getSize(size), face = Math.max(x * y, y * z, x * z);
    for (const f of inspect(s, { dirs: around(6, [5, 35]), res: 220, floor: 0.02, layer: 0.002, slack: 0.012 })) if (f.area > most * face) bad.push(`${node.name}: ${f.kind} ${(f.area * 1e4).toFixed(0)} cm2 at ${f.at.map((q) => q.toFixed(2))} seen along ${f.dir.map((q) => q.toFixed(1))}`);
  }
  assert.deepEqual(bad, []);
});
