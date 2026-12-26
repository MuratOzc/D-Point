import * as THREE from 'three';
import type { GameMap } from '../../world/map.ts';
import { HOLES_GLSL, holes } from '../env/terrain/iceMap.ts';
import { FIRE_RAMP, FX_PARS, HAZE, OUT, SUN_GLSL, mainView, premultiplied, type FxUniforms } from './common.ts';
import type { Rgb } from './stage.ts';

const GRID = 9, GV = GRID * GRID, SHEET = (GRID - 1) ** 2 * 6;
const CLEATED = 0.3, SMOOTH = 0.9;
const SCORCH = 0, TRACK = 1, FOAM = 2, DUSTING = 3, THAW = 4, SINGE = 5;
const VERT = /* glsl */ `
${HAZE}
uniform vec2 uRes; varying float vThin;
attribute vec4 iI; attribute vec3 iC; attribute vec2 uv2,iA; varying vec2 vUv; flat varying vec2 vA; flat varying vec4 vI; flat varying vec3 vC; varying float vDist,vZ; varying vec3 vT,vF,vW,vR;
void main(){
  vUv=uv2; vA=iA; vW=position; vR=position-cameraPosition; vZ=-(viewMatrix*vec4(position,1.)).z; vI=iI; vC=iC; vec3 p=position; float d=distance(cameraPosition,p); vDist=d; haze(p-cameraPosition,vT,vF);
  vThin=1.;
  if(iI.x>.5&&iI.x<1.5){float grow=max(1.,2.4*d/max(length(iA)*projectionMatrix[1][1]*uRes.y,1e-3)); p.xz+=iA*uv2.x*(grow-1.); vThin=smoothstep(8.,3.,grow)/grow;}
  p+=(cameraPosition-p)*min(.0035,.6/d);
  gl_Position=iI.w<=0.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
precision highp sampler3D;
${FX_PARS}${FIRE_RAMP}
uniform sampler3D uNoise; varying vec2 vUv; flat varying vec2 vA; flat varying vec4 vI; flat varying vec3 vC; varying float vDist,vZ,vThin; varying vec3 vT,vF,vW,vR;
${SUN_GLSL}${HOLES_GLSL}
float relief(float h){
  vec3 x=dFdx(vR),y=dFdy(vR),n=normalize(cross(x,y)); if(n.y<0.)n=-n;
  vec3 a=cross(y,n),b=cross(n,x); float d=dot(x,a);
  vec3 m=normalize(abs(d)*n-sign(d)*(dFdx(h)*a+dFdy(h)*b));
  return max(dot(m,uSunDir),0.)/max(dot(n,uSunDir),.12);
}
float depthAt(ivec2 p){float z=texelFetch(uDepth,clamp(p,ivec2(0),ivec2(uRes)-1),0).r;return hdEyeZ(z,uLens);}
vec3 along(vec3 ray,vec3 step1,ivec2 d,float z){float a=depthAt(DEPTH_AT+d),b=depthAt(DEPTH_AT-d);return abs(a-z)<abs(b-z)?(ray+step1)*a-ray*z:ray*z-(ray-step1)*b;}
/** Which way the picture faces here; takes the nearer neighbour of each pair, so that edges stay clean. */
vec3 facing(vec3 ray,vec3 rayX,vec3 rayY){float z=sceneZ();vec3 n=normalize(cross(along(ray,rayX,ivec2(1,0),z),along(ray,rayY,ivec2(0,1),z)));return n.y<0.?-n:n;}
void main(){
  vec3 gaze=(vW-cameraPosition)/vZ,gazeX=dFdx(gaze),gazeY=dFdy(gaze);
  vec2 uv=vUv; vec3 at=vW; float lies=1.;
  if(uDepthOn>.5){
    float z=sceneZ();
    if(vI.x>.5&&vI.x<2.5){if(z<vZ*.9965-.05)discard;}
    else{
      at=cameraPosition+(vW-cameraPosition)*(z/vZ); vec3 o=at-vW;
      float reach=vI.x>3.5&&o.y>0.?.24:min(.35+.03/length(vA),1.); lies=smoothstep(reach,reach*.6,abs(o.y)); if(lies<=0.)discard;
      uv+=vec2(dot(o.xz,vA),dot(o.xz,vec2(-vA.y,vA.x)));
    }
  }
  if(iceOpen(at.xz)&&(vI.x<1.5||vI.x>2.5))discard;
  float age=uTime-vI.y; vec3 c; float a; vec3 e=vec3(0.);
  float sun=sunAt(at,.12); vec3 lit=uSunCol*max(uSunDir.y,.08)*sun+uSky*.9*hdDay(at,vec3(0.,1.,0.));
  if(vI.x>3.5){
    float thaw=step(vI.x,4.5), grown=.42+.58*smoothstep(0.,24.,age), r=length(uv), n=texture(uNoise,vec3(uv*.42+vI.z,.3)).g, g=texture(uNoise,vec3(uv*1.7+vI.z,.6)).b, f=texture(uNoise,vec3(uv*5.3,vI.z)).r;
    float edge=r/grown+(n-.5)*.9+(g-.5)*.34, bare=smoothstep(.74,.6,edge+(f-.5)*.14), slush=smoothstep(.98,.7,edge)*(1.-bare), wet=smoothstep(.5,.62,n*.45+g*.55)*bare*thaw;
    c=mix(vC*(.2+1.5*f)*(.45+1.1*texture(uNoise,vec3(uv*13.,vI.z)).g)*(.7+.6*g)*lit,(uSky*.42+uSunCol*sun*.03),wet*.6); c=mix(c,mix(vC*1.6,vec3(.36,.4,.45),thaw)*(.75+.5*f)*lit,slush/max(bare+slush,1e-3));
    a=(bare*mix(.62+.3*g,.93,thaw)+slush*mix(.2,.5,thaw))*vI.w*smoothstep(1.,.86,r);
  }else if(vI.x<.5||vI.x>2.5){
    vec4 m=texture(uNoise,vec3(uv*.5+vI.z,.2)); float r=length(uv),n=m.g,g=texture(uNoise,vec3(uv*2.1,vI.z)).b; vec2 dir=normalize(uv+(vec2(m.r,texture(uNoise,vec3(uv*.5+vI.z,.7)).r)-.5)*.4+1e-4);
    float ray=texture(uNoise,vec3(dir*.42+vI.z,vI.z*.37)).r, f=texture(uNoise,vec3(dir*1.3+vI.z,.6)).b;
    float reach=.5+.6*smoothstep(.36,.7,ray*.75+f*.28);
    float body=smoothstep(reach,reach*.25,r+(n-.5)*.25+(g-.45)*.12);
    if(vI.x<.5){
      a=body*vI.w*(.62+.38*n)*smoothstep(1.,.8,r);
      c=mix(vec3(.018,.015,.012),vC*.9,smoothstep(.2,.62,r+(n-.5)*.5))*lit;
      e=fireRamp(.55*exp(-age*.55)*smoothstep(.5,.0,r)*smoothstep(.45,.75,g+n*.3));
    }else{
      vec3 o=uDepthOn>.5?facing(gaze,gazeX,gazeY):vec3(0.,1.,0.);
      float fine=texture(uNoise,vec3(at.xz*.55,vI.z)).b*.6+texture(uNoise,vec3(at.xz*1.9,vI.z)).g*.4;
      a=min(body*vI.w*smoothstep(1.,.5,r)*(.4+n),.4)*smoothstep(.62,.97,o.y)*smoothstep(.22,.7,fine);
      c=vC*(uSunCol*max(dot(o,uSunDir),0.)*sun+uSky*.9*hdDay(at,o))*(.7+.3*fine);
    }
  }else if(vI.x<1.5){
    float x=vUv.x,y=vUv.y,ski=step(.6,vI.z),q=1.-.75*ski;
    float n=texture(uNoise,vec3(y*.13,x*.4*q,vI.z)).g, m=texture(uNoise,vec3(y*.9*q,x*.45*q,.3)).b, w=texture(uNoise,vec3(y*.31,x*.2*q,.7)).r;
    vec3 even=mix(vec3(n,m,w),vec3(.5),smoothstep(60.,220.,vDist)); n=even.x; m=even.y; w=even.z;
    float ax=abs(x)+(w-.5)*.22, bed=smoothstep(.84,.7,ax), rim=smoothstep(.68,.82,ax)*smoothstep(1.,.86,ax), near=smoothstep(45.,12.,vDist);
    float p=fract(y*6.4+abs(x)*.35), lug=(1.-ski)*smoothstep(.1,.24,p)*smoothstep(.72,.55,p)*bed*smoothstep(.2,.55,n+m*.4), h=(-bed*.03+rim*.034*(.35+m*1.3)-lug*.022+(m-.4)*.02*bed)*(1.-.6*ski);
    float s=mix(1.,relief(h*vI.w),near), wear=smoothstep(110.,60.,age)*vI.w, dark=clamp((1.-s)*(.3+.6*sun)+lug*.22*near+bed*.16,0.,.75);
    float show=(bed*.5+rim*.62)*(.35+n*.9)*smoothstep(.1,.5,m+n*.5);
    a=clamp(show+dark,0.,.92)*wear*vThin; c=vC*(.72+.5*m)*(lit+uSunCol*max(s-1.,0.)*sun*.6)*show/max(show+dark,1e-3);
  }else{
    float r=length(vUv),k=age/6.; if(k>1.)discard;
    float n=texture(uNoise,vec3(vUv*.8,vI.z+age*.03)).g, m=texture(uNoise,vec3(vUv*2.7,age*.05)).b;
    float ring=smoothstep(.16,.0,abs(r-(.25+.7*(1.-exp(-age*1.1))))),core=smoothstep(.75,.0,r);
    a=clamp((ring+core*.9)*smoothstep(.3+k*.5,.75,n*.6+m*.6),0.,1.)*(1.-k)*vI.w; c=vec3(.75)*lit;
  }
  if(vI.x<.5||vI.x>2.5)a*=smoothstep(.05,.7,age)*lies;
  if(a<.004)discard;
  if(uThermal>.5)c*=.4;
  gl_FragColor=vec4(((c+e)*vT+vF)*a,a);
  ${OUT}
}`;

