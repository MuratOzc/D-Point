import * as THREE from 'three';
import type { V3 } from '../../core/types/ids.ts';
import { airUniform } from '../env/air.ts';
import { grainMap } from '../gpu/grain.ts';
import { soil, type Livery } from './livery.ts';
import { PAINT_COLOR, PAINT_NORMAL, PAINT_PARS } from './paintGlsl.ts';
import { noScars } from './scars.ts';
import { blankAO, type AOVolume } from './shadebake.ts';
import { loadSkin, skinMap } from './skin.ts';

export const thermalUniform = { value: 0 };

export type Stain = [x: number, y: number, z: number, radius: number];
export type Life = THREE.Vector4;
export interface PaintOptions {
  base: number; camo: [number, number]; livery?: Livery; roughness?: number; metal?: number;
  dirt?: number; wear?: number;
  origin?: V3;
  mud?: number;
  ao?: AOVolume | null;
  stains?: readonly Stain[];
  engine?: Stain;
  life?: Life;
  seed?: THREE.Vector3;
  spent?: THREE.Vector2;
  scars?: typeof noScars;
  burns?: readonly [THREE.Vector4, THREE.Vector4];
  charred?: THREE.Vector4;
}
const NOT_CHARRED = new THREE.Vector4(0, 0, 0, 0);
const NO_BURNS = [new THREE.Vector4(), new THREE.Vector4()] as const;

const LEVELS = ((): Float32Array => {
  const d = grainMap.value.image.data as Uint8Array, out = new Float32Array(4096), at = (x: number, y: number, z: number) => d[(x & 31) + 32 * ((y & 31) + 32 * (z & 31))] / 255;
  const vn = (x: number, y: number, z: number) => {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)], [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f)) as [number, number, number];
    const mix = (a: number, b: number, t: number) => a + (b - a) * t, face = (q: number) => mix(mix(at(i, j, q), at(i + 1, j, q), u), mix(at(i, j + 1, q), at(i + 1, j + 1, q), u), v);
    return mix(face(k), face(k + 1), w);
  };
  for (let n = 0; n < out.length; n++) { const x = (n * 0.7549) % 32, y = (n * 0.5698) % 32, z = (n * 0.3819) % 32; out[n] = vn(x, y, z) * 0.7 + vn(x * 2.03 + 5, y * 2.03 + 5, z * 2.03 + 5) * 0.3; }
  return out;
})();
const flat = [...LEVELS].sort((a, b) => a - b), around = [...LEVELS].map((v) => -Math.abs(v - 0.5)).sort((a, b) => a - b);
const level = (list: readonly number[], share: number) => (share <= 0 ? 9 : list[Math.floor((1 - Math.min(share, 1)) * (list.length - 1))]);
const PATTERNS = { sheet: -1, plain: 0, bands: 1, patches: 2, stripes: 3, splinter: 4, digital: 5, dazzle: 6 } as const, CLEAN: Livery = { base: 0, camo: [0, 0], pattern: 'plain', size: 1, cover: [0, 0], soft: 0.03 };

