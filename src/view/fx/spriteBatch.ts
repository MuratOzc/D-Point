import * as THREE from 'three';

export const STRIDE = 20;

export class Batch {
  readonly gpu: Float32Array;
  readonly mesh: THREE.Mesh;
  n = 0;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  constructor(max: number, material: THREE.ShaderMaterial) {
    this.gpu = new Float32Array(max * STRIDE);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.gpu, STRIDE, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC', 'iD', 'iE'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  send() {
    this.buf.clearUpdateRanges();
    if (this.n) { this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
