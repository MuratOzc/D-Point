import * as THREE from 'three';
import type { ArmorPlate } from '../../core/types/armour.ts';
import type { ShellDef } from '../../core/types/weapons.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import { probeArmor } from '../../battle/damage/index.ts';

export interface RampStop { value: number; color: number; }
export const THICKNESS: RampStop[] = [
  { value: 5, color: 0xf8edcb }, { value: 15, color: 0xf0c888 }, { value: 40, color: 0xe0946a }, { value: 80, color: 0xbe6474 },
  { value: 160, color: 0x8c5490 }, { value: 320, color: 0x58529c }, { value: 640, color: 0x33467f },
];
export const CHANCE: RampStop[] = [
  { value: 0, color: 0x27508a }, { value: 0.1, color: 0x3183ad }, { value: 0.3, color: 0x93c4b4 }, { value: 0.5, color: 0xf4e6a6 }, { value: 0.75, color: 0xf59d42 }, { value: 1, color: 0xe23f2b },
];
const SIZE = 256, STEPS = [4, 2, 1] as const, REACH = 60;
const vec = (hex: number) => new THREE.Vector3((hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255);

interface Face {
  plate: ArmorPlate; verts: THREE.Vector3[]; n: THREE.Vector3; centre: THREE.Vector3; area: number;
  o: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; eu: number; ev: number; nu: number; nv: number; ax: number; ay: number;
  pts: Float32Array;
  chance: Float32Array;
}
export interface FaceHit { face: Face; t: number; point: THREE.Vector3; cos: number; }

function inset(p: THREE.Vector3, f: { verts: THREE.Vector3[]; n: THREE.Vector3; centre: THREE.Vector3 }) {
  const e = new THREE.Vector3(), d = new THREE.Vector3(), gap = 0.006;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    f.verts.forEach((a, i) => {
      e.copy(f.verts[(i + 1) % f.verts.length]).sub(a);
      if (e.lengthSq() < 1e-10) return;
      e.normalize().crossVectors(f.n, e);
      const out = gap - d.copy(p).sub(a).dot(e);
      if (out > 1e-6) { p.addScaledVector(e, out); moved = true; }
    });
    if (!moved) return;
  }
  p.lerp(f.centre, 0.08);
}

export class ArmourMap {
  readonly def: VehicleDef;
  readonly scene = new THREE.Scene();
  readonly faces: Face[] = [];
  private readonly data = new Uint8Array(SIZE * SIZE * 4);
  private readonly tex: THREE.DataTexture;
  private readonly mat: THREE.ShaderMaterial;
  private readonly geo = new THREE.BufferGeometry();
  private shell: ShellDef | null = null;
  private dist = 500;
  private readonly dir = new THREE.Vector3();
  private queue: Face[] = [];
  private level: number = STEPS.length;
  private face = 0;
  private cell = 0;
  private stale = true;

