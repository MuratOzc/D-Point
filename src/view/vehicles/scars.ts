import * as THREE from 'three';
import { handheld } from '../../core/handheld.ts';

export const SCAR = { splash: 0, dent: 1, streak: 2, hole: 3, scorch: 4 } as const;
export interface ScarShape {
  kind: (typeof SCAR)[keyof typeof SCAR];
  radius: number;
  core: number;
  heat: number;
}
export interface Ride { mesh: THREE.InstancedMesh; index: number; }

// Phones may take as few as 224 vectors in a fragment shader, and each mark needs three.
export const SCARS = handheld() ? 24 : 48;
const RUNNING = 8;
interface Kept extends ScarShape { at: number; seed: number; pos: THREE.Vector3; nor: THREE.Vector3; along: THREE.Vector3; ride: Ride | null; }

const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _n = new THREE.Vector3(), _t = new THREE.Vector3();
const rank = (r: number): number => (r < 0.06 ? 0 : r < 0.15 ? 1 : 2);

export class Scars {
  readonly data = { value: new Float32Array(SCARS * 12) };
  private readonly sets: THREE.Vector4[] = [];
  private readonly list: Kept[] = [];
  private time = 0;
  private hot = false;
  private riding = false;
  get count(): number { return this.list.length; }

  uniforms(running = false): { scars: { value: Float32Array }; scarSet: { value: THREE.Vector4 } } {
    const set = new THREE.Vector4(this.list.length, 0.03, running ? 1 : 0, 0);
    this.sets.push(set);
    return { scars: this.data, scarSet: { value: set } };
  }
  detail(reach: number, whole: boolean) {
    for (const s of this.sets) { s.y = reach; if (s.z !== 1) s.z = whole ? 2 : 0; }
  }
  add(shape: ScarShape, pos: THREE.Vector3, nor: THREE.Vector3, along: THREE.Vector3, ride: Ride | null = null) {
    let i = this.list.length;
    if (i === SCARS) {
      i = -1;
      this.list.forEach((k, j) => {
        const b = i < 0 ? null : this.list[i];
        if (rank(k.radius) <= rank(shape.radius) && (!b || rank(k.radius) < rank(b.radius) || (rank(k.radius) === rank(b.radius) && k.at < b.at))) i = j;
      });
      if (i < 0) return;
    }
    _t.copy(along).addScaledVector(nor, -along.dot(nor));
    if (_t.lengthSq() < 1e-4) _t.set(nor.y, nor.z, nor.x).addScaledVector(nor, -(nor.y * nor.x + nor.z * nor.y + nor.x * nor.z));
    this.list[i] = { ...shape, at: this.time, seed: Math.random() * 0.98, pos: pos.clone(), nor: nor.clone(), along: _t.clone().normalize(), ride };
    this.hot ||= shape.heat > 0;
    this.riding ||= ride !== null;
    for (const s of this.sets) s.x = this.list.length;
    this.write(i);
  }
  heal(gone: (pos: THREE.Vector3) => boolean) {
    const keep = this.list.filter((k) => k.ride || !gone(k.pos));
    if (keep.length === this.list.length) return;
    this.list.splice(0, this.list.length, ...keep);
    for (const s of this.sets) s.x = keep.length;
    keep.forEach((_, i) => { this.write(i); });
  }
  clear() {
    if (!this.list.length) return;
    this.list.length = 0;
    this.hot = this.riding = false;
    for (const s of this.sets) s.x = 0;
  }
  update(dt: number) {
    this.time += dt;
    if (!this.hot && !this.riding) return;
    this.hot = false;
    this.list.forEach((k, i) => {
      const warm = this.warmth(k) > 0;
      this.hot ||= warm;
      if (warm || k.ride) this.write(i); else if (k.heat > 0) { k.heat = 0; this.write(i); }
    });
  }
  private warmth(k: Kept) { const h = k.heat * Math.exp((k.at - this.time) * (0.35 + 0.1 / (k.radius + 0.05))); return h > 0.02 ? Math.min(h, 0.99) : 0; }
  private write(i: number) {
    const k = this.list[i], d = this.data.value, o = i * 12;
    let r = k.radius;
    if (k.ride) {
      k.ride.mesh.getMatrixAt(k.ride.index, _m);
      _p.copy(k.pos).applyMatrix4(_m);
      _n.copy(k.nor).transformDirection(_m);
      _t.copy(k.along).transformDirection(_m);
      if (Math.abs(_m.determinant()) < 1e-6) r = -1;
    } else { _p.copy(k.pos); _n.copy(k.nor); _t.copy(k.along); }
    d[o] = _p.x; d[o + 1] = _p.y; d[o + 2] = _p.z; d[o + 3] = r;
    d[o + 4] = _n.x; d[o + 5] = _n.y; d[o + 6] = _n.z; d[o + 7] = k.kind + (k.ride ? RUNNING : 0) + k.seed;
    d[o + 8] = _t.x; d[o + 9] = _t.y; d[o + 10] = _t.z; d[o + 11] = Math.round(k.core * 100) + this.warmth(k);
  }
}
const blank = new Scars();
export const noScars = blank.uniforms();

