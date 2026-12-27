import * as THREE from 'three';
import type { ArmorPlate, PartGroup } from '../../core/types/armour.ts';
import type { V3 } from '../../core/types/ids.ts';
import { polyNormal } from '../../content/blueprint.ts';
import { INK } from './palette.ts';
import type { PlateBeat, Story } from './story.ts';
import type { Subject } from './subject.ts';
import { MAX_MARKS } from './turn.ts';

const rgb = (hex: number): [number, number, number] => [(hex >> 16) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const PREMUL = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, glslVersion: THREE.GLSL3, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } as const;

type Style = 'solid' | 'dash' | 'trace' | 'spark';
const STYLE = { solid: 0, dash: 1, trace: 2, spark: 3 };
const CAP = 720;
const resolution = { value: new THREE.Vector2(1, 1) };
const fade = { value: 1 }, pixel = { value: 1 };
const WIDE = 'max(1.,uPx*.5)';

class Ribbons {
  readonly mesh: THREE.Mesh;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly c = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private readonly d = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3);
  private readonly geo = new THREE.InstancedBufferGeometry();
  n = 0;
  readonly uniforms = { uT: { value: 0 }, uFade: fade, uRes: resolution, uPx: pixel };
  constructor() {
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
    this.geo.setIndex([0, 1, 2, 2, 1, 3]);
    this.geo.setAttribute('aA', this.a).setAttribute('aB', this.b).setAttribute('aC', this.c).setAttribute('aD', this.d);
    this.mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      ...PREMUL, side: THREE.DoubleSide, uniforms: this.uniforms,
      vertexShader: /* glsl */ `
in vec4 aA,aB,aC; in vec3 aD; uniform float uT,uPx; uniform vec2 uRes;
out vec2 vL; out vec3 vC; flat out vec4 vI; flat out vec2 vK;
void main(){
  float f=clamp((uT-aA.w)/max(aB.w-aA.w,1e-4),0.,1.);
  if(uT<aA.w||(aD.x>2.5&&uT>aB.w+.25)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 p0=aA.xyz, p1=mix(aA.xyz,aB.xyz,f);
  vec4 c0=projectionMatrix*viewMatrix*vec4(p0,1.), c1=projectionMatrix*viewMatrix*vec4(p1,1.);
  if(c0.w<.05||c1.w<.05){ if(c0.w<.05&&c1.w<.05){ gl_Position=vec4(2.,2.,2.,1.); return; } float k=(.05-c0.w)/(c1.w-c0.w); vec4 m=mix(c0,c1,k); if(c0.w<.05) c0=m; else c1=m; }
  vec2 s0=c0.xy/c0.w*uRes*.5, s1=c1.xy/c1.w*uRes*.5, dir=s1-s0; float len=length(dir); dir=len>.01?dir/len:vec2(1.,0.);
  vec4 c=mix(c0,c1,position.x); float w=aC.w*uPx*.5+1.;
  vec2 off=(vec2(-dir.y,dir.x)*position.y+dir*(position.x*2.-1.)*.6)*w;
  gl_Position=vec4(c.xy+off/uRes*2.*c.w,0.,c.w);
  vL=vec2(position.x*f,position.y*w); vC=aC.rgb; vI=vec4(f,uT-aB.w,aD.x,aC.w*uPx*.5); vK=vec2(aD.y,distance(aA.xyz,aB.xyz));
}`,
      fragmentShader: /* glsl */ `
in vec2 vL; in vec3 vC; flat in vec4 vI; flat in vec2 vK; uniform float uFade; out vec4 o;
void main(){
  float edge=1.-smoothstep(vI.w-.6,vI.w+.6,abs(vL.y));
  float behind=(vI.x-vL.x)*vK.y, a=vK.x; vec3 c=vC;
  if(vI.z<.5) a*=edge;
  else if(vI.z<1.5){ float d=fract(vL.x*vK.y/.34); a*=edge*max(step(d,.56),step(.7,d)*step(d,.86)); }
  else {
    float hot=exp(-behind*2.2)*step(vI.y,0.)+exp(-max(vI.y,0.)*3.2)*.8;
    if(vI.z>2.5){ a*=edge*exp(-max(vI.y,0.)*14.)*smoothstep(.9,.0,behind); hot=1.; }
    else a*=edge;
    c=mix(c,vec3(1.,.95,.82),clamp(hot,0.,1.)*.85); a=clamp(a+hot*edge*.7,0.,1.);
  }
  a*=uFade; o=vec4(c*a,a);
}`,
    }));
    this.mesh.frustumCulled = false;
    this.geo.instanceCount = 0;
  }
  clear() { this.n = 0; }
  add(from: THREE.Vector3, to: THREE.Vector3, t0: number, t1: number, color: number, width: number, style: Style, alpha = 1) {
    if (this.n >= CAP) return;
    const i = this.n++;
    this.a.setXYZW(i, from.x, from.y, from.z, t0);
    this.b.setXYZW(i, to.x, to.y, to.z, t1);
    const [r, g, b] = rgb(color);
    this.c.setXYZW(i, r, g, b, width);
    this.d.setXYZ(i, STYLE[style], alpha, 0);
  }
  commit() {
    for (const x of [this.a, this.b, this.c, this.d]) x.needsUpdate = true;
    this.geo.instanceCount = this.n;
  }
}

