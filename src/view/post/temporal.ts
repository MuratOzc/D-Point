import { Pass } from 'postprocessing';
import * as THREE from 'three';
import { DEPTH_GLSL } from '../gpu/depth.ts';
import { draw, pass } from '../env/sky/gpu.ts';
import { Movers, MOVERS } from './movers.ts';
import { tenBits } from './smooth.ts';

const PLACES = 24, CUT_M = 25, CUT_TURN = 0.8;
const halton = (i: number, b: number) => { let f = 1, r = 0; for (let n = i; n > 0; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r; };

const YCC = /* glsl */ `
vec3 inYcc(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 outYcc(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}`;
/** For each small pixel where it was one frame ago, and between which colours the old one has to lie. */
const SURVEY = /* glsl */ `${DEPTH_GLSL}${YCC}
varying vec2 vUv;
layout(location=0) out highp vec4 moved;
layout(location=1) out vec4 least;
layout(location=2) out vec4 most;
uniform sampler2D src;
uniform highp sampler2D depthTex;
uniform vec2 low,full,shift,lens,ray;
uniform highp mat4 back;
uniform int movers;
uniform float calm;
uniform highp mat4 into[${MOVERS}],then[${MOVERS}];
uniform vec3 boxA[${MOVERS}],boxB[${MOVERS}];
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy),end=ivec2(low)-1,best=i;
  highp float z=texelFetch(depthTex,i,0).r;
  for(int k=0;k<4;k++){
    ivec2 t=clamp(i+ivec2((k&1)*2-1,(k&2)-1),ivec2(0),end);
    highp float n=texelFetch(depthTex,t,0).r;
    if(lens.x>0.?n>z:n<z){z=n;best=t;}
  }
  float eye=hdSky(z,lens)?30000.:hdEyeZ(z,lens);
  vec2 at=(vec2(best)+.5-shift)/low;
  highp vec4 p=vec4((at*2.-1.)*ray*eye,-eye,1.),was=back*p;
  for(int k=0;k<movers;k++){
    highp vec3 l=(into[k]*p).xyz;
    if(all(greaterThan(l,boxA[k]))&&all(lessThan(l,boxB[k]))){was=then[k]*vec4(l,1.);break;}
  }
  vec2 move=was.xy/was.w*.5+.5-at;
  vec3 m1=vec3(0.),m2=vec3(0.),lo=vec3(9.),hi=vec3(-9.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec3 c=inYcc(texelFetch(src,clamp(i+ivec2(x,y),ivec2(0),end),0).rgb);
    m1+=c;m2+=c*c;
    if(x==0||y==0){lo=min(lo,c);hi=max(hi,c);}
  }
  m1/=9.;
  float still=(1.-smoothstep(0.,6.,length(move*full)))*mix(.35,1.,calm);
  vec3 dev=sqrt(max(m2/9.-m1*m1,0.))*mix(1.1,1.9,still);
  moved=vec4(was.w>0.?move:vec2(9.),still,0.);
  least=vec4(max(m1-dev,mix(lo,vec3(-1.),still))+vec3(0.,.5,.5),1.);
  most=vec4(min(m1+dev,mix(hi,vec3(1.),still))+vec3(0.,.5,.5),1.);
}`;
const RESOLVE = /* glsl */ `${YCC}
varying vec2 vUv;
uniform sampler2D src,past,leastTex,mostTex;
uniform highp sampler2D movedTex;
uniform vec2 low,full,shift,noise;
uniform float fresh,calm;
/** Five reads for the sixteen of a sharp filter. */
vec3 pastAt(vec2 uv){
  vec2 p=uv*full,c=floor(p-.5)+.5,f=p-c,f2=f*f,f3=f2*f;
  vec2 w0=f2-.5*(f3+f),w1=1.5*f3-2.5*f2+1.,w3=.5*(f3-f2),w2=1.-w0-w1-w3,w=w1+w2,m=(c+w2/w)/full,a=(c-1.)/full,b=(c+2.)/full;
  vec4 s=vec4(texture2D(past,m).rgb,1.)*w.x*w.y+vec4(texture2D(past,vec2(m.x,a.y)).rgb,1.)*w.x*w0.y+vec4(texture2D(past,vec2(a.x,m.y)).rgb,1.)*w0.x*w.y
    +vec4(texture2D(past,vec2(b.x,m.y)).rgb,1.)*w3.x*w.y+vec4(texture2D(past,vec2(m.x,b.y)).rgb,1.)*w.x*w3.y;
  return max(s.rgb/s.w,0.);
}
void main(){
  vec2 q=vUv*low+shift,d=q-floor(q)-.5;
  vec3 now=texture2D(src,q/low).rgb,put=now;
  ivec2 i=clamp(ivec2(floor(q)),ivec2(0),ivec2(low)-1);
  highp vec4 moved=texelFetch(movedTex,i,0);
  vec2 from=vUv+moved.xy;
  if(fresh<.5&&all(greaterThan(from,vec2(0.)))&&all(lessThan(from,vec2(1.)))){
    vec3 a=texelFetch(leastTex,i,0).rgb-vec3(0.,.5,.5),b=texelFetch(mostTex,i,0).rgb-vec3(0.,.5,.5);
    vec3 old=inYcc(moved.x==0.&&moved.y==0.?texture2D(past,from).rgb:pastAt(from)),mid=(a+b)*.5,v=old-mid,u=abs(v)/max((b-a)*.5,1e-3);
    float over=max(u.x,max(u.y,u.z)),sure=exp(-3.*dot(d,d)*full.x*full.y/(low.x*low.y));
    now=mix(now,texelFetch(src,i,0).rgb,moved.z);
    if(over>1.)old=mix(old,mid+v/over,mix(1.,.3,calm*moved.z));
    float drift=smoothstep(0.,2.,length(moved.xy*full)),share=mix(mix(mix(.012,.002,calm),.16,sure),mix(.07,.2,sure),drift);
    put=mix(outYcc(old),now,max(share,.4*(1.-calm)*smoothstep(1.,3.,over)));
  }
  float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+noise,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=vec4(put+n/1023.,1.);
}`;

/** Draws the picture small and each time a little shifted, and gathers the last ones into a large one. */
export class TemporalPass extends Pass {
  sheet = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private last = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  /** After a cut nothing of the old picture may stay. */
  cut = true;
  private readonly movers = new Movers();
  private readonly mat: THREE.ShaderMaterial;
  private readonly survey: THREE.ShaderMaterial;
  private readonly found = new THREE.WebGLRenderTarget(1, 1, { count: 3, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  /** 1 while the camera stands still. */
  private readonly calm = { value: 0 };
  private readonly low = new THREE.Vector2(1, 1);
  private readonly shift = new THREE.Vector2();
  private readonly was = new THREE.Matrix4();
  private readonly wasWorld = new THREE.Matrix4();
  private readonly flat = new THREE.Matrix4();
  private readonly now = new THREE.Matrix4();
  /** The number of the shift, from 1 on. */
  place = 0;
  private depth: THREE.Texture | null = null;
  private readonly cam: THREE.PerspectiveCamera;
  private readonly world: THREE.Scene;

  constructor(world: THREE.Scene, cam: THREE.PerspectiveCamera, lens: THREE.Vector2) {
    super('TemporalPass');
    this.world = world;
    this.cam = cam;
    this.needsSwap = false;
    this.needsDepthTexture = true;
    for (const t of [this.sheet, this.last]) tenBits(t.texture);
    const [moved, least, most] = this.found.textures, full = { value: new THREE.Vector2(1, 1) }, low = { value: this.low }, shift = { value: this.shift };
    moved.type = THREE.HalfFloatType;
    this.survey = pass(SURVEY, {
      src: { value: null }, depthTex: { value: null }, low, full, shift, lens: { value: lens }, ray: { value: new THREE.Vector2() }, back: { value: new THREE.Matrix4() }, ...this.movers.uniforms, calm: this.calm,
    });
    this.survey.glslVersion = THREE.GLSL3;
    this.survey.name = 'survey';
    this.mat = pass(RESOLVE, { src: { value: null }, past: { value: null }, movedTex: { value: moved }, leastTex: { value: least }, mostTex: { value: most }, low, full, shift, noise: { value: new THREE.Vector2() }, fresh: { value: 1 }, calm: this.calm });
    this.mat.name = 'temporal';
  }
  override setDepthTexture(t: THREE.Texture) { this.depth = t; }
  override setSize(w: number, h: number) { this.low.set(w, h); this.found.setSize(w, h); }
  /** How much finer than its size the small picture is drawn, for the large one to have the detail. */
  get bias() { return Math.log2(this.low.x / Math.max(1, this.sheet.width)) - 0.25; }
  grow(w: number, h: number) {
    if (this.sheet.width === w && this.sheet.height === h) return;
    for (const t of [this.sheet, this.last]) t.setSize(w, h);
    this.mat.uniforms.full.value.set(w, h);
    this.cut = true;
  }
  begin(still: boolean) {
    this.cut ||= still;
    const { cam, shift, low, flat } = this, i = this.place = (this.place % PLACES) + 1, e = flat.copy(cam.projectionMatrix) && cam.projectionMatrix.elements;
    if (still) shift.set(0, 0); else shift.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5);
    e[8] -= (2 * shift.x) / low.x;
    e[9] -= (2 * shift.y) / low.y;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  end() {
    this.cam.projectionMatrix.copy(this.flat);
    this.cam.projectionMatrixInverse.copy(this.flat).invert();
  }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget): void {
    const { mat: { uniforms: u }, survey: { uniforms: s }, cam, flat, now, was, wasWorld } = this, e = flat.elements;
    [this.sheet, this.last] = [this.last, this.sheet];
    now.multiplyMatrices(flat, cam.matrixWorldInverse);
    if (this.jumped()) this.cut = true;
    u.src.value = s.src.value = input.texture;
    u.past.value = this.last.texture;
    s.depthTex.value = this.depth;
    u.fresh.value = this.cut ? 1 : 0;
    s.ray.value.set(1 / e[0], 1 / e[5]);
    u.noise.value.set((this.place * 5.588238) % 64, (this.place * 3.7) % 64);
    this.calm.value = now.elements.every((v, i) => Math.abs(v - was.elements[i]) < 1e-5 * Math.max(1, Math.abs(v))) ? 1 : 0;
    s.back.value.multiplyMatrices(was, cam.matrixWorld);
    this.movers.follow(this.world, cam, was);
    if (!this.cut) draw(r, this.survey, this.found);
    draw(r, this.mat, this.sheet);
    was.copy(now);
    wasWorld.copy(cam.matrixWorld);
    this.cut = false;
  }
  private jumped() {
    const a = this.cam.matrixWorld.elements, b = this.wasWorld.elements;
    return Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]) > CUT_M || a[8] * b[8] + a[9] * b[9] + a[10] * b[10] < CUT_TURN;
  }
  override dispose() { for (const x of [this.sheet, this.last, this.found, this.survey, this.mat]) x.dispose(); }
}
