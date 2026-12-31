import { MipmapBlurPass, Pass } from 'postprocessing';
import * as THREE from 'three';
import { DEPTH_GLSL } from '../gpu/depth.ts';
import { air } from '../env/air.ts';
import { draw, pass, target } from '../env/sky/gpu.ts';
import type { Look } from '../env/sky/look.ts';
import { IMAGERS } from '../../content/imagers.ts';
import { BAD_GLSL, look } from '../gpu/look.ts';
import { preset, type Tune } from '../gpu/quality.ts';

const PREFILTER = /* glsl */ `
varying vec2 vUv;uniform sampler2D src;uniform vec2 px;uniform float threshold;
vec3 tap(vec2 o,inout float w){vec3 c=min(texture2D(src,vUv+o*px).rgb,vec3(160.));float l=max(c.r,max(c.g,c.b)),k=1./(1.+l*.6);w+=k;return c*k;}
void main(){
  float w=0.;vec3 c=tap(vec2(-.75,-.75),w)+tap(vec2(.75,-.75),w)+tap(vec2(-.75,.75),w)+tap(vec2(.75,.75),w);
  c/=w;
  float l=max(c.r,max(c.g,c.b)),s=clamp(l-threshold+.35,0.,.7);
  gl_FragColor=vec4(c*max(s*s/1.4,l-threshold)/max(l,1e-4),1.);
}`;
const SHAFT_MASK = /* glsl */ `${DEPTH_GLSL}
varying vec2 vUv;uniform sampler2D src;uniform highp sampler2D depthTex;uniform vec2 sun,lens;uniform float aspect;
void main(){
  float open=float(hdSky(texture2D(depthTex,vUv).r,lens));
  vec2 d=(vUv-sun)*vec2(aspect,1.);
  vec3 c=min(texture2D(src,vUv).rgb,vec3(6.));
  gl_FragColor=vec4(c*open*exp(-dot(d,d)*7.),1.);
}`;
const SHAFT_BLUR = /* glsl */ `
varying vec2 vUv;uniform sampler2D src;uniform vec2 sun;uniform float reach;
void main(){
  vec2 s=(sun-vUv)*reach;vec3 c=vec3(0);float w=1.,t=0.;
  for(int i=0;i<10;i++){c+=texture2D(src,vUv+s*(float(i)/10.)).rgb*w;t+=w;w*=.93;}
  gl_FragColor=vec4(c/t,1.);
}`;
const SENSOR = /* glsl */ `${DEPTH_GLSL}
varying vec2 vUv;uniform sampler2D src,prev;uniform highp sampler2D depthTex;
uniform vec2 grid,lens;uniform float noise,lines,droop,keep,reach,time,cold;
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
/** Lit ground stays below 1.5, whatever its colour; what is really warm lies above it (vehicle paint, fire). Snow lies coldest. */
float heat(vec2 p){
  float l=dot(min(texture2D(src,p).rgb,vec3(40.)),vec3(.2126,.7152,.0722)),land=1.-exp(-l*1.8);
  if(!hdSky(texture2D(depthTex,p).r,lens))land=mix(land,.95-.8*land,cold*(1.-smoothstep(1.4,1.6,l)));
  return .035+.45*land+.515*(1.-exp(-max(l-1.5,0.)*1.7));
}
void main(){
  vec2 c=1./grid,o=c*.25,cell=floor(vUv*grid);
  float t=(heat(vUv+o)+heat(vUv-o)+heat(vUv+vec2(o.x,-o.y))+heat(vUv+vec2(-o.x,o.y)))*.25;
  float z=texture2D(depthTex,vUv).r;
  if(!hdSky(z,lens))t=mix(.17,t,exp(-hdEyeZ(z,lens)/reach));
  if(droop>0.){float s=0.;for(int i=1;i<7;i++)s+=max(heat(vUv-vec2(float(i*i)*1.5*c.x,0.))-.5,0.)/float(i);t-=droop*s;}
  float tick=floor(time*30.);
  t*=1.+lines*(rnd(vec2(cell.y,7.))-.5);
  t+=lines*.22*(rnd(vec2(cell.y,tick))-.5)+noise*(rnd(cell+fract(tick*.137)*719.)+rnd(cell.yx+fract(tick*.291)*433.)-1.);
  gl_FragColor=vec4(mix(clamp(t,0.,1.),clamp(texture2D(prev,vUv).r,0.,1.),keep));
}`;
const GRADE = /* glsl */ `${DEPTH_GLSL}${BAD_GLSL}
varying vec2 vUv;
uniform sampler2D src,bloomTex,shaftTex;uniform highp sampler2D depthTex;
uniform vec2 res,lens;uniform float bloom,shafts,scope,g,hurt,flash,speed,time;
uniform sampler2D sensorTex;uniform vec2 grid;uniform vec3 phosphor;
uniform vec2 water;uniform vec3 slope,power,tint;uniform float sat,warm,lift;
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vnoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);}
/** 0 on the frame and the instruments of a cockpit, 1 on everything behind the glass. */
float outside(vec2 uv){float z=texture2D(depthTex,uv).r;return hdSky(z,lens)?1.:smoothstep(1.6,3.4,hdEyeZ(z,lens));}
vec3 bead(vec2 d,float r,float on){
  float l=length(d)/max(r*on,1e-3);
  return l<1.?vec3(d/max(r*on,1e-3)*(.3+.7*l*l),1.-smoothstep(.72,1.,l)):vec3(0);
}
/** Lens shift and cover of the water at a point of the glass. */
vec3 still(vec2 p,float cells,float amount){
  vec2 g=p*cells,i=floor(g);
  float a=rnd(i+3.1),t=time*mix(.03,.1,a)+a*9.,n=floor(t),f=fract(t);
  vec2 k=i+n*7.3;float r=rnd(k+11.7);r=mix(.1,.33,r*r);
  return bead(fract(g)-.5-(vec2(rnd(k),rnd(k+29.3))-.5)*(.9-2.*r),r,step(rnd(k+5.9),amount)*smoothstep(0.,.03,f)*smoothstep(1.,.7,f));
}
vec3 running(vec2 p,float lanes,float amount){
  float lane=floor(p.x*lanes),a=rnd(vec2(lane,1.7)),pace=mix(.05,.17,a);
  float y=p.y*lanes*.2+time*pace+.07*sin(time*.6*(1.+a)+a*20.)+a*31.,row=floor(y),fy=fract(y);
  vec2 k=vec2(lane,row);
  if(rnd(k)>amount*.75)return vec3(0);
  float x=fract(p.x*lanes)-.5-(rnd(k+7.)-.5)*.45-.07*sin(p.y*13.+a*40.),r=mix(.13,.24,rnd(k+3.));
  vec3 head=bead(vec2(x,(fy-.2)*4.1),r,1.);
  if(head.z>0.)return head;
  float tail=smoothstep(.2,.26,fy)*(1.-smoothstep(.35,.95,fy)),w=r*mix(.75,.25,fy);
  return abs(x)<w?vec3(x/w*.5,0.,tail*(1.-smoothstep(.4,1.,abs(x)/w))*.8):vec3(0);
}
vec3 blown(vec2 p,float lanes,float amount){
  float r=length(p)+1e-4,a=(atan(p.y,p.x)*.15915494+.5)*lanes,lane=mod(floor(a),lanes),h=rnd(vec2(lane,4.4));
  float y=log(r)*1.5-time*mix(.5,1.5,h)+h*17.,row=floor(y),fy=fract(y);vec2 k=vec2(lane,mod(row,4096.));
  if(rnd(k+2.)>amount*.6)return vec3(0);
  float x=fract(a)-.5-(rnd(k)-.5)*.6-.05*sin(r*17.+h*30.),w=mix(.05,.13,rnd(k+8.))*smoothstep(1.,.75,fy)*smoothstep(0.,.5,fy);
  if(abs(x)>=w)return vec3(0);
  vec2 n=p/r;
  return vec3(vec2(-n.y,n.x)*x/w,(1.-smoothstep(.3,1.,abs(x)/w))*smoothstep(.12,.45,r));
}
vec3 agx(vec3 c){
  c=mat3(.6274,.0691,.0164,.3293,.9195,.0880,.0433,.0113,.8956)*max(c,0.);
  c=mat3(.856627153315983,.137318972929847,.11189821299995,.0951212405381588,.761241990602591,.0767994186031903,.0482516061458583,.101439036467562,.811302368396859)*c;
  c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.);
  vec3 a=c*c,b=a*a;
  c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  c=pow(max(c*slope,0.),power);
  float l=luma(c);
  c=l+(c-l)*sat;
  c=mat3(1.1271005818144368,-.1413297634984383,-.14132976349843826,-.11060664309660323,1.157823702216272,-.11060664309660294,-.016493938717834573,-.016493938717834257,1.2519364065950405)*c;
  c=pow(max(c,0.),vec3(2.2));
  c=mat3(1.6605,-.1246,-.0182,-.5876,1.1329,-.1006,-.0728,-.0083,1.1187)*c;
  return clamp(c,0.,1.);
}
vec3 srgb(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){
  #ifdef PLAIN
  vec2 q=vUv-.5;q.x*=min(res.x/res.y,16./9.);
  vec3 c=texture2D(src,vUv).rgb;
  if(bloom>0.)c+=texture2D(bloomTex,vUv).rgb*bloom;
  if(shafts>0.){float z=texture2D(depthTex,vUv).r;c+=texture2D(shaftTex,vUv).rgb*shafts*(hdSky(z,lens)?1.:.12+.88*(1.-exp(-hdEyeZ(z,lens)*.0011)));}
  c=srgb(agx(c*tint*(1.-dot(q,q)*.18)*vec3(1.+warm,1.,1.-warm)));
  gl_FragColor=vec4(bad(pow(max(c,0.),vec3(lift)),texture2D(src,vUv).rgb),1.);
  #else
  vec2 q=vUv-.5,p=q*vec2(res.x/res.y,1.)*2.;
  float r=length(q*vec2(min(res.x/res.y,16./9.),1.)*2.),sr=length(p),rim=scope*smoothstep(.84,1.9,sr);
  vec2 uv=.5+q*(1.+rim*rim*.06);
  vec2 rest=vec2(min(.5,.5*(16./9.)/(res.x/res.y)),.5)-abs(uv-.5);vec3 drop=vec3(0);
  float smear=hurt*.012*smoothstep(.1,1.2,r)+speed*.006*smoothstep(.9,2.,r);
  #ifdef THERMAL
    vec2 at=uv*grid-.5,cell=floor(at),f=at-cell;
    float t=texture2D(sensorTex,(cell+.5+f*f*(3.-2.*f))/grid).r;
    vec3 c=vec3(clamp(t+luma(texture2D(bloomTex,uv).rgb)*.06,0.,1.))*phosphor;
  #else
    vec3 c;
    if(water.x>.004){
      float open=outside(uv);
      if(open>0.){
        float n=water.x*mix(.4,1.,smoothstep(.15,.75,r))*(1.-water.y);
        if(n>.004){
          drop=running(p,7.,n);
          if(drop.z<=0.)drop=running(p+vec2(.37,.6),11.,n*.8);
          if(drop.z<=0.)drop=still(p,9.,n*.4);
          if(drop.z<=0.)drop=still(p+.31,21.,n*.55);
        }
        if(water.y>.004&&drop.z<=0.){
          drop=blown(p,46.,water.x*water.y);
          if(drop.z<=0.)drop=blown(p*1.3,83.,water.x*water.y);
          if(drop.z<=0.)drop=still(p,26.,water.x*water.y*.25);
        }
        drop.z*=open;
        vec2 to=clamp(uv-drop.xy*vec2(res.y/res.x,1.)*.11*drop.z,.002,.998);
        // Pixels of the frame would otherwise be pulled out over the sky.
        if(drop.z>0.&&outside(to)<1.)drop.z=0.;else uv=to;
      }
    }
    if(smear>1e-4||rim>1e-4){
      vec2 fr=q*rim*.0045;
      c=vec3(0);
      for(int i=0;i<6;i++){float k=1.-smear*(float(i)-2.5)*.8;vec2 s=.5+(uv-.5)*k;
        c+=vec3(texture2D(src,s+fr).r,texture2D(src,s).g,texture2D(src,s-fr).b);}
      c/=6.;
    }else c=texture2D(src,uv).rgb;
    if(drop.z>0.){vec2 o=6./res;c=c*.4+.15*(texture2D(src,uv+o).rgb+texture2D(src,uv-o).rgb+texture2D(src,uv+vec2(o.x,-o.y)).rgb+texture2D(src,uv+vec2(-o.x,o.y)).rgb);c*=1.-.3*drop.z*dot(drop.xy,drop.xy);}
    if(bloom>0.)c+=texture2D(bloomTex,uv).rgb*bloom;
    if(shafts>0.){
      float z=texture2D(depthTex,uv).r,d=hdEyeZ(z,lens);
      c+=texture2D(shaftTex,uv).rgb*shafts*(hdSky(z,lens)?1.:.12+.88*(1.-exp(-d*.0011)));
    }
    c*=tint*(1.-r*r*.045);
    c=agx(c*vec3(1.+warm,1.,1.-warm));
    c=srgb(c);
  #endif
  if(scope>0.){
    float dirt=smoothstep(.5,1.,vnoise(p*3.+3.)*.6+vnoise(p*23.)*.4)*smoothstep(.9,1.5,sr);
    c*=1.-scope*dirt*.12;
    c*=mix(1.,.1,scope*smoothstep(1.,2.05,sr))*mix(1.,smoothstep(0.,.02*scope,min(rest.x,rest.y)),step(.8,sr));
  }
  c=pow(max(c,0.),vec3(lift));
  float l2=luma(c);
  if(hurt>0.){c=mix(c,vec3(l2),hurt*.55);c*=1.-hurt*.75*smoothstep(.35,1.7,r)*vec3(.75,1.,1.);}
  if(g>0.){float k=clamp(g,0.,1.);c=mix(c,vec3(l2),min(k*1.7,1.));c*=1.-smoothstep(mix(2.3,-.35,k),mix(3.4,.45,k),r);c*=1.-smoothstep(.85,1.,k);}
  if(g<0.){float k=clamp(-g,0.,1.);c=mix(c,vec3(l2*.9+.12,l2*.12,l2*.08),k*(.45+.5*smoothstep(0.,1.5,r)));c*=1.-k*.35*smoothstep(.6,1.9,r);}
  c=mix(c,vec3(1.,.995,.98),smoothstep(0.,.75,flash));
  gl_FragColor=vec4(bad(c,texture2D(src,vUv).rgb),1.);
  #endif
}`;