const PUFFS = MAX_MARKS + 80;
class Puffs {
  readonly mesh: THREE.InstancedMesh;
  private readonly a = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  private readonly b = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  readonly uniforms = { uT: { value: 0 }, uFade: fade, uPx: pixel, uInk: { value: new THREE.Vector3(...rgb(INK.line)) } };
  n = 0;
  constructor() {
    const g = new THREE.PlaneGeometry(2, 2);
    g.setAttribute('aA', this.a).setAttribute('aB', this.b);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.uniforms, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
in vec4 aA,aB; uniform float uT; out vec2 vQ; flat out vec4 vI;
void main(){
  float age=uT-aB.x; vQ=position.xy; vI=vec4(age,aB.y,aB.z,aB.w);
  if(age<0.||(aB.w>0.&&age>aB.w)){ gl_Position=vec4(2.,2.,2.,1.); return; }
  if(aB.z>2.5){ gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.); return; }
  vec4 v=viewMatrix*vec4(aA.xyz,1.);
  if(aB.z>.5&&aB.z<1.5) v.y+=aA.w*.75;
  v.xy+=position.xy*aA.w*(aB.z>.5&&aB.z<1.5?vec2(.8,1.):vec2(1.));
  gl_Position=projectionMatrix*v;
}`,
      fragmentShader: /* glsl */ `
in vec2 vQ; flat in vec4 vI; uniform vec3 uInk; uniform float uFade,uPx; out vec4 o;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+5.)*.28+n(p*4.4+9.)*.17;}
vec3 ramp(float v){ return v>.74?vec3(1.,.96,.82):v>.56?vec3(1.,.78,.32):v>.38?vec3(.95,.45,.14):v>.22?vec3(.6,.2,.12):vec3(.2,.17,.17); }
void main(){
  float age=vI.x, r=length(vQ), a=0.; vec3 c=vec3(0.);
  if(vI.z<.5){
    float grow=1.-exp(-age*7./vI.y), cool=clamp(age/(1.5*vI.y),0.,1.);
    float d=fb(vQ*2.6/max(grow,.25)+vI.y*31.+vec2(0.,-age*.5/vI.y));
    float v=grow*.8-r*(1.-cool*.45)+(d-.5)*(.62+cool*1.9)-cool*cool*1.75, px=fwidth(v)*${WIDE};
    float heat=clamp(v*2.3+.24,0.,1.)*(1.-cool*.7);
    a=smoothstep(0.,px*1.5,v)*smoothstep(1.,.96,max(abs(vQ.x),abs(vQ.y))); c=mix(uInk,ramp(heat),smoothstep(px*2.2,px*3.6,v));
  } else if(vI.z<1.5){
    float up=vQ.y*.5+.5, wx=vQ.x*1.08+(fb(vec2(vQ.x*2.,vQ.y*1.5-age*1.8))-.5)*.75*up;
    float tongue=max(0.,1.-wx*wx*1.25)*(.3+.75*n(vec2(wx*3.1+vI.y*5.,age*1.35)));
    float v=tongue*(1.-exp(-age*3.))-up+(fb(vec2(wx*3.6,vQ.y*2.2-age*2.8))-.5)*.42;
    v=min(v,(up-.03-wx*wx*.26)*1.6);
    float px=fwidth(v)*${WIDE};
    a=smoothstep(0.,px*1.5,v); c=mix(uInk,ramp(clamp(v*1.7+.22,0.,1.)),smoothstep(px*2.2,px*3.6,v));
  } else if(vI.z<2.5){
    float R=1.-exp(-age*4./vI.y), px=fwidth(r)*${WIDE}*.8;
    a=(1.-smoothstep(px,px*2.2,abs(r-R)))*(1.-smoothstep(.3,1.,age/(1.1*vI.y)))+smoothstep(R,.0,abs(r-R)*3.)*step(r,R)*.1*exp(-age*3.);
    c=uInk;
  } else {
    float k=step(3.5,vI.z), w=mix(1.,.34,k); vec2 q=vec2(vQ.x,vQ.y/w); float rr=length(q)+(n(q*5.+vI.w)-.5)*.16;
    float hole=1.-smoothstep(.34,.38,rr), rim=smoothstep(.34,.4,rr)*(1.-smoothstep(.46,.62,rr)), glow=exp(-rr*rr*4.)*exp(-age*1.6);
    c=mix(vec3(1.,.5,.18),vec3(1.,.93,.75),exp(-age*4.)); c=mix(c,vec3(.05,.045,.05),hole*(1.-exp(-age*9.)));
    a=clamp(hole+rim*.9+glow*.9,0.,1.);
  }
  a*=uFade; o=vec4(c*a,a);
}`,
    }), PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }
  add(kind: 'blast' | 'flame' | 'ring' | 'hole' | 'gouge', at: THREE.Vector3, size: number, t: number, scale = 1, life = 0, facing?: THREE.Matrix4) {
    if (this.n >= PUFFS) return;
    const i = this.n++;
    this.a.setXYZW(i, at.x, at.y, at.z, size);
    this.b.setXYZW(i, t, scale, { blast: 0, flame: 1, ring: 2, hole: 3, gouge: 4 }[kind], life);
    this.mesh.setMatrixAt(i, facing ?? new THREE.Matrix4());
  }
  commit() {
    this.a.needsUpdate = this.b.needsUpdate = this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.count = this.n;
  }
}

const slabMat = new THREE.ShaderMaterial({
  ...PREMUL, side: THREE.DoubleSide,
  uniforms: { uCol: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector3() }, uK: { value: 0 }, uFade: fade, uLine: { value: 6 } },
  vertexShader: 'in float side; out vec3 vP; out float vS; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; vS=side; gl_Position=projectionMatrix*viewMatrix*w; }',
  fragmentShader: /* glsl */ `
