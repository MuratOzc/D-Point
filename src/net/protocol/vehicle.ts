import type { V3 } from '../../core/types/ids.ts';
import type { FlapSetting, VehicleState, WeaponState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { cleanLook } from '../../content/looks.ts';
import { eraIndices, freshParts, setEraSpent } from '../../battle/damage/index.ts';
import { isStore } from '../../battle/match/index.ts';
import type { StatWire, VehicleWire } from './messages.ts';
import { newPose, poseArray, applyPoseArray } from './pose.ts';

const r2 = (v: number) => Math.round(v * 100) / 100;
const spot = ([x, y, z]: V3): V3 => [r2(x), r2(y), r2(z)];
const step = (v: number) => Math.floor(v * 50 + 1e-6) / 50;
const rough = (m: { hp: number; max: number }) => (m.max > 0 ? Math.round((Math.ceil((m.hp / m.max) * 4) / 4) * m.max * 10) / 10 : m.hp);
export function statOf(v: VehicleState, time: number, audience: 'own' | 'ally' | 'enemy'): StatWire {
  const s: StatWire = {
    id: v.id, alive: v.alive, diedAt: r2(v.diedAt), cause: v.deathCause, fire: v.fire > 0 ? 1 : 0, mods: v.modules.map((m) => (audience === 'enemy' ? rough(m) : Math.round(m.hp * 10) / 10)),
    aw: v.activeWeapon, spot: v.spottedUntil > time ? r2(v.spottedUntil) : 0, inv: v.invulnerableUntil > time ? r2(v.invulnerableUntil) : 0,
  };
  if (audience !== 'enemy') s.crew = v.crew.map((c) => r2(c.hp));
  const era = eraIndices(v), def = getDef(v.defId);
  if (era.length) s.era = era;
  if (v.tow) s.tow = [v.tow.otherId, r2(v.tow.lengthM), spot(v.tow.mine), spot(v.tow.theirs)];
  if (audience !== 'own' && (def.kind === 'air' || def.weapons.some((w) => w.byHandS))) s.stores = def.weapons.flatMap((w, i) => (isStore(w) ? [[i, w.byHandS ? [v.weapons[i]!.magazine] : [...v.weapons[i]!.ammo], v.weapons[i]!.muzzle] as [number, number[], number]] : []));
  if (audience === 'own') {
    s.own = {
      weapons: v.weapons.map((w) => ({ ammo: [...w.ammo], loaded: w.loaded, next: w.next, ready: w.reload > 0 ? Math.round((time + w.reload) * 20) / 20 : 0, total: r2(w.reloadTotal), mag: w.magazine, muzzle: w.muzzle, ...(w.salvo ? { salvo: w.salvo } : {}) })),
      repair: [v.repair.kind, v.repair.kind === 'none' ? 0 : Math.round((time + v.repair.left) * 10) / 10, r2(v.repair.total)],
      fpe: v.fpe, smoke: v.smoke, flares: v.flares, range: v.rangeM === null ? null : Math.round(v.rangeM),
      lock: v.lock ? [v.lock.targetId, r2(v.lock.progress)] : null,
      ...(v.fuel !== undefined ? { fuel: r2(v.fuel) } : {}),
      ...(v.service ? { service: [step(v.service.repair), step(v.service.rearm), step(v.service.fuel), Math.ceil(v.service.left)] as [number, number, number, number] } : {}),
    };
  }
  return s;
}
export const vehicleWire = (v: VehicleState, slot: number, time: number, audience: 'own' | 'ally' | 'enemy'): VehicleWire => ({
  id: v.id, slot, def: v.defId, player: v.playerId, name: v.name, team: v.team, born: r2(v.bornAt), gear: v.gearDown, ...(v.flaps !== undefined && { flaps: [r2(v.flaps), v.flapsSet ?? 0] as [number, FlapSetting] }), pose: poseArray(v), stat: statOf(v, time, audience),
  ...(v.look && (v.look.foliage || v.look.decal || v.look.paint) ? { look: [v.look.foliage, v.look.decal, v.look.paint] as [number, string | null, string | null] } : {}),
});
export function applyStat(v: VehicleState, s: StatWire, time: number, skipWeapons = false): void {
  v.alive = s.alive; v.diedAt = s.diedAt; v.deathCause = s.cause;
  v.fire = s.fire ? Math.max(v.fire, 0.01) : 0;
  s.mods.forEach((hp, i) => { const m = v.modules[i]; if (m) m.hp = hp; });
  s.crew?.forEach((hp, i) => { const c = v.crew[i]; if (c) c.hp = hp; });
  v.spottedUntil = s.spot; v.invulnerableUntil = s.inv;
  setEraSpent(v, s.era ?? []);
  if (!s.tow) v.tow = null;
  else if (v.tow?.otherId !== s.tow[0] || v.tow.lengthM !== s.tow[1]) v.tow = { otherId: s.tow[0], lengthM: s.tow[1], mine: s.tow[2], theirs: s.tow[3] };
  for (const [i, ammo, muzzle] of s.stores ?? []) { const t = v.weapons[i]; if (!t) continue; t.ammo = [...ammo]; t.muzzle = muzzle; if (getDef(v.defId).weapons[i].byHandS) t.magazine = ammo[0]; }
  if (!s.own || !skipWeapons) v.activeWeapon = s.aw;
  if (!s.own) return;
  const o = s.own;
  v.repair = { kind: o.repair[0], left: Math.max(0, o.repair[1] - time), total: o.repair[2] };
  v.fpe = o.fpe; v.smoke = o.smoke; v.flares = o.flares; v.rangeM = o.range; v.lock = o.lock ? { targetId: o.lock[0], progress: o.lock[1] } : null;
  v.fuel = o.fuel;
  v.service = o.service ? { repair: o.service[0], rearm: o.service[1], fuel: o.service[2], left: o.service[3] } : null;
  if (!skipWeapons) o.weapons.forEach((w, i) => { const t = v.weapons[i]; if (t) applyWeapon(t, w, time); });
}
export function applyWeapon(t: WeaponState, w: NonNullable<StatWire['own']>['weapons'][number], time: number): void {
  t.ammo = [...w.ammo]; t.loaded = w.loaded; t.next = w.next; t.reload = w.ready ? Math.max(0, w.ready - time) : 0; t.reloadTotal = w.total; t.magazine = w.mag; t.muzzle = w.muzzle; t.salvo = w.salvo;
}
export function buildVehicle(w: VehicleWire, time: number): VehicleState {
  const def = getDef(w.def);
  const v: VehicleState = {
    id: w.id, defId: w.def, look: cleanLook(w.look && { foliage: w.look[0], decal: w.look[1], paint: w.look[2] }, def), playerId: w.player, name: w.name, bot: false, team: w.team, bornAt: w.born, alive: true, diedAt: 0, deathCause: null,
    ...newPose(), weapons: def.weapons.map((d) => ({ ammo: d.ammo.map((a) => a.count), loaded: 0, next: 0, reload: 0, reloadTotal: d.reloadS, magazine: d.magazine ?? 1, muzzle: 0 })),
    activeWeapon: 0, ...freshParts(def), fire: 0,
    repair: { kind: 'none', left: 0, total: 0 }, fpe: 0, smoke: 0, flares: 0, rangeM: null, lock: null, spottedUntil: 0, invulnerableUntil: 0,
  };
  applyPoseArray(v, w.pose);
  v.gearDown = w.gear;
  if (w.flaps) [v.flaps, v.flapsSet] = w.flaps;
  applyStat(v, w.stat, time);
  return v;
}
