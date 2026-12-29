import type { GameSession } from '../../../battle/session.ts';
import { artilleryOffer, artilleryRadius, artilleryRefusal } from '../../../battle/match/actions.ts';
import { ARTY, SP } from '../../../battle/match/consts.ts';
import { freeRoam } from '../../../battle/match/size.ts';
import { either } from '../../input/pad/layout.ts';
import { touching } from '../../input/touching.ts';
import { store, waitS } from '../../store.ts';
import type { Feeds } from '../feeds.ts';
import type { HudFrame } from '../frame.ts';
import { cap, drawBits, hintBits, lineWidth } from '../hint.ts';
import type { MapCursor } from './mapCursor.ts';
import { drawMapBase, drawMapCalls, drawMapName, drawMapSelf, drawMapSites, drawMapUnits, toMapX, toMapY, type MapView } from './mapDraw.ts';
import { drawGrid } from './mapImage.ts';
import { SKY, clockText, inWords, sightText, Sky } from '../sky.ts';
import { C } from '../../../view/colours.ts';
import { T, type Pen } from '../pen.ts';
import { drawThreats, type Threats } from '../threats.ts';
import { phrase, small, told } from '../../../words/index.ts';

const PANEL = 262, SIZE_REM = 86, TOP_REM = 11.1, PHONE_TOP = 62;
const ARROW = [[0, 16.5], [3.9, 13.1], [6.4, 19], [9, 17.9], [6.6, 12.1], [11.8, 12.1]] as const;

export class BigMap {
  private readonly m: MapView = { x: 0, y: 0, size: 0, cx: 0, cz: 0, half: 0 };
  private readonly sky = new Sky();
  private open = 0;
  private refused = 9;

  draw(p: Pen, f: HudFrame, fd: Feeds, cursor: MapCursor, threats: Threats) {
    const { k, r, w, h, c } = p, { m } = this, s = f.session, v = f.vehicle!, guns = store.get().mapMode === 'artillery', size = this.fit(p), rim = touching.on ? 2 : 0.4 * r;
    this.open += f.dt;
    this.refused += f.dt;
    Object.assign(m, { size, x: p.snap((w - size) / 2), y: p.snap(touching.on ? PHONE_TOP : Math.max(TOP_REM * r, (h - size) / 2)), half: s.map.groundHalf });
    p.rect(m.x - rim, m.y - rim, size + rim * 2, size + rim * 2, guns ? C.signal : C.ink);
    c.save();
    p.clip(m.x, m.y, size, size);
    drawMapBase(p, s, m);
    drawGrid(p, m, m.half);
    if (guns && !freeRoam(s.world)) this.closed(p, f);
    drawMapUnits(p, s, m, v, f.me.team, fd, 13 * k);
    const e = f.camera.matrixWorld.elements;
    drawMapSelf(p, m, v, -e[8], -e[10], 1.2, 12 * k, this.open);
    p.restore();
    drawMapSites(p, m, s.world.zones, touching.on ? 17 : 4.2 * r);
    drawMapCalls(p, m, fd.notes);
    drawThreats(p, threats.list, fd.clock, { x: toMapX(m, v.pos.x), y: toMapY(m, v.pos.z), r: 20 * k, turn: 0, scale: 0.6, spread: 3 });
    Object.assign(cursor, { size, left: m.x, top: m.y });
    cursor.onPick = (x, y, button) => this.pick(f, m.cx + (x - 0.5) * 2 * m.half, m.cz + (y - 0.5) * 2 * m.half, button);
    const x = m.x - 1.4 * r - PANEL * k, y = m.y;
    const wx = m.cx + (cursor.x - 0.5) * 2 * m.half, wz = m.cz + (cursor.y - 0.5) * 2 * m.half;
    if (touching.on) cursor.why = guns ? this.refusal(f, wx, wz) : null; else {
      if (guns) this.fireOrder(p, f, x, y, wx, wz); else this.warning(p, f, x, y);
      this.weather(p, f, m.x + size + 1.4 * r, m.y + size);
    }
    if (!cursor.active) return;
    const px = m.x + cursor.x * size, py = m.y + cursor.y * size;
    if (guns) p.arc(px, py, (artilleryRadius(v.pos, wx, wz) / (2 * m.half)) * size, 0, 7, this.refusal(f, wx, wz) ? C.red : C.signal, 1.3, 1.6);
    drawMapName(p, s, m, v, f.me.team, fd.notes, px, py);
    if (!touching.on) this.pointer(p, px, py);
  }
  private fit(p: Pen) { return p.snap(touching.on ? p.h - PHONE_TOP - 8 : Math.min(SIZE_REM * p.r, p.w - 2 * (PANEL * p.k + 2.8 * p.r))); }
  unroll(p: Pen, s: GameSession) { drawMapBase(p, s, { x: 0, y: 0, size: this.fit(p), cx: 0, cz: 0, half: s.map.groundHalf }); }
  shut() { this.open = 0; this.refused = 9; }