in vec3 vP; in float vS; uniform vec3 uCol,uAt; uniform float uK,uLine,uFade; out vec4 o;
void main(){
  float d=distance(vP,uAt), h=smoothstep(.35,.65,abs(fract((gl_FragCoord.x+gl_FragCoord.y)/uLine)-.5)*2.);
  float a=(vS>.5?.2+.5*h:.12+.42*exp(-d*d*1.6))*uK*uFade;
  o=vec4(uCol*a,a);
}`,
});

function slabGeometry(p: ArmorPlate): THREE.BufferGeometry {
  const n = polyNormal(p.verts), t = Math.min(0.4, Math.max(0.018, p.thicknessMm / 1000)), pos: number[] = [], side: number[] = [];
  const inner = p.verts.map((v): V3 => [v[0] - n[0] * t, v[1] - n[1] * t, v[2] - n[2] * t]);
  const push = (s: number, ...vs: V3[]) => { for (const v of vs) { pos.push(...v); side.push(s); } };
  for (let i = 1; i < p.verts.length - 1; i++) push(0, p.verts[0]!, p.verts[i]!, p.verts[i + 1]!);
  p.verts.forEach((v, i) => { const j = (i + 1) % p.verts.length; push(1, v, p.verts[j]!, inner[j]!, v, inner[j]!, inner[i]!); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1));
  return g;
}

function phantomLines(plates: readonly ArmorPlate[]): THREE.BufferGeometry | null {
  const seen = new Set<string>(), ends: number[] = [];
  const key = (v: V3) => `${Math.round(v[0] * 200)},${Math.round(v[1] * 200)},${Math.round(v[2] * 200)}`;
  for (const p of plates) {
    if (p.material === 'track' || p.verts.length > 24) continue;
    p.verts.forEach((v, i) => {
      const w = p.verts[(i + 1) % p.verts.length], a = key(v), b = key(w), id = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (seen.has(id)) return;
      seen.add(id);
      ends.push(...v, ...w);
    });
  }
  if (!ends.length) return null;
  const g = new THREE.InstancedBufferGeometry(), both = new THREE.InstancedInterleavedBuffer(new Float32Array(ends), 6);
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('aA', new THREE.InterleavedBufferAttribute(both, 3, 0)).setAttribute('aB', new THREE.InterleavedBufferAttribute(both, 3, 3));
  g.instanceCount = ends.length / 6;
  return g;
}
const phantomCache = new WeakMap<Subject, Record<PartGroup, THREE.BufferGeometry | null>>();
const phantomMat = new THREE.ShaderMaterial({
  ...PREMUL, side: THREE.DoubleSide,
  uniforms: { uRes: resolution, uPx: pixel, uCam: { value: new THREE.Vector3() }, uA: { value: new THREE.Vector3() }, uB: { value: new THREE.Vector3() }, uCut: { value: 0 }, uFade: fade, uInk: { value: new THREE.Vector3(...rgb(INK.line)) } },
  vertexShader: /* glsl */ `