export const SCAR_GLSL = /* glsl */ `
uniform highp vec4 scars[${SCARS * 3}]; uniform highp vec4 scarSet;
struct Scar{float bare,flake,soot,hole,heat;vec3 tilt;};
Scar scarAt(vec3 p,vec3 n){
  Scar s=Scar(0.,0.,0.,0.,0.,vec3(0.));
  if(scarSet.x<.5) return s;
  float px=.6*max(length(dFdx(p)),length(dFdy(p)));
  for(int i=0;i<int(scarSet.x);i++){
    vec4 A=scars[i*3]; vec3 d=p-A.xyz; float deep=scarSet.y+.28*A.w, far=A.w+deep;
    if(A.w<=0.||dot(d,d)>far*far) continue;
    vec4 B=scars[i*3+1],C=scars[i*3+2]; float kind=floor(B.w),seed=fract(B.w);
    if(scarSet.z<1.5&&(kind>7.5)!=(scarSet.z>.5)) continue;
    if(kind>7.5) kind-=8.;
    vec3 bt=cross(B.xyz,C.xyz); vec2 q=vec2(dot(d,C.xyz),dot(d,bt))/A.w; float r=length(q);
    float on=smoothstep(deep,deep*.55,abs(dot(d,B.xyz)))*smoothstep(.12,.45,dot(n,B.xyz))*smoothstep(1.,.86,r);
    if(on<=0.) continue;
    float c=floor(C.w)*.01,glow=fract(C.w),e=px/A.w,k=clamp(c/(e*1.5),0.,1.); vec2 u=q/max(r,1e-4);
    float ray=vn(vec3(u*2.7+seed*41.,seed*97.))-.5,lump=vn(vec3(q*4.6+seed*61.,seed*31.))-.5,grit=(vn(vec3(q*15.+seed*23.,seed*17.))-.5)*clamp(.12/e,0.,1.);
    float bare,flake,soot,hole=0.,rise=0.; vec3 way=C.xyz*u.x+bt*u.y;
    if(kind<.5){
      float rim=c*(1.5+1.7*ray+.9*lump);
      bare=(1.-smoothstep(rim-e,rim+.1+e,r))*(.8+.8*grit); flake=1.-smoothstep(rim+.08,rim+.34+e,r+.4*grit); soot=.4*(1.-smoothstep(.3,1.,r+.6*ray));
      rise=-1.1*sin(min(r/c,1.)*3.14)*k;
    }else if(kind<1.5){
      float j=r+c*(.5*ray+.3*lump);
      bare=(1.-smoothstep(c*1.25-e,c*1.45+e,j))*(.75+.9*grit); flake=1.-smoothstep(c*1.9-e,c*2.15+e,r+c*(1.5*ray+.6*grit)); soot=.85*(1.-smoothstep(c*1.1,1.,r+.55*ray+.2*lump));
      rise=(j<c?-1.5*sin(j/c*3.14):1.1*sin(clamp((j-c)/(c*.6),0.,1.)*3.14))*k+grit*1.4*bare;
    }else if(kind<2.5){
      float w=c*sqrt(max(1.-q.x*q.x,0.))*mix(1.15,.45,smoothstep(-.6,.95,q.x)),m=(abs(q.y)+c*(.35*lump+.5*grit))/max(w,.02),line=vn(vec3(q.x*1.6,q.y/c*5.+seed*50.,seed*9.))-.5;
      bare=(1.-smoothstep(.85-e/c,1.05+e/c,m))*(.8+.9*line); flake=(1.-smoothstep(1.3,1.7+e/c,m+.6*lump))*step(abs(q.x),.98); soot=.6*(1.-smoothstep(1.,3.6,m+1.4*lump))*smoothstep(1.,.5,abs(q.x));
      way=bt*sign(q.y); rise=(m<1.?-1.2*sin(m*3.14):.7*sin(clamp((m-1.)*1.6,0.,1.)*3.14))*k+line*.7*bare;
    }else if(kind<3.5){
      float j=r+c*(.28*ray+.16*lump);
      hole=1.-smoothstep(c*.92-e,c*1.04+e,j); bare=(1.-smoothstep(c*1.55-e,c*1.95+e,r+c*(.9*ray+.5*grit)))*(.8+.9*grit);
      flake=1.-smoothstep(c*2.4-e,c*2.9+e,r+c*(2.6*ray+.7*grit)); soot=.92*(1.-smoothstep(c*1.2,1.,r+.6*ray+.2*lump));
      rise=(j<c?-1.8:1.5*sin(clamp((j-c)/(c*.85),0.,1.)*3.14))*k+grit*1.6*bare;
    }else{
      float j=r+.5*ray+.25*lump;
      soot=.95*(1.-smoothstep(.25,.95,j)); flake=(1.-smoothstep(c*.8,c*1.3+e,r+.5*ray))*smoothstep(-.12,.12,lump+.5*grit); bare=(1.-smoothstep(c*.35,c*.75+e,r+c*(ray+.8*grit)))*smoothstep(-.2,.1,grit+.4*lump)*.8;
      rise=(-.9*sin(min(r/(c*.8),1.)*3.14)+grit)*k*step(r,c);
    }
    s.soot=max(s.soot,clamp(soot,0.,1.)*on); s.flake=max(s.flake,clamp(flake,0.,1.)*on); s.bare=max(s.bare,clamp(bare,0.,1.)*on); s.hole=max(s.hole,hole*on);
    s.heat=max(s.heat,glow*on*max(hole*.75,1.-smoothstep(c*.9,c*2.2,r))); s.tilt+=way*rise*on;
  }
  return s;
}
vec3 scarGlow(float h){return vec3(7.,1.5+2.4*h,.12+1.3*h*h)*h*h*h+vec3(.5,.02,0.)*h*h;}`;
