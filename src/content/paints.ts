import type { Paints } from '../core/types/state.ts';
import type { VehicleDef } from '../core/types/vehicles.ts';

export type Pattern = 'sheet' | 'plain' | 'bands' | 'patches' | 'stripes' | 'splinter' | 'digital' | 'dazzle';
export interface Livery {
  base: number; camo: [number, number]; pattern: Pattern;
  size: number;
  cover: [number, number];
  soft: number;
  wash?: number;
  washColor?: number;
  worn?: number;
  matt?: number;
  chosen?: boolean;
}
export interface PaintInfo { id: string; name: string; livery: Livery; }

const plain = (base: number): Livery => ({ base, camo: [0, 0], pattern: 'plain', size: 1, cover: [0, 0], soft: 0.05 });
export const PAINTS: readonly PaintInfo[] = [
  { id: 'olive', name: 'Olive', livery: plain(0x4d5232) },
  { id: 'grey', name: 'Dark grey', livery: plain(0x4b4e50) },
  { id: 'sand', name: 'Sand', livery: plain(0xb09a6c) },
  { id: 'whitewash', name: 'Whitewash', livery: { ...plain(0x565538), wash: 0.5, washColor: 0xc9cac4, worn: 1 } },
  { id: 'woodland', name: 'Woodland', livery: { base: 0x68703f, camo: [0x5a3d26, 0x1d1f1a], pattern: 'patches', size: 1.5, cover: [0.34, 0.24], soft: 0.05 } },
  { id: 'stripes', name: 'Stripes', livery: { base: 0xb39a69, camo: [0x6e3a24, 0], pattern: 'stripes', size: 1.15, cover: [0, 0], soft: 0.03 } },
  { id: 'splinter', name: 'Splinter', livery: { base: 0x97a08c, camo: [0x4a5f45, 0x272e2a], pattern: 'splinter', size: 1.45, cover: [0.42, 0.26], soft: 0.004 } },
  { id: 'digital', name: 'Digital', livery: { base: 0x96a2ab, camo: [0x4a5e75, 0x1d2530], pattern: 'digital', size: 1.25, cover: [0.42, 0.2], soft: 0.004 } },
  { id: 'night', name: 'Night', livery: { ...plain(0x17191b), matt: 1 } },
  { id: 'dazzle', name: 'Dazzle', livery: { base: 0xd0d1cc, camo: [0x15171a, 0], pattern: 'dazzle', size: 3.8, cover: [0, 0], soft: 0.004 } },
];
const known = new Map<unknown, PaintInfo>(PAINTS.map((p) => [p.id, p]));
export const paintOf = (paint: unknown): PaintInfo | undefined => known.get(paint);
const TANK_M = 6.3;
export const patternScale = (def: VehicleDef): number => (Math.max(def.dims[0], def.dims[2]) / TANK_M) ** 0.7;
export function cleanPaints(raw: unknown, ids: readonly string[]): Paints {
  const r = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(ids.filter((id) => paintOf(r[id])).map((id) => [id, r[id]]));
}
