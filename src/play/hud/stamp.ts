import { clamp, smooth } from '../../core/math.ts';
import { NUKE_KILLS } from '../../content/index.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import type { Card } from './praise.ts';

const HEAT = ['#f0eadb', '#f0eadb', '#ffe14a', '#ffc21f', '#ff9a1f', '#ff62cf', '#c9a2ff'];
const heat = (level: number) => HEAT[Math.min(level, HEAT.length - 1)];
const LAND_S = 0.09, OUT_S = 0.35;
const hold = (d: Card) => (d.kind === 'capture' ? 2.6 : 3 + Math.min(d.level, 6) * 0.25);

export interface Art { image: ImageBitmap; w: number; h: number; rise: number; pad: number; }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; }

const backOut = (t: number) => { const q = clamp(t, 0, 1) - 1; return 1 + 2.7 * q * q * q + 1.7 * q * q; };

export class Stamp {
  onPraise: ((level: number) => void) | null = null;
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private card: Card | null = null;
  get busy(): boolean { return this.card !== null; }
  private head: Art | null = null;
  private glow: Art | null = null;
  private times: Art | null = null;
  private scale = 1;
  private bits: Bit[] = [];
  private burst = false;
  private points = 0;
  private below = 0;

  draw(p: Pen, f: HudFrame, fd: Feeds, top: number) {
    const { k, w, c } = p, now = fd.clock, praise = fd.praise, close = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight';
    const fresh = praise.tick(now), scale = k * (close ? 0.8 : 1);
    if (fresh) {
      this.card = fresh;
      this.points = 0;
      this.burst = false;
      if (fresh.kind === 'kill') this.onPraise?.(fresh.level);
    }
    if (!praise.card) this.card = null;
    const d = this.card, age = d ? now - d.shownAt : 0;
    if (!d || age > hold(d) + OUT_S) {
      this.card = null;
      this.bits.length = 0;
      this.below += (0 - this.below) * (1 - Math.exp(-9 * f.dt));
      return top + Math.max(this.below, this.chip(p, fd, top));
    }
    if (fresh || scale !== this.scale) { this.scale = scale; this.bake(p, d, scale); }

    const s = scale, hot = heat(d.level), size = this.size(d), base = top + ((d.label ? 26 : 8) + size * 0.86) * s, gone = clamp((age - hold(d)) / OUT_S, 0, 1), cx = w / 2;
    const land = clamp(age / LAND_S, 0, 1), after = age - LAND_S, kick = this.still || after < 0 ? 0 : Math.exp(-after * 13) * Math.min(3 + d.level * 1.7, 12) * s;
    const dx = p.snap(Math.sin(after * 91) * kick), dy = p.snap(Math.cos(after * 73) * kick * 0.6 - gone * 14 * s);
    const headW = this.head!.w, timesW = this.times ? this.times.w + 20 * s : 0, x0 = cx - (headW + timesW) / 2 + timesW;

    c.save();
    c.globalAlpha = 1 - gone;
    c.translate(dx, dy);
    this.band(p, cx, base - size * 0.36 * s, (headW + timesW) / 2 + 64 * s, size * s, smooth(0.02, 0.2, age));
    this.rules(p, cx, base - size * 0.36 * s, (headW + timesW) / 2 + 26 * s, d.level, smooth(LAND_S, 0.36, age), hot, s);

    const zoom = this.still ? 1 : land < 1 ? 2.1 - 1.12 * land * land : 0.98 + 0.02 * backOut(after / 0.16);
    c.globalAlpha = (1 - gone) * land;
    this.paste(c, this.head!, x0 + headW / 2, base, zoom);
    const flash = after >= 0 ? Math.exp(-after * 11) : 0;
    if (flash > 0.02) {
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (1 - gone) * flash;
      this.paste(c, this.glow!, x0 + headW / 2, base, zoom);
      c.globalCompositeOperation = 'source-over';
    }
    if (d.level >= 5 && after > 0.2 && !this.still) this.sweep(p, x0, base, headW, size * s, now, 1 - gone);
    if (this.times) {
      const q = clamp((age - 0.13) / 0.1, 0, 1), after2 = age - 0.23, z = this.still ? 1 : q < 1 ? 2.8 - 1.86 * q * q : 0.94 + 0.06 * backOut(after2 / 0.2) + 0.02 * Math.sin(now * 9) * Math.min(1, d.level / 5);
      c.globalAlpha = (1 - gone) * q;
      this.paste(c, this.times, x0 - 20 * s - this.times.w / 2, base + (this.times.h - this.head!.h) * 0.16, z);
    }

    c.globalAlpha = (1 - gone) * smooth(0.06, 0.18, age);
    const t = s / k;
    if (d.label) p.text(d.label, cx, top + 14 * s, 17 * t, d.kind === 'capture' ? teamColor(d.team) : C.paper, 0, 'text', 3.4);
    let y = base + 35 * s;
    const line = smooth(0.14, 0.3, age), slide = (1 - line) * 12 * s;
    c.globalAlpha = (1 - gone) * line;
    y = this.who(p, d, cx, y + slide, t) - slide;
    if (d.how) { c.globalAlpha = (1 - gone) * smooth(0.22, 0.38, age); p.text(d.how, cx, y, 15 * t, C.paper, 0, 'text', 3.2); const hw = p.width(d.how, 15 * t) + 18 * s; p.back(cx - hw / 2, y - 15 * s, hw, 20 * s); y += 21 * s; }
    if (d.tags.length) { this.tags(p, d, cx, y - 11 * s, t, age, 1 - gone, hot); y += 21 * s; }
    if (d.toNuke >= 4) { c.globalAlpha = (1 - gone) * smooth(0.5, 0.7, age); this.pips(p, d.toNuke, cx, y - 7 * s, t, now); y += 21 * s; }
    p.restore();

    if (after >= 0 && !this.burst) { this.burst = true; if (!this.still) this.throwBits(d, cx, base - size * 0.36 * s, (headW + timesW) / 2, s); }
    this.fly(p, f.dt, hot);
    const want = y - top + 12 * s;
    this.below = Math.max(this.below, want);
    return top + this.below;
  }

