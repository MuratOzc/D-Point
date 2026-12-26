// node ao.mjs <tris.bin f32 9 per triangle> <samples.bin f32 6 per sample: point, normal> <out.bin f32> : share of 32 rays that go 1.6 m without a hit
import { readFileSync, writeFileSync } from 'node:fs';
const f = (p) => { const b = readFileSync(p); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const T = f(process.argv[2]), S = f(process.argv[3]), n = T.length / 9, G = 1.6, C = 1, cell = new Map(), key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
for (let i = 0; i < n; i++) {
  const lo = [0, 1, 2].map((a) => Math.floor(Math.min(T[i * 9 + a], T[i * 9 + 3 + a], T[i * 9 + 6 + a]) / C)), hi = [0, 1, 2].map((a) => Math.floor(Math.max(T[i * 9 + a], T[i * 9 + 3 + a], T[i * 9 + 6 + a]) / C));
  const e = [3, 4, 5].map((a) => T[i * 9 + a] - T[i * 9 + a - 3]), g = [6, 7, 8].map((a) => T[i * 9 + a] - T[i * 9 + a - 6]), m = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...m) || 1, r = 0.5 * C * (Math.abs(m[0]) + Math.abs(m[1]) + Math.abs(m[2])) / l + 1e-4;
  for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) {
    if (Math.abs(((x + 0.5) * C - T[i * 9]) * m[0] + ((y + 0.5) * C - T[i * 9 + 1]) * m[1] + ((z + 0.5) * C - T[i * 9 + 2]) * m[2]) / l > r) continue;
    const k = key(x, y, z), a = cell.get(k); if (a) a.push(i); else cell.set(k, [i]);
  }
}
const N = 32, R = Array.from({ length: N }, (_, i) => { const z = (i + 0.5) / N, r = Math.sqrt(1 - z), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(z)]; });
const out = new Float32Array(S.length / 6), seen = new Int32Array(n).fill(-1); let stamp = 0;
for (let s = 0; s < out.length; s++) {
  const o = S.subarray(s * 6, s * 6 + 3), m = S.subarray(s * 6 + 3, s * 6 + 6), u = Math.abs(m[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let a = [m[1] * u[2] - m[2] * u[1], m[2] * u[0] - m[0] * u[2], m[0] * u[1] - m[1] * u[0]]; const al = Math.hypot(...a); a = a.map((v) => v / al);
  const b = [m[1] * a[2] - m[2] * a[1], m[2] * a[0] - m[0] * a[2], m[0] * a[1] - m[1] * a[0]]; let free = 0;
  for (const [x, y, z] of R) {
    const dx = a[0] * x + b[0] * y + m[0] * z, dy = a[1] * x + b[1] * y + m[1] * z, dz = a[2] * x + b[2] * y + m[2] * z; let hit = false, last = NaN; stamp++;
    for (let t = 0; t <= G && !hit; t += 0.2) {
      const k = key(Math.floor((o[0] + dx * t) / C), Math.floor((o[1] + dy * t) / C), Math.floor((o[2] + dz * t) / C)); if (k === last) continue; last = k;
      for (const i of cell.get(k) ?? []) {
        if (seen[i] === stamp) continue; seen[i] = stamp; const q = i * 9, ex = T[q + 3] - T[q], ey = T[q + 4] - T[q + 1], ez = T[q + 5] - T[q + 2], gx = T[q + 6] - T[q], gy = T[q + 7] - T[q + 1], gz = T[q + 8] - T[q + 2];
        const px = dy * gz - dz * gy, py = dz * gx - dx * gz, pz = dx * gy - dy * gx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-12) continue;
        const tx = o[0] - T[q], ty = o[1] - T[q + 1], tz = o[2] - T[q + 2], v = (tx * px + ty * py + tz * pz) / det; if (v < 0 || v > 1) continue;
        const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, w = (dx * qx + dy * qy + dz * qz) / det; if (w < 0 || v + w > 1) continue;
        const l = (gx * qx + gy * qy + gz * qz) / det; if (l > 1e-4 && l < G) { hit = true; break; }
      }
    }
    if (!hit) free++;
  }
  out[s] = free / N;
}
writeFileSync(process.argv[4], Buffer.from(out.buffer));
