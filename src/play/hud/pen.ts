import type { Team } from '../../core/types/ids.ts';
import { C } from '../../view/colours.ts';
import { clipTo } from '../../view/gpu/clip.ts';
import { Outline } from './outline.ts';
import { shown, type TeamPalette } from '../store.ts';

const rimOf = (color: string) => (color === C.etch ? C.rim : C.halo);
const PALETTES: Record<TeamPalette, Record<Team, string>> = {
  standard: { blue: C.blue, red: C.red },
  wide: { blue: '#8cc8ff', red: '#ff5040' },
};
export function setTeamPalette(id: TeamPalette): void {
  Object.assign(C, PALETTES[id]);
}

export type Face = 'text' | 'head' | 'slim' | 'wide' | 'dial' | 'stencil';
const HAN = "'Microsoft YaHei','PingFang SC','Noto Sans SC',sans-serif", ARCHIVO = `px Archivo,'HD Signs',${HAN}`;
const FACES: Record<Face, [string, string]> = {
  text: ['640 ', ARCHIVO], head: ['750 condensed ', ARCHIVO], slim: ['560 semi-condensed ', ARCHIVO], wide: ['900 expanded ', ARCHIVO], dial: ['400 ', "px 'HD Dial',monospace"], stencil: ['800 ', `px 'HD Stencil',${HAN}`],
};
const ORDER = Object.keys(FACES) as Face[], SLOTS = 8;
export const loadHudFonts = (): Promise<unknown> =>
  Promise.all(["640 16px Archivo", "750 condensed 16px Archivo", "400 16px 'HD Dial'", "800 16px 'HD Stencil'"].map((f) => document.fonts.load(f, 'A1ğ')));

/** The dial letters know only Western Europe. */
const BEYOND_DIAL = /[^\0-\xff\u2000-\u2122]/;
/** What may stand at the start of a row: a word, or one Chinese character with the marks that must follow it. */
const UNITS = /[\u3400-\u9fff（“][，。：；！？、）”]*|[^\s\u3400-\u9fff（“]+|\s+/g;
const SWEEP = 90;
export const REM = 25 / 3;
export const T = { t2: 50, t3: 38, t4: 26.5, t5: 20, t6: 16.6 } as const;
const PLATE = 0.62;
/** From this width on the rim of letters is a soft shadow, readable on cloud without a ground behind it. */
export const SOFT = 11;
/** The rim of letters that stand on the picture without a plate. */
export const BARE = 4;
export const EDGE = 'rgba(14,17,19,.94)';
function rim(c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, s: string, x: number, y: number, color: string, halo: number, k: number) {
  if (halo <= 0) return;
  if (halo >= SOFT) { c.strokeStyle = 'rgba(14,17,19,.13)'; for (const f of [1, 0.78, 0.58, 0.4]) { c.lineWidth = halo * f * k; c.strokeText(s, x, y); } }
  c.strokeStyle = halo === BARE ? EDGE : rimOf(color);
  c.lineWidth = (halo >= SOFT ? 2 : halo) * k;
  c.strokeText(s, x, y);
}
interface Strip { seen: number; last: number; image: ImageBitmap | null; w: number; pad: number; rise: number; }

export class Pen {
  readonly c: CanvasRenderingContext2D;
  readonly path: Outline;
  w = 0;
  h = 0;
  k = 1;
  dpr = 1;
  glare = 0;
  get r() { return this.k * REM; }
  get edge() { return Math.max(0, (this.w - 240 * Math.min(this.w / 192, this.h / 108)) / 2); }
  private readonly fonts = new Map<number, string>();
  private readonly widths = new Map<string, number>();
  private readonly strips = new Map<string, Strip>();
  private now = 0;
  private font = -1;
  private align = 0;
  private plates: [number, number, number, number][] = [];
  private last: [number, number, number, number][] = [];
  /** Widths measured before the webfonts arrive must not be cached. */
  ready = false;