export function dyes(l: Livery) {
  const freq = 2.1 / l.size, list = l.pattern === 'bands' ? around : flat;
  return {
    cA: new THREE.Color(l.base), cB: new THREE.Color(l.camo[0]), cC: new THREE.Color(l.camo[1]), cW: new THREE.Color(l.washColor ?? 0xc3c6c2),
    camo: new THREE.Vector4(PATTERNS[l.pattern], freq, Math.max(l.soft * freq * 0.3, 0.004), l.matt ?? 0), share: new THREE.Vector2(level(list, l.cover[0]), level(list, l.cover[1])), wash: new THREE.Vector3(l.wash ?? 0, l.worn ?? 0, l.chosen ? 1 : 0),
  };
}
/** Changes the values in place: the materials of pictures and of the hangar hold the same objects. */
export function dye(m: THREE.Material, l: Livery): void {
  const u = m.userData.uniforms as Record<string, { value: { copy(v: unknown): void } }>;
  for (const [k, v] of Object.entries(dyes(l))) u[k].value.copy(v);
}
/** One program for every painted thing: whatever differs must be a uniform, or a shader is compiled in the middle of a battle. */
export function paintMaterial(o: PaintOptions): THREE.MeshStandardMaterial {
  void loadSkin().catch(() => {});
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: o.roughness ?? 0.72, metalness: o.metal ?? 0.06 }), ao = o.ao ?? blankAO, l = o.livery ?? { ...CLEAN, base: o.base, camo: o.camo };
  const { cA, cB, cC, cW, camo, share, wash } = dyes(l);
  const u = {
    cA: { value: cA }, cB: { value: cB }, cC: { value: cC }, cW: { value: cW }, camo: { value: camo }, share: { value: share }, wash: { value: wash },
    dirt: { value: o.dirt ?? 0.55 }, wear: { value: o.wear ?? 0.6 }, burnt: { value: 0 }, charred: { value: o.charred ?? NOT_CHARRED }, mud: { value: o.mud ?? 0 }, seed: { value: o.seed ?? new THREE.Vector3() }, life: { value: o.life ?? new THREE.Vector4(0.35, 0.4, 0, 0) },
    origin: { value: new THREE.Vector3(...(o.origin ?? [0, 0, 0])) }, engine: { value: new THREE.Vector4(...(o.engine ?? [0, -99, 0, 1])) },
    stains: { value: [...Array.from({ length: 4 }, (_, i) => new THREE.Vector4(...(o.stains?.[i] ?? [0, 0, 0, 0]))), ...(o.burns ?? NO_BURNS)] },
    aoT: { value: ao.tex }, aoMin: { value: ao.min }, aoInv: { value: ao.inv }, aoOn: { value: o.ao ? 1 : 0 }, spent: { value: o.spent ?? new THREE.Vector2() }, scars: { value: (o.scars ?? noScars).scars.value }, scarSet: { value: (o.scars ?? noScars).scarSet.value },
  };
  Object.assign(m.userData, { uniforms: u, dry: true });
  m.customProgramCacheKey = () => 'vehicle-paint-14';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { thermal: thermalUniform, tGrain: grainMap, tSkin: skinMap, uAtmo: airUniform, cMud: soil.mud, cDust: soil.dust });
    const put = (stage: 'vertexShader' | 'fragmentShader', chunk: string, text: string) => {
      const mark = `#include <${chunk}>`;
      if (!s[stage].includes(mark)) throw new Error(`three.js shader changed: ${chunk}`);
      s[stage] = s[stage].replace(mark, () => text.replace('@', mark));
    };
    put('vertexShader', 'common', `@
attribute float edge; attribute float surf; uniform vec3 origin,wash; uniform highp uvec2 spent;
varying float vEdge; flat varying float vSurf; varying vec3 vObj; varying vec3 vObjN; varying vec3 vHull; varying vec3 vAo;
flat varying vec3 vRx; flat varying vec3 vRy; flat varying vec3 vRz;
#ifdef INK
attribute vec3 art; varying vec3 vArt;
#endif`);
    put('vertexShader', 'begin_vertex', `@
int tile=int(surf+.5)>>5;
if(tile>0&&(((tile<33?spent.x:spent.y)>>uint((tile-1)&31))&1u)==1u) transformed=vec3(0.);
if(edge<-.5&&wash.z<.5) transformed=vec3(0.);
vEdge=max(edge,0.); vSurf=surf-32.*float(tile); vObjN=normal; vHull=position+origin; vObj=vHull; vAo=vHull+normal*.1;
mat3 toView=normalMatrix;
#ifdef USE_INSTANCING
mat3 placed=mat3(instanceMatrix);
vHull=(instanceMatrix*vec4(position,1.)).xyz; vAo=vHull+placed*normal*.1; toView=normalMatrix*placed;
vObj=position+fract(float(gl_InstanceID)*vec3(.618,.414,.732))*9.;
#endif
vRx=toView[0]; vRy=toView[1]; vRz=toView[2];
#ifdef INK
vArt=art;
#endif`);
    put('fragmentShader', 'common', `@${PAINT_PARS}`);
    put('fragmentShader', 'color_fragment', `@${PAINT_COLOR}`);
    put('fragmentShader', 'roughnessmap_fragment', 'float roughnessFactor=clamp(rough,.05,1.);');
    put('fragmentShader', 'metalnessmap_fragment', 'float metalnessFactor=clamp(metal,0.,1.);');
    put('fragmentShader', 'normal_fragment_maps', `@${PAINT_NORMAL}`);
    put('fragmentShader', 'aomap_fragment', `@
reflectedLight.indirectDiffuse*=occ; reflectedLight.indirectSpecular*=occ*occ;
reflectedLight.directDiffuse*=mix(.62,1.,occ); reflectedLight.directSpecular*=mix(.4,1.,occ);`);
    put('fragmentShader', 'opaque_fragment', `@
gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3((sid==23?2.45:sid==4||sid==7?2.22:2.)+.9*max(burnt,charred.w*charred.y)+.2*(sk.grunge-.5)+.12*oN.y+.34*warm+.6*sc.heat),thermal);`);
  };
  return m;
}

export function makeMaterials(o: PaintOptions): Record<'paint' | 'glass' | 'light', THREE.Material> {
  return {
    paint: paintMaterial(o),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0b1a1c, roughness: 0.06, metalness: 0.2, clearcoat: 1, envMapIntensity: 1.6 }),
    light: new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffc36a, emissiveIntensity: 0.4, roughness: 0.3 }),
  };
}
