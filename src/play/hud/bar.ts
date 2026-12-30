import { clamp } from '../../core/math.ts';
import type { AirDef, GroundDef, VehicleDef } from '../../core/types/vehicles.ts';
import type { VehicleState, WeaponState } from '../../core/types/state.ts';
import { flapNext, indicated } from '../../battle/air/flaps.ts';
import { artilleryOffer, repairSeconds } from '../../battle/match/actions.ts';
import { ARTY, SPAWN_PROTECT_S } from '../../battle/match/consts.ts';
import { towOffer, towedBy } from '../../battle/ground/tow.ts';
import { isSecondary, salvoOf } from '../../battle/match/fire.ts';
import { codeNow, codeOf, hits, keyLabel, type ActionId, type Realm } from '../input/keys.ts';
import { isSign } from '../input/pad/signs.ts';
import { store } from '../store.ts';
import { heliReadout } from '../../battle/air/heli.ts';
import { needOf } from './approach.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { C } from '../../view/colours.ts';
import { REM, T, type Pen } from './pen.ts';
import { Pictures, gunArt, roundArt, storeArt, type ArtId } from './pictures.ts';
import { roundSlots, storeSlots } from './slots.ts';
import { isLow } from './status.ts';
import { named, phrase, t, told } from '../../words/index.ts';

export const FLAP_NAME = ['Up', 'Combat', 'Take-off', 'Landing'] as const;
export const BAR_HIGH = 16.8 * REM;
const sum = (s: WeaponState) => s.ammo.reduce((a, b) => a + b, 0);

export interface Slot {
  id: string;
  key: ActionId | null;
  picture: ArtId;
  amount: string;
  tone?: 'low' | 'none' | 'small';
  tag?: string;
  name?: string;
  lit: boolean;
  on?: boolean;
  next?: boolean;
  alarm?: boolean;
  progress?: number;
  clock?: string;
  why?: string;
  group?: number;
}
const seconds = (s: number) => (s < 9.95 ? s.toFixed(1) : String(Math.ceil(s)));
const reloading = (s: WeaponState) => s.reload > 0.05 && s.reloadTotal > 0.8;
const running = (s: WeaponState): Pick<Slot, 'progress' | 'clock'> => (reloading(s) ? { progress: 1 - s.reload / s.reloadTotal, clock: seconds(s.reload) } : {});

