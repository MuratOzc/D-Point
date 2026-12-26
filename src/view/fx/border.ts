import * as THREE from 'three';
import type { Team } from '../../core/types/ids.ts';
import type { VehicleState, WorldState, ZoneState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { teamColor } from '../colours.ts';
import type { GameMap } from '../../world/map.ts';
import { FAR_SUN } from '../env/sky/sunlight.ts';
import { FX_PARS, HAZE, OUT, mainView, premultiplied, type FxUniforms } from './common.ts';

const N = 256, SITES = 4, CORE_M = 0.16, GLOW_M = 1.8, RIM_M = 0.3, TAU = Math.PI * 2, AGAIN = 6;
const f1 = (x: number) => x.toFixed(3);
const SITE = /* glsl */ `
uniform highp sampler2D uLie; uniform vec4 uSite[${SITES}],uTint[${SITES}],uGoal[${SITES}];
#define THIN(d) (2.*(d)/(projectionMatrix[1][1]*1000.))
flat varying int vK; flat varying float vPane; varying vec3 vW; varying vec2 vUp; varying float vZ;
`;
const VERT = /* glsl */ `
${SITE}
attribute float iS; uniform vec2 uRes;
void main(){
  vK=int(iS+.5); vPane=1.-abs(position.y);
  float a=position.x*${f1(TAU / N)}; vec2 n=vec2(cos(a),sin(a)),l=texelFetch(uLie,ivec2(int(position.x+.5)%${N},vK),0).rg;
  vec3 p=vec3(uSite[vK].x+n.x*uSite[vK].z,l.x,uSite[vK].y+n.y*uSite[vK].z);
  float d=distance(cameraPosition,p),px=THIN(d)*max(1.,1000./uRes.y),top=clamp(6.*px,1.1,2.4);
  if(vPane>.5){vUp=vec2(mix(-.4,top,position.z),top); p.y+=vUp.x;}
  else{float off=position.y*(min(2.*px,8.)+(position.y<0.?${f1(GLOW_M)}:${f1(RIM_M)})); vUp=vec2(0.); p.xz+=n*off; p.y+=l.y*off+(position.z*2.-1.)*1.4;}
  vW=p; vZ=-(viewMatrix*vec4(p,1.)).z;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const FRAG = /* glsl */ `
${HAZE}${FX_PARS}${FAR_SUN}${SITE}
uniform mat4 projectionMatrix; uniform float uSnow;
vec2 lie(float turn){float q=fract(turn)*${N}.; int i=int(q); return mix(texelFetch(uLie,ivec2(i%${N},vK),0).rg,texelFetch(uLie,ivec2((i+1)%${N},vK),0).rg,fract(q));}
float glow(float s){return ${f1(GLOW_M * 0.1)}*pow(clamp(1.+s*${f1(1 / GLOW_M)},0.,1.),3.);}
float part(float s,float f,float a,float b){return (clamp(s+f*.5,a,b)-clamp(s-f*.5,a,b))/f;}
void main(){
  float z=uDepthOn>.5?sceneZ():1e5; vec4 S=uSite[vK],C=uTint[vK],G=uGoal[vK];
  vec3 at=vPane>.5?vW:cameraPosition+(vW-cameraPosition)*(z/max(vZ,1e-3)),rel=at-cameraPosition,face=cross(dFdx(rel),dFdy(rel)); vec2 o=at.xz-S.xy;
  float s=length(o)-S.z,f=clamp(length(vec2(dFdx(s),dFdy(s))),.01,12.);
  if(vPane>.5?z<vZ:uDepthOn<.5||s>${f1(RIM_M)}+f||s<-${f1(GLOW_M)}-f)discard;
  float d=length(rel),a,rim=0.,pale=uSnow*smoothstep(.4,.75,min(C.r,min(C.g,C.b))/max(C.r,max(C.g,C.b))),turn=atan(o.y,o.x)*${f1(1 / TAU)};
  float show=max(1.-smoothstep(140.,700.,d),.9*smoothstep(.06,.25,-rel.y/d));
  if(vPane>.5){
    float up=min(1.-vUp.x/vUp.y,1.);
    a=max(.26*up*sqrt(up)*(1.-.6*smoothstep(2.4,5.,projectionMatrix[1][1])),.8*smoothstep(6.,2.5,vUp.x/THIN(d))*smoothstep(8.,30.,d))*min((z-vZ)*2.,1.)*smoothstep(2.,16.,vZ);
    if(uDepthOn<.5)a+=.5*smoothstep(.25,.05,vUp.x);
    rim=a*pale; a-=rim;
  }else{
    vec2 l=lie(turn); float h=at.y-l.x-l.y*s,slack=.004*d,lies=smoothstep(.25,.6,abs(face.y)/max(length(face),1e-9)),high=mix(.35,1.3,lies)+slack;
    float core=part(s,f,-${f1(CORE_M)}-mix(1.1,1.8,uSnow)*min(f*max(1.,uRes.y*.001),4.),0.); a=min(core+(glow(s+f*.5)-glow(s-f*.5))/f,1.)*.92;
    rim=part(s,f,0.,${f1(RIM_M)})*.55;
    float soft=max(a-core*smoothstep(.12,.04,f),0.)*pale; rim+=soft; a-=soft;
    show*=smoothstep(high,high*.3,h)*smoothstep(-1.3-slack,-.6-slack,h);
  }
  float run=.5+.5*sin(turn*${f1(TAU)}*S.w-uTime*1.7);
  show*=(1.-.4*G.w*(1.-run))*(1.-C.w*(.3-.3*cos(uTime*4.2)));
  a*=show; rim*=show*(1.-a)*mix(1.,.85,pale); if(a+rim<.004)discard;
  vec3 c=pow(mix(C.rgb,G.rgb,G.w*run*run),vec3(1.6))*mix(1.1,.35,uSnow-pale)*dot(uSunCol*max(uSunDir.y,.08)*mix(.12,1.,hdFarSun(at,uSunDir))+uSky,vec3(.3,.55,.15)),T,I; haze(rel,T,I);
  if(uThermal>.5){c=vec3(1.8); a=smoothstep(.2,.7,a)*.85; rim=0.; T=vec3(1.); I=vec3(0.);}
  gl_FragColor=vec4(c*T*a+I*(a+rim),a+rim);
  ${OUT}
}`;

export interface SiteLook { owner: Team | null; taking: Team | null; torn: boolean; }
export function siteLook(z: ZoneState, battle: boolean, inside: boolean): SiteLook {
  const side: Team | null = z.blueIn && z.redIn ? null : z.blueIn ? 'blue' : z.redIn ? 'red' : null, rest = z.owner === 'blue' ? 1 : z.owner === 'red' ? -1 : 0;
  return { owner: z.owner, taking: battle && side && z.control !== (side === 'blue' ? 1 : -1) ? side : null, torn: battle && z.blueIn > 0 && z.redIn > 0 && (inside || z.control !== rest) };
}

export class SiteBorder {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly lie: Float32Array;
  private readonly tex: THREE.DataTexture;
  private readonly map: GameMap;
  private readonly site: THREE.Vector4[];
  private readonly tint = Array.from({ length: SITES }, () => new THREE.Vector4());
  private readonly goal = Array.from({ length: SITES }, () => new THREE.Vector4());
  private readonly n: number;
  private readonly snow = { value: 0 };
  private next = 0;
  private fresh = true;
  private readonly want = new THREE.Color();

  constructor(map: GameMap, u: FxUniforms) {
    const zones = map.zones.slice(0, SITES);
    this.map = map;
    this.n = zones.length;
    this.site = Array.from({ length: SITES }, (_, i) => { const z = zones[i]; return z ? new THREE.Vector4(z.x, z.z, z.radius, Math.round((TAU * z.radius) / 24)) : new THREE.Vector4(0, 0, 1, 1); });
    this.lie = new Float32Array(N * SITES * 2);
    for (let i = 0; i < this.n * N; i++) this.measure(i);
    this.tex = new THREE.DataTexture(this.lie, N, SITES, THREE.RGFormat, THREE.FloatType);
    this.tex.needsUpdate = true;
    const pos: number[] = [], row: number[] = [], idx: number[] = [];
    // The volume shows its back faces only; the veil has both windings, so that one of them faces away from every eye.
    for (let k = 0; k < this.n; k++) for (let i = 0; i <= N; i++) {
      const b = pos.length / 3;
      for (const [across, up] of [[-1, 0], [1, 0], [1, 1], [-1, 1], [0, 0], [0, 1]] as const) { pos.push(i, across, up); row.push(k); }
      if (i === N) continue;
      for (const [p, q] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 4]] as const) idx.push(b + p, b + q, b + q + 6, b + p, b + q + 6, b + p + 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('iS', new THREE.Float32BufferAttribute(row, 1));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, uLie: { value: this.tex }, uSite: { value: this.site }, uTint: { value: this.tint }, uGoal: { value: this.goal }, uSnow: this.snow }, side: THREE.BackSide, ...premultiplied }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    this.mesh.onBeforeRender = (_r, scene, camera) => { this.mesh.material.depthTest = u.uDepthOn.value < 0.5; g.setDrawRange(0, (scene as THREE.Scene).overrideMaterial || camera !== mainView.camera ? 0 : Infinity); };
  }
  private ground(x: number, z: number) {
    const low = Math.max(this.map.height(x, z, -1e3), this.map.waterLevel);
    return Math.max(this.map.height(x, z, low + 2), low);
  }
  private measure(i: number) {
    const s = this.site[Math.floor(i / N)], a = ((i % N) / N) * TAU, x = Math.cos(a), z = Math.sin(a);
    const at = (r: number) => this.ground(s.x + x * r, s.y + z * r);
    const y = at(s.z), rise = Math.min(1.5, Math.max(-1.5, (at(s.z + 0.5) - at(s.z - 1.5)) / 2));
    if (Math.abs(this.lie[i * 2] - y) < 0.01 && Math.abs(this.lie[i * 2 + 1] - rise) < 0.02) return false;
    this.lie[i * 2] = y;
    this.lie[i * 2 + 1] = rise;
    return true;
  }
  update(dt: number, world: WorldState, own: VehicleState | null, snow: number) {
    if (!this.n) return;
    this.snow.value = Math.min(1, snow * 1.3);
    let moved = false;
    for (let i = 0; i < AGAIN; i++) { moved = this.measure(this.next) || moved; this.next = (this.next + 1) % (this.n * N); }
    if (moved) this.tex.needsUpdate = true;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt * 3), ground = own?.alive && getDef(own.defId).kind === 'ground' ? own : null;
    this.fresh = false;
    for (let i = 0; i < this.n; i++) {
      const z = world.zones[i], t = this.tint[i], g = this.goal[i];
      if (!z) continue;
      const look = siteLook(z, world.phase === 'battle', !!ground && (ground.pos.x - z.x) ** 2 + (ground.pos.z - z.z) ** 2 <= z.radius ** 2);
      this.blend(t, look.owner, k);
      t.w += (+look.torn - t.w) * k;
      if (look.taking) this.blend(g, look.taking, g.w < 0.02 ? 1 : k);
      g.w += (+!!look.taking - g.w) * k;
    }
  }
  private blend(v: THREE.Vector4, team: Team | null, k: number) {
    const { r, g, b } = this.want.set(teamColor(team));
    v.x += (r - v.x) * k; v.y += (g - v.y) * k; v.z += (b - v.z) * k;
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.tex.dispose(); }
}
