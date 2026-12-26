import { memo } from 'react';
import type { VehicleDef } from '../core/types/vehicles.ts';
import type { VehicleId } from '../core/types/ids.ts';

interface Shape { box: string; d: string; wheels: { x: number; r: number; y: number }[]; }
const cache = new Map<VehicleId, Shape>();
const n = (v: number) => v.toFixed(3);

export function shape(def: VehicleDef): Shape {
  const old = cache.get(def.id);
  if (old) return old;
  const polys: [number, number][][] = [];
  const add = (p: [number, number][]) => {
    let a = 0;
    p.forEach((q, i) => { const r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; });
    if (Math.abs(a) > 1e-4) polys.push(a < 0 ? [...p].reverse() : p);
  };
  for (const pl of def.plates) {
    let oy = 0, oz = 0;
    if (def.kind === 'ground' && pl.group !== 'hull') { oy += def.turret.pivot[1]; oz += def.turret.pivot[2]; }
    if (def.kind === 'ground' && pl.group === 'gun') { oy += def.gun.pivot[1]; oz += def.gun.pivot[2]; }
    add(pl.verts.map((v) => [v[2] + oz, -(v[1] + oy)]));
  }
  const wheels: Shape['wheels'] = [];
  if (def.kind === 'ground') {
    const z = def.turret.pivot[2] + def.gun.pivot[2], y = -(def.turret.pivot[1] + def.gun.pivot[1]), r = Math.max(def.gun.barrelRadius * 1.1, 0.07), end = z + def.gun.barrelLength, t = def.running;
    add([[z, y - r], [end, y - r * 0.8], [end, y + r * 0.8], [z, y + r]]);
    const half = t.contactLength / 2, wr = t.wheelRadius;
    if (def.airscrew) {
      const screw = def.modules.find((m) => m.type === 'transmission')!.center, engine = def.modules.find((m) => m.type === 'engine')!, [, ey, ez] = engine.center, R = def.airscrew.diameterM / 2, e = engine.size[1] / 2;
      add([[screw[2] - 0.05, -(screw[1] + R)], [screw[2] + 0.04, -(screw[1] + R)], [screw[2] + 0.06, -screw[1]], [screw[2] + 0.04, -(screw[1] - R)], [screw[2] - 0.05, -(screw[1] - R)], [screw[2] - 0.07, -screw[1]]]);
      add([[ez - 0.15, -(ey + e)], [ez + 0.12, -(ey + e)], [ez + 0.16, -(ey + e * 0.4)], [ez + 0.16, -(ey - e * 0.4)], [ez + 0.12, -(ey - e)], [ez - 0.15, -(ey - e)], [screw[2], -(ey - 0.09)], [screw[2], -(ey + 0.09)]]);
      for (const m of [half, -half]) add([[m - 0.05, -1.3], [m + 0.05, -1.3], [m + 0.05, -0.3], [m - 0.05, -0.3]]);
      add([[ez + 0.1, -(ey - 0.1)], [ez + 0.9, -(ey - 0.35)], [ez + 0.9, -(ey + 0.12)], [ez + 0.1, -(ey + 0.2)]]);
    }
    if (def.skis) for (const m of [half, -half]) {
      add([[m - 1.1, -0.1], [m - 0.7, 0], [m + 0.75, 0], [m + 1.4, -0.24], [m + 1.38, -0.28], [m + 0.75, -0.06], [m - 0.7, -0.06], [m - 1.1, -0.14]]);
      add([[m - 0.3, -0.05], [m + 0.3, -0.05], [m + 0.05, -0.42], [m - 0.05, -0.42]]);
    } else if (!def.wheeled && !def.glides) {
      const top = -Math.max(wr * 2.05, t.clearance * 1.7), front = Math.min(half + wr * 1.9, def.dims[2] / 2), h = -top;
      add([[-half, 0], [half, 0], [front, -h * 0.45], [front, -h * 0.85], [front - h * 0.2, top], [-front + h * 0.2, top], [-front, -h * 0.85], [-front, -h * 0.45]]);
    }
    if (!def.skis && !def.glides) for (let i = 0; i < t.wheelCount; i++) wheels.push({ x: -half + (t.wheelCount > 1 ? (i / (t.wheelCount - 1)) * t.contactLength : half), r: wr, y: -wr });
  }
  if (def.kind === 'air' && def.rotor) {
    const { hub, radius, coaxial = 0, tail, wheels: [main, single] } = def.rotor, belly = -0.6, rim = (x: number, y: number, r: number): [number, number][] => Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; });
    for (const up of coaxial ? [0, coaxial] : [0]) for (const s of [-1, 1]) add([[hub[2], -(hub[1] + up) - 0.09], [hub[2] + s * radius, -(hub[1] + up) - 0.16], [hub[2] + s * radius, -(hub[1] + up) - 0.06], [hub[2], -(hub[1] + up) + 0.09]]);
    add([[hub[2] - 0.2, 0], [hub[2] + 0.2, 0], [hub[2] + 0.12, -(hub[1] + coaxial)], [hub[2] - 0.12, -(hub[1] + coaxial)]]);
    const dome = def.modules.find((m) => m.type === 'radar' && m.center[1] > hub[1]);
    if (dome) {
      const [, y, z] = dome.center, w = dome.size[2] / 2, h = dome.size[1] / 2;
      add([[z - w, -y], [z - w * 0.8, -y - h], [z + w * 0.8, -y - h], [z + w, -y], [z + w * 0.8, -y + h], [z - w * 0.8, -y + h]]);
      add([[z - 0.12, -y], [z + 0.12, -y], [z + 0.12, -hub[1]], [z - 0.12, -hub[1]]]);
    }
    if (tail) for (const a of [0.6, 0.6 + Math.PI / 2]) {
      const c = Math.cos(a), s = Math.sin(a), w = 0.12, [, y, z] = tail.hub, r = tail.radius;
      add([[z + c * r - s * w, -y + s * r + c * w], [z + c * r + s * w, -y + s * r - c * w], [z - c * r + s * w, -y - s * r - c * w], [z - c * r - s * w, -y - s * r + c * w]]);
    }
    for (const [at, r] of [[main, 0.42], [single, 0.24]] as const) {
      const z = at[2], y = -at[1] - r;
      add(rim(z, y, r));
      add([[z - 0.08, y], [z + 0.08, y], [z + 0.3, -belly], [z + 0.05, -belly]]);
    }
  }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of polys) for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (def.kind === 'ground' && def.wheeled) y1 = Math.max(y1, 0);
  const s: Shape = { box: `${n(x0 - 0.05)} ${n(y0 - 0.05)} ${n(x1 - x0 + 0.1)} ${n(y1 - y0 + 0.1)}`, d: polys.map((p) => `M${p.map((q) => `${n(q[0])} ${n(q[1])}`).join('L')}Z`).join(''), wheels };
  cache.set(def.id, s);
  return s;
}
export const Silhouette = memo(function Silhouette({ def, className = '' }: { def: VehicleDef; className?: string }) {
  const s = shape(def);
  return (
    <svg className={`sil ${className}`} viewBox={s.box} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <path d={s.d} fill="currentColor" />
      {s.wheels.map((w, i) => (def.kind === 'ground' && def.wheeled ? <circle key={i} cx={w.x} cy={w.y} r={w.r} fill="currentColor" /> : <circle key={i} cx={w.x} cy={w.y} r={w.r * 0.8} fill="none" stroke="var(--cut)" strokeWidth="0.06" />))}
    </svg>
  );
});