  rehearse(p: Pen) {
    const { c } = p, art = stencil(p, 'A', 32, C.paper, 0);
    for (const alpha of [1, 0.5]) for (const mode of ['source-over', 'lighter'] as const) {
      c.globalAlpha = alpha;
      c.globalCompositeOperation = mode;
      this.paste(c, art, 128, 128, 1.1);
      if (mode === 'lighter') continue;
      this.band(p, 128, 128, 100, 40, 1);
      c.rotate(0.022);
      this.paste(c, art, 128, 128, 1);
      c.rotate(-0.022);
    }
    this.sweep(p, 20, 128, 200, 40, 0.5, 0.5);
  }
  private size(d: Card) { return d.kind === 'capture' ? 38 : 54 + Math.min(d.level - 1, 6) * 5; }
  private paste(c: CanvasRenderingContext2D, a: Art, x: number, y: number, z: number) {
    const cy = y - a.h * 0.36;
    c.drawImage(a.image, x - (a.w / 2 + a.pad) * z, cy + (y - a.rise - cy) * z, (a.w + a.pad * 2) * z, (a.image.height / a.image.width) * (a.w + a.pad * 2) * z);
  }
  private bake(p: Pen, d: Card, s: number) {
    const text = d.line.toUpperCase(), full = this.size(d), size = full * Math.min(1, (640 * p.k) / p.width(text, full, 'stencil')), hot = heat(d.level);
    this.head = stencil(p, text, size * s, d.kind === 'capture' ? teamColor(d.team) : hot, d.level);
    this.glow = stencil(p, text, size * s, '#ffffff', -1);
    this.times = d.level > 1 ? stencil(p, `${d.level}×`, size * s * (1.24 + Math.min(d.level, 7) * 0.05), hot, d.level) : null;
  }
  private band(p: Pen, x: number, y: number, half: number, h: number, open: number) {
    const { c, k } = p, r = half * open, t = h * 0.6, ink = `rgba(8,11,9,${(0.6 + p.veil * 0.25).toFixed(2)})`;
    if (r < 2) return;
    const g = c.createLinearGradient(x - r, 0, x + r, 0);
    g.addColorStop(0, 'rgba(8,11,9,0)');
    g.addColorStop(0.2, ink);
    g.addColorStop(0.8, ink);
    g.addColorStop(1, 'rgba(8,11,9,0)');
    c.fillStyle = g;
    const mid = p.snap(y);
    for (const [edge, lean, from, to] of [[y - t * 0.9, -0.1 * t, y - t * 1.1, mid], [y + t, -0.14 * t, mid, y + t * 1.1]]) {
      c.save();
      p.clip(x - r, from, r * 2, to - from);
      c.transform(1, lean / (r * 2), 0, 1, 0, edge - (lean / (r * 2)) * (x - r));
      c.fillRect(x - r, edge < y ? 0 : -t * 2, r * 2, t * 2);
      p.restore();
    }
    c.fillRect(x - r * 0.9, y - t * 1.06, r * 1.7, 1.6 * k);
    c.fillRect(x - r * 0.8, y + t * 1.04, r * 1.72, 1.6 * k);
  }
  private rules(p: Pen, x: number, y: number, half: number, level: number, open: number, hot: string, s: number) {
    if (level < 1 || open <= 0) return;
    const n = Math.min(level, 6), len = Math.min((30 + n * 16) * s * open, Math.max(10 * s, 510 * p.k - half - (10 + n * 10) * s));
    p.path.start();
    for (const q of [-1, 1]) {
      const a = x + q * (half + 8 * s);
      p.path.move(a, y);
      p.path.to(a + q * len, y);
      for (let i = 0; i < n; i++) {
        const b = a + q * (len + (10 + i * 10) * s);
        p.path.move(b - q * 5 * s, y - 8 * s);
        p.path.to(b + q * 2 * s, y);
        p.path.to(b - q * 5 * s, y + 8 * s);
      }
    }
    p.ink(hot, 2.4, 2.4);
  }
  private sweep(p: Pen, x: number, base: number, w: number, h: number, now: number, alpha: number) {
    const { c } = p, q = (now * 0.9) % 1.6;
    if (q > 1) return;
    const at = x + q * w, g = c.createLinearGradient(at - h * 0.7, 0, at + h * 0.7, h * 0.3);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.globalCompositeOperation = 'overlay';
    c.globalAlpha = alpha;
    c.fillStyle = g;
    c.fillRect(x, base - h * 0.8, w, h * 0.86);
    c.globalCompositeOperation = 'source-over';
  }
  private who(p: Pen, d: Card, cx: number, y: number, t: number) {
    const s = p.k * t, target = d.points, step = Math.max(1, target / 14);
    this.points = Math.min(target, this.points + step);
    const pts = target > 0 ? `+${Math.round(this.points)}` : '', gap = d.vehicle ? 17 * s : 0;
    const vw = d.vehicle ? p.width(d.vehicle, 20 * t) : 0, pw = pts ? p.width(`+${target}`, 30 * t, 'head') + gap : 0;
    if (!vw && !pw) return y;
    const x = cx - (vw + pw) / 2;
    if (d.vehicle) p.text(d.vehicle, x, y, 20 * t, C.paper, -1, 'text', 3.6);
    if (pts) p.text(pts, x + vw + gap, y + 2 * s, 30 * t, C.signal, -1, 'head', 4);
    const full = vw + pw + 24 * s;
    p.back(cx - full / 2, y - 21 * s, full, 27 * s);
    return y + 23 * s;
  }
  private tags(p: Pen, d: Card, cx: number, y: number, t: number, age: number, alpha: number, hot: string) {
    const { c } = p, s = p.k * t, pad = 9 * s, gap = 8 * s, h = 21 * s, widths = d.tags.map((q) => p.width(q, 14 * t) + pad * 2);
    let x = cx - (widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)) / 2;
    d.tags.forEach((q, i) => {
      const w = widths[i], on = clamp((age - 0.34 - i * 0.11) / 0.1, 0, 1), z = this.still ? 1 : 1.7 - 0.7 * on * on;
      if (on > 0) {
        c.save();
        c.globalAlpha = alpha * on;
        c.translate(x + w / 2, y + h / 2);
        c.rotate((i % 2 ? 1 : -1) * 0.022);
        c.scale(z, z);
        c.fillStyle = hot;
        c.fillRect(-w / 2, -h / 2, w, h);
        c.strokeStyle = C.halo;
        c.lineWidth = 1.5 * s;
        c.strokeRect(-w / 2, -h / 2, w, h);
        p.text(q, 0, 5 * s, 14 * t, C.ink, 0, 'text', 0);
        p.restore();
      }
      x += w + gap;
    });
  }
  private pips(p: Pen, n: number, cx: number, y: number, t: number, now: number) {
    const { c } = p, s = p.k * t, step = 13 * s, left = NUKE_KILLS - n, text = left > 0 ? `${left} more for the nuclear bomber` : 'Nuclear bomber earned', tw = p.width(text, 14 * t), full = NUKE_KILLS * step + 8 * s + tw, alpha = c.globalAlpha;
    let x = cx - full / 2;
    for (let i = 0; i < NUKE_KILLS; i++, x += step) {
      const on = i < n;
      p.rect(x - s, y - s, 10 * s, 13 * s, C.halo);
      p.rect(x, y, 8 * s, 11 * s, on ? C.signal : 'rgba(240,234,219,.25)');
      if (i === n - 1 && !this.still) { c.globalAlpha = alpha * (0.55 + 0.45 * Math.cos(now * 10)); p.rect(x, y, 8 * s, 11 * s, '#ffffff'); c.globalAlpha = alpha; }
    }
    p.text(text, x + 8 * s, y + 10.5 * s, 14 * t, C.paper);
    p.back(cx - full / 2 - 9 * s, y - 5 * s, full + 18 * s, 21 * s);
  }
  private chip(p: Pen, fd: Feeds, top: number) {
    const n = fd.praise.chain, left = fd.praise.left(fd.clock);
    if (n < 1 || left <= 0) return 0;
    const { c, k, w } = p, bw = 92 * k, y = top + 14 * k, hot = heat(n), last = left < 0.25 && !this.still ? 0.6 + 0.4 * Math.cos(fd.clock * 16) : 1;
    c.globalAlpha = Math.min(1, left * 8) * last;
    p.text(`Next kill ${n + 1}×`, w / 2, y, 16 + Math.min(n, 5), hot, 0, 'head', 3.4);
    p.rect(w / 2 - bw / 2 - k, y + 6 * k, bw + 2 * k, 5 * k, C.halo);
    p.rect(w / 2 - (bw * left) / 2, y + 7 * k, bw * left, 3 * k, hot);
    p.back(w / 2 - bw / 2 - 8 * k, y - 18 * k, bw + 16 * k, 35 * k);
    c.globalAlpha = 1;
    return 34 * k;
  }
  private throwBits(d: Card, x: number, y: number, half: number, s: number) {
    const n = d.kind === 'capture' ? 14 : 16 + Math.min(d.level, 7) * 9;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, v = (120 + Math.random() * (220 + d.level * 40)) * s, life = 0.35 + Math.random() * 0.45;
      this.bits.push({ x: x + u * half, y: y + (Math.random() - 0.5) * 30 * s, vx: Math.cos(a) * v + u * 160 * s, vy: Math.sin(a) * v * 0.55 - 40 * s, life, max: life, size: (1.4 + Math.random() * 2.4) * s });
    }
  }
  private fly(p: Pen, dt: number, hot: string) {
    const { c, k } = p, keep: Bit[] = [];
    for (const b of this.bits) {
      if ((b.life -= dt) <= 0) continue;
      const slow = Math.exp(-3.2 * dt);
      b.vx *= slow;
      b.vy = b.vy * slow + 260 * k * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const q = b.life / b.max;
      c.globalAlpha = Math.min(1, q * 1.6);
      c.strokeStyle = q > 0.7 ? '#ffffff' : hot;
      c.lineWidth = b.size * (0.4 + 0.6 * q);
      c.beginPath();
      c.moveTo(b.x, b.y);
      c.lineTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03);
      c.stroke();
      keep.push(b);
    }
    this.bits = keep;
    c.globalAlpha = 1;
  }
}

