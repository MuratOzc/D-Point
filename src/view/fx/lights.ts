import * as THREE from 'three';
import type { QualityTier } from '../gpu/quality.ts';
import { MAX_LIGHTS, type FxUniforms } from './common.ts';

interface Flash { i: number; r: number; g: number; b: number; x: number; y: number; z: number; range: number; decay: number; id: number; }
export const flashCount = (t: QualityTier): number => (t === 'low' ? 2 : t === 'medium' ? 3 : 4);
// The light count must never change at runtime: three recompiles every lit material when it does.
export class FlashLights {
  readonly lights: THREE.PointLight[] = [];
  private readonly f: Flash[] = [];
  private readonly u: FxUniforms;
  constructor(count: number, group: THREE.Group, u: FxUniforms) {
    this.u = u;
    for (let i = 0; i < Math.min(count, MAX_LIGHTS); i++) {
      const l = new THREE.PointLight(0xffffff, 0, 50, 2);
      this.lights.push(l);
      this.f.push({ i: 0, r: 1, g: 1, b: 1, x: 0, y: 0, z: 0, range: 50, decay: 10, id: 0 });
      group.add(l);
    }
  }
  flash(x: number, y: number, z: number, i: number, range: number, decay: number, cam: THREE.Vector3, r = 1, g = 0.68, b = 0.36, id = 0) {
    const felt = (px: number, py: number, pz: number, k: number) => k / (100 + (px - cam.x) ** 2 + (py - cam.y) ** 2 + (pz - cam.z) ** 2);
    const mine = felt(x, y, z, i);
    let best = -1, low = mine;
    for (let k = 0; k < this.f.length; k++) { const s = this.f[k]; if (id && s.id === id) { best = k; break; } const e = felt(s.x, s.y, s.z, s.i); if (e < low) { low = e; best = k; } }
    if (best < 0) return;
    const s = this.f[best];
    s.i = i; s.r = r; s.g = g; s.b = b; s.x = x; s.y = y; s.z = z; s.range = range; s.decay = decay; s.id = id;
  }
  private big = 0;
  beacon(x: number, y: number, z: number, i: number, r: number, g: number, b: number) {
    const s = this.f[0];
    if (!s) return;
    s.x = x; s.y = y; s.z = z; s.i = i; s.r = r; s.g = g; s.b = b; s.range = 0; s.decay = 0; s.id = 0;
    this.big = i;
  }
  update(dt: number) {
    if (this.big === 0 && this.f[0]?.range === 0) { this.f[0].i = 0; this.f[0].range = 50; }
    this.big = 0;
    const seen = this.u.uThermal.value > 0 ? 0 : 1;
    for (let k = 0; k < this.f.length; k++) {
      const s = this.f[k], l = this.lights[k];
      s.i *= Math.exp(-s.decay * dt);
      if (s.i < 0.5) s.i = 0;
      l.intensity = seen * s.i;
      l.color.setRGB(s.r, s.g, s.b);
      l.position.set(s.x, s.y, s.z);
      l.distance = s.range;
      this.u.uLPos.value[k].set(s.x, s.y, s.z, s.range || 1e6);
      this.u.uLCol.value[k].set(s.r, s.g, s.b).multiplyScalar(seen * s.i * 0.07);
    }
  }
}
