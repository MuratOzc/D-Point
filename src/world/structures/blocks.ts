import type { V3 } from '../../core/types/ids.ts';
import type { Draft, Sup } from './draft.ts';
import type { BlockSpec } from './types.ts';

export function addBlock(d: Draft, b: BlockSpec, building = '') {
  const n = Math.max(1, b.cuts ?? 1), [x, y, z] = b.at, [w, h, l] = b.size, mat = b.mat ?? (b.look === 'column' || b.look === 'box' ? 'concrete' : b.look === 'sandbags' ? 'adobe' : b.look === 'tank' || b.look === 'pipe' || b.look === 'lattice' || b.look === 'rail' ? 'sheet' : 'timber'), yaw = b.yaw ?? 0;
  let under = -1, best = Infinity;
  const held = b.on ? [] : y > 0.3 ? d.carriers([x, y + h / n / 2, z], [w / 2, h / n / 2, l / 2], yaw, y) : null;
  if (held?.length === 0) d.cells.forEach((q, i) => {
    if (!q.name.startsWith(b.on ?? '')) return;
    const cs = Math.cos(q.yaw), sn = Math.sin(q.yaw), dx = x - q.c[0], dz = z - q.c[2], far = Math.hypot(Math.max(0, Math.abs(dx * cs - dz * sn) - q.h[0]), Math.max(0, Math.abs(y + h / 2 - q.c[1]) - q.h[1]), Math.max(0, Math.abs(dx * sn + dz * cs) - q.h[2]));
    if (far < best) { best = far; under = i; }
  });
  if (b.on && under < 0) throw new Error(`${building}: no block ${b.on}`);
  for (let i = 0; i < n; i++) {
    const c: V3 = [x, y + (h * (i + 0.5)) / n, z], half: V3 = [w / 2, h / n / 2, l / 2], sup: Sup = under >= 0 ? [[under, 1]] : held ?? [];
    under = d.add(`${b.name ?? b.look}${d.cells.length}`, b.look === 'column' || b.look === 'lattice' || b.look === 'beam' ? 'frame' : 'wall', mat, c, half, sup, { t: 'block', look: b.look, size: [w, h / n, l], tint: b.tint ?? null, first: i === 0, last: i === n - 1 },
      { yaw, slope: b.slope, solid: b.solid ?? (b.look !== 'rail' && b.look !== 'awning' && b.look !== 'sail'), crushT: b.crushT ?? (b.look === 'lattice' ? 22 : undefined), ...(b.look === 'lattice' ? { massT: (h / n) * 0.12, hp: 6 } : b.look === 'tank' ? { massT: ((w * l * h) / n) * 0.05 } : {}) });
    if (b.hp !== undefined) d.cells[under].hp = b.hp;
  }
}