export function groundSlots(f: HudFrame, v: VehicleState, def: GroundDef, full: readonly (readonly number[])[]): Slot[] {
  const out: Slot[] = [], busy = v.repair, offer = artilleryOffer(f.session.world, f.me), work = repairSeconds({ v, def }), done = busy.total > 0 ? { progress: 1 - busy.left / busy.total, clock: seconds(busy.left) } : {};
  const rounds = roundSlots(def), art = rounds.map(({ weapon, ammo }) => roundArt(def.weapons[weapon], def.weapons[weapon].ammo[ammo].shell));
  rounds.forEach(({ weapon, ammo }, i) => {
    const w = def.weapons[weapon], s = v.weapons[weapon], n = s.ammo[ammo] ?? 0, held = weapon === v.activeWeapon, loaded = ammo === s.loaded, most = full[weapon]?.[ammo] ?? n;
    if (most <= 0 && !loaded) return;
    if (w.byHandS) {
      const left = s.magazine, spare = n - left;
      out.push({ id: `round${i}`, key: `round${i + 1}` as ActionId, picture: art[i], amount: String(left), tone: left ? undefined : 'none', lit: left > 0, on: held, ...(spare > 0 && !reloading(s) && { tag: `+${spare}` }), ...running(s), why: n > 0 ? phrase`Stand still and the commander hangs up new rockets` : phrase`${named(w.name)}: none left` });
      return;
    }
    out.push({
      id: `round${i}`, key: `round${i + 1}` as ActionId, picture: art[i], ...(art.filter((a) => a === art[i]).length > 1 && { name: w.ammo[ammo].shell.name.replace(/^\d+ cm /, '').split(' ')[0] }), amount: String(n), tone: n === 0 ? 'none' : isLow(n, most) ? 'low' : undefined, lit: n > 0, on: held && loaded, next: held && !loaded && ammo === s.next,
      ...(loaded && n > 0 && running(s)), why: phrase`${w.ammo[ammo].shell.name}: none left`,
    });
  });
  if (def.smokeSalvos) out.push({ id: 'smoke', key: 'smoke', group: 1, picture: 'smoke', amount: String(v.smoke), tone: v.smoke ? undefined : 'none', lit: v.smoke > 0 });
  out.push({
    id: 'artillery', key: 'artillery', group: 1, picture: 'artillery', on: store.get().mapMode === 'artillery', lit: offer.can,
    ...(offer.readyInS > 0 ? { progress: 1 - offer.readyInS / ARTY.cooldownS, clock: String(Math.ceil(offer.readyInS)), amount: phrase`${offer.cost} SP`, tone: offer.can ? 'small' as const : 'none' as const } : { amount: offer.can ? phrase`Free` : '', tone: 'small' as const }),
  });
  out.push({ id: 'repair', key: 'repair', group: 1, picture: 'repair', lit: work > 0 && v.fire <= 0, on: busy.kind === 'repair', amount: work > 0 && busy.kind !== 'repair' ? phrase`${Math.ceil(work)} s` : '', tone: 'small', ...(busy.kind === 'repair' && done) });
  if (def.fpe) out.push({ id: 'extinguisher', key: 'extinguish', group: 1, picture: 'extinguisher', lit: v.fire > 0 && (v.fpe > 0 || busy.kind === 'extinguish'), alarm: v.fire > 0, amount: String(v.fpe), tone: v.fpe ? undefined : 'none', ...(busy.kind === 'extinguish' && done) });
  const tied = !!v.tow || towedBy(f.session.world, v) !== null;
  out.push({ id: 'tow', key: 'tow', group: 1, picture: 'tow', lit: towOffer(f.session.world, v).otherId !== null, on: tied, amount: tied ? phrase`Let go` : '', tone: 'small' });
  if (def.optics.thermal) out.push({ id: 'thermal', key: 'thermal', group: 1, picture: 'thermal', lit: true, on: f.thermal, amount: '' });
  return out;
}
export function airSlots(v: VehicleState, def: AirDef, taken: readonly boolean[]): Slot[] {
  const out: Slot[] = [], fuel = v.fuel ?? 1, serve = v.service && v.service.left > 0 ? v.service : null, gone = def.modules.some((m, i) => m.type === 'gear' && v.modules[i].hp <= 0), set = v.flapsSet ?? 0;
  storeSlots(def).forEach((i, n) => {
    if (!taken[i]) return;
    const w = def.weapons[i], s = v.weapons[i], left = sum(s), on = i === v.activeWeapon, salvo = Math.min(salvoOf(w, s), left);
    out.push({ id: `store${i}`, key: `store${n + 1}` as ActionId, picture: storeArt(w, def.era), amount: String(left), tone: left ? undefined : 'none', lit: left > 0, on, ...(on && salvo > 1 && { tag: `${salvo}×` }), ...(left > 0 && running(s)) });
  });
  if (def.flares) out.push({ id: 'flares', key: 'flares', group: 1, picture: 'flares', amount: String(v.flares), tone: v.flares === 0 ? 'none' : isLow(v.flares, def.flares) ? 'low' : undefined, lit: v.flares > 0, why: phrase`No flares left` });
  if (def.flaps) {
    const torn = v.flaps === undefined, mine = !torn && !def.flaps.auto, further = flapNext(v, def);
    out.push({ id: 'flaps', key: 'flaps', group: 1, picture: 'flaps', amount: torn ? phrase`Gone` : mine ? told(FLAP_NAME[set]) : phrase`Auto`, tone: torn ? 'none' : 'small', lit: mine && (set > 0 || (further !== null && indicated(v) <= further.ms)), on: mine && set > 0 });
  }
  if (def.rotor) {
    const on = heliReadout(v).hover;
    out.push({ id: 'hover', key: 'flaps', group: 1, picture: 'hover', amount: on ? phrase`On` : phrase`Hover`, tone: 'small', lit: !v.grounded, on });
  } else out.push({ id: 'gear', key: 'landingGear', group: 1, picture: 'gear', amount: gone ? phrase`Gone` : v.gearDown ? phrase`Down` : phrase`Up`, tone: gone ? 'none' : 'small', lit: !v.grounded && !gone, on: v.gearDown && !v.grounded, why: gone ? phrase`The landing gear is gone` : phrase`The gear stays down on the ground` });
  out.push({ id: 'service', key: null, group: 1, picture: 'service', amount: phrase`${Math.round(fuel * 100)} %`, tone: fuel < 0.2 ? 'none' : 'small', lit: serve !== null || needOf(v, def) !== null, ...(serve && { progress: Math.min(serve.repair, serve.rearm, serve.fuel), clock: String(Math.ceil(serve.left)) }) });
  return out;
}

