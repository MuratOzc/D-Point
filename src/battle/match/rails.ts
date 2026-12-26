import type { ControlInput } from '../../core/types/input.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import type { WeaponState } from '../../core/types/state.ts';
import { emit, kmh, type Core, type VehRt } from './core.ts';

const STILL_KMH = 1.5, CLIMB_OUT_S = 1.2;

export function hangRockets(c: Core, rt: VehRt, i: number, w: WeaponDef, st: WeaponState, input: ControlInput, dt: number): void {
  const { v, def } = rt, hanging = st.reload > 0 && st.reloadTotal === w.byHandS;
  const man = def.crew.findIndex((m) => m.role === 'gunner'), free = kmh(v) < STILL_KMH && v.crew[man].hp > 0 && v.repair.kind === 'none' && v.fire <= 0 && !input.fire && !input.fireSecondary;
  rt.quiet = free ? (rt.quiet ?? 0) + dt : 0;
  if (hanging && !free) { st.reload = 0; return; }
  if (st.reload > 0) {
    st.reload = Math.max(0, st.reload - dt);
    if (st.reload > 0 || !hanging) return;
    st.magazine++;
    emit(c, { t: 'reloaded', vehicleId: v.id, weapon: i });
  }
  if (rt.quiet >= CLIMB_OUT_S && st.magazine < Math.min(w.magazine!, st.ammo[st.loaded])) st.reload = st.reloadTotal = w.byHandS!;
}
