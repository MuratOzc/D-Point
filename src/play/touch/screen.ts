import { artilleryOffer } from '../../battle/match/actions.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { salvoOf } from '../../battle/match/fire.ts';
import { C } from '../../view/colours.ts';
import type { HudFrame } from '../hud/frame.ts';
import { drawFlight } from '../hud/flight.ts';
import { drawMinimap, drawScore } from '../hud/panels.ts';
import type { Pen } from '../hud/pen.ts';
import { gunArt } from '../hud/pictures.ts';
import { PlanView } from '../hud/plan.ts';
import { gearWord } from '../hud/status.ts';
import type { Room, SmallScreen, Told } from '../hud/small.ts';
import { store } from '../store.ts';
import type { Fingers } from './fingers.ts';
import { layoutOf, mapBox, tilesOf, unitOf, type Area, type Button, type Layout } from './layout.ts';
import { handOf, wishesOf } from './needs.ts';
import { drawSlider, drawStick, drawTile, drawTrigger, faceOf, type Face, type Shot } from './paint.ts';
import { named, phrase, told as wordFor } from '../../words/index.ts';

export interface Controls { area(): Area; power(): number; leaving(): number; }

const WORDS: Partial<Record<string, string>> = { lock: 'Lock', leave: 'Leave', deploy: 'Deploy', guns: 'Artillery', call: 'Fire here' };
const SIGNS: Partial<Record<string, Face['sign']>> = { sight: 'sight', pause: 'pause', talk: 'talk', scores: 'list', close: 'close', zeroUp: 'plus', zeroDown: 'minus', before: 'left', next: 'right' };
const seconds = (s: number) => (s < 9.95 ? s.toFixed(1) : String(Math.ceil(s)));

export class TouchScreen implements SmallScreen {
  room: Room;
  private readonly plan = new PlanView();
  private readonly fingers: Fingers;
  private readonly controls: Controls;

  constructor(fingers: Fingers, controls: Controls) { this.fingers = fingers; this.controls = controls; this.room = this.roomIn(controls.area()); }

  private roomIn(a: Area): Room {
    const u = unitOf(a), map = mapBox(a), beside = map.x + map.w + 8, low = a.h - a.bottom, sideTop = a.top + 150 * u;
    return {
      kills: a.w - a.right - 66, chat: { x: beside, y: a.top + 190 * u }, loss: { x: beside, top: a.top + 6, wide: Math.min(150, Math.max(110, a.w / 2 - 124 - beside)) },
      sites: { left: a.left + 30, right: a.w - a.right - 84, top: a.top + 86, bottom: low - 90 * u, sideTop, sideBottom: Math.max(sideTop, low - 170 * u), lowLeft: a.w * 0.38, lowRight: a.w * 0.62 },
      floor: a.top + 142, top: a.top + 64, hint: a.top + 100, edge: { left: a.left, right: a.right }, fps: { x: beside, y: a.top + 20 },
    };
  }

  draw(p: Pen, f: HudFrame, told: Told) {
    const area = this.controls.area(), hand = handOf(f, store.get().mapMode), layout = layoutOf(area, hand, wishesOf(f, hand, told.slots, told.home, told.hint, tilesOf(area)));
    this.fingers.layout = layout;
    this.room = this.roomIn(area);
    if (hand === 'watch' || hand === 'ride') this.room.sites.sideBottom = Math.max(this.room.sites.sideTop, area.h - area.bottom - 210 * layout.unit);
    if (hand !== 'plane' && layout.buttons.some((b) => b.place === 'fire2')) Object.assign(this.room.sites, { left: area.left + 152 * layout.unit, right: area.w - area.right - 104 * layout.unit, sideTop: area.top + 100 * layout.unit, sideBottom: area.top + 200 * layout.unit });
    drawScore(p, f, area.top, true);
    if (f.vehicle && layout.buttons.some((b) => b.place === 'map')) this.state(p, f, told, layout);
    if (hand === 'strike') this.order(p, f, told, area);
    if (store.get().scoreboard) return;
    if (layout.stick) drawStick(p, layout, this.fingers.stick, hand === 'heli' ? [phrase`Climb`, phrase`Sink`] : null);
    if (layout.slider) drawSlider(p, layout.slider, layout.unit, this.controls.power(), false);
    for (const b of layout.buttons) this.button(p, f, told, layout, b);
    if (f.view === 'sight' && f.def?.kind === 'ground') this.distance(p, f, layout);
  }

