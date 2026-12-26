import * as THREE from 'three';
import { need } from './args.ts';
import type { Held } from './held.ts';

export interface Owner { name: string; meshes: number; triangles: number; mb: number; }
export interface Owners { owners: Owner[]; pictures: { name: string; mb: number }[]; }

/** Names every object after the field of the game that holds it: props.trees, fleet.rigs. */
function named(from: object, into: Map<THREE.Object3D, string>, seen: Set<unknown>, path: string, depth: number) {
  if (seen.has(from)) return;
  seen.add(from);
  if (from instanceof THREE.Object3D) { if (!into.has(from)) into.set(from, path || from.name); return; }
  if (!depth || ArrayBuffer.isView(from) || from instanceof THREE.Texture || from instanceof THREE.Material) return;
  if (Array.isArray(from) || from instanceof Map || from instanceof Set) { let n = 0; for (const x of from.values()) { if (n++ > 200) break; if (x && typeof x === 'object') named(x as object, into, seen, path, depth - 1); } return; }
  for (const [k, x] of Object.entries(from)) if (x && typeof x === 'object' && !/^(session|lens|map|world|game|renderer|camera|scene|quality)$/.test(k)) named(x as object, into, seen, /^(group|root|mesh|meshes|all|list)$/.test(k) && path ? path : path ? `${path}.${k}` : k, depth - 1);
}
function weight(t: THREE.Texture): number {
  const packed = (t.mipmaps ?? []) as { data?: ArrayBufferView }[], i = t.image as { width?: number; height?: number; depth?: number } | null;
  if ('isCompressedTexture' in t && packed[0]?.data) return packed.reduce((s, m) => s + (m.data?.byteLength ?? 0), 0) / 1e6;
  return ((i?.width ?? 0) * (i?.height ?? 0) * (i?.depth ?? 1) * 4 * (t.generateMipmaps ? 1.33 : 1)) / 1e6;
}
/** Who holds the triangles and the memory of the battle that is up. */
export function owners(held: Held): Owners {
  const stage = need(held.game.battle.stage, 'no battle: map first'), names = new Map<THREE.Object3D, string>(), rows = new Map<string, Owner>(), shapes = new Set<unknown>(), pictures = new Map<THREE.Texture, string>();
  named(stage, names, new Set(), '', 6);
  stage.scene.traverseVisible((o) => {
    const m = o as THREE.Mesh & { count?: number };
    if (!m.isMesh) return;
    let up: THREE.Object3D | null = m;
    while (up && !names.has(up)) up = up.parent;
    const name = (up && up !== stage.scene && names.get(up)) || 'other', row = rows.get(name) ?? { name, meshes: 0, triangles: 0, mb: 0 }, { index, attributes } = m.geometry, own = (m.geometry as THREE.InstancedBufferGeometry).instanceCount, copies = 'isInstancedMesh' in m ? m.count ?? 1 : Number.isFinite(own) ? own : 1;
    rows.set(name, row);
    row.meshes++;
    row.triangles += ((index?.count ?? attributes.position?.count ?? 0) / 3) * copies;
    if (!shapes.has(m.geometry)) { shapes.add(m.geometry); for (const x of [...Object.values(attributes), index]) row.mb += ((x as THREE.BufferAttribute | null)?.array?.byteLength ?? 0) / 1e6; }
    for (const mat of [m.material].flat()) {
      const given = Object.entries((mat as THREE.ShaderMaterial).uniforms ?? {}).map(([k, u]) => [k, u?.value] as const);
      for (const [k, t] of [...Object.entries(mat), ...given]) if (t instanceof THREE.Texture && !pictures.has(t)) pictures.set(t, `${name} ${k}`);
    }
  });
  const sums = new Map<string, number>();
  for (const [t, name] of pictures) sums.set(name, (sums.get(name) ?? 0) + weight(t));
  return { owners: [...rows.values()], pictures: [...sums].map(([name, mb]) => ({ name, mb })) };
}
