import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import { REFUEL_S, onOwnField } from '../air/fuel.ts';
import { isAir, kmh, notice, type Core, type VehRt } from './core.ts';

const SITE_FILL_S = 28, SITE_MEND_S = 83, SMOKE_S = 25, FPE_S = 35;
export const REARM_S = { fighter: 18, attacker: 26, helicopter: 26, bomber: 40 } as const, REPAIR_S = 24;
const LOW_FUEL = 0.15;

function refill(rt: VehRt, share: number) {
  const { v } = rt;
  let least = 1;
  rt.ammoCap.forEach((cap, i) => cap.forEach((max, k) => {
    const st = v.weapons[i], owed = (rt.owed[i] ??= []);
    if (st.ammo[k] >= max) { owed[k] = 0; return; }
    const sum = (owed[k] ?? 0) + max * share, whole = Math.floor(sum + 1e-9), was = st.ammo[k];
    owed[k] = sum - whole;
    st.ammo[k] = Math.min(max, was + whole);
    least = Math.min(least, (st.ammo[k] + owed[k]) / max);
    const mag = rt.def.weapons[i].magazine;
    if (mag && !rt.def.weapons[i].byHandS && k === st.loaded && st.reload <= 0 && st.magazine < mag && was <= st.magazine) st.magazine = Math.min(mag, st.ammo[k]);
  }));
  return Math.min(1, least);
}
function mend(rt: VehRt, share: number, all: boolean) {
  let least = 1;
  const heal = (m: { hp: number; max: number }, rate: number) => { m.hp = Math.min(m.max, m.hp + m.max * share * rate); least = Math.min(least, m.hp / m.max); };
  rt.v.modules.forEach((m, i) => { if (all || m.hp > 0 || rt.def.modules[i].type !== 'ammo') heal(m, 1); });
  for (const m of rt.v.crew) if (all || m.hp > 0) heal(m, all ? 1 : 0.7);
  return least;
}

function serveAircraft(c: Core, rt: VehRt, def: AirDef, dt: number) {
  const { v } = rt;
  if (!onOwnField(v, c.map) || v.fire > 0) {
    v.service = null;
    if (v.grounded || v.fuel! >= LOW_FUEL || v.fuel! < LOW_FUEL - 0.01) return;
    notice(c, v.playerId, `Fuel is running low. Land ${def.rotor ? 'where you started' : 'on your airfield'}`, 'bad');
    return;
  }
  const time = REARM_S[def.cls as keyof typeof REARM_S], fuel = v.fuel!, repair = mend(rt, dt / REPAIR_S, true);
  if (v.flares < def.flares && (rt.smokeSupply += (dt * def.flares) / time) >= 1) { v.flares = Math.min(def.flares, v.flares + Math.floor(rt.smokeSupply)); rt.smokeSupply %= 1; }
  const rearm = Math.min(refill(rt, dt / time), def.flares ? v.flares / def.flares : 1);
  const left = Math.max((1 - repair) * REPAIR_S, (1 - rearm) * time, (1 - fuel) * REFUEL_S);
  v.service = { repair, rearm, fuel, left };
}
function serveGround(c: Core, rt: VehRt, def: GroundDef, dt: number) {
  const { v } = rt;
  v.service = null;
  if (kmh(v) > 5) return;
  const z = c.world.zones.find((k) => k.owner === v.team && (v.pos.x - k.x) ** 2 + (v.pos.z - k.z) ** 2 < k.radius * k.radius);
  if (!z || z[v.team === 'blue' ? 'redIn' : 'blueIn'] > 0) return;
  if (v.repair.kind === 'repair') v.repair.left = Math.max(0, v.repair.left - dt);
  if (v.smoke < def.smokeSalvos && (rt.smokeSupply += dt / SMOKE_S) >= 1) { v.smoke++; rt.smokeSupply = 0; }
  if (v.fpe < def.fpe && (rt.fpeSupply += dt / FPE_S) >= 1) { v.fpe++; rt.fpeSupply = 0; }
  const rearm = refill(rt, dt / SITE_FILL_S), repair = v.fire > 0 ? 0 : mend(rt, dt / SITE_MEND_S, false), left = Math.max((1 - rearm) * SITE_FILL_S, (1 - repair) * SITE_MEND_S);
  if (left > 0) v.service = { repair, rearm, fuel: 1, left };
}
export const stepService = (c: Core, rt: VehRt, dt: number): void => (isAir(rt.def) ? serveAircraft(c, rt, rt.def, dt) : serveGround(c, rt, rt.def, dt));
