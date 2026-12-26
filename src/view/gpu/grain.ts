import * as THREE from 'three';

const N = 32;
export const grainMap: { value: THREE.Data3DTexture } = { value: (() => {
  const d = new Uint8Array(N ** 3);
  let s = 0x2f6e2b1;
  for (let i = 0; i < d.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; d[i] = s & 255; }
  const t = new THREE.Data3DTexture(d, N, N, N);
  Object.assign(t, { format: THREE.RedFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, unpackAlignment: 1, needsUpdate: true });
  return t;
})() };
export const GRAIN_GLSL = /* glsl */ `
uniform mediump sampler3D tGrain;
float vn(vec3 p){vec3 i=floor(p),f=p-i;return textureLod(tGrain,(mod(i,${N}.)+f*f*(3.-2.*f)+.5)/${N}.,0.).r;}
float fbm(vec3 p){return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+13.)*.15+vn(p*9.1+3.)*.08;}`;