  constructor(def: VehicleDef) {
    this.def = def;
    this.tex = new THREE.DataTexture(this.data, SIZE, SIZE, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter;
    this.survey();
    this.mat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, side: THREE.DoubleSide, toneMapped: false,
      uniforms: {
        tHeat: { value: this.tex }, uMode: { value: 0 }, uCam: { value: new THREE.Vector3() }, uKey: { value: new THREE.Vector3() }, uPx: { value: 1 },
        uT: { value: THICKNESS.map((s) => vec(s.color)) }, uTv: { value: THICKNESS.map((s) => Math.log(s.value)) },
        uH: { value: CHANCE.map((s) => vec(s.color)) }, uHv: { value: CHANCE.map((s) => s.value) }, uHot: { value: -1 },
      },
      vertexShader: /* glsl */ `
in vec2 mm; in float pid; out vec3 vP,vN; out vec2 vU; out float vZ; flat out vec2 vM; flat out float vI;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vN=normal; vU=uv; vM=mm; vI=pid; vec4 v=viewMatrix*w; vZ=-v.z; gl_Position=projectionMatrix*v; }`,
      fragmentShader: /* glsl */ `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
in vec3 vP,vN; in vec2 vU; in float vZ; flat in vec2 vM; flat in float vI;
uniform sampler2D tHeat; uniform int uMode; uniform vec3 uCam,uKey; uniform float uPx,uHot; uniform vec3 uT[${THICKNESS.length}]; uniform float uTv[${THICKNESS.length}]; uniform vec3 uH[${CHANCE.length}]; uniform float uHv[${CHANCE.length}];
float bayer(vec2 p){ ivec2 i=ivec2(p)&3; int b[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(b[i.y*4+i.x])+.5)/16.; }
vec3 thick(float mm){ float x=log(max(mm,1.)); vec3 c=uT[0]; for(int i=1;i<${THICKNESS.length};i++) c=mix(c,uT[i],clamp((x-uTv[i-1])/(uTv[i]-uTv[i-1]),0.,1.)); return c; }
vec3 heat(float x){ vec3 c=uH[0]; for(int i=1;i<${CHANCE.length};i++) c=mix(c,uH[i],clamp((x-uHv[i-1])/(uHv[i]-uHv[i-1]),0.,1.)); return c; }
void main(){
  vec3 n=normalize(vN), V=normalize(uCam-vP); bool back=dot(n,V)<0.; if(back) n=-n;
  float lit=.80+.26*(dot(n,uKey)*.5+.5); vec3 c;
  if(uMode<2){
    float mm=vM.x; if(uMode==1) mm=vM.x*vM.y/max(dot(n,V),.13);
    c=thick(mm);
  } else {
    vec4 h=texture(tHeat,vU); float x=h.r;
    float q=(floor(x*10.+bayer(gl_FragCoord.xy/uPx)*.9)+.0)/10.;
    c=heat(clamp(mix(x,q,.7),0.,1.));
    float fw=max(fwidth(x),.0008);
    for(int i=0;i<3;i++){ float l=i==0?.1:i==1?.5:.9; float k=(1.-smoothstep(.5,1.5,abs(x-l)/fw/uPx))*step(fw,.3); c=mix(c,vec3(.05,.07,.09),k*(i==1?.85:.5)); }
    float st=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(uPx*7.))-.5)*2.;
    c=mix(c,c*.72,smoothstep(.88,.97,x)*smoothstep(.55,.75,st));
    c=mix(vec3(.23,.27,.30),c,h.b);
  }
  if(back) c=vec3(.10,.125,.15);
  c*=lit;
  if(abs(vI-uHot)<.5) c=mix(c,vec3(1.,.97,.9),.16);
  o0=vec4(c,1.); o1=vec4((viewMatrix*vec4(n,0.)).xy*.5+.5,vZ,1.);
}`,
    });
    const m = new THREE.Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }

  private survey() {
    const { def, faces } = this, g = def.kind === 'ground' ? { t: def.turret.pivot, g: def.gun.pivot } : null;
    for (const plate of def.plates) {
      const off = new THREE.Vector3();
      if (g && plate.group !== 'hull') off.set(...g.t);
      if (g && plate.group === 'gun') off.add(new THREE.Vector3(...g.g));
      const verts = plate.verts.map((p) => new THREE.Vector3(...p).add(off)), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
      for (let i = 1; i < verts.length - 1; i++) n.add(a.copy(verts[i]).sub(verts[0]).cross(b.copy(verts[i + 1]).sub(verts[0])));
      const area = n.length() / 2;
      if (area < 1e-5) continue;
      n.normalize();
      const centre = verts.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(verts.length);
      let long = 0;
      const u = new THREE.Vector3();
      verts.forEach((p, i) => { a.copy(verts[(i + 1) % verts.length]).sub(p); if (a.length() > long) { long = a.length(); u.copy(a).normalize(); } });
      const v = new THREE.Vector3().crossVectors(n, u), su = verts.map((p) => p.dot(u)), sv = verts.map((p) => p.dot(v)), mu = Math.min(...su), mv = Math.min(...sv);
      const o = new THREE.Vector3().addScaledVector(u, mu).addScaledVector(v, mv).addScaledVector(n, centre.dot(n));
      faces.push({ plate, verts, n, centre, area, o, u, v, eu: Math.max(...su) - mu, ev: Math.max(...sv) - mv, nu: 2, nv: 2, ax: 0, ay: 0, pts: new Float32Array(), chance: new Float32Array() });
    }
    let step = Math.max(0.05, Math.sqrt(faces.reduce((s, f) => s + f.eu * f.ev, 0) / 26000));
    for (;; step *= 1.12) if (this.pack(step)) break;
    const pos: number[] = [], nor: number[] = [], uv: number[] = [], mm: number[] = [], pid: number[] = [], d = new THREE.Vector3();
    faces.forEach((f, id) => {
      f.pts = new Float32Array(f.nu * f.nv * 3);
      f.chance = new Float32Array(f.nu * f.nv);
      for (let j = 0; j < f.nv; j++) for (let i = 0; i < f.nu; i++) {
        d.copy(f.o).addScaledVector(f.u, (f.eu * i) / (f.nu - 1)).addScaledVector(f.v, (f.ev * j) / (f.nv - 1));
        inset(d, f);
        d.toArray(f.pts, (j * f.nu + i) * 3);
      }
      const put = (p: THREE.Vector3) => {
        d.copy(p).sub(f.o);
        pos.push(p.x, p.y, p.z); nor.push(f.n.x, f.n.y, f.n.z); pid.push(id);
        uv.push((f.ax + 0.5 + (d.dot(f.u) / (f.eu || 1)) * (f.nu - 1)) / SIZE, (f.ay + 0.5 + (d.dot(f.v) / (f.ev || 1)) * (f.nv - 1)) / SIZE);
        mm.push(f.plate.thicknessMm, f.plate.ke ?? 1);
      };
      for (let i = 1; i < f.verts.length - 1; i++) { put(f.verts[0]!); put(f.verts[i]!); put(f.verts[i + 1]!); }
    });
    for (const [name, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['mm', mm, 2], ['pid', pid, 1]] as const) this.geo.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
  }
  private pack(step: number) {
    let x = 0, y = 0, row = 0;
    for (const f of [...this.faces].sort((a, b) => b.ev - a.ev)) {
      f.nu = Math.min(SIZE, Math.max(2, Math.ceil(f.eu / step) + 1));
      f.nv = Math.min(SIZE, Math.max(2, Math.ceil(f.ev / step) + 1));
      if (x + f.nu > SIZE) { x = 0; y += row; row = 0; }
      if (y + f.nv > SIZE) return false;
      f.ax = x; f.ay = y;
      x += f.nu;
      row = Math.max(row, f.nv);
    }
    return true;
  }

  setThreat(shell: ShellDef, dist: number) { this.shell = shell; this.dist = dist; this.stale = true; }
  get busy(): boolean { return this.level < STEPS.length || this.stale; }

  work(dir: THREE.Vector3, ms: number) {
    if (!this.shell) return;
    const end = performance.now() + ms;
    if (this.dir.distanceToSquared(dir) > 2e-6) this.stale = true;
    let touched = false;
    while (performance.now() < end) {
      if (this.stale && (this.level > 0 || (this.face === 0 && this.cell === 0))) this.begin(dir);
      if (this.level >= STEPS.length) break;
      const f = this.queue[this.face];
      if (!f) { this.level++; this.face = this.cell = 0; continue; }
      if (this.fill(f, end)) { this.spread(f); this.face++; this.cell = 0; touched = true; }
    }
    if (touched) this.tex.needsUpdate = true;
  }
  private begin(dir: THREE.Vector3) {
    this.dir.copy(dir);
    this.stale = false;
    this.level = this.face = this.cell = 0;
    this.queue = this.faces.filter((f) => f.n.dot(dir) < -0.02).sort((a, b) => a.n.dot(dir) * a.area - b.n.dot(dir) * b.area);
  }
  private fill(f: Face, end: number) {
    const k = STEPS[this.level], prev = this.level ? STEPS[this.level - 1] : 0, o: [number, number, number] = [0, 0, 0], d: V3 = [this.dir.x, this.dir.y, this.dir.z], total = f.nu * f.nv;
    const knot = (i: number, n: number, s: number) => i % s === 0 || i === n - 1;
    for (; this.cell < total; this.cell++) {
      const i = this.cell % f.nu, j = (this.cell / f.nu) | 0;
      if (!knot(i, f.nu, k) || !knot(j, f.nv, k) || (prev && knot(i, f.nu, prev) && knot(j, f.nv, prev))) continue;
      const q = this.cell * 3;
      o[0] = f.pts[q]! - d[0] * REACH; o[1] = f.pts[q + 1]! - d[1] * REACH; o[2] = f.pts[q + 2]! - d[2] * REACH;
      f.chance[this.cell] = probeArmor(this.def, 0, 0, o, d, this.shell!, this.dist)?.chance ?? 0;
      if (performance.now() > end) { this.cell++; return this.cell >= total; }
    }
    return true;
  }
  private spread(f: Face) {
    const k = STEPS[this.level], { nu, nv, chance, data } = { ...f, data: this.data };
    for (let j = 0; j < nv; j++) {
      const j0 = Math.floor(j / k) * k, j1 = Math.min(nv - 1, j0 + k), tj = j1 > j0 ? (j - j0) / (j1 - j0) : 0;
      for (let i = 0; i < nu; i++) {
        const i0 = Math.floor(i / k) * k, i1 = Math.min(nu - 1, i0 + k), ti = i1 > i0 ? (i - i0) / (i1 - i0) : 0;
        const a = chance[j0 * nu + i0] * (1 - ti) + chance[j0 * nu + i1] * ti, b = chance[j1 * nu + i0] * (1 - ti) + chance[j1 * nu + i1] * ti, p = ((f.ay + j) * SIZE + f.ax + i) * 4;
        data[p] = Math.round((a * (1 - tj) + b * tj) * 255);
        data[p + 2] = data[p + 3] = 255;
      }
    }
  }

  cast(origin: THREE.Vector3, dir: THREE.Vector3): FaceHit | null {
    let best: FaceHit | null = null;
    const p = new THREE.Vector3(), e = new THREE.Vector3(), q = new THREE.Vector3();
    for (const f of this.faces) {
      const den = f.n.dot(dir);
      if (Math.abs(den) < 1e-5) continue;
      const t = p.copy(f.centre).sub(origin).dot(f.n) / den;
      if (t <= 0 || (best && t >= best.t)) continue;
      p.copy(origin).addScaledVector(dir, t);
      if (f.verts.some((a, i) => e.copy(f.verts[(i + 1) % f.verts.length]).sub(a).cross(q.copy(p).sub(a)).dot(f.n) < -1e-6)) continue;
      best = { face: f, t, point: p.clone(), cos: Math.abs(den) };
    }
    return best;
  }
  prepare(mode: 'nominal' | 'effective' | 'chance', camera: THREE.PerspectiveCamera, px: number, hot: Face | null) {
    const u = this.mat.uniforms;
    u.uMode.value = mode === 'nominal' ? 0 : mode === 'effective' ? 1 : 2;
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    u.uKey.value.set(-0.35, 0.72, 0.6).transformDirection(camera.matrixWorld);
    u.uPx.value = Math.max(1, Math.round(px));
    u.uHot.value = hot ? this.faces.indexOf(hot) : -1;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
