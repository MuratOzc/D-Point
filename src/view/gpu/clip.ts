/** Clips to whole pixels. With a soft edge the browser builds a program of its own for every kind of shape drawn inside, and the whole picture stands still for that. `scale` is pixels per unit. */
export function clipTo(c: CanvasRenderingContext2D, scale: number, x: number, y: number, w: number, h: number): void {
  const snap = (v: number) => Math.round(v * scale) / scale, x0 = snap(x), y0 = snap(y);
  c.beginPath();
  c.rect(x0, y0, snap(x + w) - x0, snap(y + h) - y0);
  c.clip();
}