const LONE = new Set(['repair', 'tow', 'service']);
/** What cannot be used now and needs no watching stays out of the bar. */
export const needed = (s: Slot): boolean => (s.id === 'flaps' ? s.amount !== phrase`Auto` : !LONE.has(s.id) || s.lit || s.on === true || s.progress !== undefined);

interface Caption { text: string; share: number | null; }
const REPAIR = { none: '', repair: 'Repairing', extinguish: 'Putting out the fire', crew: 'Crew changing seats' };

export class ActionBar {
  id = -1;
  full: number[][] = [];
  readonly pictures = new Pictures();
  private readonly pressed = new Map<ActionId, number>();
  private asked: ActionId[] = [];
  private shown: Slot[] = [];
  onPress: (how: 'switchOn' | 'switchOff' | 'switchNo') => void = () => {};
  private clock = 0;
  private realm: Realm = 'ground';

  constructor() {
    const on = (e: Event): void => {
      if ((e as KeyboardEvent).repeat || e.target instanceof HTMLInputElement) return;
      const code = codeOf(e);
      for (const id of WATCHED) if (hits(code, id, this.realm)) { this.pressed.set(id, this.clock); this.asked.push(id); }
    };
    addEventListener('keydown', on);
    addEventListener('mousedown', on);
  }

  read(f: HudFrame): Slot[] {
    const v = f.vehicle!, def = f.def!;
    this.clock += f.dt;
    this.realm = def.kind;
    this.follow(v);
    return def.kind === 'ground' ? groundSlots(f, v, def, this.full) : airSlots(v, def, this.full.map((x) => x.some((n) => n > 0)));
  }
  draw(p: Pen, f: HudFrame, fd: Feeds, bail: number) {
    const v = f.vehicle!, def = f.def!, { r, w, h } = p, all = this.read(f), slots = all.filter(needed), wide = p.snap(7.8 * r), high = p.snap(9.4 * r), gap = p.snap(0.5 * r), apart = p.snap(1.6 * r);
    if (store.get().mapMode === 'off') for (const id of this.asked) this.answer(id, all, fd);
    this.asked.length = 0;
    this.shown = all;
    let full = -gap;
    slots.forEach((s, i) => { full += wide + gap + (i && s.group !== slots[i - 1].group ? apart : 0); });
    const y = p.snap(h - 2.4 * r - high);
    let x = p.snap((w - full) / 2);
    const x0 = x;
    slots.forEach((s, i) => { if (i && s.group !== slots[i - 1].group) x += apart; this.slot(p, s, x, y, wide, high); x += wide + gap; });
    this.head(p, f, v, def, x0, full, y - gap, bail);
    return y - gap - 3.8 * r - 0.7 * r;
  }

  private answer(id: ActionId, now: readonly Slot[], fd: Feeds) {
    const mine = this.shown.filter((q) => q.key === id), was = mine.find((q) => q.lit) ?? mine[0];
    if (!was) return;
    if (!was.lit && was.why) fd.tell(was.why, 'bad');
    this.onPress(!was.lit ? 'switchNo' : was.on && !now.find((q) => q.id === was.id)?.on ? 'switchOff' : 'switchOn');
  }

