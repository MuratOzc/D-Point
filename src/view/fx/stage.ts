import * as THREE from 'three';
import type { MapId } from '../../core/types/ids.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { GameMap } from '../../world/map.ts';
import type { GroundDecals } from './decals.ts';
import { LUMP, SHARD, SLAB, SPLINTER, type Bits } from './bits.ts';
import type { Distort } from './distort.ts';
import type { FlashLights } from './lights.ts';
import type { Pocks } from './pocks.ts';
import type { Ribbons } from './ribbons.ts';
import type { Sprites } from './sprites.ts';

export type Rgb = readonly [number, number, number];
export interface Ground {
  soil: Rgb; dust: Rgb;
  loose: number;
  chip: number; chips: readonly Rgb[];
  hard?: true;
  below?: SurfaceKind;
}
const EARTH: Rgb[] = [[0.10, 0.075, 0.05], [0.075, 0.058, 0.042], [0.15, 0.115, 0.08]];
const GROUND: Record<SurfaceKind, Ground> = {
  dirt: { soil: [0.115, 0.088, 0.062], dust: [0.33, 0.275, 0.205], loose: 1, chip: LUMP, chips: EARTH },
  grass: { soil: [0.082, 0.066, 0.048], dust: [0.265, 0.228, 0.172], loose: 0.6, chip: LUMP, chips: EARTH, below: 'dirt' },
  sand: { soil: [0.40, 0.31, 0.20], dust: [0.56, 0.455, 0.32], loose: 1.2, chip: LUMP, chips: [[0.42, 0.33, 0.21], [0.34, 0.27, 0.18]] },
  snow: { soil: [0.72, 0.76, 0.82], dust: [0.86, 0.89, 0.94], loose: 1, chip: LUMP, chips: [[0.78, 0.82, 0.88], [0.7, 0.75, 0.83]], below: 'dirt' },
  ice: { soil: [0.55, 0.66, 0.74], dust: [0.82, 0.87, 0.92], loose: 0.5, chip: SHARD, chips: [[0.55, 0.68, 0.76], [0.7, 0.8, 0.86]] },
  rock: { soil: [0.20, 0.19, 0.17], dust: [0.44, 0.415, 0.375], loose: 0.6, chip: LUMP, chips: [[0.27, 0.255, 0.23], [0.2, 0.19, 0.175], [0.34, 0.325, 0.295]], hard: true },
  road: { soil: [0.13, 0.12, 0.11], dust: [0.38, 0.355, 0.32], loose: 0.5, chip: LUMP, chips: [[0.1, 0.1, 0.1], [0.24, 0.23, 0.215]], hard: true, below: 'dirt' },
  concrete: { soil: [0.33, 0.32, 0.30], dust: [0.58, 0.555, 0.51], loose: 0.9, chip: LUMP, chips: [[0.42, 0.41, 0.385], [0.34, 0.33, 0.31], [0.5, 0.485, 0.455]], hard: true },
  brick: { soil: [0.27, 0.13, 0.09], dust: [0.53, 0.465, 0.40], loose: 0.9, chip: SLAB, chips: [[0.33, 0.14, 0.09], [0.27, 0.12, 0.085], [0.4, 0.2, 0.13], [0.48, 0.45, 0.4]], hard: true },
  wood: { soil: [0.20, 0.14, 0.08], dust: [0.42, 0.35, 0.26], loose: 0.45, chip: SPLINTER, chips: [[0.46, 0.33, 0.19], [0.36, 0.25, 0.14], [0.2, 0.15, 0.1]] },
  glass: { soil: [0.45, 0.5, 0.5], dust: [0.7, 0.74, 0.74], loose: 0.12, chip: SHARD, chips: [[0.32, 0.42, 0.4], [0.5, 0.58, 0.57]] },
  metal: { soil: [0.12, 0.12, 0.12], dust: [0.3, 0.29, 0.28], loose: 0.15, chip: SLAB, chips: [[0.16, 0.155, 0.15], [0.23, 0.15, 0.1]], hard: true },
  water: { soil: [0.8, 0.87, 0.92], dust: [0.84, 0.9, 0.95], loose: 0, chip: LUMP, chips: [[0.7, 0.75, 0.78]] },
};
const CLAY: Ground = { soil: [0.36, 0.24, 0.14], dust: [0.58, 0.47, 0.345], loose: 1.1, chip: SLAB, chips: [[0.38, 0.25, 0.145], [0.32, 0.21, 0.12], [0.44, 0.3, 0.18]], hard: true };
const COVERED = new Set<SurfaceKind>(['dirt', 'grass', 'road', 'rock', 'sand']), DRY = new Set<SurfaceKind>(['water', 'snow', 'ice', 'glass']);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const scale = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
export type Grounds = Record<SurfaceKind, Ground>;
export function weathered(wet: number, snow: number, map: MapId = 'valley'): Grounds {
  return Object.fromEntries((Object.entries(map === 'desert' ? { ...GROUND, brick: CLAY } : GROUND) as [SurfaceKind, Ground][]).map(([k, g]) => {
    if (DRY.has(k)) return [k, g];
    const w: Ground = { ...g, soil: scale(g.soil, 1 - 0.45 * wet), dust: scale(g.dust, 1 - 0.38 * wet), chips: g.chips.map((c) => scale(c, 1 - 0.4 * wet)), loose: g.loose * (1 - 0.8 * wet) };
    if (snow <= 0.02 || !COVERED.has(k)) return [k, w];
    const n = GROUND.snow, q = Math.min(1, snow * 1.3);
    return [k, { ...w, soil: mix(w.soil, n.soil, q), dust: mix(w.dust, n.dust, q), chips: q > 0.5 ? [...n.chips, ...w.chips] : w.chips, loose: w.loose + (n.loose - w.loose) * q, below: 'dirt' }];
  })) as unknown as Grounds;
}

export interface FxStage {
  sp: Sprites; rb: Ribbons; bits: Bits; gd: GroundDecals; pk: Pocks; li: FlashLights; ds: Distort;
  map: GameMap; time: number; density: number; cam: THREE.Vector3; localVehicle: number | null;
  wet: number; snow: number; grounds: Grounds;
  bare: Grounds;
  kick(amount: number, dist: number, reach?: number): void;
}
export const groundOf = (s: FxStage, k: SurfaceKind): Ground => s.grounds[k];
export function lod(s: FxStage, x: number, y: number, z: number, size: number): number {
  const d = Math.hypot(x - s.cam.x, y - s.cam.y, z - s.cam.z);
  return s.density * Math.min(1, Math.max(0.22, (size * 95) / Math.max(d, 1)));
}
export const some = (n: number): number => Math.floor(n + Math.random());

export const _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _t = new THREE.Vector3();
export function frame(x: number, y: number, z: number): void {
  _d.set(x, y, z).normalize();
  _r.set(_d.z, 0, -_d.x);
  if (_r.lengthSq() < 1e-4) _r.set(1, 0, 0);
  _r.normalize();
  _u.crossVectors(_d, _r);
}
export function cone(spread: number): THREE.Vector3 {
  const a = Math.random() * 6.283, k = Math.sqrt(Math.random()) * spread;
  return _t.copy(_d).addScaledVector(_r, Math.cos(a) * k).addScaledVector(_u, Math.sin(a) * k).normalize();
}
