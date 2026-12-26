import type { MapProp } from '../types.ts';
import type { PropGrid } from './proptree.ts';

type Place = Pick<MapProp, 'x' | 'y' | 'z' | 'yaw' | 'lean'>;

export class ShovedProps {
  private readonly from = new Map<MapProp, Place>();
  private readonly grid: PropGrid;
  constructor(grid: PropGrid) { this.grid = grid; }
  move(p: MapProp, to: Place & Pick<MapProp, 'tip'>) {
    if (!this.from.has(p)) this.from.set(p, { x: p.x, y: p.y, z: p.z, yaw: p.yaw, lean: p.lean });
    Object.assign(p, to);
    this.grid.move(p);
  }
  origin(p: MapProp): MapProp { return { ...p, ...this.from.get(p), ...(this.from.has(p) ? { tip: undefined } : {}) }; }
  strayed(p: MapProp, x: number, z: number) { const from = this.from.get(p) ?? p; return Math.hypot(x - from.x, z - from.z); }
  restore() {
    for (const [p, from] of this.from) { Object.assign(p, from, { tip: undefined }); this.grid.move(p); }
    this.from.clear();
  }
}
