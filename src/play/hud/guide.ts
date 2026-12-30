import { Vector3 } from 'three';
import { wrapPi } from '../../core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { ModuleType } from '../../core/types/armour.ts';
import type { Team } from '../../core/types/ids.ts';
import type { VehicleState, WorldState, ZoneState } from '../../core/types/state.ts';
import type { WeaponDef } from '../../core/types/weapons.ts';
import { heliReadout } from '../../battle/air/heli.ts';
import { indicated } from '../../battle/air/flaps.ts';
import { ARTY, NUKE } from '../../battle/match/consts.ts';
import { dustAt, sightRange } from '../../world/weather.ts';
import { codeOf, graspOf, hits, keyLabel, pairLabel, type ActionId } from '../input/keys.ts';
import { either } from '../input/pad/layout.ts';
import { touching } from '../input/touching.ts';
import { store } from '../store.ts';
import { salvoOf } from '../../battle/match/fire.ts';
import type { HudFrame } from './frame.ts';
import { cap, type Hint } from './hint.ts';
import { roundSlots } from './slots.ts';
import { isLow } from './status.ts';
import { lower, named, phrase, told } from '../../words/index.ts';

type Realm = 'ground' | 'air';
interface Course { done: string[]; lives: number; }
const KEY = 'hulldown.guide', LIVES = 6;
const fresh = (): Record<Realm, Course> => ({ ground: { done: [], lives: 0 }, air: { done: [], lives: 0 } });

function read(): Record<Realm, Course> {
  const out = fresh();
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Realm, Partial<Course>>>;
    for (const r of ['ground', 'air'] as const) {
      if (Array.isArray(s[r]?.done)) out[r].done = s[r].done.filter((x) => typeof x === 'string');
      if (Number.isFinite(s[r]?.lives)) out[r].lives = s[r]!.lives!;
    }
  } catch { }
  return out;
}
let course = read();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(course)); } catch { } };
export function restartGuide(): void { course = fresh(); save(); }

interface Life {
  id: number; age: number; yaw: number; turned: number; climbed: number; throttle0: number; weapon0: number; types: number[][]; left: number[]; full: number[]; fired: Set<WeaponDef['kind']>; toldS: Map<string, number>;
  sight: boolean; ranged: boolean; set: boolean; took: number; parked: boolean; aimed: boolean; marked: boolean; salvo0: number[]; ride: boolean; hovered: boolean; slid: number;
}
interface Ctx { f: HudFrame; v: VehicleState; def: VehicleDef; life: Life; w: WorldState; team: Team; site: ZoneState | null; }
interface Step { id: string; wait: number; tell?: number; when?: (c: Ctx) => boolean; done: (c: Ctx) => boolean; text: (c: Ctx) => string; }

const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
const far = (v: VehicleState, z: { x: number; z: number }) => Math.hypot(z.x - v.pos.x, z.z - v.pos.z);
const kmh = (v: VehicleState) => (Math.abs(v.trackL + v.trackR) / 2) * 3.6;
const mouse = () => `[${either('Mouse', 'Rs')}]`;
const live = (c: Ctx) => c.w.phase === 'battle';
const sightDir = new Vector3();
/** A tip on an enemy that leaves or haze still hide would give it away. */
function inTheOpen({ f, w }: Ctx, t: VehicleState) {
  const eye = f.camera.position, { map } = f.session, dist = sightDir.copy(t.pos).setY(t.pos.y + 1.2).sub(eye).length();
  return dist < 0.6 * sightRange(w.weather, dustAt(w.weatherPlan, w.weather, eye.x, eye.z)) && !map.raycastProps(eye, sightDir.normalize(), dist, w.destroyed, 'soft');
}
const held = (c: Ctx): WeaponDef | undefined => c.def.weapons[c.v.activeWeapon];
const stores = (d: VehicleDef): Set<WeaponDef['kind']> => new Set(d.weapons.map((w) => w.kind).filter((k) => k === 'bombs' || k === 'rockets' || k === 'aam' || k === 'atgm'));
const level = (c: Ctx) => held(c)?.kind === 'bombs' && (c.def as AirDef).cls === 'bomber', bombs = (c: Ctx) => c.life.left[c.v.activeWeapon] ?? 0;
const STORE: Partial<Record<WeaponDef['kind'], string>> = { bombs: 'bombs', rockets: 'rockets', aam: 'missiles', atgm: 'guided missiles' };
const listed = (l: string[]) => (l.length < 2 ? l.join('') : phrase`${l.slice(0, -1).join(', ')} and ${l.at(-1)!}`);

