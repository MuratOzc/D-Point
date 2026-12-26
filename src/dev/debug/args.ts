import * as THREE from 'three';
import { DEG } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';

export type Opts = Partial<Record<string, string>>;
export type Orders = Record<string, { opts: string; run: (args: string[], o: Opts, rest: string) => unknown; }>;

export const n1 = (x: number) => Math.round(x * 10) / 10;
export const xyz = (p: { x: number; y: number; z: number }) => [n1(p.x), n1(p.y), n1(p.z)];
export const need = <T>(x: T | null | undefined, why: string): T => { if (x === null || x === undefined) throw new Error(why); return x; };
export const num = (text: string | undefined, or: number) => { const x = text === undefined ? or : Number(text); if (Number.isNaN(x)) throw new Error(`"${text}" is not a number`); return x; };
export const ahead = (deg: number, out = new THREE.Vector3()) => out.set(Math.sin(deg * DEG), 0, Math.cos(deg * DEG));
export const yawOf = (v: VehicleState) => { const f = new THREE.Vector3(0, 0, 1).applyQuaternion(v.quat); return Math.atan2(f.x, f.z); };
