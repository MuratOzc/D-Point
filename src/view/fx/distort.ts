import * as THREE from 'three';
import { FX_PARS, guard, premultiplied, type FxUniforms } from './common.ts';

const VERT = /* glsl */ `
attribute vec4 iA,iB; varying vec2 vUv; flat varying vec4 vI; varying float vZ,vPx;
void main(){
  vec3 wp=iA.xyz,toC=cameraPosition-wp; float dist=length(toC); vec3 f=toC/max(dist,.01);
  vec3 r=normalize(cross(vec3(0.,1.,1e-3),f)),u=cross(f,r); float al=length(iB.xyz);
  vec3 off;
  if(al>1e-3){vec3 a=iB.xyz/al,p=a-f*dot(a,f);float lp=length(p);if(lp>1e-3){u=p/lp;r=cross(u,f);}off=u*position.y*mix(iA.w,al,lp)+r*position.x*iA.w;}
  else off=(r*position.x+u*position.y)*iA.w;
  vec4 mv=viewMatrix*vec4(wp+off,1.); vUv=position.xy; vI=vec4(al>1e-3?0.:1.,iB.w,wp.x,wp.z); vZ=-mv.z; vPx=iA.w*projectionMatrix[1][1]/max(vZ,.1);
  gl_Position=projectionMatrix*mv;
}`;
const FRAG = /* glsl */ `
${FX_PARS}
uniform sampler2D uColor; varying vec2 vUv; flat varying vec4 vI; varying float vZ,vPx;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes,d; float a,r=length(vUv);
  if(vI.x<.5){
    vec2 q=vec2(vUv.x*3.,vUv.y*7.-uTime*13.)+fract(vI.z*.01)*40.;
    d=vec2(sin(q.y*1.3+1.4*sin(q.x*1.7+q.y*.6))+.6*sin(q.y*2.9-q.x*2.1+1.),cos(q.y*1.1+q.x*1.9)+.6*sin(q.y*2.3+q.x*3.1));
    a=smoothstep(1.,.2,abs(vUv.x))*smoothstep(1.,.1,vUv.y)*smoothstep(-1.,-.8,vUv.y); d*=a*vI.y*min(vPx,.5)*.0034;
  }else{
    float w=.16,k=(r-.8)/w; a=smoothstep(1.,.96,r)*smoothstep(.55,.8,r);
    d=-normalize(vUv+1e-5)*k*exp(-k*k)*vI.y*vPx*.1*a;
  }
  a*=softFade(vZ,1.);
  if(a<.01)discard;
  vec3 c=texture(uColor,clamp(uv+d,.001,.999)).rgb;
  if(vI.x>.5)c*=1.+a*vI.y*.1*sin((r-.8)*24.);
  gl_FragColor=vec4(c*a,a);
}`;
const MAX = 64;
export class Distort {
  readonly mesh: THREE.Mesh;
  private readonly d = new Float32Array(MAX * 8);
  private readonly buf: THREE.InstancedInterleavedBuffer;
  private readonly waves = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: 0, t: 1, life: 1, r: 0, k: 0 }));
  private nw = 0;
  n = 0;
  readonly color = { value: null as THREE.Texture | null };
  constructor(u: FxUniforms) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.buf = new THREE.InstancedInterleavedBuffer(this.d, 8, 1);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4)));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...u, uColor: this.color }, toneMapped: false, ...premultiplied }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 25;
    guard(this.mesh, () => (this.color.value ? this.n : 0));
  }
  haze(x: number, y: number, z: number, dx: number, dy: number, dz: number, half: number, width: number, k: number) {
    if (this.n >= MAX) return;
    const o = this.n++ * 8, d = this.d;
    d[o] = x + dx * half; d[o + 1] = y + dy * half; d[o + 2] = z + dz * half; d[o + 3] = width;
    d[o + 4] = dx * half; d[o + 5] = dy * half; d[o + 6] = dz * half; d[o + 7] = k;
  }
  ring(x: number, y: number, z: number, radius: number, k: number) {
    if (this.n >= MAX) return;
    const o = this.n++ * 8, d = this.d;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius; d[o + 4] = d[o + 5] = d[o + 6] = 0; d[o + 7] = k;
  }
  wave(x: number, y: number, z: number, radius: number, life: number, k: number) {
    const w = this.waves[this.nw];
    this.nw = (this.nw + 1) % this.waves.length;
    w.x = x; w.y = y; w.z = z; w.r = radius; w.life = life; w.k = k; w.t = 0;
  }
  begin(dt: number) {
    this.n = 0;
    for (const w of this.waves) {
      if (w.t >= w.life) continue;
      w.t += dt;
      const f = Math.min(1, w.t / w.life), o = this.n++ * 8, d = this.d;
      d[o] = w.x; d[o + 1] = w.y; d[o + 2] = w.z; d[o + 3] = Math.max(0.2, w.r * Math.sqrt(f));
      d[o + 4] = d[o + 5] = d[o + 6] = 0; d[o + 7] = w.k * (1 - f) * (1 - f);
    }
  }
  flush() {
    this.buf.clearUpdateRanges();
    if (this.n) { this.buf.addUpdateRange(0, this.n * 8); this.buf.needsUpdate = true; }
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