const BOMB = new Set(['BOMB', 'GBU', 'NUKE', 'ROCKET']);
function falling(w: WorldState, id: number) { for (const s of w.shells.values()) if (s.ownerId === id && BOMB.has(s.def.type)) return true; return false; }

const GROUND: Step[] = [
  { id: 'range', wait: 1.5, when: ({ f }) => f.view === 'sight', done: ({ life }) => life.ranged, text: ({ def }) => ((def as GroundDef).optics.lrf ? phrase`${cap('range')} measures the distance to what you point at` : phrase`${cap('range')} estimates the distance. It takes 2.5 s`) },
  { id: 'zero', wait: 0.5, tell: 14, when: ({ f, v }) => f.view === 'sight' && v.rangeM !== null, done: ({ life }) => life.set, text: ({ f, v }) => phrase`Target at ${Math.round(v.rangeM! / 50) * 50} m. [${pairLabel('zeroUp', 'zeroDown')}] sets the sight, now ${f.zeroM} m` },
  { id: 'mark', wait: 0.6, when: (c) => { const t = c.f.hovered; return !!t?.alive && t.team !== c.team && t.spottedUntil < c.w.time && inTheOpen(c, t); }, done: () => marked, text: () => phrase`${cap('scout')} shows your team the place where you see this enemy now` },
  { id: 'drive', wait: 1.5, done: ({ life, v }) => life.age > 0.5 && kmh(v) > 6, text: ({ def }) => { const keys = `${cap('forward')} ${cap('left')} ${cap('back')} ${cap('right')}`; return def.kind === 'ground' && def.airscrew ? phrase`${keys} drive the sled` : phrase`${keys} drive the tank`; } },
  { id: 'aim', wait: 1.5, done: ({ life }) => life.turned > 0.5, text: () => phrase`${mouse()} aims. The turret needs a moment to follow` },
  { id: 'site', wait: 1, done: ({ life }) => life.took > 3, when: ({ site }) => site !== null, text: ({ v, site }) => phrase`Drive to site ${site!.id}, ${km(far(v, site!))} away, and stay inside to take it` },
  { id: 'sight', wait: 1.5, done: ({ life }) => life.sight, text: () => phrase`${cap('sight', 'ground')} opens the gunner sight` },
  { id: 'fire', wait: 2, when: live, done: ({ life, def }) => life.fired.has('cannon') || life.fired.has('autocannon') || life.fired.has('atgm') || life.fired.has(def.weapons[0].kind), text: ({ f }) => (f.view === 'sight' ? phrase`${cap('fire', 'ground')} fires at the centre mark` : phrase`${cap('fire', 'ground')} fires once the small cross is inside the ring`) },
  { id: 'rails', wait: 1.5, tell: 14, when: (c) => live(c) && c.def.weapons.some((w) => w.byHandS), done: ({ life }) => life.fired.has('rockets'), text: (c) => (held(c)?.byHandS ? phrase`${cap('fire', 'ground')} fires one rocket. Go close, they scatter` : phrase`${cap('round2', 'ground')} takes the rockets, ${cap('round1', 'ground')} the machine gun`) },
  { id: 'back', wait: 6, when: ({ f, life }) => f.view === 'sight' && life.fired.size > 0, done: ({ f, life }) => life.sight && f.view === 'chase', text: () => phrase`${cap('sight', 'ground')} closes the sight again` },
  { id: 'map', wait: 4, done: () => store.get().mapMode === 'map', text: () => { const click = either('A click', 'A'); return graspOf('map') === 'hold' ? phrase`Hold ${cap('map')} for the map. ${click} there warns your team` : phrase`${cap('map')} opens the map. ${click} there warns your team`; } },
  { id: 'artillery', wait: 4, when: live, done: () => store.get().mapMode === 'artillery', text: () => phrase`${cap('artillery')} calls artillery. One call every ${ARTY.cooldownS} s is free` },
];
const ROTOR: Step[] = [
  { id: 'lift', wait: 1, tell: 30, when: ({ v }) => v.grounded, done: ({ v, f, life }) => life.parked && !v.grounded && v.pos.y - f.session.map.height(v.pos.x, v.pos.z) > 12, text: () => phrase`Hold ${cap('powerUp')} to go up, ${cap('powerDown')} to come down` },
  { id: 'ring', wait: 1, tell: 20, when: ({ v }) => !v.grounded, done: ({ life, v }) => life.turned > 0.4 && Math.hypot(v.vel.x, v.vel.z) > 18, text: () => phrase`${mouse()} points the nose. Ring down: fly ahead. Ring up: slow down` },
  { id: 'hover', wait: 1.5, tell: 14, when: ({ v }) => !v.grounded, done: ({ life }) => life.hovered, text: () => phrase`${cap('flaps')} stops and hovers on the spot. Press it again to fly on` },
  { id: 'slide', wait: 2, tell: 12, when: ({ v }) => !v.grounded, done: ({ life }) => life.slid > 1, text: () => phrase`${cap('rollLeft')} ${cap('rollRight')} slide sideways, ${cap('rudderLeft')} ${cap('rudderRight')} turn on the spot` },
];
const AIR: Step[] = [
  { id: 'takeoff', wait: 1, tell: 30, when: ({ v }) => v.grounded, done: ({ v, f, life }) => life.parked && !v.grounded && v.pos.y - f.session.map.height(v.pos.x, v.pos.z) > 12, text: ({ def }) => phrase`Hold ${cap('powerUp')} for full power. Raise the ring at ${Math.round(((def as AirDef).stallMs * 3.6 * 1.15) / 10) * 10} km/h` },
  { id: 'steer', wait: 1.5, done: ({ life }) => life.turned > 0.6, text: () => phrase`${mouse()} moves the ring. The aircraft flies to it` },
  { id: 'climb', wait: 2, when: ({ v }) => !v.grounded, done: ({ life }) => life.climbed > 1.5, text: () => phrase`Hold the ring above the horizon to climb. Height becomes speed later` },
  { id: 'power', wait: 2, when: ({ v }) => !v.grounded, done: ({ life, v }) => Math.abs(v.throttle - life.throttle0) > 0.08, text: () => phrase`${cap('powerUp')} adds power, ${cap('powerDown')} takes it away` },
  { id: 'guns', wait: 3, when: ({ def, w }) => w.phase === 'battle' && def.weapons.some((x) => x.mount === 'fixed' && x.ammo.some((a) => a.count > 0)), done: ({ life }) => life.fired.has('mg') || life.fired.has('autocannon') || life.fired.has('cannon'), text: ({ f }) => (f.lead ? phrase`Bring the cross onto the yellow circle, then ${cap('fire', 'air')} fires` : phrase`${cap('fire', 'air')} fires the guns. A yellow circle shows where to aim`) },
  { id: 'pick', wait: 2, when: ({ def }) => stores(def).size > 1, done: ({ life, v }) => v.activeWeapon !== life.weapon0, text: ({ def }) => phrase`${cap('switchWeapon', 'air')} switches between ${listed([...stores(def)].map((k) => told(STORE[k]!)))}` },
  { id: 'mark', wait: 0.4, tell: 14, when: (c) => c.f.view === 'bombsight' && !c.f.aim.visible, done: ({ life }) => life.marked, text: () => phrase`${mouse()} lays the mark on a target. The aircraft steers there by itself` },
  { id: 'drop', wait: 0.4, tell: 20, when: (c) => c.f.view === 'bombsight' && c.f.aim.visible && bombs(c) > 0, done: ({ life, f }) => f.view === 'bombsight' && life.fired.has('bombs'), text: () => phrase`${cap('drop')} drops when the cross reaches the mark. [${pairLabel('camNear', 'camFar', 'air')}] zooms` },
  { id: 'ride', wait: 0.2, tell: 6, when: ({ f, w, v }) => f.view !== 'bombcam' && falling(w, v.id), done: ({ life }) => life.ride, text: () => phrase`Hold ${cap('follow')} to follow it down` },
  { id: 'bombsight', wait: 1.5, tell: 14, when: (c) => live(c) && level(c) && bombs(c) > 0 && c.f.view !== 'bombsight' && c.v.pos.y - c.f.session.map.height(c.v.pos.x, c.v.pos.z) > 110, done: ({ life }) => life.aimed, text: () => phrase`${cap('sight', 'air')} opens the bombsight` },
  { id: 'salvo', wait: 4, when: (c) => (held(c)?.salvos?.length ?? 0) > 1 && bombs(c) > 1, done: ({ life, v, def }) => v.weapons.some((q, i) => salvoOf(def.weapons[i], q) !== life.salvo0[i]), text: ({ def, v }) => phrase`${cap('salvo')} changes how many ${told(STORE[def.weapons[v.activeWeapon].kind]!)} fall at once, now ${salvoOf(def.weapons[v.activeWeapon], v.weapons[v.activeWeapon])}` },
  { id: 'bombs', wait: 1.5, tell: 14, when: (c) => live(c) && held(c)?.kind === 'bombs' && !level(c), done: ({ life }) => life.fired.has('bombs'), text: () => phrase`Dive at a target. ${cap('drop')} drops bombs into the circle` },
  { id: 'rockets', wait: 1.5, tell: 14, when: (c) => live(c) && held(c)?.kind === 'rockets', done: ({ life }) => life.fired.has('rockets'), text: () => phrase`Put the circle on a target. ${cap('drop')} fires rockets` },
  { id: 'lock', wait: 1.5, tell: 14, when: (c) => held(c)?.kind === 'aam', done: ({ v }) => v.lock !== null, text: () => phrase`Point at an aircraft, then press ${cap('lock')} to lock on. ${cap('drop')} launches` },
  { id: 'agm', wait: 1.5, tell: 14, when: (c) => live(c) && held(c)?.kind === 'atgm', done: ({ life }) => life.fired.has('atgm'), text: () => phrase`${cap('drop')} launches. Keep the nose on the target until it hits` },
  { id: 'sites', wait: 3, tell: 8, done: ({ life }) => (life.toldS.get('sites') ?? 0) >= 8, text: () => phrase`Aircraft cannot take sites. Hit the vehicles that hold them` },
  { id: 'cockpit', wait: 4, done: ({ f }) => f.view === 'cockpit', text: () => phrase`${cap('cockpit')} switches to the cockpit` },
];
const ROTOR_AIR: Step[] = [...ROTOR, ...AIR.filter((s) => !['takeoff', 'steer', 'climb', 'power'].includes(s.id))];