  private follow(v: VehicleState) {
    if (v.id !== this.id) { this.id = v.id; this.full = v.weapons.map(() => []); }
    v.weapons.forEach((s, i) => s.ammo.forEach((n, t) => { this.full[i][t] = Math.max(this.full[i][t] ?? 0, n); }));
  }

  private art(p: Pen, id: ArtId, x: number, y: number, w: number, dim: boolean) {
    const a = this.pictures.at(id, Math.round(w * p.dpr), dim);
    if (a) p.c.drawImage(a, p.snap(x), p.snap(y), a.width / p.dpr, a.height / p.dpr);
  }

  private slot(p: Pen, s: Slot, x: number, y: number, w: number, h: number) {
    const { k, r } = p, moving = s.progress !== undefined, hot = s.alarm || (s.id === 'repair' && s.lit), touched = s.key ? this.clock - (this.pressed.get(s.key) ?? -9) : 9, lit = s.on || hot, ink = lit ? C.ink : s.lit || moving ? C.paper : C.faint, art = 5.8 * r;
    p.plate(x, y, w, h, hot ? C.amber : s.on ? C.paper : touched < 0.14 ? 'rgba(96,103,103,.86)' : 'rgba(20,26,28,.74)');
    if (moving) { const q = p.snap(h * clamp(s.progress!, 0, 1)); p.rect(x, y + h - q, w, q, lit ? 'rgba(14,17,19,.2)' : 'rgba(244,241,234,.24)'); }
    this.art(p, s.picture, x + (w - art) / 2, y + 1.3 * r, art, !s.lit && !moving);
    if (s.key) this.keycap(p, s.key, x + 0.7 * r, y + 2.2 * r, 3.4 * r, ink); else p.text(phrase`Fuel`, x + 0.7 * r, y + 2.2 * r, 14, ink, -1, 'text', 0);
    const tag = s.tag ?? s.name;
    if (tag) this.squeezed(p, tag, x + w - 0.6 * r, y + 2.1 * r, 14, 4 * r, ink, 1);
    const amount = moving ? s.clock! : s.amount, small = !moving && /[a-z%]/i.test(amount);
    if (amount) this.squeezed(p, amount, x + w / 2, y + h - (small ? 0.9 : 0.8) * r, small ? T.t6 : 21.6, w - 0.8 * r, !lit && s.tone === 'none' ? C.red : !lit && s.tone === 'low' ? C.amber : ink, 0);
    if (s.next) p.rect(x, y + h - 3 * k, w, 3 * k, C.signal);
  }

  private keycap(p: Pen, id: ActionId, x: number, base: number, room: number, ink: string) {
    const { k } = p, code = codeNow(id, this.realm) ?? '', button = /^Mouse([0-2])$/.exec(code);
    if (button) {
      const w = 11 * k, h = 15 * k, b = Number(button[1]);
      p.path.fixed(`mouse${b}${ink}`, x, base - h + k, [-k, -k, w + k, h + k], (c) => {
        c.beginPath();
        c.roundRect(0, 0, w, h, w / 2);
        c.strokeStyle = c.fillStyle = ink;
        c.lineWidth = 1.5 * k;
        c.stroke();
        c.clip();
        if (b === 1) c.fillRect(w * 0.34, h * 0.08, w * 0.32, h * 0.36); else c.fillRect(b ? w * 0.54 : 0, 0, w * 0.46, h * 0.44);
      });
      return w;
    }
    const label = keyLabel(id, this.realm);
    return this.squeezed(p, label, x, base, isSign(label) ? 19 : 16, room, ink, -1);
  }
  private squeezed(p: Pen, text: string, x: number, y: number, size: number, room: number, ink: string, align: -1 | 0 | 1) {
    const { c } = p, wide = p.width(text, size), fit = Math.min(1, room / wide);
    if (fit === 1) { p.text(text, x, y, size, ink, align, 'text', 0); return wide; }
    c.save();
    c.translate(x, y);
    c.scale(fit, 1);
    p.text(text, 0, 0, size, ink, align, 'text', 0);
    p.restore();
    return wide * fit;
  }

