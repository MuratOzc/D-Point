import * as THREE from 'three';
import { Noise, NoiseTile } from '../../../world/terrain/noise.ts';
import type { Quality } from '../../gpu/quality.ts';
import { lookOf, type MapLook } from '../maps/index.ts';
import { asset } from '../../../core/files.ts';

export type SoilSlot = 'lush' | 'dry' | 'dirt' | 'litter' | 'mud' | 'gravel' | 'furrow' | 'rock' | 'cobble' | 'tarmac' | 'sand' | 'pave' | 'ice';
export interface SoilSpec {
  file: string;
  mean: [number, number, number];
  grain: [number, number, number, number];
}
export const SOIL: Record<SoilSlot, SoilSpec> = {
  lush: { file: 'lush', mean: [0.082, 0.112, 0.031], grain: [1 / 2.3, 0.75, 0.93, 0.85] },
  dry: { file: 'dry', mean: [0.182, 0.158, 0.071], grain: [1 / 2.6, 0.7, 0.95, 0.8] },
  dirt: { file: 'dirt', mean: [0.156, 0.124, 0.071], grain: [1 / 3.2, 0.9, 0.94, 1] },
  litter: { file: 'litter', mean: [0.086, 0.072, 0.032], grain: [1 / 2.4, 0.9, 0.94, 1] },
  mud: { file: 'mud', mean: [0.084, 0.071, 0.042], grain: [1 / 2.2, 0.9, 0.5, 1] },
  gravel: { file: 'gravel', mean: [0.262, 0.236, 0.192], grain: [1 / 3, 0.9, 0.93, 1] },
  furrow: { file: 'furrow', mean: [0.104, 0.085, 0.044], grain: [1 / 2.1, 1.1, 0.95, 1] },
  rock: { file: 'rock', mean: [0.172, 0.160, 0.140], grain: [1 / 5.5, 1.15, 0.86, 1] },
  cobble: { file: 'cobble', mean: [0.168, 0.150, 0.126], grain: [1 / 3.6, 1.1, 0.8, 1] },
  tarmac: { file: 'tarmac', mean: [0.094, 0.092, 0.088], grain: [1 / 3, 0.8, 0.84, 1] },
  sand: { file: 'sand.webp', mean: [0.400, 0.300, 0.180], grain: [1 / 3, 0.8, 0.94, 0.8] },
  pave: { file: 'pave.webp', mean: [0.215, 0.205, 0.185], grain: [1 / 2.4, 0.9, 0.86, 1] },
  ice: { file: 'ice.webp', mean: [0.420, 0.520, 0.600], grain: [1 / 6, 0.5, 0.22, 0.8] },
};
const OPTIONAL: readonly SoilSlot[] = ['sand', 'pave', 'ice'];
export interface Soils { slots: SoilSlot[]; specs: SoilSpec[]; }
export function soilsOf(look: MapLook): Soils {
  const slots = (Object.keys(SOIL) as SoilSlot[]).filter((s) => !OPTIONAL.includes(s) || look.soil?.[s]);
  return { slots, specs: slots.map((s) => ({ ...SOIL[s], ...look.soil?.[s] })) };
}

export interface SoilTextures { albedo: THREE.DataArrayTexture; normal: THREE.DataArrayTexture; }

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
  t.onUpdate = () => { (t.image as unknown as { data: null }).data = null; };
  return t;
}
export function placeholderSoil(layers: number): SoilTextures {
  const a = new Uint8Array(layers * 4), b = new Uint8Array(layers * 4);
  for (let i = 0; i < layers; i++) {
    a.set([137, 137, 137, 128], i * 4);
    b.set([128, 128, 255, 128], i * 4);
  }
  return { albedo: arrayTex(a, 1, true, 1), normal: arrayTex(b, 1, false, 1) };
}
const toLinear = new Float32Array(256).map((_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const toSrgb = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
const SRGB_LUT = new Uint8Array(4096).map((_, i) => toSrgb(i / 4095));

async function pixels(url: string, n: number): Promise<Uint8ClampedArray> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const img = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(n, n), g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, n, n);
  img.close();
  return g.getImageData(0, 0, n, n).data;
}
async function build(specs: readonly SoilSpec[], n: number, aniso: number, lite: boolean): Promise<SoilTextures> {
  const size = n * n * 4, albedo = new Uint8Array(size * specs.length), normal = lite ? null : new Uint8Array(size * specs.length);
  await Promise.all(specs.map(async (l, k) => {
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
      normal[o + i] = Math.max(0, Math.min(255, m[i] + off[0]));
      normal[o + i + 1] = 255 - Math.max(0, Math.min(255, m[i + 1] + off[1]));
      normal[o + i + 2] = 255;
      normal[o + i + 3] = h[i];
    }
    await new Promise((r) => { setTimeout(r, 0); });
  }));
  return { albedo: arrayTex(albedo, n, true, aniso), normal: normal ? arrayTex(normal, n, false, aniso) : placeholderSoil(specs.length).normal };
}
let current: { key: string; soil: Promise<SoilTextures> } | null = null;
export function soilFor(q: Quality, soils: Soils = soilsOf(lookOf('valley'))): Promise<SoilTextures> {
  // The ground shaders of Low (HD_LITE) never read the normals.
  const lite = q.levels.textures === 'low', n = lite ? 512 : 1024, key = `${n}|${anisotropyFor(q)}|${soils.specs.map((s) => s.file).join()}`;
  if (current?.key === key) return current.soil;
  current?.soil.then((t) => { t.albedo.dispose(); t.normal.dispose(); }, () => {});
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
export function noiseTexture(): THREE.DataTexture {
  if (noise) return noise;
  const out = new Uint8Array(512 * 512 * 4);
  for (let c = 0; c < 4; c++) {
    const d = new NoiseTile(new Noise(911 + c * 77), c === 3 ? 32 : 8, c === 3 ? 4 : 5, 0.55).data;
    let v = 0;
    for (const x of d) v += x * x;
    const k = 255 / (5.2 * Math.sqrt(v / d.length));
    for (let i = 0; i < d.length; i++) out[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + d[i] * k));
  }
  return (noise = tile(out));
}
export function waveTexture(): THREE.DataTexture {
  if (waves) return waves;
  const n = 512, h = new Float32Array(n * n), a = new NoiseTile(new Noise(51), 16, 5, 0.52).data, b = new NoiseTile(new Noise(52), 32, 4, 0.55).data, out = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) h[i] = 0.65 * (1 - Math.abs(a[i]) * 1.6) + 0.35 * b[i];
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const o = j * n + i, x = h[j * n + ((i + 1) & 511)] - h[j * n + ((i + 511) & 511)], z = h[((j + 1) & 511) * n + i] - h[((j + 511) & 511) * n + i];
      out[o * 4] = Math.max(0, Math.min(255, 127.5 - x * 420));
      out[o * 4 + 1] = Math.max(0, Math.min(255, 127.5 - z * 420));
      out[o * 4 + 2] = Math.max(0, Math.min(255, 127.5 + h[o] * 110));
      out[o * 4 + 3] = Math.max(0, Math.min(255, 127.5 + b[o] * 150));
    }
  }
  return (waves = tile(out));
}
