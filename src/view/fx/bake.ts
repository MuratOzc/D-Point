import * as THREE from 'three';
import { fullTriangle } from './lowres.ts';
import { asset } from '../../core/files.ts';

/** Films cut from fluid simulations (art/fx); `at` and `n` come from its pack.py. `ease` undoes the uneven spacing of the frames in time. */
export const TILES = {
  blast: { at: 0, n: 28, ease: 0.55 }, blast2: { at: 28, n: 28, ease: 0.55 }, billow: { at: 56, n: 22, ease: 0.68 }, billow2: { at: 78, n: 22, ease: 0.68 }, wisp: { at: 100, n: 16, ease: 0.75 }, wisp2: { at: 116, n: 16, ease: 0.75 },
  flame: { at: 132, n: 24, ease: 1 }, flame2: { at: 156, n: 24, ease: 1 }, burst: { at: 180, n: 18, ease: 0.69 }, burst2: { at: 198, n: 18, ease: 0.69 }, splash: { at: 216, n: 18, ease: 0.71 }, jet: { at: 234, n: 4, ease: 1 }, star: { at: 238, n: 4, ease: 1 },
} as const;
export type TileName = keyof typeof TILES;
const LAYERS = 242, FLOW = 64, NOISE = 128;
const SHEETS = [['right', 'top', 'front', 'left'], ['under', 'behind', 'heat', 'alpha']] as const;

export interface Books { noise: THREE.Texture; a: THREE.Texture; b: THREE.Texture; flow: THREE.Texture; }
interface Entry { tile: number; ready: Promise<Books>; now: Books | null; }
const cache = new WeakMap<THREE.WebGLRenderer, Entry>();

const VERT = /* glsl */ `in vec3 position; out vec2 vUv; void main(){vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.);}`;
const NOISE_FRAG = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 o; uniform float z;
uvec3 pcg(uvec3 v){v=v*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>16u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
vec3 rnd(ivec3 c,int per,int seed){c=((c%per)+per)%per;return vec3(pcg(uvec3(c)+uvec3(seed*17,seed*31,seed*47)))*(1./4294967295.);}
float perlin(vec3 p,int per,int s){
  vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); ivec3 c=ivec3(i); float r[8];
  for(int k=0;k<8;k++){ivec3 q=ivec3(k&1,(k>>1)&1,k>>2);r[k]=dot(normalize(rnd(c+q,per,s)*2.-1.),f-vec3(q));}
  return mix(mix(mix(r[0],r[1],u.x),mix(r[2],r[3],u.x),u.y),mix(mix(r[4],r[5],u.x),mix(r[6],r[7],u.x),u.y),u.z);
}
float worley(vec3 p,int per,int s){
  vec3 i=floor(p),f=p-i; ivec3 c=ivec3(i); float d=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int w=-1;w<=1;w++){ivec3 q=ivec3(x,y,w);vec3 e=vec3(q)+rnd(c+q,per,s)-f;d=min(d,dot(e,e));}
  return 1.-sqrt(d);
}
void main(){
  vec3 p=vec3(vUv,z);
  float r=0.,a=.5,l=0.,b=.5;
  for(int i=0;i<4;i++){int f=4<<i;r+=a*perlin(p*float(f),f,3+i);a*=.5;}
  for(int i=0;i<3;i++){int f=8<<i;l+=b*perlin(p*float(f),f,13+i);b*=.55;}
  float g=worley(p*4.,4,21)*.62+worley(p*8.,8,22)*.26+worley(p*16.,16,23)*.12;
  float h=worley(p*8.,8,31)*.66+worley(p*16.,16,32)*.34;
  o=vec4(clamp(r*1.15+.5,0.,1.),g,h,clamp(l*1.15+.5,0.,1.));
}`;

const CUT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o; uniform sampler2D s0,s1,s2,s3; uniform float layer,wide;
void main(){
  vec2 c=vec2(mod(layer,16.),floor(layer/16.)),uv=(c+vec2(vUv.x,1.-vUv.y))/16.;
  uv.x/=wide; o=vec4(textureLod(s0,uv,0.).r,textureLod(s1,uv+vec2(wide>1.?.5:0.,0.),0.).r,textureLod(s2,uv,0.).r,textureLod(s3,uv,0.).r);
}`;
export const atlasPasses = (): [THREE.RawShaderMaterial, THREE.RawShaderMaterial] => {
  const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  return [make(NOISE_FRAG, { z: { value: 0 } }), make(CUT_FRAG, { s0: { value: null }, s1: { value: null }, s2: { value: null }, s3: { value: null }, layer: { value: 0 }, wide: { value: 1 } })];
};