export interface GradeState { scope: number; g: number; hurt: number; flash: number; speed: number; glass: number; thermal: 0 | 1 | 2 | 3; sun: THREE.Vector3 | null; readonly lens: THREE.Vector2; }

export class GradePass extends Pass {
  private seen = target(1, 1);
  private last = target(1, 1);
  private gen = 0;
  private senseCols = 0;
  private readonly sensor = pass(SENSOR, { src: { value: null }, prev: { value: null }, depthTex: { value: null }, cold: { value: 0 }, grid: { value: new THREE.Vector2(1, 1) }, lens: { value: null }, noise: { value: 0 }, lines: { value: 0 }, droop: { value: 0 }, keep: { value: 0 }, reach: { value: 1 }, time: { value: 0 } });
  readonly state: GradeState = { scope: 0, g: 0, hurt: 0, flash: 0, speed: 0, glass: 0, thermal: 0, sun: null, lens: new THREE.Vector2() };
  private readonly half = target(1, 1);
  private readonly shaftA = target(1, 1);
  private readonly shaftB = target(1, 1);
  private readonly blur = new MipmapBlurPass();
  private readonly pre = pass(PREFILTER, { src: { value: null }, px: { value: new THREE.Vector2() }, threshold: { value: 1.35 } });
  private readonly mask = pass(SHAFT_MASK, { src: { value: null }, depthTex: { value: null }, sun: { value: new THREE.Vector2() }, lens: { value: null }, aspect: { value: 1 } });
  private readonly streak = pass(SHAFT_BLUR, { src: { value: null }, sun: { value: new THREE.Vector2() }, reach: { value: 1 } });
  private readonly normal: THREE.ShaderMaterial;
  private readonly thermal: THREE.ShaderMaterial;
  /** Without all that only a hurt, dizzy or wet eye sees. */
  private readonly plain: THREE.ShaderMaterial;
  private readonly u: Record<string, THREE.IUniform>;
  private readonly look: Look;
  tune: Tune = preset('high');
  private depth: THREE.Texture | null = null;
  private time = 0;

