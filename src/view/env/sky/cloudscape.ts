import * as THREE from 'three';
import { DEG, clamp, lerp, smooth } from '../../../core/math.ts';
import type { Climate } from '../../../core/types/ids.ts';
import type { WeatherNow, WeatherPlan } from '../../../core/types/weather.ts';
import { blankWeather, weatherAt } from '../../../world/weather.ts';
import type { QualityTier } from '../../gpu/quality.ts';
import { draw, pass } from './gpu.ts';
import { brokenClouds } from './look.ts';

export const PERIOD = 28000, FLOOR = 500, SPAN = 5700, BEND = 1.7;
const DETAIL_PERIOD = 620;
const KEY_S = 4;
const FRONT_MS = 22, LEAD_S = (PERIOD / (2 * Math.PI * FRONT_MS)) * Math.SQRT2, LUT = 33;
const HIGH_WIND = 2.4;

export const CLOUD_SPACE = /* glsl */ `
#define C_PERIOD ${PERIOD.toFixed(1)}
#define C_FLOOR ${FLOOR.toFixed(1)}
#define C_SPAN ${SPAN.toFixed(1)}
float cloudY(float s){return C_FLOOR+C_SPAN*pow(s,${BEND});}
float cloudS(float y){return pow(clamp((y-C_FLOOR)/C_SPAN,0.,1.),${1 / BEND});}`;
export const DETAIL_SCALE = DETAIL_PERIOD.toFixed(1);

