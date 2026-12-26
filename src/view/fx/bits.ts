import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { GameMap } from '../../world/map.ts';
import { FIRE_RAMP, FX_PARS, HAZE, OUT, guard, srand, type FxUniforms } from './common.ts';

export const LUMP = 0, CASE = 1, SLAB = 2, SPLINTER = 3, SHARD = 4, LEAF = 5, TORN = 6;
const VERT = /* glsl */ `
${HAZE}
attribute vec4 iP,iQ,iS,iC; varying vec3 vN,vC,vT,vI,vL,vV; varying float vHot; flat varying float vGloss,vDay;
vec3 rot(vec3 v,vec4 q){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
void main(){
  vec3 p=rot(position*iS.xyz,iQ)+iP.xyz; vN=rot(normalize(normal/iS.xyz),iQ); vC=iC.rgb; vHot=iS.w; vGloss=iP.w; vL=position*(1.2+iC.w)+iC.w*7.; vV=cameraPosition-p; vDay=hdDay(iP.xyz,vec3(0.)); haze(-vV,vT,vI);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
precision highp sampler3D;
${FX_PARS}${FIRE_RAMP}
uniform sampler3D uNoise; varying vec3 vN,vC,vT,vI,vL,vV; varying float vHot; flat varying float vGloss,vDay;
void main(){
  vec3 n=normalize(vN); if(!gl_FrontFacing)n=-n; vec4 k=texture(uNoise,vL*.31),k2=texture(uNoise,vL*1.1);
  n=normalize(n+(vec3(k.g,k2.g,k2.r)-.5)*.7*(1.-vGloss));
  vec3 c=vC*(.55+.9*k2.g*k.r*1.6);
  c*=uSunCol*max(dot(n,uSunDir),0.)+mix(uGround,uSky,n.y*.5+.5)*.85*vDay;
  vec3 h=normalize(uSunDir+normalize(vV)); c+=uSunCol*vGloss*pow(max(dot(n,h),0.),90.)*2.4+uSky*vDay*vGloss*.35*pow(1.-max(dot(n,normalize(vV)),0.),3.);
  c+=fireRamp(vHot);
  if(uThermal>.5)c=vec3(.2+vHot*2.6);
  gl_FragColor=vec4(c*vT+vI,1.);
  ${OUT}
}`;
const O = 16;
class Instanced {
  readonly mesh: THREE.Mesh;
  readonly out: Float32Array;
  readonly buf: THREE.InstancedInterleavedBuffer;
  n = 0;
  constructor(geo: THREE.BufferGeometry, max: number, u: FxUniforms) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', geo.getAttribute('position'));
    g.setAttribute('normal', geo.getAttribute('normal'));
    if (geo.index) g.setIndex(geo.index);
    this.out = new Float32Array(max * O);
    this.buf = new THREE.InstancedInterleavedBuffer(this.out, O, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iP', 'iQ', 'iS', 'iC'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    guard(this.mesh, () => this.n);
  }
  flush() {
    this.buf.clearUpdateRanges();
    if (this.n) { this.buf.addUpdateRange(0, this.n * O); this.buf.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
const jag = (x: number, y: number, z: number) => Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7));
function broken(g: THREE.BufferGeometry, k: number) {
  const f = g.index ? g.toNonIndexed() : g, p = f.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 - k * jag(x, y, z);
    p.setXYZ(i, x * q, y * q, z * q);
  }
  f.computeVertexNormals();
  return f;
}
const shapes = () => {
  const shard = new THREE.CylinderGeometry(1, 1, 0.12, 3, 1), leaf = new THREE.PlaneGeometry(2, 2, 2, 1), p = leaf.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.45 * Math.abs(p.getX(i)));
  leaf.rotateX(-Math.PI / 2).computeVertexNormals();
  const sheet = new THREE.PlaneGeometry(2, 2, 3, 3), q = sheet.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), y = q.getY(i), k = Math.max(Math.abs(x), Math.abs(y)) > 0.9 ? 1 - 0.6 * jag(x, y, 0.3) : 1;
    q.setXYZ(i, x * k, y * k, 0.8 * x * x - 0.5 * jag(y, x, 1.7) + 0.5 * x * y);
  }
  const torn = sheet.rotateX(-Math.PI / 2).toNonIndexed();
  torn.computeVertexNormals();
  const splinter = new THREE.CylinderGeometry(0.35, 1, 2, 4, 1).rotateX(Math.PI / 2);
  return [broken(new THREE.IcosahedronGeometry(1, 1), 0.34), new THREE.CylinderGeometry(0.5, 0.55, 2, 9).rotateX(Math.PI / 2), broken(new THREE.BoxGeometry(2, 2, 2), 0.16), broken(splinter, 0.2), broken(shard, 0.3), leaf, torn];
};
function bombGeometry() {
  const prof = [[0.001, 0.5], [0.032, 0.47], [0.056, 0.4], [0.07, 0.28], [0.072, 0.0], [0.066, -0.14], [0.048, -0.27], [0.03, -0.4], [0.028, -0.5], [0.001, -0.5]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof.reverse(), 14).rotateX(Math.PI / 2).toNonIndexed();
  const parts = [body];
  for (let i = 0; i < 4; i++) parts.push(new THREE.BoxGeometry(0.16, 0.004, 0.17).translate(0.0, 0, -0.41).rotateZ((i * Math.PI) / 4).toNonIndexed());
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}
const S = 25;
export class Bits {
  private readonly d: Float32Array;
  private count = 0;
  private o = 0;
  private readonly max: number;
  private readonly sets: Instanced[];
  private readonly bombs: Instanced;
  private readonly map: GameMap;
  constructor(max: number, map: GameMap, u: FxUniforms, group: THREE.Group) {
    this.max = max;
    this.map = map;
    this.d = new Float32Array(max * S);
    this.sets = shapes().map((g) => new Instanced(g, max, u));
    this.bombs = new Instanced(bombGeometry(), 96, u);
    group.add(...this.sets.map((s) => s.mesh), this.bombs.mesh);
  }
  add(kind: number, x: number, y: number, z: number, vx: number, vy: number, vz: number, sx: number, sy: number, sz: number, life: number) {
    const i = this.count < this.max ? this.count++ : Math.floor(Math.random() * this.max), o = (this.o = i * S), d = this.d;
    d.fill(0, o, o + S);
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz;
    const a = Math.random() * 6.28, b = srand(), q = Math.sqrt(1 - b * b);
    d[o + 6] = Math.cos(a) * q * 0.7; d[o + 7] = Math.sin(a) * q * 0.7; d[o + 8] = b * 0.7; d[o + 9] = 0.7;
    const w = 10;
    d[o + 10] = srand() * w; d[o + 11] = srand() * w; d[o + 12] = srand() * w;
    d[o + 13] = sx; d[o + 14] = sy; d[o + 15] = sz;
    d[o + 16] = life; d[o + 17] = kind; d[o + 18] = 0.05;
    d[o + 20] = d[o + 21] = d[o + 22] = 0.1;
    d[o + 24] = Math.random();
    return this;
  }
  gloss(k: number) { this.d[this.o + 23] = k; return this; }
  look(r: number, g: number, b: number, hot = 0, drag = 0.05) { const o = this.o, d = this.d; d[o + 20] = r; d[o + 21] = g; d[o + 22] = b; d[o + 19] = hot; d[o + 18] = drag; return this; }
  aim(x: number, y: number, z: number, spin = 1) {
    const o = this.o, d = this.d;
    _q.setFromUnitVectors(Z, _v.set(x, y, z).normalize());
    d[o + 6] = _q.x; d[o + 7] = _q.y; d[o + 8] = _q.z; d[o + 9] = _q.w;
    d[o + 10] *= spin; d[o + 11] *= spin; d[o + 12] *= spin;
    return this;
  }
  ordnance(x: number, y: number, z: number, dir: THREE.Vector3, len: number, thick: number, r: number, g: number, b: number) {
    const s = this.bombs;
    if (s.n >= 96) return;
    const q = s.n++ * O, w = s.out;
    _q.setFromUnitVectors(Z, _v.copy(dir).normalize());
    w[q] = x; w[q + 1] = y; w[q + 2] = z; w[q + 3] = 0.12;
    w[q + 4] = _q.x; w[q + 5] = _q.y; w[q + 6] = _q.z; w[q + 7] = _q.w;
    w[q + 8] = w[q + 9] = len * thick; w[q + 10] = len; w[q + 11] = 0;
    w[q + 12] = r; w[q + 13] = g; w[q + 14] = b; w[q + 15] = 0.4;
  }
  begin() { this.bombs.n = 0; }
  sweep(x: number, z: number, r: number) {
    for (let o = 0; o < this.count * S; o += S) if ((this.d[o] - x) ** 2 + (this.d[o + 2] - z) ** 2 < r * r) this.d[o + 16] = 0;
  }
  update(dt: number) {
    const d = this.d;
    for (const s of this.sets) s.n = 0;
    for (let i = 0; i < this.count; i++) {
      const o = i * S;
      d[o + 16] -= dt;
      if (d[o + 16] <= 0) {
        const last = --this.count;
        if (last !== i) d.copyWithin(o, last * S, last * S + S);
        i--;
        continue;
      }
      const sp = Math.hypot(d[o + 3], d[o + 4], d[o + 5]);
      if (sp > 0) {
        const k = Math.max(0, 1 - d[o + 18] * (0.4 + sp * 0.06) * dt);
        d[o + 3] *= k; d[o + 4] = d[o + 4] * k - 9.81 * dt; d[o + 5] *= k;
        d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt;
        const wx = d[o + 10] * dt * 0.5, wy = d[o + 11] * dt * 0.5, wz = d[o + 12] * dt * 0.5, x = d[o + 6], y = d[o + 7], z = d[o + 8], w = d[o + 9];
        const nx = x + wx * w + wy * z - wz * y, ny = y + wy * w + wz * x - wx * z, nz = z + wz * w + wx * y - wy * x, nw = w - wx * x - wy * y - wz * z, l = 1 / Math.hypot(nx, ny, nz, nw);
        d[o + 6] = nx * l; d[o + 7] = ny * l; d[o + 8] = nz * l; d[o + 9] = nw * l;
        if (d[o + 4] < 0) {
          const g = this.map.height(d[o], d[o + 2], d[o + 1] + 1) + Math.min(d[o + 13], d[o + 14], d[o + 15]) * 0.6;
          if (d[o + 1] < g) {
            d[o + 1] = g;
            if (sp < 1.2) d[o + 3] = d[o + 4] = d[o + 5] = 0;
            else { d[o + 4] *= -0.28; d[o + 3] *= 0.45; d[o + 5] *= 0.45; d[o + 10] *= 0.5; d[o + 11] *= 0.5; d[o + 12] *= 0.5; }
          }
        }
      }
      d[o + 19] *= Math.exp(-1.1 * dt);
      const s = this.sets[d[o + 17]], q = s.n++ * O, w = s.out, f = Math.min(1, d[o + 16] * 2);
      w[q] = d[o]; w[q + 1] = d[o + 1]; w[q + 2] = d[o + 2]; w[q + 3] = d[o + 23];
      w[q + 4] = d[o + 6]; w[q + 5] = d[o + 7]; w[q + 6] = d[o + 8]; w[q + 7] = d[o + 9];
      w[q + 8] = d[o + 13] * f; w[q + 9] = d[o + 14] * f; w[q + 10] = d[o + 15] * f; w[q + 11] = d[o + 19];
      w[q + 12] = d[o + 20]; w[q + 13] = d[o + 21]; w[q + 14] = d[o + 22]; w[q + 15] = d[o + 24];
    }
    for (const s of this.sets) s.flush();
    this.bombs.flush();
  }
  dispose() { for (const s of [...this.sets, this.bombs]) s.dispose(); }
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
