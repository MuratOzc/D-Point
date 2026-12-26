import type * as THREE from 'three';
import type { V3 } from '../../../core/types/ids.ts';
import type { BuildingShape } from '../../../world/structures/types.ts';
import { AssetPack, type Surface } from '../../gpu/assets.ts';
import { hang, hung, type Fitting, type Skin } from './fit.ts';
import { surf, type Layer, type Slot } from './surfaces.ts';

export const FITTED: readonly string[] = ['abbey', 'church0_68x85x145', 'clock', 'crusher', 'duomo', 'faro', 'furnace', 'headN', 'headS', 'house7_60x49x50', 'magazzino', 'pitshed', 'q_citadel', 'q_control', 'q_hangar', 'q_minaret', 'q_mosque', 'rolling', 'silos', 'snow_chapel', 'snow_church', 'snow_headframe', 'snow_mill', 'snow_sawhall', 'snow_station', 'steeple'];

function surfaceOf(name: string) {
  const m = /^(\w+)@(\w+)#([0-9a-f]{6})\*([\d.]+)(!?)/.exec(name);
  if (!m) throw new Error(`fittings: material ${name}`);
  return surf(m[1] as Layer, { slot: m[2] as Slot, hex: parseInt(m[3], 16), k: Number(m[4]), glass: m[5] === '!', kit: m[1].startsWith('orn') ? 'on' : undefined });
}
export function piecesOf(steps: readonly (readonly Pick<Surface, 'geometry' | 'material'>[])[]): Fitting[] {
  const pieces = new Map<string, Fitting>();
  for (const [step, list] of steps.entries()) for (const { geometry: g, material } of list) {
    const [p, n, u, c, xy, z] = ['position', 'normal', 'uv', 'color', 'uv1', 'uv2'].map((k) => g.getAttribute(k)) as THREE.BufferAttribute[], surface = surfaceOf(material.name), index = g.index!, corners = new Map<string, Map<number, number>>(), faces = new Map<string, number[]>();
    for (let i = 0; i < index.count; i++) {
      const v = index.getX(i), on: V3 = [xy!.getX(v), 1 - xy!.getY(v), z!.getX(v)], key = on.map((x) => x.toFixed(2)).join();
      if (!pieces.has(key)) pieces.set(key, { on, steps: [[], [], []] });
      if (!corners.has(key)) { corners.set(key, new Map()); faces.set(key, []); }
      const own = corners.get(key)!;
      if (!own.has(v)) own.set(v, own.size);
      faces.get(key)!.push(own.get(v)!);
    }
    for (const [key, own] of corners) {
      const skin: Skin = { surf: surface, pos: new Float32Array(own.size * 3), nrm: new Float32Array(own.size * 3), uv: new Float32Array(own.size * 2), ao: new Float32Array(own.size * 3), index: Uint32Array.from(faces.get(key)!) };
      for (const [v, i] of own) {
        skin.pos.set([p.getX(v), p.getY(v), p.getZ(v)], i * 3);
        skin.nrm.set([n.getX(v), n.getY(v), n.getZ(v)], i * 3);
        skin.uv.set([u.getX(v), 1 - u.getY(v)], i * 2);
        skin.ao.set([c.getX(v), c.getY(v) * 8 - 4, c.getZ(v) * 4], i * 3);
      }
      pieces.get(key)!.steps[step].push(skin);
    }
  }
  return [...pieces.values()];
}
async function read(name: string) {
  const pack = new AssetPack(), model = await pack.model(`houses/fit/${name}.glb`);
  hang(name, piecesOf(model.parts.get('all')!.lods));
  pack.dispose();
}
const coming = new Map<string, Promise<void>>();
export async function loadFittings(shapes: Iterable<BuildingShape>): Promise<void> {
  await Promise.all([...new Set([...shapes].map((s) => s.name))].filter((n) => FITTED.includes(n) && !hung(n)).map((n) => {
    let p = coming.get(n);
    if (!p) coming.set(n, p = read(n).finally(() => { coming.delete(n); }));
    return p;
  }));
}