export class GroundDecals {
  readonly mesh: THREE.Mesh;
  private readonly pos: Float32Array;
  private readonly uv: Float32Array;
  private readonly info: Float32Array;
  private readonly tint: Float32Array;
  private readonly axis: Float32Array;
  private readonly attrs: THREE.BufferAttribute[];
  private readonly nd: number;
  private readonly nt: number;
  private nextD = 0;
  private nextT = 0;
  private usedD = 0;
  private usedT = 0;
  private readonly live: { x: number; y: number; z: number; r: number; rot: number; kind: number; at: number }[] = [];
  private readonly map: GameMap;
  private lo = 1e9;
  private hi = -1;
  time = 0;
  constructor(decals: number, tracks: number, map: GameMap, u: FxUniforms) {
    this.map = map;
    this.nd = decals;
    this.nt = tracks;
    const V = decals * GV + tracks * 4;
    this.pos = new Float32Array(V * 3);
    this.uv = new Float32Array(V * 2);
    this.info = new Float32Array(V * 4);
    this.tint = new Float32Array(V * 3);
    this.axis = new Float32Array(V * 2);
    const idx = new Uint32Array(decals * SHEET + tracks * 6);
    let k = 0;
    for (let d = 0; d < decals; d++) for (let j = 0; j < GRID - 1; j++) for (let i = 0; i < GRID - 1; i++) {
      const a = d * GV + j * GRID + i;
      idx[k++] = a; idx[k++] = a + GRID; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + GRID; idx[k++] = a + GRID + 1;
    }
    for (let t = 0; t < tracks; t++) { const a = decals * GV + t * 4; idx[k++] = a; idx[k++] = a + 1; idx[k++] = a + 2; idx[k++] = a + 2; idx[k++] = a + 1; idx[k++] = a + 3; }
    const g = new THREE.BufferGeometry();
    this.attrs = [new THREE.BufferAttribute(this.pos, 3), new THREE.BufferAttribute(this.uv, 2), new THREE.BufferAttribute(this.info, 4), new THREE.BufferAttribute(this.tint, 3), new THREE.BufferAttribute(this.axis, 2)];
    for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage);
    this.attrs[2].onUpload(() => { this.lo = 1e9; this.hi = -1; });
    ['position', 'uv2', 'iI', 'iC', 'iA'].forEach((n, i) => g.setAttribute(n, this.attrs[i]));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, ...holes }, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, ...premultiplied }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    const m = this.mesh.material as THREE.Material;
    this.mesh.onBeforeRender = (_r, scene, camera) => {
      m.depthTest = u.uDepthOn.value < 0.5;
      // Never nothing: the driver finishes a program at its first draw, which would else be the first shell mark.
      const sheets = decals * SHEET, from = this.usedD ? 0 : sheets, to = this.usedT ? sheets + this.usedT * 6 : this.usedD * SHEET;
      g.setDrawRange(from, (scene as THREE.Scene).overrideMaterial || camera !== mainView.camera ? 0 : Math.max(6, to - from));
    };
    for (let i = 0; i < decals; i++) this.live.push({ x: 0, y: 0, z: 0, r: 0, rot: 0, kind: 0, at: 0 });
  }
  scorch(x: number, y: number, z: number, radius: number, strength: number, c: Rgb) { this.add(SCORCH, x, y, z, radius, strength, c); }
  foam(x: number, z: number, radius: number) { this.add(FOAM, x, 0, z, radius, 0.9, [1, 1, 1]); }
  dusting(x: number, y: number, z: number, radius: number, r: number, g: number, b: number, strength: number) { this.add(DUSTING, x, y, z, radius, strength, [r * 0.6, g * 0.6, b * 0.6]); }
  bared(x: number, y: number, z: number, radius: number, strength: number, c: Rgb, snow: boolean, since: number) { this.add(snow ? THAW : SINGE, x, y, z, radius, strength, c, since); }
  private add(kind: number, x: number, y: number, z: number, radius: number, strength: number, c: Rgb, since = 0) {
    const i = this.nextD, d = this.live[i];
    this.nextD = (i + 1) % this.nd;
    this.usedD = Math.max(this.usedD, i + 1);
    d.x = x; d.y = y + 1; d.z = z; d.r = radius; d.rot = Math.random() * 6.28; d.kind = kind; d.at = this.time;
    const seed = Math.random();
    for (let v = i * GV; v < (i + 1) * GV; v++) { const o = v * 4; this.info[o] = kind; this.info[o + 1] = this.time - since; this.info[o + 2] = seed; this.info[o + 3] = strength; this.tint.set(c, v * 3); }
    this.drape(i);
  }
  private level(x: number, z: number, y: number) { const h = this.map.height(x, z, y), { ice } = this.map; return ice && h < ice.y && ice.floeAt(x, z) >= 0 ? ice.y : h; }
  private drape(i: number) {
    const d = this.live[i], c = Math.cos(d.rot) * d.r, s = Math.sin(d.rot) * d.r, flat = d.kind === FOAM ? 0 : 1 / (d.r * d.r), water = this.map.waterLevel + 0.06;
    for (let j = 0; j < GRID; j++) for (let k = 0; k < GRID; k++) {
      const v = i * GV + j * GRID + k, a = (k / (GRID - 1)) * 2 - 1, b = (j / (GRID - 1)) * 2 - 1, x = d.x + a * c - b * s, z = d.z + a * s + b * c;
      this.pos[v * 3] = x; this.pos[v * 3 + 1] = d.kind === FOAM ? water : this.level(x, z, d.y) + 0.035; this.pos[v * 3 + 2] = z;
      this.uv[v * 2] = a; this.uv[v * 2 + 1] = b;
      this.axis[v * 2] = c * flat; this.axis[v * 2 + 1] = s * flat;
    }
    this.lo = Math.min(this.lo, i * GV);
    this.hi = Math.max(this.hi, (i + 1) * GV - 1);
  }
  reshape(x: number, z: number, r: number) {
    this.live.forEach((d, i) => { if (d.r > 0 && d.kind !== FOAM && Math.hypot(d.x - x, d.z - z) < d.r + r) this.drape(i); });
  }
  track(y: number, ax: number, az: number, bx: number, bz: number, cx: number, cz: number, dx: number, dz: number, v0: number, v1: number, k: number, c: Rgb, smooth = false) {
    const i = this.nd * GV + this.nextT * 4;
    this.usedT = Math.max(this.usedT, this.nextT + 1);
    this.nextT = (this.nextT + 1) % this.nt;
    const kind = smooth ? SMOOTH : CLEATED;
    this.vert(i, ax, y, az, -1, v0, k, c, kind); this.vert(i + 1, bx, y, bz, 1, v0, k, c, kind);
    this.vert(i + 2, cx, y, cz, -1, v1, k, c, kind); this.vert(i + 3, dx, y, dz, 1, v1, k, c, kind);
    for (let v = i; v < i + 4; v++) { this.axis[v * 2] = (bx - ax) / 2; this.axis[v * 2 + 1] = (bz - az) / 2; }
    this.lo = Math.min(this.lo, i);
    this.hi = Math.max(this.hi, i + 3);
  }
  private vert(i: number, x: number, y: number, z: number, u: number, v: number, k: number, c: Rgb, kind: number) {
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = this.map.height(x, z, y + 1) + 0.025; this.pos[i * 3 + 2] = z;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = v;
    this.info[i * 4] = TRACK; this.info[i * 4 + 1] = this.time; this.info[i * 4 + 2] = kind; this.info[i * 4 + 3] = k; this.tint.set(c, i * 3);
  }
  flush() {
    if (this.hi < 0) return;
    for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * a.itemSize, (this.hi - this.lo + 1) * a.itemSize); a.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