  private pick(f: HudFrame, x: number, z: number, button: number) {
    if (button === 2) { store.set({ mapMode: 'off' }); return; }
    if (button !== 0) return;
    if (store.get().mapMode !== 'artillery') { f.session.act({ type: 'ping', x, z }); return; }
    if (this.refusal(f, x, z)) { this.refused = 0; return; }
    f.session.act({ type: 'artillery', x, z });
    store.set({ mapMode: 'off' });
  }
  private refusal(f: HudFrame, x: number, z: number) { const { world, map } = f.session; return artilleryOffer(world, f.me).reason ?? artilleryRefusal(world, map, f.me.team, x, z); }

  private closed(p: Pen, f: HudFrame) {
    const { k } = p, { m } = this, r = (ARTY.spawnGuardM / (2 * m.half)) * m.size, foe = f.me.team === 'blue' ? 'red' : 'blue';
    const at = f.session.map.spawns[foe].ground.map((s) => [toMapX(m, s.x), toMapY(m, s.z)] as const), step = 9 * k;
    const xs = at.map(([x]) => x - m.x), ys = at.map(([, y]) => y - m.y), box = [Math.max(0, Math.min(...xs) - r), Math.max(0, Math.min(...ys) - r), Math.min(m.size, Math.max(...xs) + r), Math.min(m.size, Math.max(...ys) + r)] as const;
    p.path.fixed(`closed${f.session.map.print}${foe}${m.size}`, m.x, m.y, box, (c) => { c.translate(-m.x, -m.y); this.hatch(c, k, at, r, step); });
  }
  private hatch(c: CanvasRenderingContext2D, k: number, at: readonly (readonly [number, number])[], r: number, step: number) {
    c.beginPath();
    for (const [x, y] of at) { c.moveTo(x + r, y); c.arc(x, y, r, 0, Math.PI * 2); }
    c.fillStyle = 'rgba(8,11,9,.4)';
    c.fill();
    c.beginPath();
    for (const [x, y] of at) for (let q = Math.ceil((x - y - r * Math.SQRT2) / step) * step; q < x - y + r * Math.SQRT2; q += step) {
      const half = Math.sqrt(Math.max(0, r * r - (x - y - q) ** 2 / 2)) / Math.SQRT2, a = (x + y + q) / 2, b = (x + y - q) / 2;
      c.moveTo(a - half, b - half);
      c.lineTo(a + half, b + half);
    }
    c.strokeStyle = 'rgba(240,234,219,.24)';
    c.lineWidth = 1.2 * k;
    c.stroke();
  }
  private pointer({ path, k }: Pen, x: number, y: number) {
    path.start(x, y);
    path.move(0, 0);
    for (const [a, b] of ARROW) path.to(a * k, b * k);
    path.close();
    path.stroke(C.ink, 2.4 * k);
    path.fill('#ffffff');
  }

