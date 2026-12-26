import * as THREE from 'three';
import { ghost } from '../../vehicles/lod.ts';
import { ORDER } from '../order.ts';
import { NOWHERE, castBy } from '../sky/csm.ts';
import { ImpostorAtlas, impostorGeometry, makeImpostorDepthMaterial, makeImpostorMaterial, type ImpostorSource } from './impostor.ts';
import type { PlantUniforms } from './treeGeom.ts';

const DYNAMIC = 16000;
export interface Stand { pos: Float32Array; dat: Float32Array; count: number; vis: boolean; whole: boolean; }

export class FarTrees {
  readonly iPos: THREE.InstancedBufferAttribute;
  readonly iDat: THREE.InstancedBufferAttribute;
  private readonly group: THREE.Group;
  private readonly atlas: ImpostorAtlas;
  private readonly far: THREE.Mesh;
  private farStatic: THREE.Mesh | null = null;
  private farStaticPos: THREE.InstancedBufferAttribute | null = null;
  private farStaticDat: THREE.InstancedBufferAttribute | null = null;
  private farShadow: THREE.Mesh | null = null;
  private farShadowPos: THREE.InstancedBufferAttribute | null = null;
  private farShadowDat: THREE.InstancedBufferAttribute | null = null;
  private farDirty = true;
  private farShadowDirty = true;
  private readonly farMat: THREE.MeshStandardMaterial;
  private readonly farDepth: THREE.MeshDepthMaterial;

  constructor(group: THREE.Group, sources: ImpostorSource[], trees: number) {
    this.group = group;
    this.atlas = new ImpostorAtlas(sources);
    this.farMat = makeImpostorMaterial(this.atlas);
    this.farDepth = makeImpostorDepthMaterial(this.atlas);
    const cap = Math.max(1, Math.min(trees, DYNAMIC));
    this.far = this.farMesh(new Float32Array(cap * 4), new Float32Array(cap * 4));
    this.far.frustumCulled = false;
    this.iPos = (this.far.geometry.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.iDat = (this.far.geometry.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
  }
  bake(renderer: THREE.WebGLRenderer, uniforms: PlantUniforms) { this.atlas.bake(renderer, uniforms); }
  private farMesh(pos: Float32Array, dat: Float32Array, cast = true): THREE.Mesh {
    const m = new THREE.Mesh(impostorGeometry(pos, dat), this.farMat);
    m.receiveShadow = true;
    m.castShadow = cast;
    m.renderOrder = ORDER.farTree;
    if (cast) m.customDepthMaterial = this.farDepth;
    this.group.add(m);
    return m;
  }
  hold(totalFar: number) {
    const fs = this.farStatic = this.farMesh(new Float32Array(totalFar * 4), new Float32Array(totalFar * 4), false);
    fs.frustumCulled = false;
    fs.visible = false;
    (fs.geometry as THREE.InstancedBufferGeometry).instanceCount = 0;
    this.farStaticPos = (fs.geometry.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.farStaticDat = (fs.geometry.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);

    const shGeo = impostorGeometry(new Float32Array(totalFar * 4), new Float32Array(totalFar * 4));
    shGeo.instanceCount = 0;
    shGeo.boundingSphere = NOWHERE;
    const sh = this.farShadow = new THREE.Mesh(shGeo, ghost);
    sh.castShadow = true;
    sh.customDepthMaterial = this.farDepth;
    castBy(sh, () => shGeo.instanceCount > 0);
    this.group.add(sh);
    this.farShadowPos = (shGeo.getAttribute('iPos') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
    this.farShadowDat = (shGeo.getAttribute('iDat') as THREE.InstancedBufferAttribute).setUsage(THREE.DynamicDrawUsage);
  }
  stale() { this.farDirty = this.farShadowDirty = true; }
  show(far: number, stands: readonly Stand[], visChanged: boolean, wholeChanged: boolean) {
    (this.far.geometry as THREE.InstancedBufferGeometry).instanceCount = far;
    this.far.visible = far > 0;
    this.iPos.clearUpdateRanges(); this.iDat.clearUpdateRanges();
    if (far) { this.iPos.addUpdateRange(0, far * 4); this.iDat.addUpdateRange(0, far * 4); this.iPos.needsUpdate = this.iDat.needsUpdate = true; }
    if (this.farStatic && (visChanged || this.farDirty)) {
      this.farDirty = false;
      const dstP = this.farStaticPos!.array as Float32Array, dstD = this.farStaticDat!.array as Float32Array;
      let off = 0;
      for (const rg of stands) {
        if (!rg.vis || !rg.count) continue;
        dstP.set(rg.pos, off * 4);
        dstD.set(rg.dat, off * 4);
        off += rg.count;
      }
      (this.farStatic.geometry as THREE.InstancedBufferGeometry).instanceCount = off;
      this.farStatic.visible = off > 0;
      this.farStaticPos!.clearUpdateRanges(); this.farStaticDat!.clearUpdateRanges();
      if (off) { this.farStaticPos!.addUpdateRange(0, off * 4); this.farStaticDat!.addUpdateRange(0, off * 4); this.farStaticPos!.needsUpdate = this.farStaticDat!.needsUpdate = true; }
    }
    if (this.farShadow && (wholeChanged || this.farShadowDirty)) {
      this.farShadowDirty = false;
      const dstP = this.farShadowPos!.array as Float32Array, dstD = this.farShadowDat!.array as Float32Array;
      let off = 0;
      for (const rg of stands) {
        if (!rg.whole || !rg.count) continue;
        dstP.set(rg.pos, off * 4);
        dstD.set(rg.dat, off * 4);
        off += rg.count;
      }
      (this.farShadow.geometry as THREE.InstancedBufferGeometry).instanceCount = off;
      this.farShadowPos!.clearUpdateRanges(); this.farShadowDat!.clearUpdateRanges();
      if (off) { this.farShadowPos!.addUpdateRange(0, off * 4); this.farShadowDat!.addUpdateRange(0, off * 4); this.farShadowPos!.needsUpdate = this.farShadowDat!.needsUpdate = true; }
    }
  }
  dispose() {
    this.farStatic?.geometry.dispose();
    this.farShadow?.geometry.dispose();
    this.far.geometry.dispose();
    this.atlas.dispose();
    for (const m of [this.farMat, this.farDepth]) m.dispose();
  }
}
