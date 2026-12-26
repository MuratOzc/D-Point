import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { MapProp, PropKind } from '../../src/world/types.ts';
import type { V3 } from '../../src/core/types/ids.ts';
import { MODELS, choose, standMatrix } from '../../src/world/props/models.ts';
import type { GameMap } from '../../src/world/map.ts';

interface Shell { under: THREE.Vector3[][]; top: THREE.Vector3[]; }
export interface Foot { prop: MapProp; air: number; out: number; }

const SIDES = 16, RINGS = 24, FLAT = 1.5;
Object.assign(globalThis, { self: globalThis });
const _m = new THREE.Matrix4(), _w = new THREE.Vector3();
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function shells(kind: PropKind): Promise<Shell[]> {
  const b = readFileSync(new URL(`../../public/assets/props/${kind}.glb`, import.meta.url)), { scene } = await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, '');
  scene.updateMatrixWorld(true);
  return Array.from({ length: MODELS[kind]!.variants }, (_, v) => {
    const node = scene.getObjectByName(`v${v}_lod0`)!, size = new THREE.Box3().setFromObject(node).getSize(new THREE.Vector3()), step = Math.max(size.x, size.z) / 60, reach = Math.hypot(size.x, size.z) / 2;
    const under = Array.from({ length: SIDES }, (): THREE.Vector3[] => []), top: THREE.Vector3[] = [], t = [0, 1, 2].map(() => new THREE.Vector3());
    node.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.getAttribute('position'), ix = o.geometry.index!, uses = new Map<string, number>(), corner = (i: number) => _w.fromBufferAttribute(p, ix.getX(i)).toArray().map((c) => c.toFixed(3)).join();
      for (let i = 0; i < ix.count; i++) uses.set(corner(i), (uses.get(corner(i)) ?? 0) + 1);
      for (let i = 0; i < ix.count; i += 3) {
        if ([0, 1, 2].every((k) => uses.get(corner(i + k))! < 3)) continue;
        t.forEach((q, k) => q.fromBufferAttribute(p, ix.getX(i + k)).applyMatrix4(o.matrixWorld));
        const [a, c, d] = t as [THREE.Vector3, THREE.Vector3, THREE.Vector3], n = Math.max(1, Math.ceil(Math.max(a.distanceTo(c), c.distanceTo(d), d.distanceTo(a)) / step));
        for (let j = 0; j <= n; j++) for (let k = 0; k <= n - j; k++) {
          const w = new THREE.Vector3().addScaledVector(a, j / n).addScaledVector(c, k / n).addScaledVector(d, (n - j - k) / n), side = under[Math.floor((Math.atan2(w.z, w.x) / Math.PI + 1) * 0.5 * SIDES) % SIDES]!, ring = Math.min(RINGS - 1, Math.floor((Math.hypot(w.x, w.z) / reach) * RINGS));
          if (!side[ring] || side[ring]!.y > w.y) side[ring] = w;
          if (w.y > size.y * 0.6) top.push(w);
        }
      }
    });
    return { under: under.map((l) => l.filter(Boolean)), top: top.filter((_, i) => i % Math.ceil(top.length / 60) === 0) };
  });
}

export function feet(m: GameMap, kind: PropKind, models: readonly Shell[]): Foot[] {
  const near: MapProp[] = [];
  return m.props.filter((p) => p.kind === kind && !p.part && Math.max(Math.abs(p.x), Math.abs(p.z)) <= m.groundHalf && [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => m.height(p.x + a * p.half[0], p.z + b * p.half[0], p.y + 1) > m.waterLevel)).map((p) => {
    const { v, half } = choose(p), size = p.half.map((h, i) => h / half[i]) as unknown as V3, { under, top } = models[v]!;
    standMatrix(p, size, 0, null, _m);
    const beside = m.queryProps(p.x, p.z, Math.max(p.half[0], p.half[2]) * 1.3, near).filter((q) => q !== p), held = (x: number, y: number, z: number): boolean => beside.some((q) => {
      const c = Math.cos(q.yaw), s = Math.sin(q.yaw), dx = x - q.x, dz = z - q.z;
      return y > q.y && y < q.y + 2 * q.half[1] + 0.05 && Math.abs(dx * c - dz * s) < q.half[0] && Math.abs(dx * s + dz * c) < q.half[2];
    });
    const over = (q: THREE.Vector3) => { _w.copy(q).applyMatrix4(_m); return _w.y - Math.max(m.waterLevel, m.height(_w.x, _w.z, _w.y + 1)); };
    let air = 0;
    for (const side of under) {
      const gaps = side.map((q) => { const g = over(q); return { g, r: Math.hypot(q.x, q.z), y: q.y, hid: g > 0.05 && held(_w.x, _w.y, _w.z) }; });
      let foot = 0, low = side[0]?.y ?? 0;
      gaps.forEach(({ g, r, y }, i) => {
        if (g > 0.05) return;
        const next = gaps[i + 1], t = next && next.g > 0.05 ? (0.05 - g) / (next.g - g) : 0;
        foot = t ? r + (next.r - r) * t : r;
        low = t ? y + (next.y - y) * t : y;
      });
      for (const { g, r, y, hid } of gaps) if (g > 0.05 && !hid && r - foot > (y - low) * FLAT + 0.08) air = Math.max(air, g);
    }
    return { prop: p, air, out: Math.max(...top.map(over)) };
  });
}
