import * as THREE from 'three';
import { Rng } from '../../../core/math.ts';
import { thermalUniform } from '../kit.ts';
import { asset } from '../../../core/files.ts';
import { Shared } from '../../../core/shared.ts';
import { drop, dropCanvas, unpacking } from '../../gpu/drop.ts';
import { lend } from '../../gpu/lent.ts';
import { phone } from '../../gpu/phone.ts';
import { breathe } from '../../gpu/pieces.ts';

export const LEAF = { oak: 0, birch: 1, bush: 2, spruce: 3 } as const;
export const CLOTH = 4;
export const STICK = 5;
const LAYERS = 5;
const WHOLE = 768;
let SIZE = WHOLE;

const blank = () => {
  const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS), 1, 1, LAYERS);
  Object.assign(t, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return t;
};
export const sheet: THREE.DataArrayTexture = blank();
const surface = () => {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  return c.getContext('2d', { willReadFrequently: true })!;
};
async function pixels(url: string): Promise<Uint8ClampedArray> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const file = await r.blob();
  return unpacking(async () => {
    const bmp = await createImageBitmap(file, { imageOrientation: 'flipY', colorSpaceConversion: 'none' }), g = surface();
    g.imageSmoothingQuality = 'high';
    g.drawImage(bmp, 0, 0, SIZE, SIZE);
    bmp.close();
    const { data } = g.getImageData(0, 0, SIZE, SIZE);
    dropCanvas(g);
    return data;
  });
}
function cloth(): Uint8ClampedArray {
  const c = surface(), m = surface(), S = SIZE, h = S / 2, rng = new Rng(77);
  c.fillStyle = '#4c4a30';
  c.fillRect(0, 0, S, S);
  m.fillStyle = '#000';
  m.fillRect(0, 0, S, S);
  m.fillStyle = m.strokeStyle = '#fff';
  const rw = S * 0.12;
  c.fillStyle = '#736241';
  c.fillRect(0, 0, rw, h);
  m.fillRect(0, 0, rw, h);
  for (let y = -rw; y < h + rw; y += S * 0.028) {
    c.strokeStyle = '#4e3f28'; c.lineWidth = S * 0.007;
    c.beginPath(); c.moveTo(0, y + rw * 0.5); c.quadraticCurveTo(rw * 0.5, y + rw * 0.35, rw, y); c.stroke();
    c.strokeStyle = '#b39c70'; c.lineWidth = S * 0.004;
    c.beginPath(); c.moveTo(0, y + rw * 0.5 + S * 0.012); c.quadraticCurveTo(rw * 0.5, y + rw * 0.35 + S * 0.012, rw, y + S * 0.012); c.stroke();
  }
  ['#59603a', '#6e5a3a', '#7d7248', '#3f4a2c'].forEach((tone, i) => {
    const x0 = S * (0.13 + i * 0.2175), w = S * 0.2;
    c.fillStyle = tone;
    c.fillRect(x0 - 4, 0, w + 8, h);
    for (let k = 0; k < 900; k++) { c.fillStyle = rng.chance(0.5) ? '#00000024' : '#ffffff1c'; const v = rng.chance(0.5); c.fillRect(x0 + rng.next() * w, rng.next() * h, v ? 2 : rng.range(8, 26), v ? rng.range(8, 26) : 2); }
    m.beginPath();
    m.moveTo(x0 + w * 0.3, 0);
    for (let k = 0; k <= 14; k++) m.lineTo(x0 + w * (0.04 + rng.next() * 0.14), (h * (k + 0.3)) / 15);
    for (let k = 0; k <= 8; k++) m.lineTo(x0 + w * (0.08 + (k / 8) * 0.84), h * (k % 2 ? 0.86 : 0.985) - rng.next() * h * 0.05);
    for (let k = 14; k >= 0; k--) m.lineTo(x0 + w * (0.82 + rng.next() * 0.14), (h * (k + 0.3)) / 15);
    m.lineTo(x0 + w * 0.7, 0);
    m.fill();
  });
  const step = h / 8;
  m.lineWidth = S * 0.0058;
  m.beginPath();
  for (let i = -16; i <= 32; i++) { m.moveTo(i * step, h); m.lineTo(i * step + h, S); m.moveTo(i * step, h); m.lineTo(i * step - h, S); }
  m.stroke();
  const wrap = (f: (x: number, y: number) => void, x: number, y: number) => { for (const dx of [-S, 0, S]) for (const dy of [-h, 0, h]) f(x + dx, y + dy); };
  for (const g of [c, m]) { g.save(); g.beginPath(); g.rect(0, h, S, h); g.clip(); }
  for (let k = 0; k < 150; k++) {
    const i = rng.int(16), j = rng.int(8), x = (i + (j % 2) / 2) * step, y = h + (j * step) / 1, a = rng.range(-0.9, 0.9) + (rng.chance(0.5) ? 0.8 : -0.8), l = step * rng.range(0.55, 1.15), w = step * rng.range(0.2, 0.38), tone = rng.pick(['#5a6838', '#6b6a3c', '#48552c', '#75603a', '#3c4a28']);
    wrap((px, py) => { for (const [g, color] of [[c, tone], [m, '#fff']] as const) { g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = color; g.beginPath(); g.moveTo(0, -w * 0.2); g.quadraticCurveTo(l * 0.4, -w, l, -w * 0.35); g.lineTo(l * 0.82, w * 0.1); g.lineTo(l * 0.96, w * 0.6); g.quadraticCurveTo(l * 0.4, w, 0, w * 0.2); g.fill(); g.restore(); } }, x, y);
  }
  for (const g of [c, m]) g.restore();
  const up = (g: CanvasRenderingContext2D): Uint8ClampedArray => { const f = surface(); f.scale(1, -1); f.drawImage(g.canvas, 0, -S); return f.getImageData(0, 0, S, S).data; }, out = up(c), mask = up(m);
  for (let i = 0; i < out.length; i += 4) out[i + 3] = mask[i];
  return out;
}
async function layers(): Promise<Uint8Array<ArrayBuffer>> {
  const data = new Uint8Array(SIZE * SIZE * 4 * LAYERS), names = Object.keys(LEAF);
  await Promise.all(names.map(async (name, i) => {
    const [a, n] = await Promise.all([pixels(asset(`foliage/${name}.webp`)), pixels(asset(`foliage/${name}_n.webp`))]);
    await breathe();
    for (let k = 0; k < a.length; k += 4) a[k + 3] = n[k + 2];
    data.set(a, i * SIZE * SIZE * 4);
    drop(a, n);
  }));
  await breathe();
  data.set(cloth(), CLOTH * SIZE * SIZE * 4);
  return data;
}
const loading = new Shared();
export const loadLeaves = (): Promise<void> => loading.get(async () => {
  SIZE = phone.on ? WHOLE / 2 : WHOLE;
  const data = await layers();
  sheet.dispose();
  sheet.image = { data, width: SIZE, height: SIZE, depth: LAYERS };
  sheet.needsUpdate = true;
  lend(sheet, async () => { sheet.image.data = await layers(); });
});

