type Ctx = CanvasRenderingContext2D;
interface Part { steps: number[][]; x: number; y: number; x0: number; y0: number; x1: number; y1: number; }
interface Picture { image: ImageBitmap; dx: number; dy: number; w: number; h: number; seen: number; }
type Paint = (c: Ctx) => void;
type Box = readonly [number, number, number, number];

const SWEEP = 90, PHASES = 4, FINE = 8;

const run = (c: Ctx, steps: readonly number[][], ox: number, oy: number) => {
  c.beginPath();
  steps.forEach((s, i) => {
    if (!s.length) c.closePath();
    else if (s.length > 2) c.arc(s[0] - ox, s[1] - oy, s[2], s[3], s[4]);
    else if (i) c.lineTo(s[0] - ox, s[1] - oy);
    else c.moveTo(s[0] - ox, s[1] - oy);
  });
};

/** A path with a corner or a second part, a dash or a round clip on a large canvas makes the browser keep a surface of 100 MB for it. Lines, rectangles and arcs go straight on; the rest is drawn on a small picture. */
export class Outline {
  scale = 1;
  private readonly c: Ctx;
  private readonly pictures = new Map<string, Picture>();
  private parts: Part[] = [];
  private readonly lines: number[] = [];
  private readonly arcs: number[] = [];
  private state: 'none' | 'moved' | 'line' | 'part' = 'none';
  private px = 0;
  private py = 0;
  private ox = 0;
  private oy = 0;
  private cos = 1;
  private sin = 0;
  private now = 0;

  constructor(c: Ctx) { this.c = c; }
  forget() { for (const p of this.pictures.values()) p.image.close(); this.pictures.clear(); }

  start(x = 0, y = 0, turn = 0) {
    this.parts.length = this.lines.length = this.arcs.length = 0;
    this.state = 'none';
    this.ox = x;
    this.oy = y;
    this.cos = turn ? Math.cos(turn) : 1;
    this.sin = turn ? Math.sin(turn) : 0;
  }
  move(x: number, y: number) {
    this.px = this.ox + x * this.cos - y * this.sin;
    this.py = this.oy + x * this.sin + y * this.cos;
    this.state = 'moved';
  }
  to(mx: number, my: number) {
    const x = this.ox + mx * this.cos - my * this.sin, y = this.oy + mx * this.sin + my * this.cos, { lines } = this;
    if (this.state === 'moved') { lines.push(this.px, this.py, x, y); this.state = 'line'; return; }
    if (this.state === 'line') { const n = lines.length - 4; this.open(lines[n], lines[n + 1]).steps.push([lines[n + 2], lines[n + 3]]); this.grow(lines[n + 2], lines[n + 3], 0); lines.length = n; }
    this.parts.at(-1)!.steps.push([x, y]);
    this.grow(x, y, 0);
  }
  bow(x: number, y: number, r: number, a0: number, a1: number) {
    if (this.state === 'moved') this.open(this.px, this.py);
    if (this.state !== 'part') { this.arcs.push(x, y, r, a0, a1); return; }
    this.parts.at(-1)!.steps.push([x, y, r, a0, a1]);
    this.grow(x, y, r);
  }
  /** Begins a part with an arc that goes on into lines. */
  bend(x: number, y: number, r: number, a0: number, a1: number) { this.move(x + Math.cos(a0) * r, y + Math.sin(a0) * r); this.bow(x, y, r, a0, a1); }
  close() { this.parts.at(-1)!.steps.push([]); this.state = 'none'; }
  private open(x: number, y: number): Part {
    const p = { steps: [[x, y]], x, y, x0: x, y0: y, x1: x, y1: y };
    this.parts.push(p);
    this.state = 'part';
    return p;
  }
  private grow(x: number, y: number, r: number) {
    const p = this.parts.at(-1)!;
    p.x0 = Math.min(p.x0, x - r); p.x1 = Math.max(p.x1, x + r);
    p.y0 = Math.min(p.y0, y - r); p.y1 = Math.max(p.y1, y + r);
  }