const NOISE = /* glsl */ `
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 h3(ivec3 i,int p,int seed){i.xz=((i.xz%p)+p)%p;return vec3(pcg(uvec3(i+ivec3(seed*37,seed*91+6400,seed*53)))>>8u)/16777215.;}
float perlin(vec3 x,int p,int seed){
  ivec3 i=ivec3(floor(x));vec3 f=fract(x),u=f*f*f*(f*(f*6.-15.)+10.);
  float r[8];
  for(int k=0;k<8;k++){ivec3 o=ivec3(k&1,(k>>1)&1,k>>2);r[k]=dot(normalize(h3(i+o,p,seed)*2.-1.),f-vec3(o));}
  return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);
}
float worley(vec3 x,int p,int seed){
  ivec3 i=ivec3(floor(x));vec3 f=fract(x);float d=1.;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ivec3 o=ivec3(a,b,c);vec3 q=vec3(o)+h3(i+o,p,seed)-f;d=min(d,dot(q,q));}
  return 1.-sqrt(d);
}`;
const SHAPE = /* glsl */ `${NOISE}${CLOUD_SPACE}
varying vec2 vUv;uniform float layer,time,salt;uniform vec2 shift,lead;uniform sampler2D plan;
vec4 at(float c,int row){int i=int(c);return mix(texelFetch(plan,ivec2(i,row),0),texelFetch(plan,ivec2(min(i+1,${LUT - 1}),row),0),c-float(i));}
void main(){
  vec2 x=vUv;float y=cloudY(layer);
  float col=(dot(lead,sin((x*C_PERIOD+shift)*6.2831853/C_PERIOD))*.5+.5)*${(LUT - 1).toFixed(1)};
  vec4 a=at(col,0),b=at(col,1);
  float cover=a.x,sheet=a.y,tower=a.z,base=b.x,depth=b.y;
  float slow=time/520.+salt,mids=time/210.+salt;
  float big=perlin(vec3(x.x*5.,slow,x.y*5.),5,1)*.9+perlin(vec3(x.x*11.,slow*1.6,x.y*11.),11,2)*.65;
  float mid=perlin(vec3(x.x*22.,mids,x.y*22.),22,3)*.75+perlin(vec3(x.x*45.,mids*1.8,x.y*45.),45,4)*.3;
  base+=big*mix(70.,300.,sheet*tower);
  float up=y-base;
  if(up<-520.){gl_FragColor=vec4(0,0,0,1);return;}
  float cell=worley(vec3(x.x*17.,mids*.6,x.y*17.),17,5);
  vec3 s=vec3(x.x,(y-time*2.6)/C_PERIOD,x.y);
  float lump=worley(s*30.,30,6)*.5+worley(s*64.,64,7)*.31+worley(s*137.,137,8)*.19;
  float apart=b.w,n=.5+big*mix(.6,.26,apart)+mid*mix(.3,.45,apart)+(cell-.45)*mix(.34,.8,apart)-.075*apart,m=(n-1.+cover)/.2,k=1.-min(m,1.),dome=m<0.?m*2.:1.-k*k;
  float grow=tower*smoothstep(.1,1.7,m+big*1.4),H=depth*(1.+grow*3.7)*mix(1.,.5+.95*smoothstep(-.2,.5,big+mid*.3),apart),h=up/H;
  float d=0.;
  if(dome>-.6&&h<1.6){
    float peak=worley(vec3(x.x*36.,mids*.8,x.y*36.),36,10);
    float puff=worley(s*34.,34,6)*.42+worley(s*76.,76,7)*.36+worley(s*144.,144,8)*.22;
    float f=dome*mix(.42+.62*peak,.6+.35*cell+.12*peak,grow)-h+(puff-.56)*(.55+.75*h)*mix(1.,.5,grow);
    d=smoothstep(0.,mix(.3,.1,grow),f)*smoothstep(0.,50.,up+(lump-.5)*36.)*(.6+.4*min(h,1.));
  }
  float roof=tower*smoothstep(.5,2.2,m+big*1.6);
  if(roof>0.)d=max(d,roof*smoothstep(4500.,5200.,y+lump*500.)*(1.-smoothstep(5500.,6000.,y))*smoothstep(.2,.6,lump+roof*.4)*.85);
  if(sheet>0.){
    float w=clamp((.5+big*.75+mid*.55+(cell-.45)*.3-1.+cover)/.55,0.,1.),thick=mix(90.,depth*.62,w*w)*(1.+tower*1.5);
    float roll=perlin(vec3(x.x*64.,mids*2.,x.y*64.),64,9)*.6+perlin(vec3(x.x*130.,mids*3.,x.y*130.),130,12)*.4;
    float sag=(lump-.55)*mix(230.,480.,tower)+roll*mix(190.,330.,tower);
    float e=smoothstep(0.,70.,up+sag)*(1.-smoothstep(thick*.6,thick,up+(lump-.5)*260.))*smoothstep(0.,.16,w);
    d=max(d,e*sheet*mix(.5,.95,lump));
  }
  gl_FragColor=vec4(clamp(d*b.z,0.,1.),0.,0.,1.);
}`;
const LIGHT = /* glsl */ `${CLOUD_SPACE}
precision highp sampler3D;
varying vec2 vUv;uniform float layer,sigma;uniform sampler3D shape;uniform vec3 sun;
float den(vec3 u){return textureLod(shape,vec3(u.xz,cloudS(u.y)),0.).r;}
void main(){
  float y=cloudY(layer),s=texture(shape,vec3(vUv,layer)).r;
  vec3 p=vec3(vUv.x,y,vUv.y);
  float run=min((C_FLOOR+C_SPAN-y)/max(sun.y,.05),3600.),od=0.,t=0.;
  for(int i=0;i<28;i++){
    float a=float(i+1)/28.,n=run*a*sqrt(a),m=(t+n)*.5;
    od+=den(p+vec3(sun.x*m/C_PERIOD,sun.y*m,sun.z*m/C_PERIOD))*(n-t);t=n;
  }
  float up=0.,dn=0.;
  for(int i=0;i<8;i++){float a=(float(i)+.5)/8.,hi=min(C_FLOOR+C_SPAN-y,2200.),lo=min(y-C_FLOOR,1400.);
    up+=den(vec3(p.x,y+hi*a*a,p.z))*hi*(2.*a)/8.;
    dn+=den(vec3(p.x,y-lo*a*a,p.z))*lo*(2.*a)/8.;}
  gl_FragColor=vec4(s,exp(-od*sigma*.12),exp(-up*sigma*.14),exp(-dn*sigma*.14));
}`;
const DETAIL = /* glsl */ `${NOISE}
varying vec2 vUv;uniform float layer;
float w3(vec3 x,float f,int s){ivec3 i=ivec3(floor(x*f));vec3 g=fract(x*f);float d=1.;int p=int(f);
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ivec3 o=ivec3(a,b,c),j=i+o;j.y=((j.y%p)+p)%p;vec3 q=vec3(o)+h3(j,p,s)-g;d=min(d,dot(q,q));}
  return 1.-sqrt(d);}
void main(){
  vec3 q=vec3(vUv.x,layer,vUv.y);
  float a=w3(q,4.,11)*.5+w3(q,8.,12)*.32+w3(q,16.,13)*.18;
  gl_FragColor=vec4(a,w3(q,12.,14),0.,1.);
}`;
const COLUMN = /* glsl */ `${CLOUD_SPACE}
precision highp sampler3D;
varying vec2 vUv;uniform float sigma,plane;uniform sampler3D shape;uniform vec3 sun;uniform vec2 shift,lead;uniform sampler2D plan;
void main(){
  float col=(dot(lead,sin((vUv*C_PERIOD+shift)*6.2831853/C_PERIOD))*.5+.5)*${(LUT - 1).toFixed(1)};
  int c=int(col);
  float rain=mix(texelFetch(plan,ivec2(c,0),0).w,texelFetch(plan,ivec2(min(c+1,${LUT - 1}),0),0).w,col-float(c)),apart=mix(texelFetch(plan,ivec2(c,1),0).w,texelFetch(plan,ivec2(min(c+1,${LUT - 1}),1),0).w,col-float(c));
  float up=max(sun.y,.05),flat_=max(length(sun.xz),1e-4),lean=min(flat_/up,1./mix(.05,1.6,apart)),od=0.,t=0.,mass=0.;
  float rise=min(C_FLOOR+C_SPAN-plane,mix(mix(2600.,6500.,smoothstep(.08,.4,sun.y))*up,1700.,apart)),path=sqrt(1.+lean*lean);
  for(int i=0;i<44;i++){float a=float(i+1)/44.,n=rise*a*sqrt(a),m=(t+n)*.5;od+=textureLod(shape,vec3(vUv+sun.xz/flat_*lean*m/C_PERIOD,cloudS(plane+m)),0.).r*(n-t)*path;t=n;}
  for(int i=0;i<16;i++)mass+=textureLod(shape,vec3(vUv,(float(i)+.5)/16.),0.).r/16.;
  gl_FragColor=vec4(exp(-od*sigma*.3),rain*smoothstep(.05,.3,mass),0.,1.);
}`;