  private button(p: Pen, f: HudFrame, told: Told, l: Layout, b: Button) {
    const pressed = this.fingers.pressed.has(b.id);
    if (b.place === 'map') return;
    if (b.round) { drawTrigger(p, told.pictures, b, b.act === 'drop' ? this.bomb(f, told) : this.shot(f, told), l.unit, pressed); return; }
    drawTile(p, told.pictures, b, this.face(f, told, b), l.unit, pressed);
  }
  private bomb(f: HudFrame, told: Told): Shot {
    const v = f.vehicle!, s = v.weapons[v.activeWeapon], art = told.slots.find((q) => q.id === `store${v.activeWeapon}`)?.picture ?? gunArt(f.def!.weapons[v.activeWeapon]), waits = s.reload >= 0.05 && s.reloadTotal >= 0.8;
    return { art, ready: !waits, share: waits ? 1 - s.reload / s.reloadTotal : null, clock: waits ? seconds(s.reload) : '', amount: String(s.ammo.reduce((a, b) => a + b, 0)) };
  }
  private shot(f: HudFrame, told: Told): Shot {
    const v = f.vehicle!, def = f.def!, at = def.kind === 'ground' ? v.activeWeapon : def.weapons.findIndex((w) => w.mount === 'fixed'), s = v.weapons[at], any = (s?.ammo.reduce((a, b) => a + b, 0) ?? 0) > 0;
    const art = (def.kind === 'ground' && told.slots.find((q) => q.on && q.id.startsWith('round'))?.picture) || gunArt(def.weapons[Math.max(0, at)]);
    if (!s || !any || s.reload < 0.05 || s.reloadTotal < 0.8) return { art, ready: any, share: null, clock: '' };
    return { art, ready: false, share: 1 - s.reload / s.reloadTotal, clock: seconds(s.reload) };
  }
  private face(f: HudFrame, told: Told, b: Button): Face {
    const v = f.vehicle, def = f.def, slot = told.slots.find((s) => s.id === b.id), word = WORDS[b.id] && wordFor(WORDS[b.id]!), held = told.slots.find((s) => s.id === `store${v?.activeWeapon}`);
    if (slot && b.place === 'round') return { ...faceOf(slot), progress: undefined, clock: undefined };
    if (slot) return faceOf(slot);
    if (b.id === 'leave') return { text: word, hot: true, ...(this.controls.leaving() > 0 && { progress: this.controls.leaving() }) };
    if (b.id === 'deploy' && f.ride?.backS) return { text: phrase`Ready in ${f.ride.backS}` };
    if (word) return { text: word, on: (b.id === 'lock' && !!v?.lock) || b.id === 'call', lit: b.id !== 'call' || !told.cursor.why };
    if (b.id === 'mg') { const i = def!.weapons.findIndex((w, n) => w.kind === 'mg' && n !== v!.activeWeapon); return { art: gunArt(def!.weapons[Math.max(0, i)]) }; }
    if (b.id === 'range') return { text: (def as GroundDef).optics.lrf ? phrase`Laser` : phrase`Range` };
    if (b.id === 'magnify') return { text: `${f.zoom}×` };
    if (b.id === 'salvo') return { text: `${salvoOf(def!.weapons[v!.activeWeapon], v!.weapons[v!.activeWeapon])}×` };
    if (b.id === 'drop' && b.act === 'fire') return { art: this.shot(f, told).art };
    if (b.id === 'drop') return held ? { ...faceOf(held), amount: held.amount, on: true } : {};
    if (b.id === 'store') { const all = told.slots.filter((s) => s.id.startsWith('store') && s.lit), i = all.findIndex((s) => s.on), s = all[(i + 1) % all.length]; return s ? { ...faceOf(s), on: false } : {}; }
    return { sign: SIGNS[b.id], on: b.id === 'sight' && (f.view === 'sight' || f.view === 'bombsight') };
  }

  private state(p: Pen, f: HudFrame, told: Told, l: Layout) {
    if (store.get().scoreboard) return;
    const v = f.vehicle!, def = f.def!, u = l.unit, area = this.controls.area(), air = def.kind === 'air', x = area.left + (air ? 172 : 178) * u, reach = (air ? 30 : 34) * u, low = area.h - area.bottom - 12 * u, big = (26 * u) / p.k, less = (14 * u) / p.k;
    drawMinimap(p, f, told.feeds, l.map);
    this.plan.draw(p.c, def, v.crew, v.modules, v.turretYaw, x, low - reach + 4 * u, reach, p.k, p.dpr);
    if (def.kind === 'ground') {
      const kmh = String(Math.round((Math.abs(v.trackL + v.trackR) / 2) * 3.6));
      p.text(kmh, x + 32 * u, low, big, C.paper, -1, 'head');
      const beside = x + 32 * u + p.width(kmh, big, 'head') + 4;
      p.text(named('km/h'), beside, low, less, C.paper);
      p.text(gearWord(v, def), beside, low - 15 * u, less, C.paper);
    } else drawFlight(p, f, v, def, { x: x + 53 * u, low, round: 19 * u, first: x + 76 * u, second: x + 152 * u, row: 16 * u, big: 20 * u, small: 11.5 * u, short: true });
  }
  private distance(p: Pen, f: HudFrame, l: Layout) {
    const a = l.buttons.find((b) => b.place === 'zeroDown'), b = l.buttons.find((q) => q.place === 'zeroUp'), v = f.vehicle!;
    if (!a || !b) return;
    const x = (a.x + a.w + b.x) / 2, y = a.y + a.h / 2;
    p.text(`${Math.round(f.zeroM)} m`, x, y + 3, 19 * l.unit / p.k, C.paper, 0, 'head', 0);
    p.text(v.rangeM === null ? phrase`Sight` : phrase`Target ${Math.round(v.rangeM / 10) * 10}`, x, y + 18 * l.unit, 12 * l.unit / p.k, v.rangeM === null ? C.dim : C.signal, 0, 'text', 0);
    p.back(a.x + a.w / 2, a.y + 4, b.x - a.x, a.h - 8);
  }
  private order(p: Pen, f: HudFrame, told: Told, a: Area) {
    const offer = artilleryOffer(f.session.world, f.me), x = a.left + 14, wide = told.cursor.left - 34 - x, y = a.top + 40, { why } = told.cursor;
    p.text(phrase`Artillery`, x, y, 25 / p.k, C.signal, -1, 'head', 3);
    p.text(offer.cost ? phrase`${offer.cost} SP` : phrase`Free`, x, y + 32, 26 / p.k, offer.can ? C.paper : C.red, -1, 'head', 3);
    for (const [i, row] of p.rows(why ?? phrase`Drag the ring to the target`, wide, 15 / p.k).entries()) p.text(row, x, y + 60 + i * 19, 15 / p.k, why ? C.red : C.paper);
  }
}
