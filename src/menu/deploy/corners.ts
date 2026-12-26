export interface Spot { x: number; y: number; }
export interface Box { x: number; y: number; w: number; h: number; }

export const onEdge = (b: Box, p: Spot): Spot => ({ x: Math.min(b.x + b.w, Math.max(b.x, p.x)), y: Math.min(b.y + b.h, Math.max(b.y, p.y)) });
const turn = (a: Spot, b: Spot, c: Spot) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const cross = (a: Spot, b: Spot, c: Spot, d: Spot) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;
const over = (a: Spot, b: Spot, r: Box) => {
  const [p, q, s, t] = [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
  return cross(a, b, p, s) || cross(a, b, q, t);
};
const CLASH = 4000;

export function assign(points: readonly Spot[], corners: readonly Box[], free: readonly number[], fixed?: readonly number[]): { places: number[]; cost: number } {
  let best = { places: [] as number[], cost: Infinity };
  const rate = (places: readonly number[]) => {
    const from = points.map((p, i) => onEdge(corners[places[i]], p));
    let cost = 0;
    points.forEach((p, i) => {
      cost += Math.hypot(p.x - from[i].x, p.y - from[i].y);
      for (let j = 0; j < points.length; j++) if (j !== i) cost += (j > i && cross(p, from[i], points[j], from[j]) ? CLASH : 0) + (over(p, from[i], corners[places[j]]) ? CLASH : 0);
    });
    return cost;
  };
  if (fixed) return { places: [...fixed], cost: rate(fixed) };
  const go = (places: number[]) => {
    if (places.length === points.length) { const cost = rate(places); if (cost < best.cost) best = { places: [...places], cost }; return; }
    for (const c of free) if (!places.includes(c)) go([...places, c]);
  };
  go([]);
  return best;
}
