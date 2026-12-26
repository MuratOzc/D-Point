import * as THREE from 'three';
import type { Uniforms } from './ground.ts';

export const WIDE_BAKE = 6400;
const SIDE = 1280, NEAR_SIDE = 1024, NEAR = 1536, STEP = 256;
type Draw = (rt: THREE.WebGLRenderTarget, x: number, z: number, half: number, dist: number) => void;

export class WideBake {
  private readonly all: THREE.WebGLRenderTarget;
  private readonly near: THREE.WebGLRenderTarget;
  private readonly at: THREE.Vector4;
  private readonly core: number;
  private readonly on: boolean;
  private drawn = false;
  private x = NaN;
  private z = NaN;
  private due = false;
  constructor(u: Uniforms, core: number, target: (n: number, aniso?: number) => THREE.WebGLRenderTarget, aniso: number, on: boolean) {
    this.core = core;
    this.on = on;
    this.all = target(on ? SIDE : 1, aniso);
    this.near = target(on ? NEAR_SIDE : 1, aniso);
    this.at = new THREE.Vector4(0, 0, on ? 1 / (2 * NEAR) : 0, 0);
    Object.assign(u, { tBakedWide: { value: this.all.texture }, tBakedNear: { value: this.near.texture }, uNearBake: { value: this.at } });
  }
  follow(x: number, z: number) {
    const nx = Math.round(x / STEP) * STEP, nz = Math.round(z / STEP) * STEP, reach = Math.max(Math.abs(nx), Math.abs(nz)) + NEAR * 0.9;
    if (!this.on || reach < this.core || reach > WIDE_BAKE + 2 * NEAR || (nx === this.x && nz === this.z)) return;
    this.x = nx;
    this.z = nz;
    this.due = true;
  }
  draw(bake: Draw) {
    if (!this.on) return;
    if (!this.drawn) { this.drawn = true; bake(this.all, 0, 0, WIDE_BAKE, 1400); }
    if (!this.due) return;
    this.due = false;
    bake(this.near, this.x, this.z, NEAR, 120);
    this.at.set(this.x, this.z, 1 / (2 * NEAR), 1);
  }
  dispose() { this.all.dispose(); this.near.dispose(); }
}