  constructor(c: CanvasRenderingContext2D) { this.c = c; this.path = new Outline(c); }
  begin(w: number, h: number, dpr: number, least = 0.84) {
    if (dpr !== this.dpr || h !== this.h || w !== this.w) { this.strips.clear(); this.path.forget(); }
    this.path.tick();
    if (++this.now % SWEEP === 0) for (const [id, t] of this.strips) if (this.now - t.last > SWEEP) { t.image?.close(); this.strips.delete(id); }
    this.w = w;
    this.h = h;
    this.dpr = this.path.scale = dpr;
    this.k = Math.max(least, Math.min(w / 1600, h / 900));
    this.font = -1;
    this.align = 9;
    this.last = this.plates;
    this.plates = [];
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.c.lineJoin = 'round';
    this.c.lineCap = 'butt';
    this.c.globalAlpha = 1;
    this.c.textBaseline = 'alphabetic';
  }
  private key(size: number, face: Face, s = '') { if (face === 'dial' && BEYOND_DIAL.test(s)) face = 'slim'; return Math.round(Math.max(11, size * this.k) * 2) * SLOTS + ORDER.indexOf(face); }
  private css(key: number) {
    let f = this.fonts.get(key);
    if (!f) { const [weight, family] = FACES[ORDER[key % SLOTS]]; f = weight + (key >> 3) / 2 + family; this.fonts.set(key, f); }
    return f;
  }
  setFont(size: number, face: Face) { this.use(this.key(size, face)); }
  private use(key: number) { if (key !== this.font) { this.font = key; this.c.font = this.css(key); } }
  resetAlign() { this.align = 9; }
  width(s: string, size: number, face: Face = 'text') { const text = shown(s); return this.measure(text, this.key(size, face, text)); }
  rows(text: string, wide: number, size: number, face: Face = 'text'): string[] {
    const rows = [''];
    let gap = '';
    for (const unit of text.match(UNITS) ?? []) {
      if (!unit.trim()) { gap = ' '; continue; }
      const last = rows.length - 1, next = `${rows[last]}${rows[last] && gap}${unit}`;
      if (rows[last] && this.width(next, size, face) > wide) rows.push(unit); else rows[last] = next;
      gap = '';
    }
    return rows;
  }
  private measure(s: string, key: number) {
    const id = key + s;
    let w = this.widths.get(id);
    if (w === undefined) {
      if (this.widths.size > 600) this.widths.clear();
      this.use(key);
      w = this.c.measureText(s).width;
      if (this.ready) this.widths.set(id, w);
    }
    return w;
  }
  text(raw: string, x: number, y: number, size: number, color: string, align = -1, face: Face = 'text', halo = 3) {
    const s = shown(raw), c = this.c, key = this.key(size, face, s), id = key + color + halo + s, t = this.strips.get(id);
    if (t) t.last = this.now;
    if (t?.image) {
      const d = this.dpr, left = x - t.pad - (align < 0 ? 0 : align > 0 ? t.w : t.w / 2);
      c.drawImage(t.image, Math.round(left * d) / d, Math.round((y - t.rise) * d) / d, t.image.width / d, t.image.height / d);
      return;
    }
    if (t) { if (++t.seen > 8) this.bake(t, s, key, color, halo); } else if (this.ready) {
      if (this.strips.size > 500) this.strips.clear();
      this.strips.set(id, { seen: 1, last: this.now, image: null, w: 0, pad: 0, rise: 0 });
    }
    this.use(key);
    if (align !== this.align) { this.align = align; c.textAlign = align < 0 ? 'left' : align > 0 ? 'right' : 'center'; }
    rim(c, s, x, y, color, halo, this.k);
    c.fillStyle = color;
    c.fillText(s, x, y);
  }
  private bake(t: Strip, s: string, key: number, color: string, halo: number) {
    const d = this.dpr, px = (key >> 3) / 2;
    t.w = this.measure(s, key);
    t.pad = halo * this.k + 2;
    t.rise = px * 1.05 + t.pad;
    const cv = new OffscreenCanvas(Math.ceil((t.w + t.pad * 2) * d), Math.ceil((px * 1.4 + t.pad * 2) * d)), c = cv.getContext('2d')!;
    c.scale(d, d);
    c.font = this.css(key);
    c.lineJoin = 'round';
    rim(c, s, t.pad, t.rise, color, halo, this.k);
    c.fillStyle = color;
    c.fillText(s, t.pad, t.rise);
    t.image = cv.transferToImageBitmap();
  }
  ink(color: string, width = 1.5, halo = 2) {
    if (halo > 0) this.path.stroke(rimOf(color), (width + halo) * this.k);
    this.path.stroke(color, width * this.k);
  }
  line(x0: number, y0: number, x1: number, y1: number, color: string, width = 1.5, halo = 2) {
    this.path.start();
    this.path.move(x0, y0);
    this.path.to(x1, y1);
    this.ink(color, width, halo);
  }
  arc(x: number, y: number, r: number, a0: number, a1: number, color: string, width = 1.5, halo = 2) {
    this.path.start();
    this.path.bow(x, y, r, a0, a1);
    this.ink(color, width, halo);
  }
  round(x: number, y: number, w: number, h: number, r: number, fill: string) {
    const { c, dpr: d } = this, x0 = this.snap(x), y0 = this.snap(y), wide = this.snap(x + w) - x0, high = this.snap(y + h) - y0, rim = Math.max(1, Math.round(r * 2 * d)) / d;
    c.strokeStyle = c.fillStyle = fill;
    c.lineWidth = rim;
    c.strokeRect(x0 + rim / 2, y0 + rim / 2, wide - rim, high - rim);
    const inset = fill.startsWith('#') && c.globalAlpha === 1 ? rim / 2 : rim;
    c.fillRect(x0 + inset, y0 + inset, wide - inset * 2, high - inset * 2);
  }
  back(x: number, y: number, w: number, h: number, least = 0) {
    const c = this.c, veil = Math.max(PLATE, least);
    if (w <= 0) return;
    this.plates.push([this.snap(x), this.snap(y), w, h]);
    c.globalCompositeOperation = 'destination-over';
    this.rect(this.snap(x), this.snap(y), this.snap(w), this.snap(h), `rgba(14,17,19,${veil.toFixed(2)})`);
    c.globalCompositeOperation = 'source-over';
  }
  plate(x: number, y: number, w: number, h: number, fill: string | CanvasGradient) { this.plates.push([x, y, w, h]); this.rect(x, y, w, h, fill); }
  snap(v: number) { return Math.round(v * this.dpr) / this.dpr; }
  clip(x: number, y: number, w: number, h: number) { clipTo(this.c, this.dpr, x, y, w, h); }
  aroundPlates(x: number, y: number, w: number, h: number, draw: () => void) {
    let free: [number, number, number, number][] = [[x, y, x + w, y + h]], cut = false;
    for (const [px, py, pw, ph] of this.last) {
      const qx = px + pw, qy = py + ph;
      if (!free.some(([a, b, e, f]) => a < qx && e > px && b < qy && f > py)) continue;
      cut = true;
      free = free.flatMap(([a, b, e, f]) => {
        if (a >= qx || e <= px || b >= qy || f <= py) return [[a, b, e, f]];
        const t = Math.max(b, py), u = Math.min(f, qy);
        return ([[a, b, e, t], [a, u, e, f], [a, t, px, u], [qx, t, e, u]] as [number, number, number, number][]).filter(([i, j, m, n]) => m > i && n > j);
      });
    }
    if (!cut) { draw(); return; }
    for (const [a, b, e, f] of free) {
      this.c.save();
      this.clip(a, b, e - a, f - b);
      draw();
      this.restore();
    }
  }
  /** The stretches of a line that no plate covers, put on the path. */
  lineAroundPlates(x0: number, y0: number, x1: number, y1: number) {
    let free: [number, number][] = [[0, 1]];
    const dx = x1 - x0, dy = y1 - y0;
    for (const [x, y, w, h] of this.last) {
      let a = 0, b = 1;
      for (const [from, by, lo, hi] of [[x0, dx, x, x + w], [y0, dy, y, y + h]]) {
        if (!by) { if (from <= lo || from >= hi) b = -1; continue; }
        const s = (lo - from) / by, t = (hi - from) / by;
        a = Math.max(a, Math.min(s, t));
        b = Math.min(b, Math.max(s, t));
      }
      if (b > a) free = free.flatMap(([s, t]) => (b <= s || a >= t ? [[s, t]] : ([[s, a], [b, t]] as [number, number][]).filter(([i, j]) => j > i)));
    }
    for (const [s, t] of free) { this.path.move(x0 + dx * s, y0 + dy * s); this.path.to(x0 + dx * t, y0 + dy * t); }
  }
  restore() { this.c.restore(); this.font = -1; this.align = 9; }
  get mark(): string { return this.glare > 0.6 ? C.etch : C.paper; }
  rect(x: number, y: number, w: number, h: number, fill: string | CanvasGradient) { this.c.fillStyle = fill; this.c.fillRect(x, y, w, h); }
}
