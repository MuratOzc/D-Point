import * as THREE from 'three';
import { drop } from '../../gpu/drop.ts';
import type { Quality } from '../../gpu/quality.ts';
import type { Way } from '../../gpu/quilt.ts';
import { packing, squeezed, type Fill } from '../../gpu/squeeze.ts';
import { lookOf, type MapLook } from '../maps/index.ts';
import { asset } from '../../../core/files.ts';
import { workshop } from '../workshop.ts';
import { grain, ripples } from './grain.ts';
import { mixSoil, type SoilJob } from './soil.ts';

export type SoilSlot = 'lush' | 'dry' | 'dirt' | 'litter' | 'mud' | 'gravel' | 'furrow' | 'rock' | 'cobble' | 'tarmac' | 'sand' | 'pave' | 'ice';
export interface SoilSpec {
  file: string;
  mean: [number, number, number];
  grain: [number, number, number, number];
  way: Way;
  /** For the way 'courses': straight joints of the picture, from its upper edge down. */
  joints?: [number, number, number];
}
export const SOIL: Record<SoilSlot, SoilSpec> = {
  lush: { file: 'lush', mean: [0.082, 0.112, 0.031], grain: [1 / 2.3, 0.75, 0.93, 0.85], way: 'shift' },
  dry: { file: 'dry', mean: [0.182, 0.158, 0.071], grain: [1 / 2.6, 0.7, 0.95, 0.8], way: 'shift' },
  dirt: { file: 'dirt', mean: [0.156, 0.124, 0.071], grain: [1 / 3.2, 0.9, 0.94, 1], way: 'turn' },
  litter: { file: 'litter', mean: [0.086, 0.072, 0.032], grain: [1 / 2.4, 0.9, 0.94, 1], way: 'turn' },
  mud: { file: 'mud', mean: [0.084, 0.071, 0.042], grain: [1 / 2.2, 0.9, 0.5, 1], way: 'turn' },
  gravel: { file: 'gravel', mean: [0.262, 0.236, 0.192], grain: [1 / 3, 0.9, 0.93, 1], way: 'turn' },
  furrow: { file: 'furrow', mean: [0.104, 0.085, 0.044], grain: [1 / 2.1, 1.1, 0.95, 1], way: 'across' },
  rock: { file: 'rock', mean: [0.172, 0.160, 0.140], grain: [1 / 5.5, 1.15, 0.86, 1], way: 'turn' },
  cobble: { file: 'cobble', mean: [0.168, 0.150, 0.126], grain: [1 / 3.6, 1.1, 0.8, 1], way: 'courses', joints: [0.274, 0.63, 0.928] },
  tarmac: { file: 'tarmac', mean: [0.094, 0.092, 0.088], grain: [1 / 3, 0.8, 0.84, 1], way: 'turn' },
  sand: { file: 'sand.webp', mean: [0.400, 0.300, 0.180], grain: [1 / 3, 0.8, 0.94, 0.8], way: 'shift' },
  pave: { file: 'pave.webp', mean: [0.215, 0.205, 0.185], grain: [1 / 2.4, 0.9, 0.86, 1], way: 'courses', joints: [0.27, 0.671, 0.93] },
  ice: { file: 'ice.webp', mean: [0.420, 0.520, 0.600], grain: [1 / 6, 0.5, 0.22, 0.8], way: 'turn' },
};
const OPTIONAL: readonly SoilSlot[] = ['sand', 'pave', 'ice'];
export interface Soils { slots: SoilSlot[]; specs: SoilSpec[]; }
export function soilsOf(look: MapLook): Soils {
  const slots = (Object.keys(SOIL) as SoilSlot[]).filter((s) => !OPTIONAL.includes(s) || look.soil?.[s]);
  return { slots, specs: slots.map((s) => ({ ...SOIL[s], ...look.soil?.[s] })) };
}