  constructor(look: Look, blurLevels = 7) {
    super('GradePass');
    this.needsDepthTexture = true;
    this.look = look;
    this.blur.levels = blurLevels;
    this.blur.radius = 0.8;
    this.u = {
      src: { value: null }, bloomTex: { value: this.blur.texture }, shaftTex: { value: this.shaftA.texture }, depthTex: { value: null }, res: { value: new THREE.Vector2() }, lens: { value: this.state.lens },
      bloom: { value: 0.55 }, shafts: { value: 0 }, scope: { value: 0 }, g: { value: 0 }, hurt: { value: 0 }, flash: { value: 0 }, speed: { value: 0 }, time: { value: 0 }, water: { value: new THREE.Vector2() },
      slope: { value: new THREE.Vector3() }, power: { value: new THREE.Vector3() }, tint: { value: new THREE.Vector3() }, sat: { value: 1 }, warm: { value: 0 }, lift: { value: 1 },
      sensorTex: { value: null }, grid: { value: this.sensor.uniforms.grid.value }, phosphor: { value: new THREE.Vector3(1, 1, 1) },
    };
    this.normal = pass(GRADE, this.u);
    this.normal.name = 'grade';
    this.thermal = pass(GRADE, this.u, { THERMAL: '' });
    this.thermal.name = 'grade';
    this.plain = pass(GRADE, this.u, { PLAIN: '' });
    this.plain.name = 'grade';
  }
  override setDepthTexture(t: THREE.Texture) { this.depth = t; }
  override initialize(r: THREE.WebGLRenderer, alpha: boolean, type: number) { this.blur.initialize(r, alpha, type); }
  override setSize(w: number, h: number) {
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    this.half.setSize(hw, hh);
    this.blur.setSize(hw, hh);
    this.shaftA.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.shaftB.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    this.u.res.value.set(w, h);
    this.pre.uniforms.px.value.set(1 / w, 1 / h);
    this.mask.uniforms.aspect.value = w / h;
  }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget, dt = 0) {
    const s = this.state, u = this.u, { grade, shafts } = this.look;
    this.time = (this.time + dt) % 1000;
    const needShafts = !!(s.sun && this.tune.shafts && !look('nobeams') && shafts > 0 && !s.thermal);
    const bloom = look('nobloom') ? 0 : this.tune.bloom, needBloom = bloom > 0 || s.thermal > 0;
    if (needBloom || needShafts) {
      this.pre.uniforms.src.value = input.texture;
      draw(r, this.pre, this.half);
      if (needBloom) this.blur.render(r, this.half, null as unknown as THREE.WebGLRenderTarget);
    }
    u.shafts.value = 0;
    u.slope.value.setScalar(grade.slope);
    u.power.value.setScalar(grade.power);
    u.tint.value.set(...grade.tint);
    u.sat.value = grade.sat;
    u.warm.value = grade.warm;
    u.bloom.value = 0.55 * bloom;
    u.lift.value = 1 / this.tune.brightness;
    if (needShafts && s.sun) {
      const fade = 1 - THREE.MathUtils.smoothstep(Math.max(Math.abs(s.sun.x - 0.5), Math.abs(s.sun.y - 0.5)), 0.5, 1.1);
      if (fade > 0) {
        for (const m of [this.mask, this.streak]) m.uniforms.sun.value.set(s.sun.x, s.sun.y);
        this.mask.uniforms.src.value = this.half.texture;
        this.mask.uniforms.depthTex.value = this.depth;
        this.mask.uniforms.lens.value = s.lens;
        draw(r, this.mask, this.shaftA);
        this.streak.uniforms.src.value = this.shaftA.texture;
        this.streak.uniforms.reach.value = 0.85;
        draw(r, this.streak, this.shaftB);
        this.streak.uniforms.src.value = this.shaftB.texture;
        this.streak.uniforms.reach.value = 0.12;
        draw(r, this.streak, this.shaftA);
        u.shafts.value = fade * shafts * 0.5;
      }
    }
    u.src.value = input.texture;
    u.depthTex.value = this.depth;
    for (const k of ['scope', 'g', 'hurt', 'flash'] as const) u[k].value = s[k];
    u.speed.value = THREE.MathUtils.smoothstep(s.speed, 120, 330);
    u.water.value.set(s.glass, THREE.MathUtils.smoothstep(s.speed, 14, 55));
    u.time.value = this.time;
    if (s.thermal) this.sense(r, s.thermal, input.texture, dt);
    else this.gen = 0;
    const plain = !s.scope && !s.g && !s.hurt && !s.flash && !u.speed.value && s.glass <= 0.004;
    draw(r, s.thermal ? this.thermal : plain ? this.plain : this.normal, this.renderToScreen ? null : output);
  }
  private sense(r: THREE.WebGLRenderer, gen: 1 | 2 | 3, src: THREE.Texture, dt: number) {
    const m = IMAGERS[gen], u = this.sensor.uniforms, cols = Math.round(m.rows * Math.max(m.cols / m.rows, this.u.res.value.x / Math.max(1, this.u.res.value.y))), fresh = this.gen !== gen || this.senseCols !== cols;
    if (fresh) { this.gen = gen; this.senseCols = cols; for (const t of [this.seen, this.last]) t.setSize(cols, m.rows); }
    [this.seen, this.last] = [this.last, this.seen];
    u.src.value = src;
    u.prev.value = this.last.texture;
    u.depthTex.value = this.depth;
    u.lens.value = this.state.lens;
    u.grid.value.set(cols, m.rows);
    u.noise.value = m.noise; u.lines.value = m.lines; u.droop.value = m.droop; u.reach.value = m.reachM; u.time.value = this.time; u.cold.value = air.cover;
    u.keep.value = fresh || !m.lagS ? 0 : Math.exp(-dt / m.lagS);
    draw(r, this.sensor, this.seen);
    this.u.sensorTex.value = this.seen.texture;
    this.u.phosphor.value.set(...m.tint);
  }
  override dispose() {
    for (const x of [this.half, this.shaftA, this.shaftB, this.blur, this.pre, this.mask, this.streak, this.normal, this.thermal, this.plain, this.sensor, this.seen, this.last]) x.dispose();
  }
}