  stroke(style: string, width: number) {
    const { c, lines: l, arcs: a } = this, half = width / 2;
    c.strokeStyle = c.fillStyle = style;
    c.lineWidth = width;
    for (let i = 0; i < l.length; i += 4) {
      const x = l[i], y = l[i + 1], u = l[i + 2], v = l[i + 3];
      if (x === u) c.fillRect(x - half, y, width, v - y);
      else if (y === v) c.fillRect(x, y - half, u - x, width);
      else { c.beginPath(); c.moveTo(x, y); c.lineTo(u, v); c.stroke(); }
    }
    for (let i = 0; i < a.length; i += 5) { c.beginPath(); c.arc(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); c.stroke(); }
    for (const p of this.parts) this.part(p, `s${style}${width.toFixed(2)}`, width, (q) => { q.strokeStyle = style; q.lineWidth = width; q.stroke(); });
  }
  fill(style: string) {
    const { c, arcs: a } = this;
    c.fillStyle = style;
    for (let i = 0; i < a.length; i += 5) { c.beginPath(); c.arc(a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4]); c.fill(); }
    for (const p of this.parts) this.part(p, `f${style}`, 0, (q) => { q.fillStyle = style; q.fill(); });
  }
  private part(p: Part, ink: string, width: number, paint: Paint) {
    const f = this.scale * FINE;
    let key = ink;
    for (const s of p.steps) { key += '|'; for (let i = 0; i < s.length; i++) key += `${i > 2 ? s[i].toFixed(3) : Math.round((i < 2 ? s[i] - (i ? p.y : p.x) : s[i]) * f)},`; }
    this.paste(key, p.x, p.y, [p.x0 - p.x - width, p.y0 - p.y - width, p.x1 - p.x + width, p.y1 - p.y + width], [(c) => { run(c, p.steps, p.x, p.y); paint(c); }], 1);
  }

  /** A drawing that keeps its shape while it moves. `box` is the reach around x, y; the same key must always mean the same drawing. */
  stamp(key: string, x: number, y: number, box: Box, ...layers: Paint[]) { this.paste(key, x, y, box, layers, PHASES); }
  /** The same for one that stays in its place, or is large. */
  fixed(key: string, x: number, y: number, box: Box, ...layers: Paint[]) { this.paste(key, x, y, box, layers, 1); }
  private paste(key: string, x: number, y: number, box: Box, layers: readonly Paint[], phases: number) {
    const { c, scale: d } = this, px = Math.round(x * d * PHASES), py = Math.round(y * d * PHASES), fx = ((px % PHASES) + PHASES) % PHASES, fy = ((py % PHASES) + PHASES) % PHASES, id = phases > 1 ? key : `${fx}:${fy}:${key}`;
    let p = this.pictures.get(id);
    const whole = layers.length > 1 && c.globalAlpha === 1;
    if (!p) {
      const rows = layers.length > 1 ? [...layers, (q: Ctx) => { for (const paint of layers) { q.save(); paint(q); q.restore(); } }] : layers;
      const dx = Math.floor(box[0] * d) - 1, dy = Math.floor(box[1] * d) - 1, w = Math.ceil(box[2] * d) + 2 - dx, h = Math.ceil(box[3] * d) + 2 - dy, cv = new OffscreenCanvas(w * phases, h * phases * rows.length), q = cv.getContext('2d') as unknown as Ctx;
      for (let i = 0; i < phases; i++) for (let j = 0; j < phases; j++) rows.forEach((paint, n) => {
        q.save();
        q.setTransform(d, 0, 0, d, i * w - dx + (phases > 1 ? i : fx) / PHASES, (n * phases + j) * h - dy + (phases > 1 ? j : fy) / PHASES);
        q.lineJoin = 'round';
        paint(q);
        q.restore();
      });
      p = { image: cv.transferToImageBitmap(), dx, dy, w, h, seen: 0 };
      this.pictures.set(id, p);
    }
    p.seen = this.now;
    const col = phases > 1 ? fx : 0, row = phases > 1 ? fy : 0;
    for (let n = whole ? layers.length : 0, end = whole ? n + 1 : layers.length; n < end; n++) c.drawImage(p.image, col * p.w, (n * phases + row) * p.h, p.w, p.h, ((px - fx) / PHASES + p.dx) / d, ((py - fy) / PHASES + p.dy) / d, p.w / d, p.h / d);
  }
  tick() {
    if (++this.now % SWEEP) return;
    for (const [id, p] of this.pictures) if (this.now - p.seen > SWEEP) { p.image.close(); this.pictures.delete(id); }
  }

  /** `x` to `x1` in strokes of `on` with gaps of `off`, `from` along the pattern. Gives back where in the pattern it ends. */
  dashes(x0: number, y0: number, x1: number, y1: number, on: number, off: number, from = 0): number {
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / (len || 1), uy = (y1 - y0) / (len || 1), turn = on + off;
    for (let s = -from; s < len; s += turn) { const a = Math.max(0, s), b = Math.min(len, s + on); if (b > a) { this.move(x0 + ux * a, y0 + uy * a); this.to(x0 + ux * b, y0 + uy * b); } }
    return (from + len) % turn;
  }
  dashedArc(x: number, y: number, r: number, a0: number, a1: number, on: number, off: number, from = 0): number {
    const len = r * (a1 - a0), turn = on + off;
    for (let s = -from; s < len; s += turn) { const a = Math.max(0, s), b = Math.min(len, s + on); if (b > a) this.bow(x, y, r, a0 + a / r, a0 + b / r); }
    return (from + len) % turn;
  }
}
