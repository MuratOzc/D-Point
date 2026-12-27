import { drop, dropCanvas, few, unpacking } from '../../gpu/drop.ts';

/** `packed`: the slope goes to alpha and green, and every layer comes back as a picture. */
export interface SoilJob { layers: { color: string; height: string; normal: string | null }[]; n: number; packed: boolean; }
export interface SoilMade { albedo: Uint8Array | ImageBitmap[]; normal: Uint8Array | ImageBitmap[] | null; }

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
async function pictures(data: Uint8Array, n: number) {
  const size = n * n * 4, out: ImageBitmap[] = [];
  for (let at = 0; at < data.length; at += size) out.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(data.buffer as ArrayBuffer, at, size), n, n), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  drop(data);
  return out;
}
export async function mixSoil({ layers, n, packed }: SoilJob): Promise<SoilMade> {
  const size = n * n * 4, albedo = new Uint8Array(size * layers.length), normal = layers.some((l) => l.normal) ? new Uint8Array(size * layers.length) : null, x = packed ? 0 : 3;
  await few(layers, 4, async (l, k) => {
    const [c, h, m] = await Promise.all([pixels(l.color, n), pixels(l.height, n), l.normal ? pixels(l.normal, n) : null]);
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
  return packed ? { albedo: await pictures(albedo, n), normal: normal && await pictures(normal, n) } : { albedo, normal };
}
export const partsOf = ({ albedo, normal }: SoilMade): Transferable[] => [albedo, normal].flatMap((x): Transferable[] => (x instanceof Uint8Array ? [x.buffer as ArrayBuffer] : x ?? []));
