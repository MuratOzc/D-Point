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
import type { Pen } from './pen.ts';
import { Pictures, gunArt, roundArt, storeArt, type ArtId } from './pictures.ts';
import { roundSlots, storeSlots } from './slots.ts';
import { SHELL_KIND, isLow } from './status.ts';

export const FLAP_NAME = ['Up', 'Combat', 'Take-off', 'Landing'] as const;
const SIDE = 56, STRIP = 16, GAP = 4, ROW = 22, FOOT = 14, NOTE_S = 2.8;
export const BAR_HIGH = FOOT + SIDE + STRIP + GAP + ROW + 6;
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
      out.push({ id: `round${i}`, key: `round${i + 1}` as ActionId, picture: art[i], amount: String(left), tone: left ? undefined : 'none', lit: left > 0, on: held, ...(spare > 0 && !reloading(s) && { tag: `+${spare}` }), ...running(s), why: n > 0 ? 'Stand still and the commander hangs up new rockets' : `${w.name}: none left` });
      return;
    }
    out.push({
      id: `round${i}`, key: `round${i + 1}` as ActionId, picture: art[i], ...(art.filter((a) => a === art[i]).length > 1 && { name: w.ammo[ammo].shell.name.replace(/^\d+ cm /, '').split(' ')[0] }), amount: String(n), tone: n === 0 ? 'none' : isLow(n, most) ? 'low' : undefined, lit: n > 0, on: held && loaded, next: held && !loaded && ammo === s.next,
      ...(loaded && n > 0 && running(s)), why: `${w.ammo[ammo].shell.name}: none left`,
    });
  });
  if (def.smokeSalvos) out.push({ id: 'smoke', key: 'smoke', group: 1, picture: 'smoke', amount: String(v.smoke), tone: v.smoke ? undefined : 'none', lit: v.smoke > 0 });
  out.push({
    id: 'artillery', key: 'artillery', group: 1, picture: 'artillery', on: store.get().mapMode === 'artillery', lit: offer.can,
    ...(offer.readyInS > 0 ? { progress: 1 - offer.readyInS / ARTY.cooldownS, clock: String(Math.ceil(offer.readyInS)), amount: `${offer.cost} SP`, tone: offer.can ? 'small' as const : 'none' as const } : { amount: offer.can ? 'Free' : '', tone: 'small' as const }),
  });
  out.push({ id: 'repair', key: 'repair', group: 1, picture: 'repair', lit: work > 0 && v.fire <= 0, amount: work > 0 && busy.kind !== 'repair' ? `${Math.ceil(work)} s` : '', tone: 'small', ...(busy.kind === 'repair' && done) });
  if (def.fpe) out.push({ id: 'extinguisher', key: 'extinguish', group: 1, picture: 'extinguisher', lit: v.fire > 0 && (v.fpe > 0 || busy.kind === 'extinguish'), alarm: v.fire > 0, amount: String(v.fpe), tone: v.fpe ? undefined : 'none', ...(busy.kind === 'extinguish' && done) });
  const tied = !!v.tow || towedBy(f.session.world, v) !== null;
  out.push({ id: 'tow', key: 'tow', group: 1, picture: 'tow', lit: towOffer(f.session.world, v).otherId !== null, on: tied, amount: tied ? 'Let go' : '', tone: 'small' });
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
  if (def.flares) out.push({ id: 'flares', key: 'flares', group: 1, picture: 'flares', amount: String(v.flares), tone: v.flares === 0 ? 'none' : isLow(v.flares, def.flares) ? 'low' : undefined, lit: v.flares > 0, why: 'No flares left' });
  if (def.flaps) {
    const torn = v.flaps === undefined, mine = !torn && !def.flaps.auto, further = flapNext(v, def);
    out.push({ id: 'flaps', key: 'flaps', group: 1, picture: 'flaps', amount: torn ? 'Gone' : mine ? FLAP_NAME[set] : 'Auto', tone: torn ? 'none' : 'small', lit: mine && (set > 0 || (further !== null && indicated(v) <= further.ms)), on: mine && set > 0 });
  }
  if (def.rotor) {
    const on = heliReadout(v).hover;
    out.push({ id: 'hover', key: 'flaps', group: 1, picture: 'hover', amount: on ? 'On' : 'Hover', tone: 'small', lit: !v.grounded, on });
  } else out.push({ id: 'gear', key: 'landingGear', group: 1, picture: 'gear', amount: gone ? 'Gone' : v.gearDown ? 'Down' : 'Up', tone: gone ? 'none' : 'small', lit: !v.grounded && !gone, on: v.gearDown && !v.grounded, why: gone ? 'The landing gear is gone' : 'The gear stays down on the ground' });
  out.push({ id: 'service', key: null, group: 1, picture: 'service', amount: `${Math.round(fuel * 100)} %`, tone: fuel < 0.2 ? 'none' : 'small', lit: serve !== null || needOf(v, def) !== null, ...(serve && { progress: Math.min(serve.repair, serve.rearm, serve.fuel), clock: String(Math.ceil(serve.left)) }) });
  return out;
}

