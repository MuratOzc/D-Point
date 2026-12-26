import { artilleryOffer } from '../../battle/match/actions.ts';
import { freeRoam } from '../../battle/match/size.ts';
import type { GroundDef } from '../../core/types/vehicles.ts';
import { salvoOf } from '../../battle/match/fire.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { HudFrame } from '../hud/frame.ts';
import { siteBoard } from '../hud/map/mapDraw.ts';
import { drawMinimap } from '../hud/panels.ts';
import type { Pen } from '../hud/pen.ts';
import { gunArt } from '../hud/pictures.ts';
import { PlanView } from '../hud/plan.ts';
import type { Room, SmallScreen, Told } from '../hud/small.ts';
import { store } from '../store.ts';
import type { Fingers } from './fingers.ts';
import { layoutOf, mapBox, unitOf, type Area, type Button, type Layout } from './layout.ts';
import { handOf, wishesOf } from './needs.ts';
import { drawSlider, drawStick, drawTile, drawTrigger, faceOf, type Face, type Shot } from './paint.ts';

export interface Controls { area(): Area; power(): number; leaving(): number; }

const WORDS: Partial<Record<string, string>> = { lock: 'Lock', leave: 'Leave', deploy: 'Deploy', guns: 'Artillery', call: 'Fire here' };
const SIGNS: Partial<Record<string, Face['sign']>> = { sight: 'sight', pause: 'pause', close: 'close', zeroUp: 'plus', zeroDown: 'minus', before: 'left', next: 'right' };
const seconds = (s: number) => (s < 9.95 ? s.toFixed(1) : String(Math.ceil(s)));

export class TouchScreen implements SmallScreen {
  room: Room;
  private readonly plan = new PlanView();
  private readonly fingers: Fingers;
  private readonly controls: Controls;

  constructor(fingers: Fingers, controls: Controls) { this.fingers = fingers; this.controls = controls; this.room = this.roomIn(controls.area()); }

  private roomIn(a: Area): Room {
    const u = unitOf(a), map = mapBox(a), beside = map.x + map.w + 90 * u, low = a.h - a.bottom;
    return {
      kills: a.w - a.right - 60, chat: { x: beside, y: a.top + 116 * u }, loss: { x: beside, top: a.top + 64, wide: 190 * u },
      sites: { side: map.x + map.w + 64 * u, top: map.y + map.h + 58 * u }, floor: a.top + 142, hint: a.top + 92,
      edge: { left: a.left, right: a.right }, fps: { x: beside + 6, y: a.top + 20 },
    };
  }

  draw(p: Pen, f: HudFrame, told: Told) {
    const area = this.controls.area(), hand = handOf(f, store.get().mapMode), layout = layoutOf(area, hand, wishesOf(f, hand, told.slots, told.home, told.hint));
    this.fingers.layout = layout;
    this.room = this.roomIn(area);
    if (hand !== 'map' && hand !== 'strike') this.score(p, f, area.top);
    if (f.vehicle && layout.buttons.some((b) => b.place === 'map')) this.state(p, f, told, layout);
    if (hand === 'strike') this.order(p, f, told, area);
    if (store.get().scoreboard) return;
    if (layout.stick) drawStick(p, layout, this.fingers.stick, hand === 'heli' ? ['Climb', 'Sink'] : null);
    if (layout.slider) drawSlider(p, layout.slider, layout.unit, this.controls.power(), false);
    for (const b of layout.buttons) this.button(p, f, told, layout, b);
    if (f.view === 'sight' && f.def?.kind === 'ground') this.distance(p, f, layout);
  }

  private button(p: Pen, f: HudFrame, told: Told, l: Layout, b: Button) {
    const pressed = this.fingers.pressed.has(b.id);
    if (b.place === 'map' || b.place === 'scores') return;
    if (b.round) { drawTrigger(p, b, this.shot(f), l.unit, pressed); return; }
    drawTile(p, told.pictures, b, this.face(f, told, b), l.unit, pressed);
  }
  private shot(f: HudFrame): Shot {
    const v = f.vehicle!, def = f.def!, at = def.kind === 'ground' ? v.activeWeapon : def.weapons.findIndex((w) => w.mount === 'fixed'), s = v.weapons[at], mark = def.weapons[at]?.kind === 'cannon' ? 'ap' as const : def.weapons[at]?.kind === 'atgm' ? 'missile' as const : def.weapons[at]?.kind === 'rockets' ? 'rocket' as const : 'gun' as const, any = (s?.ammo.reduce((a, b) => a + b, 0) ?? 0) > 0;
    if (!s || !any || s.reload < 0.05 || s.reloadTotal < 0.8) return { mark, ready: any, share: null, clock: '' };
    return { mark, ready: false, share: 1 - s.reload / s.reloadTotal, clock: seconds(s.reload) };
  }
  private face(f: HudFrame, told: Told, b: Button): Face {
    const v = f.vehicle, def = f.def, slot = told.slots.find((s) => s.id === b.id), word = WORDS[b.id], held = told.slots.find((s) => s.id === `store${v?.activeWeapon}`);
    if (slot && b.place === 'round') return { ...faceOf(slot), progress: undefined, clock: undefined };
    if (slot) return faceOf(slot);
    if (b.id === 'leave') return { text: word, alarm: true, ...(this.controls.leaving() > 0 && { progress: this.controls.leaving() }) };
    if (b.id === 'deploy' && f.ride?.backS) return { text: `Ready in ${f.ride.backS}` };
    if (word) return { text: word, on: (b.id === 'lock' && !!v?.lock) || b.id === 'call', lit: b.id !== 'call' || !told.cursor.why };
    if (b.id === 'mg') { const i = def!.weapons.findIndex((w, n) => w.kind === 'mg' && n !== v!.activeWeapon); return { art: gunArt(def!.weapons[Math.max(0, i)]) }; }
    if (b.id === 'range') return { text: (def as GroundDef).optics.lrf ? 'Laser' : 'Range' };
    if (b.id === 'magnify') return { text: `${f.zoom}×` };
    if (b.id === 'salvo') return { text: `${salvoOf(def!.weapons[v!.activeWeapon], v!.weapons[v!.activeWeapon])}×` };
    if (b.id === 'drop') return held ? { ...faceOf(held), amount: held.amount, on: true } : {};
    if (b.id === 'store') { const all = told.slots.filter((s) => s.id.startsWith('store') && s.lit), i = all.findIndex((s) => s.on), s = all[(i + 1) % all.length]; return s ? { ...faceOf(s), on: false } : {}; }
    return { sign: SIGNS[b.id], on: b.id === 'sight' && (f.view === 'sight' || f.view === 'bombsight') };
  }

