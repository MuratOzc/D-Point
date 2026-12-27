import type { AirDef, GroundDef } from '../../core/types/vehicles.ts';
import type { VehicleState } from '../../core/types/state.ts';
import { stallNow } from '../../battle/air/index.ts';
import { indicated } from '../../battle/air/flaps.ts';
import { isSecondary } from '../../battle/match/fire.ts';
import { BOMBSIGHT_MIN_M } from '../station.ts';
import type { Guidance } from '../hud/approach.ts';
import type { Slot } from '../hud/bar.ts';
import type { HudFrame } from '../hud/frame.ts';
import type { Hint } from '../hud/hint.ts';
import type { ActionId } from '../input/keys.ts';
import type { Deed, Hand, Place, Wish } from './layout.ts';

const LEAVE = new Set(['burn', 'over', 'nuke', 'jump']);
const SLOW = 1.7;

export function handOf(f: HudFrame, mode: 'off' | 'map' | 'artillery'): Hand {
  if (f.vehicle && f.def) return mode === 'map' ? 'map' : mode === 'artillery' ? 'strike' : f.def.kind === 'ground' ? 'tank' : f.def.rotor ? 'heli' : 'plane';
  return f.ride ? 'ride' : 'watch';
}

const left = (v: VehicleState, i: number) => v.weapons[i]?.ammo.reduce((a, b) => a + b, 0) ?? 0;

export function wishesOf(f: HudFrame, hand: Hand, slots: readonly Slot[], home: Guidance | null, hint: Hint | null, tiles: number): Wish[] {
  const out: Wish[] = [], add = (place: Place, act: Deed, id: string = place) => { out.push({ id, place, act }); }, { vehicle: v, def } = f;
  if (hand === 'watch' || hand === 'ride') return out;
  if (!v || !def) return out;
  if (hand === 'map' || hand === 'strike') {
    add('close', 'closeMap');
    if (hand === 'strike') add('call', 'call'); else if (def.kind === 'ground') add('guns', 'openGuns');
    return out;
  }
  add('pause', 'pause');
  add('map', 'openMap');
  add('talk', 'talk');
  add('scores', 'scores');
  if (f.view === 'bombcam') return out;
  if (def.kind === 'ground') tank(add, f, v, def, slots); else flyer(add, f, v, def, slots, home, tiles);
  if (hint && LEAVE.has(hint.id)) add('need', 'bail', 'leave');
  return out;
}
type Add = (place: Place, act: Deed, id?: string) => void;

function tank(add: Add, f: HudFrame, v: VehicleState, def: GroundDef, slots: readonly Slot[]) {
  const sight = f.view === 'sight', slot = (id: string) => slots.find((s) => s.id === id);
  add('fire', 'fire');
  add('fire2', 'fire');
  add('sight', 'sight');
  if (def.weapons.some((w, i) => isSecondary(def, w) && left(v, i) > 0)) add('mg', 'mg');
  if (v.smoke > 0) add('smoke', 'smoke');
  for (const s of slots) if (s.id.startsWith('round') && s.key && (s.lit || s.on)) add('round', s.key, s.id);
  if (sight) {
    add('zeroDown', 'zeroDown');
    add('zeroUp', 'zeroUp');
    add('range', 'range');
    if (def.optics.zooms[0] !== def.optics.zooms[1]) add('magnify', 'magnify');
  }
  const busy = v.repair.kind;
  if (v.fire > 0 && def.fpe && (v.fpe > 0 || busy === 'extinguish')) add('need', 'extinguish', 'extinguisher');
  else if (slot('repair')?.lit || busy === 'repair') add('need', 'repair', 'repair');
  if (slot('tow')?.lit || slot('tow')?.on) add('need', 'tow', 'tow');
  if (sight && def.optics.thermal) add('need', 'thermal', 'thermal');
}

function flyer(add: Add, f: HudFrame, v: VehicleState, def: AirDef, slots: readonly Slot[], home: Guidance | null, tiles: number) {
  const stores = slots.filter((s) => s.id.startsWith('store')), held = def.weapons[v.activeWeapon], armed = left(v, v.activeWeapon) > 0, down = f.view === 'bombsight', agl = v.pos.y - f.session.map.height(v.pos.x, v.pos.z);
  const guns = !down && def.weapons.some((w, i) => w.mount === 'fixed' && left(v, i) > 0), load = stores.some((s) => s.id === `store${v.activeWeapon}`) && armed, swap = load && def.cls === 'bomber';
  if (guns || swap) { add('fire', swap ? 'drop' : 'fire'); add('fire2', swap ? 'drop' : 'fire'); }
  if (swap ? guns : load) add('drop', swap ? 'fire' : 'drop');
  const ready = stores.filter((s) => s.lit);
  if (ready.length > 1 && ready.length <= tiles) { for (const s of ready) if (s.key) add('round', s.key, s.id); } else if (ready.length > (armed ? 1 : 0)) add('store', 'switchWeapon');
  if (armed && (held?.salvos?.length ?? 0) > 1) add('salvo', 'salvo');
  if (held?.kind === 'aam' && armed) add('lock', 'lock');
  if (def.cls === 'bomber' && !def.rotor && !v.grounded && agl > BOMBSIGHT_MIN_M && (down || def.weapons.some((w, i) => (w.kind === 'bombs' || w.kind === 'nuke') && left(v, i) > 0))) add('lock', 'sight', 'sight');
  if (def.flares && v.flares > 0) add('smoke', 'flares', 'flares');
  if (def.rotor) { if (!v.grounded) add('need', 'flaps', 'hover'); return; }
  const landing = home !== null && (home.leg === 'final' || home.leg === 'flare' || home.leg === 'stray'), gone = slots.find((s) => s.id === 'gear')?.tone === 'none';
  if (!v.grounded && !gone && (v.gearDown || landing)) add('need', 'landingGear' satisfies ActionId, 'gear');
  if (def.flaps && !def.flaps.auto && v.flaps !== undefined && ((v.flapsSet ?? 0) > 0 || landing || v.grounded || indicated(v) < stallNow(v, def) * SLOW)) add('need', 'flaps', 'flaps');
}
