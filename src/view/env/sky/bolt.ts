import * as THREE from 'three';
import { Rng, clamp, smooth } from '../../../core/math.ts';
import { viewer } from '../../vehicles/lod.ts';
import { AIR_GLSL, airUniform } from '../air.ts';
import { boltChannel, type Channel, type Strand } from './channel.ts';

const MAX = 3400, STRIDE = 8, ROW = 2 * STRIDE, LAST = 0.56;
const Kind = { core: 0, halo: 1, glow: 2, cloud: 3 } as const;
type Kind = (typeof Kind)[keyof typeof Kind];
const VERT = /* glsl */ `${AIR_GLSL}
attribute vec3 before,next;attribute vec4 part;attribute float side;
uniform float pixels;uniform vec2 roof;uniform vec4 live;
varying vec2 vQ;varying vec3 vRel;varying float vI;flat varying int vKind;
vec2 seen(vec3 v){return v.xy/max(-v.z,1.);}
vec2 across(vec2 d){float l=length(d);return l>1e-7?vec2(-d.y,d.x)/l:vec2(0);}
void main(){
  int kind=int(part.w+.5);
  vec3 rel=position-cameraPosition,v=(viewMatrix*vec4(position,1.)).xyz;
  float far=length(rel),px=max(-v.z,1.)/pixels,limb=step(.5,part.z),w;
  vKind=kind;vRel=rel;vQ=vec2(side,part.y);
  if(kind==${Kind.cloud}){
    vec3 f=rel/max(far,1.),r=normalize(vec3(-f.z,0.,f.x)+1e-5),u=cross(r,f);
    float size=min(part.x,far*.8);
    v+=mat3(viewMatrix)*(r*side*size+u*part.y*size*.62);
    vRel+=(r*side+u*part.y*.62)*size;
    vI=live.w*exp(-hdDepth(rel,cameraPosition.y).g*.25);
    gl_Position=projectionMatrix*vec4(v,1.);
    return;
  }
  vec2 a=across(seen(v)-seen((viewMatrix*vec4(before,1.)).xyz)),b=across(seen((viewMatrix*vec4(next,1.)).xyz)-seen(v));
  if(dot(a,a)<.5)a=b;
  if(dot(b,b)<.5)b=a;
  vec2 m=normalize(a+b+1e-5);
  m/=max(dot(m,a),.6);
  float thick=.4+.6*part.x,real=min(1.5*thick,far*.007);
  if(kind==${Kind.core}){w=max(real,px*1.7);vI=part.x*max(min(real/w,1.),.22);}
  else if(kind==${Kind.halo}){w=max(9.*real,px*9.);vI=part.x*max(min(9.*real/w,1.),.3);}
  else{w=min(95.,far*.2);vI=part.x;}
  float front=live.x-part.y,lead=step(0.,front)*(.07+.5*exp(-front*22.));
  vI*=max(lead*step(live.x,1.),mix(live.y,live.z,limb));
  float over=abs(max(position.y,roof.x)-max(cameraPosition.y,roof.x));
  vI*=exp(-over/70.*roof.y)*exp(-hdDepth(rel,cameraPosition.y).g*(kind==${Kind.glow}?.35:.5));
  v.xy+=m*side*w;
  gl_Position=projectionMatrix*vec4(v,1.);
}`;
const FRAG = /* glsl */ `${AIR_GLSL}
uniform sampler2D panoA,panoB;uniform float panoMix;
varying vec2 vQ;varying vec3 vRel;varying float vI;flat varying int vKind;
void main(){
  float k=1.-abs(vQ.x);vec3 c;
  if(vKind==${Kind.core})c=vec3(.66,.72,1.)*k*k*3.+vec3(.95,.96,1.)*smoothstep(.25,.85,k)*30.;
  else if(vKind==${Kind.halo})c=vec3(.42,.46,1.)*k*k*k*(.35+.65*k)*.9;
  else if(vKind==${Kind.glow})c=vec3(.4,.43,1.)*k*k*(3.-2.*k)*k*.085;
  else{
    float r=max(1.-dot(vQ,vQ),0.);
    if(r<=0.)discard;
    vec3 d=normalize(vRel);
    vec2 u=vec2(atan(d.z,d.x)*.15915494+.5,max(d.y,.01));
    vec4 p=mix(textureLod(panoA,u,0.),textureLod(panoB,u,0.),panoMix);
    float lump=dot(p.rgb,vec3(.3333))/max(dot(airSky,vec3(.3333)),1e-4),body=(1.-.7*p.a)*(.55+.45*smoothstep(.15,1.,lump));
    c=vec3(.42,.45,.88)*r*r*(.3+.7*r*r)*mix(.4,body,smoothstep(.0,.12,d.y));
  }
  gl_FragColor=vec4(c*vI*(1.-uAtmo[6].y),1.);
}`;
const material = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending });
export const boltPasses = (): THREE.ShaderMaterial[] => [material({})];