  private score(p: Pen, f: HudFrame, top: number) {
    const { w } = p, wd = f.session.world, x = w / 2, y = top + 20, t = Math.max(0, Math.ceil(wd.clock)), time = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, small = 14 / p.k;
    wd.zones.forEach((z, i) => { siteBoard(p, z, x + (i - 1) * 27, y, 22, true, 0.76); });
    p.text(wd.phase === 'warmup' ? `Starts in ${t} s` : time, x, y + 28, small, C.paper, 0);
    p.back(x - 104, top + 3, 208, 50);
    if (freeRoam(wd)) return;
    for (const team of ['blue', 'red'] as const) {
      const s = team === 'blue' ? -1 : 1, n = String(Math.max(0, Math.ceil(wd.tickets[team]))), wide = p.width(n, 25 / p.k, 'head');
      p.text(n, x + s * 48, y + 8, 25 / p.k, teamColor(team), -s, 'head', 3.2);
      if (team === f.me.team) p.rect(s < 0 ? x - 48 - wide : x + 48, y + 13, wide, 2.5, teamColor(team));
    }
  }
  private state(p: Pen, f: HudFrame, told: Told, l: Layout) {
    if (store.get().scoreboard) return;
    const v = f.vehicle!, def = f.def!, u = l.unit, { map } = l, x = map.x + map.w + 46 * u, reach = 28 * u, y = map.y + reach + 8, big = 23 * u / p.k, less = 13 * u / p.k;
    drawMinimap(p, f, told.feeds, null, map);
    this.plan.draw(p.c, def, v.crew, v.modules, v.turretYaw, x, y, reach, p.k, p.dpr);
    const kmh = def.kind === 'ground' ? (Math.abs(v.trackL + v.trackR) / 2) * 3.6 : (def.rotor ? Math.hypot(v.vel.x, v.vel.z) : v.vel.length()) * 3.6, row = y + reach + 26 * u;
    const line = (value: string, name: string, at: number, color: string = C.paper) => { const a = p.width(value, big, 'head'), b = p.width(name, less) + 4, from = x - (a + b) / 2; p.text(value, from, at, big, color, -1, 'head', 3.2); p.text(name, from + a + 4, at, less, C.dim); };
    line(String(Math.round(kmh)), 'km/h', row, def.kind === 'air' && kmh > def.vne * 3.35 ? C.red : C.paper);
    if (def.kind === 'air') {
      const ground = v.pos.y - f.session.map.height(v.pos.x, v.pos.z) - (def.rotor ? def.gearHeight : 0), near = ground < 300;
      line(String(Math.max(0, Math.round(near ? ground : (v.pos.y - f.session.map.waterLevel) / 10) * (near ? 1 : 10))), near ? 'm up' : 'm', row + 21 * u);
    }
    p.back(map.x + map.w + 8, map.y - 3, 76 * u, row - map.y + (def.kind === 'air' ? 30 : 9) * u);
  }
  private distance(p: Pen, f: HudFrame, l: Layout) {
    const a = l.buttons.find((b) => b.place === 'zeroDown'), b = l.buttons.find((q) => q.place === 'zeroUp'), v = f.vehicle!;
    if (!a || !b) return;
    const x = (a.x + a.w + b.x) / 2, y = a.y + a.h / 2;
    p.text(`${Math.round(f.zeroM)} m`, x, y + 3, 19 * l.unit / p.k, C.paper, 0, 'head', 3.2);
    p.text(v.rangeM === null ? 'Sight' : `Target ${Math.round(v.rangeM / 10) * 10}`, x, y + 18 * l.unit, 12 * l.unit / p.k, v.rangeM === null ? C.dim : C.signal, 0);
    p.back(a.x + a.w, a.y, b.x - a.x - a.w, a.h, 0.3);
  }
  private order(p: Pen, f: HudFrame, told: Told, a: Area) {
    const offer = artilleryOffer(f.session.world, f.me), x = a.left + 14, wide = told.cursor.left - 34 - x, y = a.top + 40, { why } = told.cursor;
    p.text('ARTILLERY', x, y, 24 / p.k, C.signal, -1, 'stencil', 3);
    p.text(offer.cost ? `${offer.cost} SP` : 'Free', x, y + 32, 26 / p.k, offer.can ? C.paper : C.red, -1, 'head', 3);
    for (const [i, row] of wrap(p, why ?? 'Drag the ring to the target', wide, 15 / p.k).entries()) p.text(row, x, y + 60 + i * 19, 15 / p.k, why ? C.red : C.paper);
  }
}
function wrap(p: Pen, text: string, wide: number, size: number): string[] {
  const rows = [''];
  for (const word of text.split(' ')) { const last = rows.length - 1, next = `${rows[last]} ${word}`.trim(); if (rows[last] && p.width(next, size) > wide) rows.push(word); else rows[last] = next; }
  return rows;
}