interface Caption { text: string; share: number | null; }
const REPAIR = { none: '', repair: 'Repairing', extinguish: 'Putting out the fire', crew: 'Crew changing seats' };

export class ActionBar {
  id = -1;
  full: number[][] = [];
  readonly pictures = new Pictures();
  private pick = '';
  private note = { text: '', left: 0 };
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
    this.follow(v, def, f.dt);
    return def.kind === 'ground' ? groundSlots(f, v, def, this.full) : airSlots(v, def, this.full.map((x) => x.some((n) => n > 0)));
  }
  draw(p: Pen, f: HudFrame, fd: Feeds, bail: number) {
    const v = f.vehicle!, def = f.def!, { k, w, h } = p, slots = this.read(f), side = p.snap(SIDE * k), strip = p.snap(STRIP * k), gap = p.snap(GAP * k);
    if (store.get().mapMode === 'off') for (const id of this.asked) this.answer(id, slots, fd);
    this.asked.length = 0;
    this.shown = slots;
    let wide = -gap;
    slots.forEach((s, i) => { wide += side + gap + (i && s.group !== slots[i - 1].group ? gap : 0); });
    const x0 = p.snap((w - wide) / 2), y = p.snap(h - FOOT * k - side - strip);
    let x = x0;
    slots.forEach((s, i) => { if (i && s.group !== slots[i - 1].group) x += gap; this.slot(p, s, x, y, side, strip); x += side + gap; });
    const row = p.snap(ROW * k), at = this.guns(p, v, def, x0, y - gap, row), q = this.words(f, v, bail);
    if (q) this.caption(p, q, at, y - gap - row, row);
    return y - gap - row - 6 * k;
  }

  private answer(id: ActionId, now: readonly Slot[], fd: Feeds) {
    const mine = this.shown.filter((q) => q.key === id), was = mine.find((q) => q.lit) ?? mine[0];
    if (!was) return;
    if (!was.lit && was.why) fd.tell(was.why, 'bad');
    this.onPress(!was.lit ? 'switchNo' : was.on && !now.find((q) => q.id === was.id)?.on ? 'switchOff' : 'switchOn');
  }

  private follow(v: VehicleState, def: VehicleDef, dt: number) {
    if (v.id !== this.id) { this.id = v.id; this.full = v.weapons.map(() => []); this.pick = ''; }
    v.weapons.forEach((s, i) => s.ammo.forEach((n, t) => { this.full[i][t] = Math.max(this.full[i][t] ?? 0, n); }));
    const s = v.weapons[v.activeWeapon], w = def.weapons[v.activeWeapon], shell = w?.ammo[s?.next ?? 0]?.shell;
    this.note.left = Math.max(0, this.note.left - dt);
    if (!s || !w || !shell) return;
    const pick = `${v.activeWeapon}.${s.next}.${def.kind === 'air' ? salvoOf(w, s) : 0}`;
    if (pick === this.pick) return;
    this.pick = pick;
    this.note = { text: def.kind === 'air' ? `${w.name}${salvoOf(w, s) > 1 ? `, ${salvoOf(w, s)} at once` : ''}` : shell.name.includes(SHELL_KIND[shell.type]) ? shell.name : `${shell.name}, ${SHELL_KIND[shell.type]}`, left: NOTE_S };
  }

  private ground(p: Pen, y: number, h: number) {
    const g = p.c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(100,109,99,.94)');
    g.addColorStop(1, 'rgba(40,46,41,.94)');
    return g;
  }
  private art(p: Pen, id: ArtId, x: number, y: number, w: number, dim: boolean) {
    const a = this.pictures.at(id, Math.round(w * p.dpr), dim);
    if (a) p.c.drawImage(a, p.snap(x), p.snap(y), a.width / p.dpr, a.height / p.dpr);
  }

  private slot(p: Pen, s: Slot, x: number, top: number, side: number, strip: number) {
    const { k, c } = p, y = top + strip, moving = s.progress !== undefined, touched = s.key ? this.clock - (this.pressed.get(s.key) ?? -9) : 9, hot = touched < 0.14;
    p.plate(x, top, side, strip, s.on ? C.paper : s.alarm ? C.red : hot ? '#59605a' : 'rgba(12,16,14,.86)');
    p.plate(x, y, side, side, this.ground(p, y, side));
    if (!s.key) p.text('Fuel', x + side / 2, top + strip / 2 + 4.6 * k, 13, C.dim, 0, 'text', 0);
    else this.keycap(p, s.key, x + side / 2, top + strip * 0.5, side - 4 * k, s.on || s.alarm ? C.ink : s.next ? C.signal : s.lit ? C.paper : C.faint);
    this.art(p, s.picture, x, y, side, !s.lit || moving);
    if (moving) {
      const cut = p.snap(side * (1 - clamp(s.progress!, 0, 1)));
      p.rect(x, y + cut, side, side - cut, 'rgba(240,234,219,.15)');
      c.save();
      c.beginPath();
      c.rect(x, y + cut, side, side - cut);
      c.clip();
      this.art(p, s.picture, x, y, side, false);
      p.restore();
      p.text(s.clock!, x + side / 2, y + side * 0.42 + 4 * k, 21, C.paper, 0, 'head', 4.6);
    }
    const small = s.tone === 'small' || /[a-z%]/i.test(s.amount), ink = s.tone === 'none' ? C.red : s.tone === 'low' ? C.signal : s.lit || moving ? C.paper : C.dim;
    if (s.amount) p.text(s.amount, x + side - 3.5 * k, y + side - 4 * k, small ? 14 : 21, ink, 1, small ? 'text' : 'head', small ? 3 : 3.4);
    if (s.name) this.squeezed(p, s.name, x + side / 2, y + 12 * k, 12, side - 6 * k, s.lit ? C.paper : C.dim, 2.6);
    if (s.tag) p.text(s.tag, x + 4 * k, y + 16 * k, 16, C.signal, -1, 'head', 3.4);
    if (s.next) { p.path.start(); p.path.move(x + side / 2 - 6 * k, y); p.path.to(x + side / 2 + 6 * k, y); p.path.to(x + side / 2, y + 6 * k); p.path.close(); p.path.fill(C.signal); }
    if (s.on || s.alarm) { c.strokeStyle = s.on ? C.paper : C.red; c.lineWidth = 2 * k; c.strokeRect(x + k, y + k, side - 2 * k, side - 2 * k); }
  }

  private keycap(p: Pen, id: ActionId, x: number, y: number, room: number, ink: string) {
    const { k } = p, code = codeNow(id, this.realm) ?? '', button = /^Mouse([0-2])$/.exec(code);
    if (button) {
      const w = 9 * k, h = 13 * k, b = Number(button[1]);
      p.path.fixed(`mouse${b}${ink}`, x - w / 2, y - h / 2, [-k, -k, w + k, h + k], (c) => {
        c.beginPath();
        c.roundRect(0, 0, w, h, w / 2);
        c.strokeStyle = c.fillStyle = ink;
        c.lineWidth = 1.3 * k;
        c.stroke();
        c.clip();
        if (b === 1) c.fillRect(w * 0.34, h * 0.08, w * 0.32, h * 0.36); else c.fillRect(b ? w * 0.54 : 0, 0, w * 0.46, h * 0.44);
      });
      return w;
    }
    const label = keyLabel(id, this.realm), sign = isSign(label);
    return this.squeezed(p, label, x, y + (sign ? 5.4 : 4.8) * k, sign ? 15.5 : 14, room, ink, 0);
  }
  private squeezed(p: Pen, text: string, x: number, y: number, size: number, room: number, ink: string, halo: number) {
    const { c } = p, wide = p.width(text, size), fit = Math.min(1, room / wide);
    c.save();
    c.translate(x, y);
    c.scale(fit, 1);
    p.text(text, 0, 0, size, ink, 0, 'text', halo);
    p.restore();
    return wide * fit;
  }

  private guns(p: Pen, v: VehicleState, def: VehicleDef, x0: number, bottom: number, high: number) {
    const { k } = p, list = def.weapons.map((w, i) => ({ w, i })).filter(({ w, i }) => (w.kind === 'mg' || w.kind === 'autocannon') && (def.kind === 'ground' || w.mount === 'fixed') && (this.full[i]?.some((n) => n > 0) ?? false));
    const y = bottom - high;
    let x = x0;
    for (const { w, i } of list) {
      const s = v.weapons[i], total = sum(s), most = this.full[i].reduce((a, b) => a + b, 0), key: ActionId = def.kind === 'ground' && isSecondary(def, w) ? 'mg' : 'fire', busy = reloading(s), share = busy ? 1 - s.reload / s.reloadTotal : w.magazine ? s.magazine / w.magazine : total / most;
      const label = codeNow(key, this.realm)?.startsWith('Mouse') ? 9 * k : Math.min(40 * k, p.width(keyLabel(key, this.realm), 14)), belt = 52 * k, digits = String(total), cell = label + 73 * k + belt + p.width(digits, 16, 'head') + 34 * k;
      p.plate(x, y, p.snap(cell), high, `rgba(12,16,14,${Math.max(0.8, p.veil).toFixed(2)})`);
      let q = x + 7 * k;
      this.keycap(p, key, q + label / 2, y + high / 2, 40 * k, C.dim);
      q += label + 7 * k;
      p.rect(p.snap(q - 3 * k), y, p.snap(70 * k), high, 'rgba(158,164,150,.95)');
      this.art(p, gunArt(w), q, y + (high - 16 * k) / 2, 64 * k, total === 0);
      q += 74 * k;
      this.belt(p, q, y + high / 2 - 4.5 * k, belt, 9 * k, clamp(share, 0, 1), busy);
      q += belt + 7 * k;
      p.text(digits, q, y + high / 2 + 5.4 * k, 16, total === 0 ? C.red : isLow(total, most) ? C.signal : C.paper, -1, 'head', 0);
      x += p.snap(cell) + p.snap(GAP * k);
    }
    return x;
  }
  private belt(p: Pen, x: number, y: number, w: number, h: number, share: number, busy: boolean) {
    const n = 13, step = w / n, lit = share * n, ink = busy ? C.dim : C.paper;
    for (let i = 0; i < n; i++) {
      const t = clamp(lit - i, 0, 1);
      p.rect(x + i * step, y, step * 0.62, h, 'rgba(240,234,219,.2)');
      if (t > 0) p.rect(x + i * step, y + h * (1 - t), step * 0.62, h * t, ink);
    }
  }

  private words(f: HudFrame, v: VehicleState, bail: number): Caption | null {
    const safe = v.invulnerableUntil - f.session.world.time, r = v.repair;
    if (bail > 0) return { text: 'Leaving the vehicle', share: bail };
    if (r.kind !== 'none' && r.total > 0) return { text: r.kind === 'crew' ? `${REPAIR.crew}, ${seconds(r.left)} s` : REPAIR[r.kind], share: r.kind === 'crew' ? 1 - r.left / r.total : null };
    if (safe > 0) return { text: `Safe until you fire, ${seconds(safe)} s`, share: safe / SPAWN_PROTECT_S };
    return this.note.left > 0 ? { text: this.note.text, share: null } : null;
  }
  private caption(p: Pen, q: Caption, x: number, y: number, high: number) {
    const { k } = p, wide = p.snap(p.width(q.text, 15) + 16 * k);
    p.plate(x, y, wide, high, `rgba(12,16,14,${Math.max(0.72, p.veil).toFixed(2)})`);
    if (q.share !== null) p.rect(x, y + high - 2.5 * k, wide * clamp(q.share, 0, 1), 2.5 * k, C.paper);
    p.text(q.text, x + 8 * k, y + high / 2 + (q.share === null ? 5 : 3.8) * k, 15, C.paper, -1, 'text', 0);
  }
}
const WATCHED: readonly ActionId[] = ['round1', 'round2', 'round3', 'round4', 'smoke', 'artillery', 'repair', 'extinguish', 'tow', 'thermal', 'store1', 'store2', 'store3', 'store4', 'store5', 'flares', 'flaps', 'landingGear'];
