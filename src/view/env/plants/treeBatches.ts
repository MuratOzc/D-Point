import * as THREE from 'three';
import type { Quality } from '../../gpu/quality.ts';
import { ORDER } from '../order.ts';
import { NOWHERE, castBy } from '../sky/csm.ts';
import { makeTreeDepthMaterial, makeTreeMaterial } from './foliageMaterial.ts';
import { STEPS, type PlantUniforms } from './treeGeom.ts';

export const CASCADES = 4;
const FALL = 1.2, BLEND = { low: 0.08, medium: 0.25, high: 0.25, ultra: 0.25 } as const;
export interface Batch { mesh: THREE.InstancedMesh; outline?: THREE.InstancedMesh; mat: Float32Array; inst: THREE.InstancedBufferAttribute; n: number; }
export interface Casters extends Batch { ids: Int32Array; fades: Float32Array; keeps: Float32Array; first: Uint8Array; upTo: Uint32Array; }
export interface Trees { mats: Float32Array; look: Float32Array; luck: Float32Array; }

export class TreeBatches {
  readonly blend: number;
  private readonly group: THREE.Group;
  private readonly trees: Trees;
  private readonly starts = new Uint32Array(CASCADES);
  private readonly full: number;
  private readonly from: readonly number[];
  private readonly mat: THREE.MeshStandardMaterial;
  private readonly outline: THREE.MeshStandardMaterial | null = null;
  private readonly depth: THREE.MeshDepthMaterial;

  constructor(group: THREE.Group, uniforms: PlantUniforms, tier: Quality['tier'], full: number, trees: Trees) {
    this.group = group;
    this.trees = trees;
    this.full = full;
    this.blend = BLEND[tier];
    this.from = STEPS.map((s) => this.full * s.keep ** (-1 / FALL));
    this.mat = makeTreeMaterial(uniforms);
    if (tier === 'high' || tier === 'ultra') {
      this.outline = makeTreeMaterial(uniforms, true);
      Object.assign(this.mat, { depthFunc: THREE.EqualDepth, depthWrite: false });
    }
    this.depth = makeTreeDepthMaterial(uniforms);
  }
  private batch(src: THREE.BufferGeometry, cap: number, step = 0): Batch {
    const g = new THREE.BufferGeometry();
    g.setIndex(src.index);
    for (const k of ['position', 'normal', 'uv', 'aDat', 'aCard']) g.setAttribute(k, src.getAttribute(k));
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    const mesh = new THREE.InstancedMesh(g, this.mat, cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.renderOrder = ORDER.tree + step;
    this.group.add(mesh);
    return { mesh, mat: mesh.instanceMatrix.array as Float32Array, inst, n: 0 };
  }
  lit(src: THREE.BufferGeometry, cap: number, step = 0): Batch {
    const b = this.batch(src, cap, step);
    if (!this.outline) return b;
    const outline = new THREE.InstancedMesh(b.mesh.geometry, this.outline, 0);
    Object.assign(outline, { instanceMatrix: b.mesh.instanceMatrix, frustumCulled: false, renderOrder: ORDER.tree - 1 + (step + 1) / 10 });
    this.group.add(outline);
    return { ...b, outline };
  }
  casters(src: THREE.BufferGeometry, cap: number): Casters {
    const b = this.batch(src, cap), { mesh } = b, upTo = new Uint32Array(CASCADES);
    mesh.castShadow = true;
    mesh.customDepthMaterial = this.depth;
    mesh.boundingSphere = NOWHERE;
    castBy(mesh, (i) => (mesh.count = upTo[i]) > 0);
    return { ...b, ids: new Int32Array(cap), fades: new Float32Array(cap), keeps: new Float32Array(cap), first: new Uint8Array(cap), upTo };
  }
  keep(d: number) { return Math.min(1, (this.full / d) ** FALL); }
  place(to: Batch[] | Casters[], i: number, d: number, out: number, first = 0) {
    const { from } = this, keep = this.keep(d);
    let s = STEPS.length - 1;
    while (s > 0 && d < from[s]) s--;
    const next = from[s + 1], part = next && STEPS[s].wood !== STEPS[s + 1].wood ? (next - d) / (next * this.blend) : 1;
    this.put(to[s], i, out < 1 ? 4 + out : Math.min(1, part), keep, first);
    if (part < 1) this.put(to[s + 1], i, 2 + part, keep, first);
  }
  private put(b: Batch | Casters, i: number, fade: number, keep: number, first = 0) {
    if (b.n >= b.inst.count) return;
    const n = b.n++;
    if ('ids' in b) { b.ids[n] = i; b.fades[n] = fade; b.keeps[n] = keep; b.first[n] = first; b.upTo[first]++; }
    else this.write(b, n, i, fade, keep);
  }
  sort(b: Casters) {
    const { ids, fades, keeps, first, upTo } = b, at = this.starts;
    for (let k = 0, sum = 0; k < CASCADES; k++) { at[k] = sum; sum += upTo[k]; upTo[k] = sum; }
    for (let n = 0; n < b.n; n++) this.write(b, at[first[n]]++, ids[n], fades[n], keeps[n]);
  }
  write(b: Batch, n: number, i: number, fade: number, keep: number, src = this.trees.mats, o = i * 16, sway = this.trees.look[i * 4 + 2]) {
    const d = b.mat, t = n * 16;
    for (let k = 0; k < 16; k++) d[t + k] = src[o + k];
    const a = b.inst.array, l = n * 4;
    a[l] = fade; a[l + 1] = keep; a[l + 2] = this.trees.luck[i]; a[l + 3] = sway;
  }
  dispose() { for (const m of [this.mat, this.outline, this.depth]) m?.dispose(); }
}