const SIZES: Record<QualityTier, [res: number, layers: number]> = { low: [96, 20], medium: [224, 40], high: [352, 60], ultra: [416, 72] };
export const scapePasses = (): THREE.ShaderMaterial[] => [SHAPE, LIGHT, DETAIL, COLUMN].map((f) => pass(f, {}));

const BASE: Record<Climate, number> = { temperate: 1250, coastal: 1050, arid: 1900, snow: 1100 };
interface Shape { cover: number; sheet: number; tower: number; rain: number; base: number; depth: number; density: number; apart: number; }
export function cloudShape(w: WeatherNow, climate: Climate): Shape {
  const c = w.clouds, wet = Math.max(w.rain, w.snow);
  return {
    cover: lerp(0.24, 0.5, smooth(0, 0.45, c)) + 0.2 * smooth(0.4, 0.75, c) + 0.32 * smooth(0.7, 1, c),
    sheet: smooth(0.62, 0.92, c), tower: smooth(0.3, 0.95, w.storm) * smooth(0.35, 0.7, c),
    rain: wet, base: lerp(BASE[climate], 850, Math.max(smooth(0.5, 1, w.storm), 0.7 * smooth(0.1, 0.8, wet))),
    depth: lerp(780, 1250, smooth(0.15, 0.7, w.storm)), density: 1, apart: brokenClouds(w),
  };
}

