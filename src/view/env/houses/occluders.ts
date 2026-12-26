import { clamp } from '../../../core/math.ts';
import type { Building } from '../../../world/structures/types.ts';
import { occlusion } from '../../gpu/occlusion.ts';
import type { OccluderBox, OccluderWall } from '../../gpu/occluderShapes.ts';

const OPEN_HOLES = new Set(['open', 'openarch', 'passage', 'archway', 'hangar']);
interface Span { s0: number; s1: number; y0: number; y1: number; cells: number[]; }

export class HouseOccluders {
  private readonly boxes: OccluderBox[][] = [];
  private readonly walls = new Map<number, OccluderWall[]>();
  constructor(houses: readonly { b: Building; base: number }[]) {
    const allOcc: OccluderBox[] = [], allWalls: OccluderWall[] = [];
    for (let i = 0; i < houses.length; i++) {
      const { b, base: hBase } = houses[i], sh = b.shape, list: OccluderBox[] = [];
      this.boxes.push(list);
      let boxed = false;
      if (!sh.open && sh.lost.length === 0) {
        let hasOpen = false, minEaves = Infinity;
        for (const w of sh.walls) {
          if (w.inner) continue;
          const top = w.levels[w.levels.length - 1] ?? 0;
          if (top > 0 && top < minEaves) minEaves = top;
          for (const op of w.openings) if (OPEN_HOLES.has(op.kind)) { hasOpen = true; break; }
          if (hasOpen) break;
        }
        if (!hasOpen && Number.isFinite(minEaves) && minEaves >= 4.5) {
          for (const g of sh.grounds) {
            if (g.round > 0) continue;
            const hw = g.w * 0.5 - 0.65, hd = g.d * 0.5 - 0.65;
            if (hw < 1.5 || hd < 1.5) continue;
            const cx = b.x + g.x * b.c + g.z * b.s, cz = b.z - g.x * b.s + g.z * b.c;
            const box: OccluderBox = {
              cx, cz, y0: b.y - 2.0, y1: b.y + minEaves - 0.8,
              ax: b.c * hw, az: -b.s * hw,
              bx: b.s * hd, bz: b.c * hd,
              r: Math.hypot(hw, hd), alive: true,
            };
            list.push(box);
            allOcc.push(box);
            boxed = true;
          }
        }
      }
      if (boxed) continue;
      const byWall = new Map<number, Span[]>();
      for (let ci = 0; ci < sh.cells.length; ci++) {
        const f = sh.cells[ci].form;
        if (f.t !== 'panel') continue;
        const w = sh.walls[f.wall];
        if (!w || w.bend !== 0 || w.lean !== 0) continue;
        const q = f.quad, s0 = Math.max(w.trim, q[0], q[6]), s1 = Math.min(w.length - w.trim, q[2], q[4]), y0 = Math.max(q[1], q[3]), y1 = Math.min(q[5], q[7]);
        if (s1 - s0 < 0.4 || y1 - y0 < 0.4) continue;
        const ops = w.openings.filter((op) => op.s1 + 0.3 > s0 && op.s0 - 0.3 < s1 && op.y1 + 0.3 > y0 && op.y0 - 0.3 < y1);
        let arr = byWall.get(f.wall);
        if (!arr) byWall.set(f.wall, arr = []);
        if (!ops.length) {
          arr.push({ s0, s1, y0, y1, cells: [ci] });
        } else {
          const xs = [...new Set([s0, s1, ...ops.flatMap((op) => [clamp(op.s0 - 0.3, s0, s1), clamp(op.s1 + 0.3, s0, s1)])])].sort((a, b2) => a - b2);
          for (let xi = 0; xi < xs.length - 1; xi++) {
            const xa = xs[xi]!, xb = xs[xi + 1]!, xm = (xa + xb) * 0.5;
            if (xb - xa < 0.4) continue;
            const cut = ops.filter((op) => xm > op.s0 - 0.3 && xm < op.s1 + 0.3).sort((a, b2) => a.y0 - b2.y0);
            let cy = y0;
            for (const op of cut) {
              const top = Math.min(op.y0 - 0.3, y1);
              if (top - cy >= 0.4) arr.push({ s0: xa, s1: xb, y0: cy, y1: top, cells: [ci] });
              cy = Math.max(cy, op.y1 + 0.3);
            }
            if (y1 - cy >= 0.4) arr.push({ s0: xa, s1: xb, y0: cy, y1, cells: [ci] });
          }
        }
      }
      for (const [wi, spans] of byWall) {
        const w = sh.walls[wi];
        spans.sort((a, b2) => (Math.abs(a.y0 - b2.y0) > 0.02 ? a.y0 - b2.y0 : a.s0 - b2.s0));
        const horiz: Span[] = [];
        for (const sp of spans) {
          const last = horiz[horiz.length - 1];
          if (last && Math.abs(last.y0 - sp.y0) < 0.02 && Math.abs(last.y1 - sp.y1) < 0.02 && Math.abs(last.s1 - sp.s0) < 0.05) {
            last.s1 = sp.s1;
            last.cells.push(...sp.cells);
          } else horiz.push(sp);
        }
        horiz.sort((a, b2) => (Math.abs(a.s0 - b2.s0) > 0.02 ? a.s0 - b2.s0 : a.y0 - b2.y0));
        const merged: Span[] = [];
        for (const sp of horiz) {
          const last = merged[merged.length - 1];
          if (last && Math.abs(last.s0 - sp.s0) < 0.02 && Math.abs(last.s1 - sp.s1) < 0.02 && Math.abs(last.y1 - sp.y0) < 0.05) {
            last.y1 = sp.y1;
            last.cells.push(...sp.cells);
          } else merged.push(sp);
        }
        const d = w.thick * 0.5;
        for (const sp of merged) {
          const ms0 = sp.s0 + 0.45, ms1 = sp.s1 - 0.45, my0 = sp.y0 <= 0.1 ? sp.y0 - 0.5 : sp.y0 + 0.25, my1 = sp.y1 - 0.45;
          if (ms1 - ms0 < 1.6 || my1 - my0 < 1.8) continue;
          const laX = w.o[0] + w.u[0] * ms0 - w.n[0] * d, laZ = w.o[1] + w.u[1] * ms0 - w.n[1] * d;
          const lbX = w.o[0] + w.u[0] * ms1 - w.n[0] * d, lbZ = w.o[1] + w.u[1] * ms1 - w.n[1] * d;
          const ax = b.x + laX * b.c + laZ * b.s, az = b.z - laX * b.s + laZ * b.c;
          const bx = b.x + lbX * b.c + lbZ * b.s, bz = b.z - lbX * b.s + lbZ * b.c;
          const wall: OccluderWall = {
            ax, az, bx, bz, cx: (ax + bx) * 0.5, cz: (az + bz) * 0.5,
            y0: b.y + my0, y1: b.y + my1, r: (ms1 - ms0) * 0.5, alive: true,
          };
          allWalls.push(wall);
          for (const ci of sp.cells) {
            const key = hBase + ci;
            let wl = this.walls.get(key);
            if (!wl) this.walls.set(key, wl = []);
            wl.push(wall);
          }
        }
      }
    }
    occlusion.setBoxes(allOcc);
    occlusion.setWalls(allWalls);
  }
  openHouse(house: number) {
    const boxes = this.boxes[house];
    if (boxes?.length) { for (const o of boxes) o.alive = false; occlusion.dirty(); }
  }
  openCell(cell: number) {
    const walls = this.walls.get(cell);
    if (walls?.length) { for (const o of walls) o.alive = false; this.walls.delete(cell); occlusion.dirty(); }
  }
  dispose() {
    occlusion.setBoxes([]);
    occlusion.setWalls([]);
  }
}
