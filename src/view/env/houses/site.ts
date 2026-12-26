import type { V3 } from '../../../core/types/ids.ts';
import type { BuildingShape, Cell, Opening } from '../../../world/structures/types.ts';
import { INDOORS, LOST, Shell } from './shell.ts';

export type Detail = 'broken' | 'whole' | 'far';
const OPEN_HOLES: ReadonlySet<Opening['kind']> = new Set<Opening['kind']>(['open', 'openarch', 'passage', 'archway', 'hangar']);

export class Site {
  readonly k = new Shell();
  readonly shape: BuildingShape;
  readonly detail: Detail;
  readonly fine: boolean;
  readonly jagged: boolean;
  readonly lean: boolean;
  readonly clean: boolean;
  readonly closed: boolean;
  readonly step: number;
  readonly cells: { id: number; cell: Cell }[];
  constructor(shape: BuildingShape, detail: Detail, step = 1, lean = false, clean = false) {
    this.shape = shape;
    this.detail = detail;
    this.fine = detail !== 'far';
    this.jagged = detail === 'broken';
    this.lean = lean;
    this.clean = clean;
    const hasRoof = shape.planes.some((p) => p.ridge || p.in0 + p.in1 > p.length - 0.35) || shape.cells.some((c) => c.form.t === 'floor' && c.form.deck);
    this.closed = clean && !shape.open && shape.lost.length === 0 && hasRoof && shape.planes.every((p) => p.cover !== 'glass') && !shape.walls.some((w) => !w.inner && w.openings.some((op) => OPEN_HOLES.has(op.kind)));
    this.step = step;
    this.cells = [...shape.cells.map((cell, id) => ({ id, cell })), ...shape.lost.map((cell) => ({ id: LOST, cell }))];
  }
  indoors(own: number, [x, y, z]: V3) {
    const above = this.cells.flatMap(({ id, cell: { form: f } }) => {
      if (id === LOST) return [];
      if (f.t === 'floor') return f.y > y + 0.5 && x > f.x0 - 0.01 && x < f.x1 + 0.01 && z > f.z0 - 0.01 && z < f.z1 + 0.01 ? [{ id, y: f.y }] : [];
      if (f.t !== 'roof') return [];
      const p = this.shape.planes[f.plane], dx = x - p.o[0], dz = z - p.o[2], q = -(dx * p.n[0] + dz * p.n[1]) / Math.max(p.run, 0.05), s = (dx * p.u[0] + dz * p.u[1] - p.in0 * q) / Math.max(p.length - (p.in0 + p.in1) * q, 0.05), at = p.o[1] + p.rise * q;
      return at > y + 0.5 && q > f.q0 - 0.01 && q < f.q1 + 0.01 && s > f.f0 - 0.01 && s < f.f1 + 0.01 ? [{ id, y: at }] : [];
    }).sort((a, b) => a.y - b.y);
    return above.length ? this.k.pen(own, INDOORS, above[above.length - 1].id, above[0].id) : this.k.pen(own);
  }
}
