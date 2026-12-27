import { asset } from '../../../core/files.ts';
import type { BattleMap, PropKind } from '../../../world/types.ts';
import type { MapId } from '../../../core/types/ids.ts';
import type { TerrainSource } from '../../../world/map.ts';
import type { Pen } from '../pen.ts';

const GROUND = '#1d231f', SHADE = 'rgba(14,17,19,.36)', CASING = 'rgba(14,17,19,.82)', ROAD = '#e4dcc4', BUILT_INK = '#f4f1ea', GRID = 'rgba(244,241,234,.1)';
const BUILT = new Set<PropKind>(['house', 'barn', 'church', 'ruin', 'bunker', 'hangar', 'tower', 'silo']);
const LEVELS = [384, 640, 1024, 1400] as const;
interface Drawn { photo: ImageBitmap | null; canvas: HTMLCanvasElement; }
const cache = new WeakMap<BattleMap, Map<number, Drawn>>();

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
/** The view from above, darkened, with roads and houses drawn over it; plain ground until the picture has come. */
export function mapImage(map: BattleMap, want: number): HTMLCanvasElement {
  let set = cache.get(map);
  if (!set) { set = new Map(); cache.set(map, set); }
  const photo = photoOf(map), px = LEVELS.find((l) => l >= want * 0.87) ?? LEVELS[LEVELS.length - 1];
  let d = set.get(px);
  if (!d || d.photo !== photo) { d = { photo, canvas: render(map, photo, px, d?.canvas) }; set.set(px, d); }
  return d.canvas;
}

function render(map: BattleMap, photo: ImageBitmap | null, px: number, canvas = document.createElement('canvas')): HTMLCanvasElement {
  const src = map as BattleMap & Partial<TerrainSource>, H = map.groundHalf, u = px / (2 * H), at = (v: number) => (v + H) * u;
  canvas.width = canvas.height = px;
  const c = canvas.getContext('2d')!;
  c.fillStyle = GROUND;
  c.fillRect(0, 0, px, px);
  if (photo) { c.imageSmoothingQuality = 'high'; const cut = H / (map.landHalf ?? H), w = photo.width * cut, h = photo.height * cut; c.drawImage(photo, (photo.width - w) / 2, (photo.height - h) / 2, w, h, 0, 0, px, px); c.fillStyle = SHADE; c.fillRect(0, 0, px, px); }
  const slab = (x: number, z: number, yaw: number, hx: number, hz: number, least: number) => {
    const s = Math.sin(yaw), q = Math.cos(yaw), a = Math.max(least / 2, hx * u), b = Math.max(least / 2, hz * u), X = at(x), Y = at(z);
    [[a, b], [-a, b], [-a, -b], [a, -b]].forEach(([i, j], n) => { const gx = X + i * q + j * s, gy = Y - i * s + j * q; if (n) c.lineTo(gx, gy); else c.moveTo(gx, gy); });
  };
  c.lineCap = c.lineJoin = 'round';
  for (const pass of [0, 1]) for (const r of src.roads ?? []) {
    c.beginPath();
    r.pts.forEach((p, i) => { if (i) c.lineTo(at(p.x), at(p.z)); else c.moveTo(at(p.x), at(p.z)); });
    const w = Math.max(2.4, r.width * u * 1.1);
    c.lineWidth = pass ? w : w + 2.2;
    c.strokeStyle = pass ? ROAD : CASING;
    c.stroke();
  }
  for (const grow of [2.2, 0]) {
    c.beginPath();
    for (const d of src.decks ?? []) slab(d.x, d.z, d.prop.yaw, d.prop.half[0] + grow / 2 / u, d.prop.half[2] + grow / 2 / u, 2.4 + grow);
    c.fillStyle = grow ? CASING : ROAD;
    c.fill();
  }
  c.fillStyle = BUILT_INK;
  c.beginPath();
  for (const p of map.props) if (BUILT.has(p.kind)) slab(p.x, p.z, p.yaw, p.half[0], p.half[2], 3);
  for (const o of map.buildings ?? []) slab(o.x, o.z, o.yaw, o.shape.half[0], o.shape.half[2], 3);
  c.fill();
  return canvas;
}
export const GRID_M = 500;
const MANY = 10;
export function drawGrid({ c, path }: Pen, m: { x: number; y: number; size: number; cx: number; cz: number; half: number }, half: number): void {
  const k = m.size / (2 * m.half), x1 = m.x + m.size, y1 = m.y + m.size;
  const across: number[] = [], down: number[] = [], ink = GRID;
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
