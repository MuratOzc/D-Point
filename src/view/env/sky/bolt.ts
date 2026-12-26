import * as THREE from 'three';
import { Rng } from '../../../core/math.ts';
import { AIR_GLSL, airUniform } from '../air.ts';

const MAX = 260;
const material = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `${AIR_GLSL}
attribute vec3 next;attribute vec2 part;varying float vX,vI;varying vec3 vRel;
void main(){
  vec4 a=viewMatrix*vec4(position,1.),b=viewMatrix*vec4(next,1.);
  vec2 s=normalize(b.xy-a.xy+1e-4);
  float w=max(1.6*part.y,-a.z*.0011);
  a.xy+=vec2(-s.y,s.x)*part.x*w;
  vX=part.x;vI=part.y;vRel=position-cameraPosition;
  gl_Position=projectionMatrix*a;
}`,
  fragmentShader: /* glsl */ `${AIR_GLSL}
uniform float glow;varying float vX,vI;varying vec3 vRel;
void main(){
  float k=1.-abs(vX);
  gl_FragColor=vec4(vec3(.72,.8,1.)*(k*k*3.+smoothstep(.55,.9,k)*26.)*vI*glow*exp(-hdDepth(vRel,cameraPosition.y).g*.6)*(1.-uAtmo[6].y),1.);
}`,
});
export const boltPasses = (): THREE.ShaderMaterial[] => [material({})];

export class Bolt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  flash = 0;
  private age = 9;
  private power = 0;
  private beats: number[] = [];
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = [];
    for (const [k, n] of [['position', 3], ['next', 3], ['part', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(MAX * 4 * n), n));
    for (let i = 0; i < MAX; i++) { const o = i * 4; idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
    g.setIndex(idx);
    g.setDrawRange(0, 6);
    this.mesh = new THREE.Mesh(g, material({ uAtmo: airUniform, glow: { value: 0 } }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 40;
  }
  strike(x: number, z: number, top: number, power: number) {
    const g = this.mesh.geometry, at = (k: string) => g.getAttribute(k).array as Float32Array, p = at('position'), q = at('next'), w = at('part'), rng = new Rng(Math.round(x * 31 + z * 17));
    let n = 0;
    const seg = (a: THREE.Vector3, b: THREE.Vector3, i: number) => {
      if (n >= MAX) return;
      for (let c = 0; c < 4; c++) {
        const o = n * 4 + c, e = c < 2 ? a : b, d = c < 2 ? b : new THREE.Vector3().copy(b).multiplyScalar(2).sub(a);
        e.toArray(p, o * 3); d.toArray(q, o * 3);
        w[o * 2] = c % 2 ? 1 : -1; w[o * 2 + 1] = i;
      }
      n++;
    };
    const walk = (from: THREE.Vector3, to: THREE.Vector3, steps: number, rough: number, i: number, split: number) => {
      const a = from.clone(), b = new THREE.Vector3();
      for (let s = 1; s <= steps; s++) {
        const f = s / steps, amp = rough * Math.sin(f * Math.PI) ** 0.5;
        b.lerpVectors(from, to, f).add(new THREE.Vector3(rng.range(-amp, amp), rng.range(-amp, amp) * 0.4, rng.range(-amp, amp)));
        seg(a, b, i);
        if (split > 0 && s > 2 && s < steps - 2 && rng.chance(0.22)) {
          const l = (from.y - to.y) * rng.range(0.12, 0.34);
          walk(b.clone(), b.clone().add(new THREE.Vector3(rng.range(-l, l), -l * rng.range(0.5, 1), rng.range(-l, l))), 9, rough * 0.35, i * 0.35, split - 1);
        }
        a.copy(b);
      }
    };
    walk(new THREE.Vector3(x + rng.range(-400, 400), top, z + rng.range(-400, 400)), new THREE.Vector3(x, 0, z), 38, 70, 1, 2);
    for (const k of ['position', 'next', 'part']) g.getAttribute(k).needsUpdate = true;
    g.setDrawRange(0, n * 6);
    this.age = 0;
    this.power = power;
    this.beats = [0, rng.range(0.06, 0.1), rng.range(0.14, 0.24), rng.range(0.3, 0.42)].slice(0, 2 + Math.floor(rng.next() * 3));
  }
  update(dt: number) {
    this.age += dt;
    let v = 0;
    this.beats.forEach((t, i) => { if (this.age >= t) v = Math.max(v, Math.exp(-(this.age - t) * (i === this.beats.length - 1 ? 5.5 : 15)) * (i % 2 ? 0.75 : 1)); });
    this.flash = this.age > 1.6 ? 0 : v * this.power;
    this.mesh.material.uniforms.glow.value = this.age > 0.8 ? 0 : v;
    this.mesh.visible = this.age < 0.8;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