in vec3 aA,aB; uniform vec2 uRes; uniform float uPx; out float vAt; out vec3 vP;
void main(){
  mat4 m=projectionMatrix*viewMatrix*modelMatrix; vec4 a=m*vec4(aA,1.), b=m*vec4(aB,1.); float k=position.x;
  if(min(a.w,b.w)<.05){ if(max(a.w,b.w)<.05){ gl_Position=vec4(2.,2.,2.,1.); return; } float n=(.05-a.w)/(b.w-a.w); k=a.w<.05?mix(n,1.,k):k*n; }
  vec4 c0=a.w<.05?mix(a,b,(.05-a.w)/(b.w-a.w)):a, c1=b.w<.05?mix(a,b,(.05-a.w)/(b.w-a.w)):b, c=mix(a,b,k);
  vec2 dir=(c1.xy/c1.w-c0.xy/c0.w)*uRes; float len=length(dir); dir=len>.01?dir/len:vec2(1.,0.);
  gl_Position=vec4(c.xy+vec2(-dir.y,dir.x)*position.y*${WIDE}/uRes*c.w,c.z,c.w);
  vP=(modelMatrix*vec4(mix(aA,aB,k),1.)).xyz; vAt=k*distance(aA,aB);
}`,
  fragmentShader: /* glsl */ `