export function stencil(p: Pen, text: string, px: number, color: string, level: number): Art {
  const d = p.dpr, probe = p.c, font = `800 ${px}px 'HD Stencil',sans-serif`;
  probe.save();
  probe.font = font;
  probe.letterSpacing = `${px * 0.02}px`;
  const w = probe.measureText(text).width;
  probe.restore();
  const pad = px * 0.16 + 4, rise = px * 0.86 + pad, h = px * 1.02 + pad * 2, cv = new OffscreenCanvas(Math.ceil((w + pad * 2) * d), Math.ceil(h * d)), c = cv.getContext('2d')!;
  c.scale(d, d);
  c.font = font;
  c.letterSpacing = `${px * 0.02}px`;
  c.lineJoin = 'round';
  if (level >= 0) {
    c.strokeStyle = 'rgba(8,11,9,.92)';
    c.lineWidth = px * 0.13;
    c.strokeText(text, pad, rise);
  }
  if (level >= 6) {
    const g = c.createLinearGradient(pad, 0, pad + w, px);
    ['#ffe14a', '#ff9a1f', '#ff62cf', '#c9a2ff', '#9dfff0'].forEach((q, i) => g.addColorStop(i / 4, q));
    c.fillStyle = g;
  } else c.fillStyle = color;
  c.fillText(text, pad, rise);
  if (level >= 0) {
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(8,11,9,.3)';
    let seed = text.length * 7919 + 13;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < w * 0.5; i++) { const r = px * 0.004 + rnd() ** 4 * px * 0.022; c.beginPath(); c.arc(pad + rnd() * w, rise - rnd() * px * 0.76, r, 0, 7); c.fill(); }
  }
  return { image: cv.transferToImageBitmap(), w, h: px, rise, pad };
}

export function drawStruck(p: Pen, f: HudFrame, fd: Feeds): void {
  const m = fd.struck, age = m ? fd.clock - m.at : 9;
  if (!m || age > 0.55 || f.view === 'bombcam' || f.view === 'nuke') return;
  const { c, k } = p, at = f.view === 'sight' || !f.bore.visible ? { x: p.w / 2, y: p.h / 2 } : f.bore, kill = m.how === 'kill', r = (kill ? 30 : 26) * k + (1 - smooth(0, 0.12, age)) * 14 * k, len = (kill ? 15 : m.how === 'hurt' ? 11 : 7) * k;
  c.globalAlpha = 1 - smooth(0.3, 0.55, age);
  p.path.start();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    p.path.move(at.x + sx * r * 0.707, at.y + sy * r * 0.707);
    p.path.to(at.x + sx * (r + len) * 0.707, at.y + sy * (r + len) * 0.707);
  }
  p.ink(kill ? C.signal : m.how === 'hurt' ? C.paper : C.dim, kill ? 3 : m.how === 'hurt' ? 2.2 : 1.4, 2);
  c.globalAlpha = 1;
}