function fill(r: THREE.WebGLRenderer, m: THREE.RawShaderMaterial, target: THREE.WebGLRenderTarget, layers: number, set: (i: number) => void) {
  const rt = r.getRenderTarget(), face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel(), auto = r.autoClear, shadow = r.shadowMap.autoUpdate, quad = new THREE.Mesh(fullTriangle(), m), scene = new THREE.Scene(), cam = new THREE.Camera(), mips = target.texture.generateMipmaps;
  quad.frustumCulled = false;
  scene.add(quad);
  r.shadowMap.autoUpdate = r.autoClear = false;
  target.texture.generateMipmaps = false;
  for (let i = 0; i < layers; i++) {
    if (i === layers - 1) target.texture.generateMipmaps = mips;
    set(i);
    r.setRenderTarget(target, i);
    r.render(scene, cam);
  }
  r.setRenderTarget(rt, face, mip);
  r.shadowMap.autoUpdate = shadow;
  r.autoClear = auto;
  quad.geometry.dispose();
}
async function sheet(name: string) {
  const res = await fetch(asset(`fx/${name}.webp`));
  if (!res.ok) throw new Error(`fx/${name}: ${res.status}`);
  const t = new THREE.Texture(await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }));
  Object.assign(t, { format: THREE.RedFormat, flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  return t;
}
async function build(r: THREE.WebGLRenderer, tile: number): Promise<Books> {
  const [nm, cut] = atlasPasses(), noise = new THREE.WebGL3DRenderTarget(NOISE, NOISE, NOISE, { depthBuffer: false });
  // WebGL3DRenderTarget and WebGLArrayRenderTarget drop the texture settings among their options.
  Object.assign(noise.texture, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping });
  fill(r, nm, noise, NOISE, (i) => { nm.uniforms.z.value = (i + 0.5) / NOISE; });
  const bind = async (names: readonly string[], size: number, format: THREE.PixelFormat, wide: number): Promise<THREE.Texture> => {
    const from: THREE.Texture[] = [], rt = new THREE.WebGLArrayRenderTarget(size, size, LAYERS, { depthBuffer: false });
    Object.assign(rt.texture, { format, minFilter: wide > 1 ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: wide === 1 });
    // One upload per task: together they would hold a frame for a tenth of a second.
    for (const n of names) { const t = await sheet(n); r.initTexture(t); (t.image as ImageBitmap).close(); from.push(t); await new Promise((f) => { setTimeout(f); }); }
    for (let i = 0; i < 4; i++) cut.uniforms[`s${i}`].value = from[i % from.length];
    cut.uniforms.wide.value = wide;
    fill(r, cut, rt, LAYERS, (i) => { cut.uniforms.layer.value = i; });
    for (const t of from) t.dispose();
    return rt.texture;
  };
  const a = await bind(SHEETS[0], tile, THREE.RGBAFormat, 1), b = await bind(SHEETS[1], tile, THREE.RGBAFormat, 1), flow = await bind(['flow'], FLOW, THREE.RGFormat, 2);
  nm.dispose();
  cut.dispose();
  return { noise: noise.texture, a, b, flow };
}
/** Loads the films once per renderer and tile size; must have finished before the first effect is drawn. */
export function loadBooks(r: THREE.WebGLRenderer, tile: number): Promise<Books> {
  const had = cache.get(r);
  if (had?.tile === tile) return had.ready;
  const e: Entry = { tile, now: null, ready: build(r, tile).then((b) => (e.now = b)) };
  cache.set(r, e);
  e.ready.then(() => had?.ready.then((b) => { for (const t of Object.values(b) as THREE.Texture[]) t.dispose(); }), () => { if (cache.get(r) === e) cache.delete(r); });
  return e.ready;
}
export function forgetBooks(r: THREE.WebGLRenderer): void { cache.delete(r); }
export const booksNow = (r: THREE.WebGLRenderer): Books | null => cache.get(r)?.now ?? null;
export const tileFor = (tier: string): number => (tier === 'low' ? 128 : 256);
