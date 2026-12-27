import { asset } from '../../../core/files.ts';
import type { BattleMap, PropKind } from '../../../world/types.ts';
import type { MapId } from '../../../core/types/ids.ts';
import { KINDS } from '../../../world/props/kinds.ts';
import type { TerrainSource } from '../../../world/map.ts';
import type { Pen } from '../pen.ts';

export type MapStyle = 'sheet' | 'night';
interface Ink { low: [number, number, number]; high: [number, number, number]; water: [number, number, number]; contour: [number, number, number, number]; index: number; shade: number; wood: string; build: string; road: string; casing: string; shore: string; grid: string; }
const INKS: Record<MapStyle, Ink> = {
  sheet: { low: [184, 184, 154], high: [221, 211, 184], water: [128, 152, 156], contour: [116, 84, 48, 0.42], index: 0.78, shade: 0.55, wood: 'rgba(74,98,58,.55)', build: '#26231d', road: '#efe7d2', casing: 'rgba(66,54,38,.75)', shore: 'rgba(58,84,92,.8)', grid: 'rgba(40,36,28,.2)' },
  night: { low: [24, 31, 27], high: [52, 58, 48], water: [30, 48, 56], contour: [226, 216, 190, 0.12], index: 0.26, shade: 0.75, wood: 'rgba(104,130,88,.3)', build: '#cfc7b2', road: 'rgba(206,196,170,.62)', casing: 'rgba(12,16,14,.7)', shore: 'rgba(130,164,174,.5)', grid: 'rgba(240,234,219,.09)' },
};
const GROUND: Partial<Record<MapId, Record<MapStyle, Partial<Ink>>>> = {
  desert: { sheet: { low: [208, 188, 146], high: [234, 217, 180] }, night: { low: [50, 42, 30], high: [86, 73, 51] } },
  snow: { sheet: { low: [200, 208, 212], high: [238, 241, 242], wood: 'rgba(62,88,74,.55)' }, night: { low: [58, 66, 73], high: [100, 108, 115], wood: 'rgba(24,42,36,.5)', road: 'rgba(226,224,214,.8)' } },
  city: { sheet: { low: [188, 184, 172], high: [216, 211, 198] }, night: { low: [38, 38, 37], high: [62, 61, 57] } },
  coast: { sheet: { low: [200, 190, 150], high: [230, 216, 182] }, night: { low: [40, 39, 28], high: [74, 69, 49] } },
};
const BUILT = new Set<PropKind>(['house', 'barn', 'church', 'ruin', 'bunker', 'hangar', 'tower', 'silo']);
const CROWN_M = 2.5;
const LEVELS: Record<MapStyle, readonly number[]> = { sheet: [768, 1400], night: [384, 640, 1024] };
const cache = new WeakMap<BattleMap, Map<string, HTMLCanvasElement>>();

const photos = new Map<MapId, { image: ImageBitmap | null }>();
function photoOf({ id }: BattleMap): ImageBitmap | null {
  let p = photos.get(id);
  if (!p) {
    const fresh = p = { image: null as ImageBitmap | null };
    for (const [other, old] of photos) { old.image?.close(); photos.delete(other); }
    photos.set(id, fresh);
    fetch(asset(`maps/${id}-top.webp`)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(r.statusText)))).then(createImageBitmap).then((image) => { if (photos.get(id) === fresh) fresh.image = image; else image.close(); }, () => {});
  }
  return p.image;
}
/** The view from above, darkened; until it has come, and for the light style, a drawn map. */
export function mapImage(map: BattleMap, style: MapStyle, want: number): HTMLCanvasElement | ImageBitmap {
  let set = cache.get(map);
  if (!set) { set = new Map(); cache.set(map, set); }
  const photo = style === 'night' ? photoOf(map) : null;
  if (photo) return photo;
  const px = LEVELS[style].find((l) => l >= want * 0.87) ?? LEVELS[style].at(-1)!, key = style + px;
  let img = set.get(key);
  if (!img) { img = render(map, { ...INKS[style], ...GROUND[map.id]?.[style] }, px); set.set(key, img); }
  return img;
}

