import { Noise, NoiseTile } from '../../../world/terrain/noise.ts';

export function grain(): Uint8Array {
  const out = new Uint8Array(512 * 512 * 4);
  for (let c = 0; c < 4; c++) {
    const d = new NoiseTile(new Noise(911 + c * 77), c === 3 ? 32 : 8, c === 3 ? 4 : 5, 0.55).data;
    let v = 0;
    for (const x of d) v += x * x;
    const k = 255 / (5.2 * Math.sqrt(v / d.length));
    for (let i = 0; i < d.length; i++) out[i * 4 + c] = Math.max(0, Math.min(255, 127.5 + d[i] * k));
  }
  return out;
}
export function ripples(): Uint8Array {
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
  return out;
}
