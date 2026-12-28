import * as THREE from 'three';

/** At most so many moving bodies are followed at once. */
export const MOVERS = 6;
const FAR_M = 150, STILL = 1e-5;

/** A part of a vehicle that moves as one, and the room it takes in its own metres. */
export interface Mover { node: THREE.Object3D; low: THREE.Vector3; high: THREE.Vector3; }
const _v = new THREE.Vector3();

/** Tells the picture where the nearest vehicles were one frame ago. */
export class Movers {
  private readonly past = new WeakMap<THREE.Object3D, THREE.Matrix4>();
  readonly uniforms = {
    movers: { value: 0 },
    into: { value: Array.from({ length: MOVERS }, () => new THREE.Matrix4()) }, then: { value: Array.from({ length: MOVERS }, () => new THREE.Matrix4()) },
    boxA: { value: Array.from({ length: MOVERS }, () => new THREE.Vector3()) }, boxB: { value: Array.from({ length: MOVERS }, () => new THREE.Vector3()) },
  };
  follow(world: THREE.Scene, cam: THREE.Camera, was: THREE.Matrix4) {
    const { movers, into, then, boxA, boxB } = this.uniforms, near: { d: number; parts: readonly Mover[] }[] = [];
    for (const o of world.children) {
      const parts = o.userData.movers as readonly Mover[] | undefined;
      if (!parts) continue;
      const d = _v.setFromMatrixPosition(o.matrixWorld).distanceTo(cam.position);
      if (d < FAR_M && o.visible) near.push({ d, parts });
    }
    near.sort((a, b) => a.d - b.d);
    let n = 0;
    for (const { parts } of near) for (const { node, low, high } of parts) {
      const old = this.past.get(node), now = node.matrixWorld;
      if (old && n < MOVERS && now.elements.some((x, i) => Math.abs(x - old.elements[i]) > STILL)) {
        into.value[n].copy(now).invert().multiply(cam.matrixWorld);
        then.value[n].multiplyMatrices(was, old);
        boxA.value[n].copy(low);
        boxB.value[n].copy(high);
        n++;
      }
      if (old) old.copy(now); else this.past.set(node, now.clone());
    }
    movers.value = n;
  }
}
