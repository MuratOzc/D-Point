import { dropAngle } from '../../battle/ballistics.ts';
import type { ShellDef, WeaponDef } from '../../core/types/weapons.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState, WeaponState } from '../../core/types/state.ts';

export interface RangeMark { m: number; y: number; major: 0 | 1 | 2; label: boolean; }

export function holdPx(shell: ShellDef, rangeM: number, zeroM: number, pxPerMrad: number): number {
  const a = dropAngle(shell, rangeM) - (zeroM > 0 ? dropAngle(shell, zeroM) : 0);
  return Math.tan(a) * 1000 * pxPerMrad;
}
export const hasLadder = (s: ShellDef): boolean => !s.motor && s.guidance?.kind === undefined && s.velocity > 100;

const MAX_M = 4000;
const MAX_DROP = 0.16;
const ys = new Float64Array(MAX_M / 100 + 1);

export function rangeMarks(out: RangeMark[], shell: ShellDef, zeroM: number, pxPerMrad: number, yMin: number, yMax: number, tickGap: number, labelGap: number): RangeMark[] {
  out.length = 0;
  let n = 0;
  for (let i = 0; i < ys.length; i++) {
    const d = dropAngle(shell, i * 100);
    if (i && (d > MAX_DROP || d <= dropAngle(shell, (i - 1) * 100))) break;
    ys[i] = holdPx(shell, i * 100, zeroM, pxPerMrad);
    n = i;
  }
  const push = (i: number, major: 0 | 1 | 2, label: boolean) => {
    const y = ys[i];
    if (y >= yMin && y <= yMax) out.push({ m: i * 100, y, major, label });
  };
  let stride = 10;
  while (stride * 2 <= n && ys[stride * 2] - ys[stride] < labelGap) stride *= 2;
  for (let k = 0; k <= n; k += 10) {
    const thousand = ys[k];
    if (k) push(k, 2, k % stride === 0);
    const mid = k + 5, next = k + 10;
    const midOk = mid <= n && ys[mid] - thousand >= tickGap && (next > n || ys[next] - ys[mid] >= tickGap);
    if (!midOk) continue;
    push(mid, 1, stride === 10 && ys[mid] - thousand >= labelGap && (next > n || ys[next] - ys[mid] >= labelGap));
    for (const a of [k, mid]) {
      const step = a + 1 <= n ? ys[a + 1] - ys[a] : 0;
      if (step < tickGap) continue;
      for (let i = a + 1; i < a + 5 && i <= n; i++) push(i, 0, step >= labelGap);
    }
  }
  return out;
}

export interface Active { w: WeaponDef; s: WeaponState; shell: ShellDef; next: ShellDef | null; }
export function activeWeapon(v: VehicleState, def: VehicleDef): Active | null {
  const w = def.weapons[v.activeWeapon], s = v.weapons[v.activeWeapon];
  const shell = w?.ammo[s?.loaded ?? 0]?.shell;
  return w && s && shell ? { w, s, shell, next: s.next !== s.loaded ? w.ammo[s.next]?.shell ?? null : null } : null;
}
export function milStep(pxPerMrad: number, minPx: number): number {
  for (const s of [1, 2, 5, 10, 20, 50]) if (s * pxPerMrad >= minPx) return s;
  return 100;
}