const FINISH = /* glsl */ `
varying vec2 vUv;uniform sampler2D src;uniform vec2 px;uniform float amount,grain,time;
float rnd(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
  vec3 c=texture2D(src,vUv).rgb,a=texture2D(src,vUv+vec2(px.x,0)).rgb,b=texture2D(src,vUv-vec2(px.x,0)).rgb,d=texture2D(src,vUv+vec2(0,px.y)).rgb,e=texture2D(src,vUv-vec2(0,px.y)).rgb;
  vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
  vec3 w=-sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.))*amount;
  vec3 o=clamp((c+(a+b+d+e)*w)/(1.+4.*w),0.,1.);
  float n=rnd(gl_FragCoord.xy+fract(time)*vec2(97.,61.))-.5,l=dot(o,vec3(.3,.6,.1));
  gl_FragColor=vec4(o+n*(grain*(1.-l)*smoothstep(0.,.12,l)+1./255.),1.);
}`;
export class FinishPass extends Pass {
  tune: Tune = preset('high');
  /** Who has the smoothed picture, if there is one; else the one handed over is taken. */
  from: Pass & { readonly sheet: THREE.WebGLRenderTarget } | null = null;
  private readonly mat = pass(FINISH, { src: { value: null }, px: { value: new THREE.Vector2() }, amount: { value: 0.11 }, grain: { value: 0.018 }, time: { value: 0 } });
  constructor() { super('FinishPass'); this.mat.name = 'finish'; }
  override setSize(w: number, h: number) { this.mat.uniforms.px.value.set(1 / w, 1 / h); }
  override render(r: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget, output: THREE.WebGLRenderTarget, dt = 0) {
    this.mat.uniforms.src.value = (this.from?.sheet ?? input).texture;
    this.mat.uniforms.amount.value = 0.11 * this.tune.sharpen;
    this.mat.uniforms.grain.value = 0.018 * this.tune.grain;
    this.mat.uniforms.time.value = (this.mat.uniforms.time.value + dt * 1.7) % 10;
    draw(r, this.mat, this.renderToScreen ? null : output);
  }
  override dispose() { this.mat.dispose(); }
}
