import { wrapPi } from '../../core/math.ts';

export interface Pose { x: number; z: number; yaw: number; }
export interface Arc { dir: 1 | -1; helm: number; }
interface Node extends Pose { cost: number; rank: number; from: Node | null; arc: Arc | null; }

export const ARC = 1.9;
const ARCS: Arc[] = [1, -1].flatMap((dir) => [0, 1, -1].map((helm) => ({ dir: dir as 1 | -1, helm })));
const BACK = 2.2, CHANGE = 3.5, WHEEL = 0.25, MOST = 900;
const key = (p: Pose) => (Math.round(p.x) + 4096) * 8192 * 32 + (Math.round(p.z) + 4096) * 32 + (Math.round((wrapPi(p.yaw) + Math.PI) / (Math.PI / 12)) % 24);

export function shunt(at: Pose, to: Pose, radius: number, free: (x: number, z: number, yaw: number) => boolean): Arc[] | null {
  const guess = (p: Pose) => Math.hypot(p.x - to.x, p.z - to.z) + Math.abs(wrapPi(p.yaw - to.yaw)) * radius * 0.4;
  const open: Node[] = [{ ...at, cost: 0, rank: guess(at), from: null, arc: null }], best = new Map<number, number>(), blocked = new Map<number, boolean>();
  for (let n = 0; n < MOST && open.length; n++) {
    let top = 0;
    for (let i = 1; i < open.length; i++) if (open[i].rank < open[top].rank) top = i;
    const p = open[top];
    open[top] = open[open.length - 1];
    open.pop();
    if (Math.hypot(p.x - to.x, p.z - to.z) < 3 && Math.abs(wrapPi(p.yaw - to.yaw)) < 0.7) {
      const out: Arc[] = [];
      for (let q: Node | null = p; q?.arc; q = q.from) out.unshift(q.arc);
      return out;
    }
    for (const arc of ARCS) {
      const turn = (arc.dir * arc.helm * ARC) / radius, yaw = p.yaw + turn, mid = p.yaw + turn / 2, x = p.x + Math.sin(mid) * ARC * arc.dir, z = p.z + Math.cos(mid) * ARC * arc.dir, next: Pose = { x, z, yaw }, k = key(next);
      const cost = p.cost + ARC * (arc.dir < 0 ? BACK : 1) + (p.arc && p.arc.dir !== arc.dir ? CHANGE : 0) + (p.arc && p.arc.helm !== arc.helm ? WHEEL : 0);
      if (cost >= (best.get(k) ?? Infinity)) continue;
      let shut = blocked.get(k);
      if (shut === undefined) blocked.set(k, (shut = !free(x, z, yaw)));
      if (shut) continue;
      best.set(k, cost);
      open.push({ ...next, cost, rank: cost + guess(next), from: p, arc });
    }
  }
  return null;
}