interface Key { index: number; vol: THREE.WebGL3DRenderTarget; column: THREE.WebGLRenderTarget; base: number; top: number; }
const _sun = new THREE.Vector3();

export class Cloudscape {
  readonly uniforms: Record<'cVolA' | 'cVolB' | 'cColA' | 'cColB' | 'cDet' | 'cBlend' | 'cBox' | 'cWind', THREE.IUniform>;
  readonly offset = new THREE.Vector2();
  static readonly sigma = 0.075;
  private readonly plan: WeatherPlan;
  private readonly keys: [Key, Key, Key];
  private readonly shape: THREE.WebGL3DRenderTarget;
  private readonly detail: THREE.WebGL3DRenderTarget;
  private readonly lut = new THREE.DataTexture(new Float32Array(LUT * 2 * 4), LUT, 2, THREE.RGBAFormat, THREE.FloatType);
  private readonly shapePass: THREE.ShaderMaterial;
  private readonly lightPass: THREE.ShaderMaterial;
  private readonly columnPass: THREE.ShaderMaterial;
  private readonly now = blankWeather();
  private readonly start: THREE.Vector2;
  private readonly layers: number;
  private done = 0;

  constructor(r: THREE.WebGLRenderer, plan: WeatherPlan, tier: QualityTier) {
    this.plan = plan;
    const [res, layers] = SIZES[tier];
    this.layers = layers;
    const volume = (w: number, d: number, format: THREE.PixelFormat = THREE.RGBAFormat) => {
      const t = new THREE.WebGL3DRenderTarget(w, w, d, { depthBuffer: false, format });
      Object.assign(t.texture, { format, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.ClampToEdgeWrapping });
      return t;
    };
    const key = (): Key => {
      const column = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
      return { index: NaN, vol: volume(res, layers), column, base: 0, top: 0 };
    };
    this.keys = [key(), key(), key()];
    this.shape = volume(res, layers);
    this.detail = volume(64, 64);
    this.detail.texture.wrapR = THREE.RepeatWrapping;
    const det = pass(DETAIL, { layer: { value: 0 } });
    for (let i = 0; i < 64; i++) { det.uniforms.layer.value = (i + 0.5) / 64; draw(r, det, this.detail, i); }
    det.dispose();
    const a = plan.keys.at(-1)!.dirDeg * DEG, seed = plan.seed % 9973;
    this.start = new THREE.Vector2((seed * 7919) % PERIOD, (seed * 104729) % PERIOD);
    const place = { shift: { value: new THREE.Vector2() }, lead: { value: new THREE.Vector2(-Math.sin(a), Math.cos(a)).multiplyScalar(Math.SQRT1_2) }, plan: { value: this.lut }, sigma: { value: Cloudscape.sigma }, sun: { value: new THREE.Vector3() }, shape: { value: this.shape.texture }, layer: { value: 0 } };
    this.shapePass = pass(SHAPE, { ...place, time: { value: 0 }, salt: { value: seed * 0.37 } });
    this.lightPass = pass(LIGHT, place);
    this.columnPass = pass(COLUMN, { ...place, plane: { value: 0 } });
    this.uniforms = {
      cVolA: { value: null }, cVolB: { value: null }, cColA: { value: null }, cColB: { value: null }, cDet: { value: this.detail.texture }, cBlend: { value: 0 },
      cBox: { value: new THREE.Vector4() }, cWind: { value: new THREE.Vector4() },
    };
  }
  update(r: THREE.WebGLRenderer, age: number, now: WeatherNow) {
    const at = age / KEY_S, i = Math.floor(at), [a, , c] = this.keys;
    if (a.index !== i) {
      if (a.index === i - 1) {
        this.work(r, c, Infinity);
        this.keys.push(this.keys.shift()!);
      } else {
        this.begin(this.keys[0], i);
        this.work(r, this.keys[0], Infinity);
        this.begin(this.keys[1], i + 1);
        this.work(r, this.keys[1], Infinity);
      }
      this.begin(this.keys[2], i + 2);
      const [p, q] = this.keys, u = this.uniforms;
      u.cVolA.value = p.vol.texture; u.cVolB.value = q.vol.texture;
      u.cColA.value = p.column.texture; u.cColB.value = q.column.texture;
    }
    this.work(r, this.keys[2], Math.ceil((at - i) * 1.12 * this.jobs));
    const f = at - i, [p, q] = this.keys;
    this.uniforms.cBlend.value = f;
    this.place(now, this.offset);
    this.uniforms.cWind.value.set(this.offset.x, this.offset.y, now.wind[0], now.wind[1]);
    this.uniforms.cBox.value.set(Math.min(p.base, q.base), Math.max(p.top, q.top), Cloudscape.sigma, lerp(0.78, 0.5, smooth(0.62, 0.95, now.clouds)));
  }
  private get jobs(): number { return this.layers * 2 + 1; }
  private place(w: WeatherNow, out: THREE.Vector2) {
    const m = (v: number) => ((v % PERIOD) + PERIOD) % PERIOD;
    out.set(m(this.start.x + w.drift[0] * HIGH_WIND), m(this.start.y + w.drift[1] * HIGH_WIND));
  }
  private begin(k: Key, index: number) {
    const t = index * KEY_S, { plan, now } = this, d = this.lut.image.data as unknown as Float32Array, s = this.shapePass.uniforms;
    k.index = index;
    this.done = 0;
    k.base = Infinity;
    k.top = 0;
    for (let i = 0; i < LUT; i++) {
      const c = cloudShape(weatherAt(plan, plan.start + Math.max(0, t + ((i / (LUT - 1)) * 2 - 1) * LEAD_S), now), plan.climate);
      d.set([c.cover, c.sheet, c.tower, c.rain], i * 4);
      d.set([c.base, c.depth, c.density, c.apart], (LUT + i) * 4);
      k.base = Math.min(k.base, c.base - 90 - 330 * c.sheet);
      k.top = Math.max(k.top, c.tower > 0.01 ? FLOOR + SPAN : c.base + c.depth * lerp(1.45, 2.1, c.apart));
    }
    k.base = Math.max(FLOOR, k.base);
    this.lut.needsUpdate = true;
    weatherAt(plan, plan.start + t, now);
    const e = now.sunElevDeg * DEG, a = now.sunAzimDeg * DEG;
    s.sun.value.copy(_sun.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
    s.time.value = t;
    this.place(now, s.shift.value);
    this.columnPass.uniforms.plane.value = cloudShape(now, plan.climate).base;
  }
  private work(r: THREE.WebGLRenderer, k: Key, target: number) {
    const n = this.layers;
    for (const end = Math.min(this.jobs, target); this.done < end; this.done++) {
      const i = this.done, light = i >= n;
      if (i === n * 2) { draw(r, this.columnPass, k.column); continue; }
      const m = light ? this.lightPass : this.shapePass;
      m.uniforms.layer.value = ((i % n) + 0.5) / n;
      draw(r, m, light ? k.vol : this.shape, i % n);
    }
  }
  planeOf(w: WeatherNow) { return clamp(cloudShape(w, this.plan.climate).base, FLOOR, 4000); }
  dispose() {
    for (const k of this.keys) { k.vol.dispose(); k.column.dispose(); }
    for (const x of [this.shape, this.detail, this.lut, this.shapePass, this.lightPass, this.columnPass]) x.dispose();
  }
}