export const sightline = { value: 0 };

export interface LeafUniforms {
  uT: { value: number };
  uWind: { value: THREE.Vector3 };
  uLag: { value: THREE.Vector3 };
  uTwist: { value: number };
  uStir: { value: number };
  uBurn: { value: number };
}
export const leafUniforms = (): LeafUniforms => ({ uT: { value: 0 }, uWind: { value: new THREE.Vector3() }, uLag: { value: new THREE.Vector3() }, uTwist: { value: 0 }, uStir: { value: 0 }, uBurn: { value: 0 } });

const PARS = /* glsl */ `
attribute vec4 fol; uniform float uT,uTwist,uStir,uBurn; uniform vec3 uWind,uLag;
varying vec4 vFol; varying vec2 vLeaf; varying vec3 vSpot;`;
const SWAY = /* glsl */ `
vFol=fol; vLeaf=uv; vSpot=position;
{
  float ph=fol.y*6.2831, f=fol.z, live=1.-smoothstep(.3,.8,uBurn), w=length(uWind);
  float gust=.6+.4*sin(uT*.8+position.x*.35+position.z*.3)*sin(uT*.31+1.7);
  vec3 go=uWind*gust*(.55+.45*sin(uT*1.6+ph))*.09+uLag*(.8+.35*sin(ph*3.))+vec3(position.z,0.,-position.x)*uTwist;
  float reach=length(go);
  transformed+=go*min(1.,.42/max(reach,1e-3))*f*f;
  transformed.y-=.35*min(reach,.42)*min(reach,.42)*f;
  float shiver=(.008+.007*w+.05*uStir)*f*live;
  transformed+=vec3(sin(uT*7.3+ph*5.+position.y*9.),sin(uT*8.7+ph*3.+position.x*8.),sin(uT*6.1+ph*7.+position.z*8.))*shiver;
  transformed-=normal*f*.16*smoothstep(.1,.7,uBurn);
}`;
const CUT = /* glsl */ `
uniform sampler2DArray tLeaf; uniform float uBurn; varying vec4 vFol; varying vec2 vLeaf; varying vec3 vSpot;
float lh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1,0)),f.x),mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),f.x),f.y);}
vec4 leafAt(out float eaten){
  if(vFol.x>4.5){eaten=uBurn>.55&&fract(vFol.y*5.3)>.72?1.:uBurn>0.?min(.28,uBurn*1.2-.5):-1.;return vec4(.105,.075,.045,1.);}
  vec4 c=texture(tLeaf,vec3(vLeaf,floor(vFol.x+.5)));
  float size=float(textureSize(tLeaf,0).x); vec2 dx=dFdx(vLeaf)*size, dy=dFdy(vLeaf)*size;
  c.a*=1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.2;
  bool cloth=vFol.x>3.5;
  float n=ln(vLeaf*22.+vFol.y*31.)*.6+ln(vLeaf*61.)*.25+.15*vFol.y;
  eaten=uBurn>0.?uBurn*1.5-n*.9+.12*vFol.z-(cloth?.1:0.):-1.;
  return c;
}`;
const patch = (m: THREE.Material, key: string, f: (s: THREE.WebGLProgramParametersWithUniforms) => void) => { m.customProgramCacheKey = () => key; m.onBeforeCompile = f; };
const vertex = (s: THREE.WebGLProgramParametersWithUniforms, u: LeafUniforms) => {
  Object.assign(s.uniforms, u, { tLeaf: { value: sheet } });
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>${PARS}`).replace('#include <begin_vertex>', `#include <begin_vertex>${SWAY}`);
};

