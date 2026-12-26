// The rocks of the game (rock.glb, middle step) as loose triangles for portal.py: node art/props/walls/rocks.mjs <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

Object.assign(globalThis, { self: globalThis });
const b = readFileSync(new URL('../../../public/assets/props/rock.glb', import.meta.url)), out = {};
const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
scene.updateMatrixWorld(true);
for (const node of scene.children) {
  const n = /^v([0-4])_lod([012])$/.exec(node.name);
  if (!n) continue;
  const tris = [], v = new THREE.Vector3(), turn = new THREE.Matrix3();
  node.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g = o.geometry, [p, q, t, w] = ['position', 'normal', 'uv', 'tangent'].map((k) => g.getAttribute(k));
    turn.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < g.index.count; i++) {
      const k = g.index.getX(i);
      tris.push([...v.fromBufferAttribute(p, k).applyMatrix4(o.matrixWorld), ...v.fromBufferAttribute(q, k).applyMatrix3(turn).normalize(), t.getX(k), 1 - t.getY(k), ...v.set(w.getX(k), w.getY(k), w.getZ(k)).applyMatrix3(turn).normalize(), Math.sign(w.getW(k))].map((x) => Math.round(x * 1e4) / 1e4));
    }
    (out.materials ??= new Set()).add(o.material.name);
  });
  out[n[0]] = tris;
  console.log(n[0], tris.length / 3);
}
console.log([...out.materials]);
delete out.materials;
writeFileSync(process.argv[2], JSON.stringify(out));