  private weather(p: Pen, f: HudFrame, x: number, low: number) {
    const { k } = p, w = f.session.world, now = w.weather, sight = sightText(w, f.vehicle!.pos), wind = Math.round(Math.hypot(now.wind[0], now.wind[1]));
    this.sky.tick(w);
    const { soon } = this.sky, rows: [string, string][] = [[`${clockText(now.hour)}, ${small(told(SKY[now.kind]))}`, C.paper], [phrase`Wind ${wind} m/s`, C.paper], ...(sight ? [[sight, C.paper] as [string, string]] : []), ...(soon ? [[`${soon.text} ${inWords(soon.inS)}`, C.signal] as [string, string]] : [])];
    const high = (22 + rows.length * 27) * k, wide = Math.max(...rows.map(([t]) => p.width(t, T.t5))) + 28 * k;
    p.rect(x, low - high, wide, high, C.plate);
    rows.forEach(([t, color], i) => p.text(t, x + 14 * k, low - high + (30 + i * 27) * k, T.t5, color, -1, 'text', 0));
  }
  private warning(p: Pen, f: HudFrame, x: number, y: number) {
    const { k } = p, wait = waitS('mark'), lines = [wait ? phrase`Too many marks. Again in ${wait} s` : phrase`[${either('Left mouse', 'A')}] Mark for your team`, ...(f.def!.kind === 'ground' ? [phrase`${cap('artillery')} Artillery`] : []), phrase`[${either('Right mouse', 'B')}] Close`];
    p.rect(x, y, PANEL * k, (20 + lines.length * 36) * k, C.plate);
    this.lines(p, lines, x, y + 36 * k, wait ? C.red : C.paper);
  }
  private fireOrder(p: Pen, f: HudFrame, x: number, y: number, wx: number, wz: number) {
    const { k } = p, at = f.vehicle!.pos, offer = artilleryOffer(f.session.world, f.me), why = this.refusal(f, wx, wz), wide = PANEL * k, wait = Math.ceil(offer.readyInS), r = x + wide - 14 * k, no = this.refused < 0.25;
    p.rect(x, y, wide, 368 * k, C.plate);
    p.text(phrase`Artillery`, x + 14 * k, y + 38 * k, T.t3, C.signal, -1, 'head', 0);
    p.text(offer.cost ? phrase`${offer.cost} SP` : phrase`Free`, r, y + 38 * k, T.t4, offer.can ? C.paper : C.red, 1, 'head', 0);
    p.text(offer.cost ? phrase`You have ${Math.floor(f.me.sp)} SP` : phrase`Again within ${ARTY.cooldownS} s: ${SP.artillery} SP`, x + 14 * k, y + 68 * k, T.t6, C.dim, -1, 'text', 0);
    const rows: [string, string][] = [[phrase`Area`, phrase`${Math.round(2 * artilleryRadius(at, wx, wz))} m across`], [phrase`Distance`, `${Math.round(Math.hypot(wx - at.x, wz - at.z) / 10) * 10} m`], [phrase`First shell`, phrase`after ${ARTY.delayS} s`], [phrase`Shells`, phrase`${ARTY.rounds} in ${ARTY.overS} s`], ...(wait ? [[phrase`Free again`, phrase`in ${wait} s`] as [string, string]] : [])];
    rows.forEach(([name, value], i) => {
      const q = y + (104 + i * 29) * k;
      p.text(name, x + 14 * k, q, T.t6, C.dim, -1, 'text', 0);
      p.text(value, r, q, T.t6, C.paper, 1, 'text', 0);
    });
    if (why) {
      p.rect(x, y + 246 * k, wide, 36 * k, no ? C.paper : C.red);
      p.text(why, x + 14 * k, y + 270 * k, Math.min(T.t6, ((PANEL - 28) * k * T.t6) / p.width(why, T.t6)), C.ink, -1, 'text', 0);
    }
    this.lines(p, [phrase`[${either('Left mouse', 'A')}] Fire here`, phrase`[${either('Right mouse', 'B')}] Close`], x, y + 316 * k);
  }
  private lines(p: Pen, lines: readonly string[], x: number, y: number, first: string = C.paper) {
    lines.forEach((t, i) => {
      const bits = hintBits(t), fit = Math.min(1, ((PANEL - 28) * p.k) / lineWidth(p, bits)), { c } = p;
      c.save();
      c.translate(x + 14 * p.k, y + i * 36 * p.k);
      c.scale(fit, 1);
      drawBits(p, bits, 0, 0, i ? C.paper : first);
      p.restore();
    });
  }
}