  private head(p: Pen, f: HudFrame, v: VehicleState, def: VehicleDef, x0: number, full: number, bottom: number, bail: number) {
    const { k, r } = p, guns = def.weapons.map((w, i) => ({ w, i })).filter(({ w, i }) => (w.kind === 'mg' || w.kind === 'autocannon') && (def.kind === 'ground' ? isSecondary(def, w) : w.mount === 'fixed') && (this.full[i]?.some((n) => n > 0) ?? false)), high = p.snap(3.8 * r), y = p.snap(bottom - high), base = y + 2.65 * r, said = this.words(f, v, bail) ?? { text: this.held(v, def), share: null };
    const art = 6.6 * r, cells = guns.map(({ w, i }) => { const s = v.weapons[i], total = sum(s), most = this.full[i].reduce((a, b) => a + b, 0), key: ActionId = def.kind === 'ground' ? 'mg' : 'fire'; return { w, s, total, most, key, wide: (codeNow(key, this.realm)?.startsWith('Mouse') ? 11 * k : Math.min(5 * r, p.width(keyLabel(key, this.realm), 16))) + art + p.width(String(total), T.t5) + 2.4 * r }; });
    const store = def.kind === 'air' && said.share === null && this.held(v, def) !== '', drop = store ? Math.min(5 * r, p.width(keyLabel('drop', 'air'), 16)) + r : 0, wide = Math.max(full, p.width(said.text, T.t5) + drop + 2 * r + cells.reduce((a, q) => a + q.wide, 0)), x = p.snap(x0 + full / 2 - wide / 2);
    if (!said.text && !cells.length) return;
    p.plate(x, y, wide, high, 'rgba(20,26,28,.74)');
    if (said.share !== null) p.rect(x, y + high - 3 * k, wide * clamp(said.share, 0, 1), 3 * k, C.signal);
    if (store) this.keycap(p, 'drop', x + r, base - k, 5 * r, C.dim);
    p.text(said.text, x + r + drop, base, T.t5, C.paper, -1, 'text', 0);
    let q = x + wide;
    for (const { s, w, total, most, key, wide: cell } of cells) {
      q -= cell;
      const busy = reloading(s), at = q + this.keycap(p, key, q + 0.4 * r, base - k, 5 * r, C.dim) + 1.1 * r;
      this.art(p, gunArt(w), at, y + high / 2 - art / 8, art, total === 0);
      p.text(String(total), at + art + 0.6 * r, base, T.t5, total === 0 ? C.red : isLow(total, most) ? C.amber : busy ? C.faint : C.paper, -1, 'text', 0);
    }
  }
  private held(v: VehicleState, def: VehicleDef) {
    const s = v.weapons[v.activeWeapon], w = def.weapons[v.activeWeapon], shell = w?.ammo[s?.next ?? 0]?.shell;
    if (!s || !w || !shell) return '';
    if (def.kind === 'air') return this.full[v.activeWeapon]?.some((n) => n > 0) && w.mount !== 'fixed' ? `${named(w.name)}${salvoOf(w, s) > 1 ? phrase`, ${salvoOf(w, s)} at once` : ''}` : '';
    const name = named(shell.name), kind = t().common.shellKind[shell.type];
    return name.includes(kind) ? name : `${name}, ${kind}`;
  }

  private words(f: HudFrame, v: VehicleState, bail: number): Caption | null {
    const safe = v.invulnerableUntil - f.session.world.time, r = v.repair;
    if (bail > 0) return { text: phrase`Leaving the vehicle`, share: bail };
    if (r.kind !== 'none' && r.total > 0) return { text: phrase`${told(REPAIR[r.kind])}, ${seconds(r.left)} s`, share: 1 - r.left / r.total };
    if (safe > 0) return { text: phrase`Safe until you fire, ${seconds(safe)} s`, share: safe / SPAWN_PROTECT_S };
    return null;
  }
}
const WATCHED: readonly ActionId[] = ['round1', 'round2', 'round3', 'round4', 'smoke', 'artillery', 'repair', 'extinguish', 'tow', 'thermal', 'store1', 'store2', 'store3', 'store4', 'store5', 'flares', 'flaps', 'landingGear'];
