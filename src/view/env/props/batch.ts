import * as THREE from 'three';
import { Crowd } from '../../gpu/crowd.ts';
import { makePressDepthMaterial, strips, type Strips } from './press.ts';

export class Batch {
  readonly mesh: Crowd;
  readonly flat: Strips;
  private readonly tint = new THREE.Color();
  private readonly casts: Int32Array;
  private readonly over: Int32Array;
  private readonly covers: Uint8Array;
  constructor(material: (flat: Strips) => THREE.Material, shadows: boolean, geometries: readonly THREE.BufferGeometry[], instances: number) {
    let verts = 3, index = 3;
    for (const g of geometries) { verts += g.getAttribute('position').count; index += g.index!.count; }
    this.flat = strips(Math.max(1, instances));
    const most = Math.max(1, instances);
    this.mesh = new Crowd(most, verts, index, material(this.flat));
    this.mesh.casts = this.casts = new Int32Array(most).fill(-1);
    this.over = new Int32Array(most).fill(-1);
    this.covers = new Uint8Array(most);
    this.mesh.customDepthMaterial = makePressDepthMaterial(this.flat);
    this.mesh.receiveShadow = true;
    this.mesh.castShadow = shadows;
    this.mesh.visible = geometries.length > 0;
    for (const g of geometries) this.mesh.addGeometry(g);
  }
  add(step: number, r = 1, g = 1, b = 1) {
    const id = this.mesh.addInstance(step);
    this.mesh.setColorAt(id, this.tint.setRGB(r, g, b));
    this.casts[id] = this.over[id] = -1;
    this.covers[id] = 0;
    return id;
  }
  set roofs(on: boolean) { this.mesh.casts = on ? this.over : this.casts; }
  cast(id: number, step: number, visible: boolean) { this.casts[id] = visible ? step : -1; if (this.covers[id]) this.over[id] = this.casts[id]; }
  cover(id: number, on: boolean) { this.covers[id] = Number(on); this.over[id] = on ? this.casts[id] : -1; }
  remove(id: number) { this.mesh.deleteInstance(id); this.cast(id, 0, false); }
  press(id: number, strip: readonly number[]) {
    (this.flat.value.image.data as Float32Array).set(strip, id * 4);
    this.flat.value.needsUpdate = true;
  }
  dispose() {
    this.mesh.dispose();
    this.flat.value.dispose();
    this.mesh.customDepthMaterial!.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
  draw(id: number, step: number | undefined, a: number) {
    this.mesh.setVisibleAt(id, step !== undefined && a > 0);
    if (step === undefined || a <= 0) return;
    this.mesh.setGeometryIdAt(id, step);
    this.mesh.setAlphaAt(id, a);
  }
}