in float vAt; in vec3 vP; uniform vec3 uCam,uA,uB,uInk; uniform float uCut,uFade; out vec4 o;
void main(){
  vec3 u=normalize(vP-uCam), v=uB-uA, w=uCam-uA; float b=dot(u,v), c=max(dot(v,v),1e-5), d=dot(u,w), e=dot(v,w), den=max(c-b*b,1e-5);
  float s=clamp((e-b*d)/den,0.,1.); vec3 q=uA+v*s; float t=dot(q-uCam,u);
  if(length(uCam+u*t-q)>uCut||distance(vP,uCam)>t) discard;
  float f=fract(vAt/.2); if(!(f<.55||(f>.72&&f<.82))) discard;
  float a=.42*uFade; o=vec4(uInk*a,a);
}`,
});

export const TONE: Record<'pen' | 'stop' | 'ricochet', number> = { pen: INK.pass, stop: INK.hold, ricochet: INK.glance };

export class Overlay {
  readonly scene = new THREE.Scene();
  private readonly ribbons = new Ribbons();
  private readonly puffs = new Puffs();
  private slabs: { mesh: THREE.Mesh; t: number; tone: number; at: THREE.Vector3 }[] = [];
  private phantom: THREE.Mesh[] = [];
  constructor() {
    this.puffs.mesh.renderOrder = 3;
    this.ribbons.mesh.renderOrder = 2;
    this.scene.add(this.ribbons.mesh, this.puffs.mesh);
  }
  load(stories: Story[], s: Subject, marks: readonly Story[] = []) {
    this.unload();
    let ph = phantomCache.get(s);
    if (!ph) {
      ph = { hull: null, turret: null, gun: null };
      for (const g of ['hull', 'turret', 'gun'] as const) ph[g] = phantomLines(s.def.plates.filter((p) => p.group === g));
      phantomCache.set(s, ph);
    }
    for (const g of ['hull', 'turret', 'gun'] as const) if (ph[g]) {
      const line = new THREE.Mesh(ph[g], phantomMat);
      line.frustumCulled = line.matrixAutoUpdate = false;
      line.matrix.copy(s.frames[g].matrixWorld);
      this.scene.add(line);
      this.phantom.push(line);
    }
    const span = Math.max(...s.def.dims);
    for (const st of marks) if (st.key) this.mark(st, st.key, span);
    stories.forEach((st, k) => this.write(st, s, span, k === stories.length - 1 || stories.length < 4));
    this.ribbons.commit();
    this.puffs.commit();
  }
  private mark(st: Story, p: PlateBeat, span: number) {
    const size = Math.max((st.shell?.caliberMm ?? 75) / 1000 * 1.5, span * 0.012), face = new THREE.Matrix4().lookAt(p.normal, new THREE.Vector3(), Math.abs(p.normal.y) > 0.95 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0));
    if (p.hit.result === 'ricochet') {
      const slide = st.dir.clone().addScaledVector(p.normal, -st.dir.dot(p.normal)).normalize();
      if (slide.lengthSq() > 0.5) face.makeBasis(slide, p.normal.clone().cross(slide), p.normal);
    }
    face.scale(new THREE.Vector3(size, size, size)).setPosition(p.point.clone().addScaledVector(p.normal, 0.012));
    this.puffs.add(p.hit.result === 'ricochet' ? 'gouge' : 'hole', p.point, size, p.t, 1, 0, face);
  }
  private write(st: Story, s: Subject, span: number, rich: boolean) {
    const { ribbons: R, puffs: P } = this, big = st.pace === 'big', cal = (st.shell?.caliberMm ?? 75) / 1000, w = big ? 1.35 : 1, heavy = w * (cal < 0.016 ? 0.45 : cal < 0.05 ? 0.62 : 1);
    const far = st.entry.clone().addScaledVector(st.approach, -(big ? 9 : 5));
    if (rich) R.add(far, st.entry, st.start, st.start + 0.01, INK.line, 1.1 * w, 'dash', 0.5);
    for (const l of st.legs) R.add(l.from, l.to, l.t0, l.t1, l.jet ? 0x9fe6ff : l.hit || st.report.outcome === 'pen' || st.report.outcome === 'kill' ? INK.pass : INK.glance, (l.jet ? 4.4 : 3.6) * heavy, 'trace', 0.95);
    for (const x of st.rays) R.add(x.from, x.to, x.t0, x.t1, x.hit ? INK.damaged : INK.line, (x.hit ? 1.9 : 1) * w, 'trace', x.hit ? 0.85 : 0.26);
    for (const p of st.plates) {
      const tone = TONE[p.hit.result], shown = rich && (p === st.key || big);
      if (p.plate && shown) {
        const mesh = new THREE.Mesh(slabGeometry(p.plate), slabMat);
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(s.frames[p.hit.group].matrixWorld);
        mesh.frustumCulled = false;
        mesh.renderOrder = 1;
        const at = p.point.clone(), [r, g, b] = rgb(tone), entry = { mesh, t: p.t, tone, at };
        mesh.onBeforeRender = () => {
          slabMat.uniforms.uCol.value.set(r, g, b);
          slabMat.uniforms.uAt.value.copy(at);
          slabMat.uniforms.uK.value = Math.min(1, Math.max(0, (this.time - entry.t + 0.05) * 9)) * (p === st.key ? 1 : 0.55);
          slabMat.uniformsNeedUpdate = true;
        };
        this.scene.add(mesh);
        this.slabs.push(entry);
        const vs = p.plate.verts.map((v) => s.toHull(p.hit.group, v));
        vs.forEach((v, i) => { R.add(v, vs[(i + 1) % vs.length], p.t - 0.04, p.t + 0.06, tone, (p === st.key ? 2.2 : 1.2) * w, 'solid', 0.95); });
      }
      this.mark(st, p, span);
      if (!rich && p !== st.key) continue;
      const n = Math.round((big ? 22 : 12) * (cal < 0.05 ? 0.6 : 1));
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996, r = 0.35 + ((i * 7) % 11) / 11, v = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0.55 + ((i * 5) % 7) / 9);
        const u = new THREE.Vector3(1, 0, 0).cross(p.normal);
        if (u.lengthSq() < 0.05) u.set(0, 0, 1).cross(p.normal);
        u.normalize();
        const out = p.normal.clone().multiplyScalar(v.z).addScaledVector(u, v.x).addScaledVector(p.normal.clone().cross(u), v.y);
        if (p.hit.result === 'ricochet') out.addScaledVector(st.dir, 1.1);
        R.add(p.point, p.point.clone().addScaledVector(out, 0.35 + ((i * 3) % 5) * 0.09), p.t, p.t + (big ? 0.5 : 0.2) * (0.6 + ((i * 11) % 9) / 12), INK.damaged, 1.5 * w, 'spark', 0.9);
      }
    }
    const slow = big ? 1.2 : 0.55;
    for (const b of st.bursts) {
      P.add('blast', b.at, b.size, b.t, slow * 0.6);
      if (b.size > 0.6) P.add('ring', b.at, b.size * 2.4, b.t, slow, 3);
    }
    const f = st.finale;
    if (f?.kind === 'ammo') {
      const h = s.def.dims[1];
      const ring = s.def.kind === 'ground' ? new THREE.Vector3(...s.def.turret.pivot) : f.at;
      P.add('blast', f.at, h * 0.46, f.t, slow * 0.95);
      P.add('blast', ring.clone().add(new THREE.Vector3(0, h * 0.14, 0)), h * 0.6, f.t + 0.1 * slow, slow * 1.25);
      P.add('ring', f.at, h * 1.5, f.t, slow, 3);
      P.add('flame', ring.clone().add(new THREE.Vector3(0, -h * 0.16, 0)), h * 0.32, f.t + 0.5 * slow, 1);
      P.add('flame', f.at.clone().add(new THREE.Vector3(0, -h * 0.1, 0)), h * 0.22, f.t + 0.7 * slow, 1);
    } else if (f?.kind === 'fire') {
      const h = Math.min(1.2, s.def.dims[1] * 0.42);
      P.add('flame', f.at, h, f.t, 1);
      P.add('flame', f.at.clone().add(new THREE.Vector3(0.35, -0.1, 0.3)), h * 0.7, f.t + 0.12, 1);
    } else if (f?.kind === 'pressure') P.add('ring', f.at, span * 0.5, f.t, slow * 1.2, 3);
    else if (f?.kind === 'breakup') { P.add('blast', f.at, 0.7, f.t, slow * 0.8); P.add('ring', f.at, 2, f.t, slow, 3); }
  }
  private time = 0;
  update(t: number, alpha: number, camera: THREE.PerspectiveCamera, w: number, h: number, px: number, cut: { a: THREE.Vector3; b: THREE.Vector3; r: number }) {
    this.time = t;
    fade.value = alpha;
    this.ribbons.uniforms.uT.value = this.puffs.uniforms.uT.value = t;
    resolution.value.set(w, h);
    pixel.value = px;
    slabMat.uniforms.uLine.value = px * 6;
    const u = phantomMat.uniforms;
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    u.uA.value.copy(cut.a); u.uB.value.copy(cut.b); u.uCut.value = cut.r;
    for (const p of this.phantom) p.visible = cut.r > 0.05;
    for (const s of this.slabs) s.mesh.visible = t > s.t - 0.05;
  }
  unload() {
    for (const s of this.slabs) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); }
    for (const p of this.phantom) p.removeFromParent();
    this.slabs = [];
    this.phantom = [];
    this.ribbons.clear();
    this.puffs.n = 0;
  }
}
