import * as THREE from 'three';
import { drop, dropCanvas, few, unpacking } from '../../gpu/drop.ts';
import type { Quality } from '../../gpu/quality.ts';
import type { Way } from '../../gpu/quilt.ts';
import { packing, squeezed, type Fill } from '../../gpu/squeeze.ts';
import { lookOf, type MapLook } from '../maps/index.ts';
import { asset } from '../../../core/files.ts';
import { workshop } from '../workshop.ts';
import { grain, ripples } from './grain.ts';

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
const toLinear = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const toSrgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
const SRGB_LUT = new Uint8Array(4096).map((_, i) => toSrgb(i / 4095));

async function pixels(url: string, n: number): Promise<Uint8ClampedArray> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const file = await r.blob();
  return unpacking(async () => {
    const img = await createImageBitmap(file, { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, n, n);
    img.close();
    const { data } = g.getImageData(0, 0, n, n);
    dropCanvas(g);
    return data;
  });
}
async function packed(data: Uint8Array, n: number, srgb: boolean, aniso: number, fills: Fill[]) {
  const size = n * n * 4, to = squeezed(n, data.length / size, srgb, aniso);
  for (let layer = 0; layer < data.length / size; layer++) fills.push({ picture: await createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer as ArrayBuffer, layer * size, size), n, n), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), to, layer });
  drop(data);
  return to;
}
async function build(specs: readonly SoilSpec[], n: number, aniso: number, lite: boolean): Promise<SoilTextures> {
  const size = n * n * 4, albedo = new Uint8Array(size * specs.length), normal = lite ? null : new Uint8Array(size * specs.length), pack = packing.on, x = pack ? 0 : 3;
  await few(specs, 4, async (l, k) => {
    const [name, ext = 'jpg'] = l.file.split('.'), read = (q: string) => pixels(asset(`terrain/${name}_${q}.${ext}`), n), [c, h, m] = await Promise.all([read('c'), read('h'), lite ? null : read('n')]);
    const mean = [0, 0, 0], tilt = [0, 0];
    for (let i = 0; i < size; i += 16) {
      for (let q = 0; q < 3; q++) mean[q] += toLinear[c[i + q]];
      if (m) { tilt[0] += m[i]; tilt[1] += m[i + 1]; }
    }
    const gain = mean.map((v) => 0.25 / (v / (size / 16))), off = tilt.map((v) => 127.5 - v / (size / 16)), o = k * size;
    for (let i = 0; i < size; i += 4) {
      for (let q = 0; q < 3; q++) albedo[o + i + q] = SRGB_LUT[Math.min(4095, (toLinear[c[i + q]] * gain[q] * 4095) | 0)];
      albedo[o + i + 3] = h[i];
      if (!normal || !m) continue;
      normal[o + i + x] = Math.max(0, Math.min(255, m[i] + off[0]));
      normal[o + i + 1] = 255 - Math.max(0, Math.min(255, m[i + 1] + off[1]));
      normal[o + i + 2] = normal[o + i + 3 - x] = 255;
    }
    drop(c, h, m);
    await new Promise((r) => { setTimeout(r, 0); });
  });
  const fills: Fill[] = [], made = (data: Uint8Array, srgb: boolean) => (pack ? packed(data, n, srgb, aniso, fills) : arrayTex(data, n, srgb, aniso));
  return { albedo: await made(albedo, true), normal: normal ? await made(normal, false) : placeholderSoil(specs.length).normal, fills };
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