let marked = false;
const MENDABLE: [ModuleType, string][] = [
  ['track_l', 'the left track'], ['track_r', 'the right track'], ['engine', 'the engine'], ['transmission', 'the transmission'], ['breech', 'the gun'], ['barrel', 'the barrel'], ['traverse', 'the turret drive'],
  ['elevation', 'the gun drive'], ['optics', 'the sight'], ['autoloader', 'the autoloader'], ['launcher', 'the launcher'], ['radiator', 'the radiator'], ['fuel', 'the fuel tank'], ['radar', 'the radar'],
];
const CRIPPLED = new Set<ModuleType>(['wing_l', 'wing_r', 'tail', 'controls', 'engine']);

export class Guide {
  private life: Life | null = null;
  private step: Step | null = null;
  private idle = 0;
  private bye = 0;
  private readonly mute = ((q) => q.has('auto') && !q.has('tips'))(new URLSearchParams(location.search));

  constructor() {
    for (const t of ['keydown', 'mousedown']) addEventListener(t, (e) => {
      if ((e as KeyboardEvent).repeat || e.target instanceof HTMLInputElement) return;
      const code = codeOf(e);
      if (hits(code, 'scout')) marked = true;
      if (!hits(code, 'hideTips') || !this.step || !store.get().settings.tips) return;
      store.set({ settings: { ...store.get().settings, tips: false } });
      this.bye = 4;
    });
  }
  next(f: HudFrame, landing: boolean, underFire: boolean): Hint | null {
    const { vehicle: v, def, me, dt } = f;
    if (!v || !def) { this.life = null; return null; }
    const w = f.session.world, life = this.follow(f, v, def), site = w.zones.filter((z) => z.owner !== v.team).sort((a, b) => far(v, a) - far(v, b))[0] ?? null;
    const c: Ctx = { f, v, def, life, w, team: me.team, site };
    this.bye = Math.max(0, this.bye - dt);
    const lesson = this.teach(c, dt), urgent = def.kind === 'ground' ? groundCall(c, underFire) : airCall(c, landing);
    if (urgent) return urgent;
    if (this.bye > 0) return { id: 'bye', text: phrase`Tips are off. Settings turns them on again` };
    return lesson;
  }
  private follow(f: HudFrame, v: VehicleState, def: VehicleDef) {
    const e = f.camera.matrixWorld.elements, q = v.quat, air = def.kind === 'air';
    const yaw = air ? Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) : Math.atan2(-e[8], -e[10]), left = v.weapons.map((s) => s.ammo.reduce((n, a) => n + a, 0));
    let l = this.life;
    if (!l || l.id !== v.id) {
      l = this.life = { id: v.id, age: 0, yaw, turned: 0, climbed: 0, throttle0: v.throttle, weapon0: v.activeWeapon, types: v.weapons.map((q) => [...q.ammo]), left, full: left, fired: new Set(), toldS: new Map(), sight: false, ranged: false, set: false, took: 0, parked: false, aimed: false, marked: false, salvo0: v.weapons.map((q, i) => salvoOf(def.weapons[i], q)), ride: false, hovered: false, slid: 0 };
      this.step = null;
      this.idle = 0;
      marked = false;
      if (!this.mute) { course[def.kind].lives++; save(); }
    }
    l.age += f.dt;
    if (l.age > 1) l.turned += Math.abs(wrapPi(yaw - l.yaw));
    l.yaw = yaw;
    if (air && v.vel.y > 8) l.climbed += f.dt;
    left.forEach((n, i) => { if (n < l.left[i]) l.fired.add(def.weapons[i].kind); });
    l.left = left;
    if (f.view === 'sight') l.sight = true;
    if (f.view === 'bombsight') { l.aimed = true; if (f.aim.visible) l.marked = true; }
    if (f.view === 'bombcam') l.ride = true;
    if (air && v.grounded && v.vel.length() < 5) l.parked = true;
    if (def.kind === 'air' && def.rotor && !v.grounded) {
      if (heliReadout(v).hover) l.hovered = true;
      if (Math.abs(v.vel.x * Math.cos(yaw) - v.vel.z * Math.sin(yaw)) > 4 && Math.hypot(v.vel.x, v.vel.z) < 25) l.slid += f.dt;
    }
    if (v.rangeM !== null) l.ranged = true;
    if (v.rangeM !== null && Math.abs(f.zeroM - v.rangeM) <= 80) l.set = true;
    if (!air && f.session.world.zones.some((z) => (z.owner !== v.team || Math.abs(z.control) < 1) && far(v, z) < z.radius)) l.took += f.dt;
    return l;
  }
  private teach(c: Ctx, dt: number): Hint | null {
    const realm = c.def.kind, mine = course[realm], list = realm === 'ground' ? GROUND : (c.def as AirDef).rotor ? ROTOR_AIR : AIR;
    if (this.mute || touching.on || mine.lives > LIVES) return null;
    let learned = false;
    for (const s of list) if (!mine.done.includes(s.id) && s.done(c)) { mine.done.push(s.id); learned = true; }
    if (learned) save();
    if (!store.get().settings.tips || c.life.age < 1) { this.step = null; return null; }
    const shownS = (s: Step) => c.life.toldS.get(s.id) ?? 0, open = (s: Step): boolean => !mine.done.includes(s.id) && shownS(s) < (s.tell ?? 10) && (s.when?.(c) ?? true);
    const s = list.find(open) ?? null;
    if (s !== this.step) { this.step = s; this.idle = 0; }
    if (!s) return null;
    this.idle += dt;
    if (this.idle < s.wait) return null;
    c.life.toldS.set(s.id, shownS(s) + dt);
    return { id: s.id, text: s.text(c), tail: phrase`${keyLabel('hideTips')} hides tips` };
  }
}