interface Pano { panoA: THREE.IUniform; panoB: THREE.IUniform; panoMix: THREE.IUniform; }
export class Bolt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly heart = new THREE.Vector3();
  flash = 0;
  land = 0;
  private age = 9;
  private power = 0;
  private share = 0;
  private lead = 0.06;
  private beats: [at: number, bright: number][] = [];
  private readonly data = new Float32Array((MAX + 2) * ROW);
  private readonly buffer = new THREE.InterleavedBuffer(this.data, STRIDE);
  private readonly index = new Uint16Array(MAX * 6);
  private readonly live = new THREE.Vector4();
  private readonly roof = new THREE.Vector2();
  private rows = 0;
  private links = 0;
  private warm = false;

  constructor(pano: Pano) {
    const g = new THREE.BufferGeometry();
    this.buffer.setUsage(THREE.DynamicDrawUsage);
    for (const [name, size, offset] of [['before', 3, 0], ['position', 3, ROW], ['side', 1, ROW + 3], ['part', 4, ROW + 4], ['next', 3, 2 * ROW]] as const) g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, size, offset));
    g.setIndex(new THREE.BufferAttribute(this.index, 1).setUsage(THREE.DynamicDrawUsage));
    g.setDrawRange(0, 6);
    g.boundingSphere = new THREE.Sphere();
    this.mesh = new THREE.Mesh(g, material({ uAtmo: airUniform, panoA: pano.panoA, panoB: pano.panoB, panoMix: pano.panoMix, pixels: { value: 1000 }, roof: { value: this.roof }, live: { value: this.live } }));
    this.mesh.frustumCulled = false;
    // Ahead of everything else one can see through: smoke, spray, glass and rain are nearer and must cover it.
    this.mesh.renderOrder = -5;
    this.mesh.onAfterRender = () => { this.warm = true; };
  }

  strike(x: number, z: number, base: number, clouds: number, power: number, eye: THREE.Vector3) {
    const c = boltChannel(x, z, base), g = this.mesh.geometry, rng = new Rng(Math.imul(Math.round(z), 73856093) ^ Math.round(x)), far = Math.hypot(x - eye.x, z - eye.z);
    this.heart.set(...c.heart);
    this.roof.set(base, smooth(0.45, 0.9, clouds));
    this.build(c, eye);
    this.buffer.clearUpdateRanges();
    this.buffer.addUpdateRange(0, this.rows * ROW);
    g.index!.clearUpdateRanges();
    g.index!.addUpdateRange(0, this.links);
    this.buffer.needsUpdate = g.index!.needsUpdate = true;
    g.setDrawRange(0, this.links);
    this.age = 0;
    this.power = power * clamp(2600 / Math.max(far, 1), 0.18, 1);
    this.share = (1 - smooth(3200, 6500, far)) * (c.ground ? 1 : 0.6);
    this.lead = rng.range(0.045, 0.075);
    this.beats = [[this.lead, 1]];
    for (let i = 0, n = 2 + rng.int(3), t = this.lead + rng.range(0.06, 0.1); i < n && t < LAST - 0.12; i++, t += rng.range(0.06, 0.12)) this.beats.push([t, rng.range(0.3, 0.6) * (1 - 0.12 * i)]);
  }

  private build(c: Channel, eye: THREE.Vector3) {
    this.rows = this.links = 0;
    for (const corner of [-1, -1, 1, 1]) this.row(c.heart, 700, corner, 0, Kind.cloud);
    this.link(1);
    for (const s of c.strands) if (!s.limb) { this.strip(s, 64, Kind.glow); this.strip(s, 4, Kind.halo); }
    for (const s of c.strands) this.strip(s, this.step(s, eye), Kind.core);
  }
  private step(s: Strand, eye: THREE.Vector3) {
    const { at } = s, n = at.length / 3 - 1, m = (n >> 1) * 3, e = at.length - 3, long = Math.hypot(at[e] - at[0], at[e + 1] - at[1], at[e + 2] - at[2]) / n;
    const pixel = Math.max(100, Math.hypot(at[m] - eye.x, at[m + 1] - eye.y, at[m + 2] - eye.z)) / Math.max(viewer.scale, 1);
    let k = 1;
    while (long * k < pixel * 2 && k * 8 <= n) k *= 2;
    return k;
  }
  private strip(s: Strand, step: number, kind: Kind) {
    const n = s.at.length / 3 - 1, first = this.rows + 1;
    if (this.rows + n / step + 3 > MAX) return;
    const put = (i: number) => {
      const f = i / n, o = i * 3;
      this.row([s.at[o], s.at[o + 1], s.at[o + 2]], s.bright(f), s.from + (s.to - s.from) * f, s.limb ? 1 : 0, kind);
    };
    put(0);
    for (let i = 0; i <= n; i += step) put(i);
    put(n);
    for (let i = 0; i < n / step; i++) this.link(first + i);
  }
  private row(p: ArrayLike<number>, bright: number, t: number, limb: number, kind: Kind) {
    let o = this.rows++ * ROW;
    for (const side of [-1, 1]) {
      const d = this.data;
      d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = side; d[o + 4] = bright; d[o + 5] = t; d[o + 6] = limb; d[o + 7] = kind;
      o += STRIDE;
    }
  }
  /** Row 0 is what row 1 has before it, and indices count from the row the attribute `position` starts at. */
  private link(row: number) {
    const v = (row - 1) * 2, i = this.index;
    i[this.links++] = v; i[this.links++] = v + 1; i[this.links++] = v + 2;
    i[this.links++] = v + 2; i[this.links++] = v + 1; i[this.links++] = v + 3;
  }

  update(dt: number) {
    this.age += dt;
    const { age, lead, live, beats } = this, end = 1 - smooth(LAST - 0.14, LAST, age);
    this.mesh.visible = age < LAST || !this.warm;
    this.mesh.material.uniforms.pixels.value = viewer.scale;
    if (age >= LAST) { this.flash = this.land = 0; live.set(0, 0, 0, 0); return; }
    let main = 0;
    for (const [t, b] of beats) if (age >= t) main = Math.max(main, b * Math.exp(-(age - t) * 17));
    const since = age - lead, up = smooth(-0.02, 0.012, since), first = since < 0 ? 0 : Math.exp(-since * 15);
    const light = up * (since < 0 ? 1 : Math.exp(-since * 5.5)) * 0.82 + 0.1 * main;
    live.set(since < 0 ? Math.max(0.02, age / lead) : 2, (main + (since > 0 ? 0.05 : 0)) * end, Math.max(first, main * 0.12) * end, light * end * this.power);
    this.flash = light * end * this.power;
    this.land = this.flash * this.share;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}