export function leafMaterial(u: LeafUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0, side: THREE.DoubleSide });
  m.userData.backlit = true;
  patch(m, 'vehicle-leaves', (s) => {
    vertex(s, u);
    s.uniforms.thermal = thermalUniform;
    s.uniforms.uSight = sightline;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float thermal,uT,uSight; float leafAo; float leafThin;${CUT}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
void RE_Direct_Bush(const in IncidentLight L,const in vec3 gP,const in vec3 gN,const in vec3 gV,const in vec3 gC,const in PhysicalMaterial mat,inout ReflectedLight r){
  float ndl=dot(gN,L.direction), front=saturate((ndl+.35)/1.35), thru=pow(saturate(dot(gV,-L.direction)),3.);
  front*=front;
  r.directDiffuse+=L.color*BRDF_Lambert(mat.diffuseColor)*(front*mix(.45,1.,leafAo)+(.14*saturate(.6-ndl)+.5*thru)*leafThin*vec3(1.4,1.35,.45));
  r.directSpecular+=L.color*front*.012*pow(saturate(dot(gN,normalize(L.direction+gV+gN*1e-4))),14.)*leafAo;
}
#undef RE_Direct
#define RE_Direct RE_Direct_Bush`)
      .replace('#include <map_fragment>', `
float eaten; vec4 lc=leafAt(eaten);
{vec3 fx=cross(dFdx(vViewPosition),dFdy(vViewPosition)); if(vFol.x<3.5) lc.a*=smoothstep(.05,.38,abs(dot(fx,normalize(vViewPosition)))/max(length(fx),1e-12));}
if(lc.a<.45||eaten>.5) discard;
{float near=length(vViewPosition), keep=smoothstep(.55,1.7,near); if(near<uSight) keep=min(keep,smoothstep(.035,.13,length(vViewPosition.xy/vViewPosition.z))); if(keep<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>=keep) discard;}
bool weave=vFol.x>3.5, stick=vFol.x>4.5;
leafAo=vFol.w; leafThin=weave?0.:1.;
float dry=weave?0.:smoothstep(.8,.97,fract(vFol.y*7.13));
vec3 bush=lc.rgb*mix(vec3(.82,.88,.8),vec3(1.08,1.02,.84),fract(vFol.y*3.7));
bush=mix(bush,vec3(dot(bush,vec3(.4,.5,.1)))*vec3(1.55,1.12,.55),dry*.75);
bush*=weave?1.:mix(.62,1.,vFol.w);
float char_=smoothstep(-.1,.3,eaten);
bush=mix(bush,vec3(dot(bush,vec3(.4,.5,.1)))*vec3(1.3,.8,.4),smoothstep(-.45,-.05,eaten));
if(stick) bush=lc.rgb;
diffuseColor.rgb=mix(bush,vec3(.012,.0105,.009),char_);`)
      .replace('#include <normal_fragment_maps>', 'normal=normalize(vNormal); nonPerturbedNormal=normal;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(2.4,.42,.04)*smoothstep(.41,.5,eaten)*(.55+.45*sin(uT*9.+vFol.y*40.+vSpot.y*6.))*step(uBurn,.97)*step(.02,uBurn);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.42,1.15,leafAo); reflectedLight.indirectSpecular*=.2*leafAo;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(.23+.07*leafAo+.9*step(.02,uBurn)*step(uBurn,.97)),thermal);');
  });
  return m;
}
export function leafShadow(u: LeafUniforms): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  patch(m, 'vehicle-leaves-depth', (s) => {
    vertex(s, u);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${CUT}`).replace('#include <map_fragment>', 'float eaten; if(leafAt(eaten).a<.45||eaten>.5) discard;');
  });
  return m;
}
