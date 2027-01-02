import * as THREE from 'three';
import { asset } from '../../core/files.ts';
import { Shared } from '../../core/shared.ts';
import { drop, dropCanvas } from '../gpu/drop.ts';
import { lend } from '../gpu/lent.ts';
import { phone } from '../gpu/phone.ts';
import { rests } from '../gpu/pieces.ts';

const SHEET = 1024;
export const skinMap: { value: THREE.DataArrayTexture } = { value: (() => {
  const t = new THREE.DataArrayTexture(new Uint8Array(12).fill(128), 1, 1, 3);
  Object.assign(t, { format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true });
  return t;
})() };

async function pixels(N: number): Promise<Uint8Array<ArrayBuffer>> {
  const r = await fetch(asset('vehicles/skin.webp'));
  if (!r.ok) throw new Error(`skin.webp: ${r.status}`);
  const bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), g = new OffscreenCanvas(N, N).getContext('2d', { willReadFrequently: true })!;
  const grey: Uint8Array[] = [], rest = rests(20);
  for (let i = 0; i < 8; i++) {
    g.drawImage(bmp, (i % 4) * SHEET, (i >> 2) * SHEET, SHEET, SHEET, 0, 0, N, N);
    const from = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N);
    for (let k = 0; k < out.length; k++) out[k] = from[k * 4];
    drop(from);
    grey.push(out);
    await rest();
  }
  bmp.close();
  dropCanvas(g);
  const [chip, scratch, grunge, streak, cast, plate, mud, rust] = grey as [Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array, Uint8Array], data = new Uint8Array(N * N * 12), M = N * N * 4;
  const slope = (h: Uint8Array, at: number, y: number, x: number, gain: number) => {
    const row = y * N, a = h[row + ((x + N - 1) & (N - 1))] - h[row + ((x + 1) & (N - 1))], b = h[((y + N - 1) & (N - 1)) * N + x] - h[((y + 1) & (N - 1)) * N + x];
    data[at] = Math.min(255, Math.max(0, 128 + a * gain));
    data[at + 1] = Math.min(255, Math.max(0, 128 + b * gain));
  };
  const fill = (y: number) => {
    for (let x = 0; x < N; x++) {
      const i = y * N + x, o = i * 4;
      data[o] = chip[i]; data[o + 1] = scratch[i]; data[o + 2] = grunge[i]; data[o + 3] = streak[i];
      slope(cast, M + o, y, x, 1.5);
      slope(plate, M + o + 2, y, x, 3);
      slope(mud, M * 2 + o, y, x, 0.8);
      data[M * 2 + o + 2] = mud[i]; data[M * 2 + o + 3] = rust[i];
    }
  };
  for (let y = 0; y < N; y++) { fill(y); if (y % 32 === 31) await rest(); }
  drop(...grey);
  return data;
}
async function read() {
  const N = phone.on ? SHEET / 2 : SHEET, data = await pixels(N), t = skinMap.value;
  t.dispose();
  t.image = { data, width: N, height: N, depth: 3 };
  t.needsUpdate = true;
  lend(t, async () => { t.image.data = await pixels(N); });
}
const loading = new Shared();
export const loadSkin = (): Promise<void> => loading.get(read);

export const SKIN_GLSL = /* glsl */ `
uniform mediump sampler2DArray tSkin;
struct Skin{float chip,scratch,grunge,streak,mud,rust;vec3 iron,plate,crust;};
void skinSide(inout Skin s,vec3 p,vec3 dx,vec3 dy,int ax,float w){
  vec2 u=ax==0?p.zy+.37:ax==1?p.xz+.71:p.xy, a=ax==0?dx.zy:ax==1?dx.xz:dx.xy, b=ax==0?dy.zy:ax==1?dy.xz:dy.xy;
  vec3 U=ax==0?vec3(0.,0.,1.):vec3(1.,0.,0.), V=ax==1?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec4 t=textureGrad(tSkin,vec3(u,0.),a,b), k=textureGrad(tSkin,vec3(u,1.),a,b)-.5, m=textureGrad(tSkin,vec3(u,2.),a,b);
  s.chip+=w*t.x; s.scratch+=w*t.y; s.grunge+=w*t.z; s.streak+=w*t.w; s.mud+=w*m.z; s.rust+=w*m.w;
  s.iron+=w*(U*k.x+V*k.y); s.plate+=w*(U*k.z+V*k.w); s.crust+=w*(U*(m.x-.5)+V*(m.y-.5));
}
Skin skinAt(vec3 p,vec3 n,float d){
  vec3 q=p/d, dx=dFdx(q), dy=dFdy(q), a=abs(n);
  int hi=a.x>a.y&&a.x>a.z?0:a.y>a.z?1:2, lo=a.x<=a.y&&a.x<=a.z?0:a.y<=a.z?1:2;
  if(lo==hi) lo=(hi+1)%3;
  int mid=3-hi-lo;
  float w=pow(a[mid]/max(a[hi],1e-4),7.); w=w/(1.+w);
  Skin s=Skin(0.,0.,0.,0.,0.,0.,vec3(0.),vec3(0.),vec3(0.));
  if(w<.04) w=0.;
  skinSide(s,q,dx,dy,hi,1.-w);
  if(w>0.) skinSide(s,q,dx,dy,mid,w);
  return s;
}`;