function render(map: BattleMap, ink: Ink, px: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas'), src = map as BattleMap & Partial<TerrainSource>, H = map.groundHalf, water = map.waterLevel;
  canvas.width = canvas.height = px;
  const c = canvas.getContext('2d')!, img = c.createImageData(px, px), core = src.core;
  const n = px + 1, hs = new Float32Array(n * n), m = (2 * H) / px;
  let lo = Infinity, hi = -Infinity;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -H + i * m, z = -H + j * m;
    let y: number;
    if (core) {
      const o = ((core.n - 1) * core.cell) / 2, u = Math.min(core.n - 1.001, Math.max(0, (x + o) / core.cell)), v = Math.min(core.n - 1.001, Math.max(0, (z + o) / core.cell));
      const a = u | 0, b = v | 0, fu = u - a, fv = v - b, q = b * core.n + a, d = core.data;
      y = (d[q] * (1 - fu) + d[q + 1] * fu) * (1 - fv) + (d[q + core.n] * (1 - fu) + d[q + core.n + 1] * fu) * fv;
    } else y = map.height(x, z);
    hs[j * n + i] = y;
    if (y > water) { if (y < lo) lo = y; if (y > hi) hi = y; }
  }
  const span = Math.max(hi - lo, 1), step = (span > 120 ? 10 : span > 50 ? 5 : 2.5) * (px < 500 ? 4 : px < 1000 ? 2 : 1), d = img.data;
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const y = hs[j * n + i], r = hs[j * n + i + 1], b = hs[(j + 1) * n + i], o = (j * px + i) * 4;
    if (y < water) {
      const deep = Math.min(1, (water - y) / 6) * 0.22;
      for (let q = 0; q < 3; q++) d[o + q] = ink.water[q] * (1 - deep);
      d[o + 3] = 255;
      continue;
    }
    const t = (y - lo) / span, lit = 1 + Math.max(-0.42, Math.min(0.3, ((y - r) * -0.7 + (y - b) * -0.7) / m)) * ink.shade;
    let k = 0;
    const band = Math.floor(y / step);
    if (band !== Math.floor(r / step) || band !== Math.floor(b / step)) {
      const line = Math.max(band, Math.floor(r / step), Math.floor(b / step));
      k = line % 5 === 0 ? ink.index : ink.contour[3];
    }
    for (let q = 0; q < 3; q++) d[o + q] = (ink.low[q] + (ink.high[q] - ink.low[q]) * t) * lit * (1 - k) + ink.contour[q] * k;
    d[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  const u = px / (2 * H), at = (v: number) => (v + H) * u;
  c.fillStyle = ink.wood;
  c.beginPath();
  const slab = (x: number, z: number, yaw: number, hx: number, hz: number, least: number) => {
    const s = Math.sin(yaw), q = Math.cos(yaw), a = Math.max(least / 2, hx * u), b = Math.max(least / 2, hz * u), X = at(x), Y = at(z);
    [[a, b], [-a, b], [-a, -b], [a, -b]].forEach(([i, j], n) => { const gx = X + i * q + j * s, gy = Y - i * s + j * q; if (n) c.lineTo(gx, gy); else c.moveTo(gx, gy); });
  };
  for (const p of map.props) if (KINDS[p.kind].leafy) {
    if (p.half[1] < CROWN_M) { slab(p.x, p.z, p.yaw, p.half[0], p.half[2], 1); continue; }
    const x = at(p.x), y = at(p.z), r = Math.max(1.6, 4.4 * u * p.scale); c.moveTo(x + r, y);
    c.arc(x, y, r, 0, 7);
  }
  c.fill();
  c.lineCap = c.lineJoin = 'round';
  for (const pass of [0, 1]) for (const r of src.roads ?? []) {
    c.beginPath();
    r.pts.forEach((p, i) => { if (i) c.lineTo(at(p.x), at(p.z)); else c.moveTo(at(p.x), at(p.z)); });
    const w = Math.max(2.4, r.width * u * 1.1);
    c.lineWidth = pass ? w : w + 2.2;
    c.strokeStyle = pass ? ink.road : ink.casing;
    c.stroke();
  }
  for (const grow of [2.2, 0]) {
    c.beginPath();
    for (const d of src.decks ?? []) slab(d.x, d.z, d.prop.yaw, d.prop.half[0] + grow / 2 / u, d.prop.half[2] + grow / 2 / u, 2.4 + grow);
    c.fillStyle = grow ? ink.casing : ink.road;
    c.fill();
  }
  c.fillStyle = ink.build;
  c.beginPath();
  for (const p of map.props) if (BUILT.has(p.kind)) slab(p.x, p.z, p.yaw, p.half[0], p.half[2], 3);
  for (const o of map.buildings ?? []) slab(o.x, o.z, o.yaw, o.shape.half[0], o.shape.half[2], 3);
  c.fill();
  return canvas;
}
export const GRID_M = 500;
const MANY = 10;
export function drawGrid({ c, path }: Pen, m: { x: number; y: number; size: number; cx: number; cz: number; half: number; style: MapStyle }, half: number): void {
  const k = m.size / (2 * m.half), x1 = m.x + m.size, y1 = m.y + m.size;
  const across: number[] = [], down: number[] = [], ink = INKS[m.style].grid;
  for (let g = -Math.floor(half / GRID_M) * GRID_M; g <= half; g += GRID_M) {
    const x = Math.round(m.x + (g - m.cx + m.half) * k), y = Math.round(m.y + (g - m.cz + m.half) * k);
    if (x >= m.x && x < x1) across.push(x);
    if (y >= m.y && y < y1) down.push(y);
  }
  const lines = (q: CanvasRenderingContext2D, ox: number, oy: number) => {
    q.fillStyle = ink;
    for (const x of across) q.fillRect(x - ox, m.y - oy, 1, m.size);
    [m.x, ...across.map((x) => x + 1)].forEach((x, i) => { const end = across[i] ?? x1; for (const y of down) q.fillRect(x - ox, y - oy, end - x, 1); });
  };
  if (across.length < MANY) lines(c, 0, 0);
  else path.fixed(`grid${ink}${m.size}|${across.map((x) => x - m.x)}|${down.map((y) => y - m.y)}`, m.x, m.y, [0, 0, m.size, m.size], (q) => { lines(q, m.x, m.y); });
}