function groundCall(c: Ctx, underFire: boolean): Hint | null {
  const { v, def, w, f, life, team } = c, ground = def as GroundDef, moving = kmh(v) > 5, busy = v.repair.kind !== 'none';
  if (v.fire > 0 && v.repair.kind !== 'extinguish') return v.fpe > 0 ? { id: 'fire', text: phrase`${cap('extinguish')} puts out the fire` } : { id: 'burn', text: phrase`No extinguishers left. Hold ${cap('bail')} to get out` };
  if (v.smoke > 0 && !w.smokes.some((s) => Math.hypot(s.pos.x - v.pos.x, s.pos.z - v.pos.z) < 45 && w.time - s.bornAt < 12)) {
    for (const s of w.shells.values()) {
      if (s.team === team || !s.def.guidance || s.def.guidance.kind === 'none') continue;
      const dx = v.pos.x - s.pos.x, dy = v.pos.y + 1 - s.pos.y, dz = v.pos.z - s.pos.z, d = Math.hypot(dx, dy, dz);
      if (d < 3500 && dx * s.vel.x + dy * s.vel.y + dz * s.vel.z > 0.99 * d * s.vel.length()) return { id: 'missile', text: phrase`${cap('smoke')} lays smoke. A missile is coming at you` };
    }
    if (underFire) return { id: 'smoke', text: phrase`${cap('smoke')} hides you in smoke` };
  }
  const up = 1 - 2 * (v.quat.x * v.quat.x + v.quat.z * v.quat.z);
  if (up < 0.3 && !moving) return { id: 'over', text: phrase`Tipped over. Hold ${cap('bail')} to get out` };
  if (f.session.map.waterLevel - v.pos.y > def.dims[1] * 0.42) return { id: 'deep', text: phrase`The water is too deep. Drive back out` };
  if (v.repair.kind === 'repair') return { id: 'cancelRepair', text: phrase`${cap('repair')} cancels repair` };
  if (!busy) for (const [type, name] of MENDABLE) {
    const i = def.modules.findIndex((m, k) => m.type === type && v.modules[k].hp <= 0);
    const it = def.kind === 'ground' && def.airscrew ? phrase`the ${lower(named(def.modules[i]?.name ?? ''))}` : told(name);
    if (i >= 0) return { id: 'repair', text: phrase`${cap('repair')} repairs ${it}` };
  }
  const rail = def.weapons[v.activeWeapon], rack = v.weapons[v.activeWeapon];
  if (rail?.byHandS && rack.magazine <= 0 && rack.ammo[rack.loaded] > 0 && moving) return { id: 'rails', text: phrase`The rails are empty. Stand still, a new rocket takes ${rail.byHandS} s` };
  const here = w.zones.find((z) => far(v, z) < z.radius);
  const main = Math.max(0, def.weapons.findIndex((x) => x.mount === 'gun' && x.kind !== 'mg')), left = life.left[main] ?? 1, full = life.full[main] ?? 1, own = here?.owner === team;
  if (own && left < full * 0.95) return moving && left < full * 0.6 ? { id: 'restock', text: phrase`Stop here to take on ammunition` } : null;
  if (left <= Math.max(1, full * 0.12)) {
    const z = w.zones.filter((q) => q.owner === team).sort((a, b) => far(v, a) - far(v, b))[0];
    return { id: 'low', text: `${left === 0 ? phrase`No rounds left` : left === 1 ? phrase`1 round left` : phrase`${left} rounds left`}. ${z ? phrase`Site ${z.id} restocks you, ${km(far(v, z))} away` : phrase`Any site your team holds restocks you`}` };
  }
  const gun = ground.weapons[v.activeWeapon], st = v.weapons[v.activeWeapon], few = st ? st.ammo[st.loaded] : 0, key = `few${v.activeWeapon}.${st?.loaded}`, saidS = life.toldS.get(key) ?? 0;
  if (gun && st && gun.ammo.length > 1 && few < life.types[v.activeWeapon][st.loaded] && isLow(few, life.types[v.activeWeapon][st.loaded]) && saidS < 5) {
    life.toldS.set(key, saidS + f.dt);
    return { id: key, text: few === 1 ? phrase`Last round of ${named(gun.ammo[st.loaded].shell.name)} left` : phrase`Only ${few} rounds of ${named(gun.ammo[st.loaded].shell.name)} left` };
  }
  const other = st?.ammo.findIndex((n) => n > 0) ?? -1;
  if (gun && st && st.ammo[st.loaded] === 0 && st.next === st.loaded && other >= 0) return { id: 'swap', text: phrase`${cap(`round${roundSlots(ground).findIndex((q) => q.weapon === v.activeWeapon && q.ammo === other) + 1}` as ActionId)} loads ${named(gun.ammo[other].shell.name)}. The other rounds are gone` };
  return bomberReady(c);
}
function bomberReady({ f, life }: Ctx): Hint | null {
  if (!f.me.nukeReady || f.me.nukeUsed) return null;
  const saidS = life.toldS.get('nuke') ?? 0;
  if (saidS > 20) return null;
  life.toldS.set('nuke', saidS + f.dt);
  return { id: 'nuke', text: phrase`You earned the nuclear bomber. Hold ${cap('bail')} to get out and fly it` };
}
function airCall(c: Ctx, landing: boolean): Hint | null {
  const { v, def, f, life } = c, map = f.session.map, agl = v.pos.y - map.height(v.pos.x, v.pos.z), dead = def.modules.some((m, i) => CRIPPLED.has(m.type) && v.modules[i].hp <= 0);
  const engines = def.modules.filter((m) => m.type === 'engine').length, out = def.modules.filter((m, i) => m.type === 'engine' && v.modules[i].hp <= 0).length;
  if ((def as AirDef).rotor) {
    const r = heliReadout(v);
    return r.gliding ? { id: 'glide', text: phrase`Keep the ring level and pick a flat place. The crew sets it down` } : bomberReady(c);
  }
  if (!v.grounded && dead && (out === 0 || out === engines)) return { id: 'jump', text: phrase`Hold ${cap('bail')} to bail out` };
  if (!landing && v.gearDown && !v.grounded && v.vel.y > 1 && agl > 12) return { id: 'gear', text: phrase`${cap('landingGear')} raises the landing gear` };
  if (!landing && def.kind === 'air' && !def.flaps?.auto && (v.flapsSet ?? 0) > 1 && !v.grounded && v.vel.y > -3 && agl > 40 && indicated(v) > def.stallMs * 1.5) return { id: 'flaps', text: phrase`${cap('flaps')} raises the flaps` };
  const wd = held(c);
  if (wd?.kind === 'nuke' && life.left[v.activeWeapon] > 0) {
    const over = Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) <= map.groundHalf;
    if (!over) return { id: 'approach', text: phrase`Fly to the battle, ${km(Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z)) - map.groundHalf)} to go` };
    return agl < NUKE.minAglM ? { id: 'higher', text: phrase`Climb above ${NUKE.minAglM} m to release the bomb` } : { id: 'release', text: phrase`${cap('drop')} releases the bomb and wins the battle` };
  }
  return bomberReady(c);
}