/** The shader takes the slope from alpha and green, the two channels that packing keeps best. `fills` waits to be packed into the two by the first who draws them. */
export interface SoilTextures { albedo: THREE.Texture; normal: THREE.Texture; fills: Fill[]; }

function arrayTex(data: Uint8Array, n: number, srgb: boolean, aniso: number) {
  const layers = data.length / (n * n * 4);
  const t = new THREE.DataArrayTexture(data as Uint8Array<ArrayBuffer>, n, n, layers);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  t.onUpdate = () => { const image = t.image as unknown as { data: Uint8Array | null }; drop(image.data); image.data = null; };
  return t;
}
export function placeholderSoil(layers: number): SoilTextures {
  const a = new Uint8Array(layers * 4), b = new Uint8Array(layers * 4);
  for (let i = 0; i < layers; i++) {
    a.set([137, 137, 137, 128], i * 4);
    b.set([255, 128, 255, 128], i * 4);
  }
  return { albedo: arrayTex(a, 1, true, 1), normal: arrayTex(b, 1, false, 1), fills: [] };
}
function stacked(pictures: ImageBitmap[], n: number, srgb: boolean, aniso: number, fills: Fill[]) {
  const to = squeezed(n, pictures.length, srgb, aniso);
  pictures.forEach((picture, layer) => { fills.push({ picture, to, layer }); });
  return to;
}
async function build(specs: readonly SoilSpec[], n: number, aniso: number, lite: boolean): Promise<SoilTextures> {
  const layers = specs.map((l) => { const [name, ext = 'jpg'] = l.file.split('.'), at = (q: string) => asset(`terrain/${name}_${q}.${ext}`); return { color: at('c'), height: at('h'), normal: lite ? null : at('n') }; }), job: SoilJob = { layers, n, packed: packing.on };
  const { albedo, normal } = await workshop.soil(job).catch(() => mixSoil(job)), fills: Fill[] = [], made = (x: Uint8Array | ImageBitmap[], srgb: boolean) => (x instanceof Uint8Array ? arrayTex(x, n, srgb, aniso) : stacked(x, n, srgb, aniso, fills));
  return { albedo: made(albedo, true), normal: normal ? made(normal, false) : placeholderSoil(specs.length).normal, fills };
}
let current: { key: string; soil: Promise<SoilTextures> } | null = null;
export function forgetSoil(): void {
  current?.soil.then((t) => { for (const x of [t.albedo, t.normal]) { x.dispose(); drop((x.image as { data?: Uint8Array | null }).data); } for (const f of t.fills.splice(0)) f.picture.close(); }, () => {});
  current = null;
}
export function soilFor(q: Quality, soils: Soils = soilsOf(lookOf('valley'))): Promise<SoilTextures> {
  // The ground shaders of Low (HD_LITE) never read the normals.
  const lite = q.levels.textures === 'low', n = lite ? 512 : 1024, key = `${n}|${anisotropyFor(q)}|${soils.specs.map((s) => s.file).join()}`;
  if (current?.key === key) return current.soil;
  forgetSoil();
  const soil = build(soils.specs, n, anisotropyFor(q), lite), mine = (current = { key, soil });
  soil.catch(() => { if (current === mine) current = null; });
  return soil;
}

export const anisotropyFor = (q: Quality): number => ({ low: 2, medium: 4, high: 8, ultra: 16 }[q.levels.textures]);

let noise: THREE.DataTexture | null = null, waves: THREE.DataTexture | null = null;
function tile(data: Uint8Array) {
  const t = new THREE.DataTexture(data, 512, 512, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
let coming: Promise<void> | null = null;
export const loadNoise = (): Promise<void> => (coming ??= Promise.all([workshop.grain().then((d) => { noise ??= tile(d); }), workshop.ripples().then((d) => { waves ??= tile(d); })]).then(() => {}, () => {}));
export const noiseTexture = (): THREE.DataTexture => (noise ??= tile(grain()));
export const waveTexture = (): THREE.DataTexture => (waves ??= tile(ripples()));
