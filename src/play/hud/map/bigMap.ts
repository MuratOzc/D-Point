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
import { NOTE_S, drawMapBase, drawMapCalls, drawMapName, drawMapSelf, drawMapSites, drawMapUnits, toMapX, toMapY, type MapView } from './mapDraw.ts';
import { drawGrid } from './mapImage.ts';
import { sheetMargin } from '../panels.ts';
import { C } from '../../../view/colours.ts';
import type { Pen } from '../pen.ts';
import { drawThreats, type Threats } from '../threats.ts';

const PANEL = 262, PAD = 26, INK = '#26231d';
const ARROW = [[0, 16.5], [3.9, 13.1], [6.4, 19], [9, 17.9], [6.6, 12.1], [11.8, 12.1]] as const;

export class BigMap {
  private readonly m: MapView = { x: 0, y: 0, size: 0, cx: 0, cz: 0, half: 0, style: 'sheet' };
  private open = 0;
  private refused = 9;

  draw(p: Pen, f: HudFrame, fd: Feeds, cursor: MapCursor, threats: Threats) {
    const { k, w, h, c } = p, { m } = this, s = f.session, v = f.vehicle!, guns = store.get().mapMode === 'artillery', pad = PAD * k, size = this.fit(p);
    this.open += f.dt;
    this.refused += f.dt;
    Object.assign(m, { size, x: p.snap((w - size) / 2), y: p.snap((h - size) / 2 + (touching.on ? 0 : 20 * k)), half: s.map.groundHalf, style: guns ? 'night' : 'sheet' });
    p.rect(0, 0, w, h, guns ? 'rgba(8,11,9,.62)' : 'rgba(8,11,9,.45)');
    p.rect(m.x - pad, m.y - pad, size + pad * 2, size + pad * 2, guns ? '#11160f' : '#d9d0b7');
    if (guns) { c.strokeStyle = C.signal; c.lineWidth = 3 * k; c.strokeRect(m.x - pad, m.y - pad, size + pad * 2, size + pad * 2); }
    c.save();
    p.clip(m.x, m.y, size, size);
    drawMapBase(p, s, m);
    drawGrid(p, m, m.half);
    if (guns && !freeRoam(s.world)) this.closed(p, f);
    drawMapUnits(p, s, m, v, f.me.team, fd, 13 * k);
    const e = f.camera.matrixWorld.elements;
    drawMapSelf(p, m, v, -e[8], -e[10], 1.2, 12 * k, this.open);
    p.restore();
    drawMapSites(p, m, s.world.zones);
    drawMapCalls(p, m, fd.notes);
    drawThreats(p, threats.list, fd.clock, { x: toMapX(m, v.pos.x), y: toMapY(m, v.pos.z), r: 20 * k, turn: 0, scale: 0.6, spread: 3 });
    sheetMargin(p, m, pad, guns ? C.signal : INK, guns ? C.dim : '#4a4436');
    Object.assign(cursor, { size, left: m.x, top: m.y });
    cursor.onPick = (x, y, button) => this.pick(f, m.cx + (x - 0.5) * 2 * m.half, m.cz + (y - 0.5) * 2 * m.half, button);
    const x = m.x - pad - (PANEL + 14) * k, y = m.y - pad;
    const wx = m.cx + (cursor.x - 0.5) * 2 * m.half, wz = m.cz + (cursor.y - 0.5) * 2 * m.half;
    if (touching.on) cursor.why = guns ? this.refusal(f, wx, wz) : null; else if (guns) this.fireOrder(p, f, x, y, wx, wz); else this.warning(p, f, x, y);
    if (!cursor.active) return;
    const px = m.x + cursor.x * size, py = m.y + cursor.y * size;
    if (guns) p.arc(px, py, (artilleryRadius(v.pos, wx, wz) / (2 * m.half)) * size, 0, 7, this.refusal(f, wx, wz) ? C.red : C.signal, 1.3, 1.6);
    drawMapName(p, s, m, v, f.me.team, fd.notes, px, py);
    if (!touching.on) this.pointer(p, px, py);
  }
  private fit(p: Pen) { return p.snap(touching.on ? p.h - 2 * (PAD + 2) * p.k : Math.min(p.h - 176 * p.k, p.w - 2 * (PANEL + PAD + 14) * p.k)); }
  unroll(p: Pen, s: GameSession) {
    for (const style of ['sheet', 'night'] as const) drawMapBase(p, s, { x: 0, y: 0, size: this.fit(p), cx: 0, cz: 0, half: s.map.groundHalf, style });
  }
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
    p.path.fixed(`closed${f.session.map.id}${foe}${m.size}`, m.x, m.y, box, (c) => { c.translate(-m.x, -m.y); this.hatch(c, k, at, r, step); });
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

  private warning(p: Pen, f: HudFrame, x: number, y: number) {
    const { k } = p, wait = waitS('mark'), lines = [wait ? `Too many marks. Again in ${wait} s` : `[${either('Left mouse', 'A')}] warns your team`, `The mark stays for ${NOTE_S.ping} s`, ...(f.def!.kind === 'ground' ? [`${cap('artillery')} calls artillery`] : []), `[${either('Right mouse', 'B')}] closes the map`];
    p.rect(x, y, PANEL * k, (52 + lines.length * 27) * k, 'rgba(12,16,14,.86)');
    p.text('Map', x + 14 * k, y + 32 * k, 26, C.paper, -1, 'head', 0);
    this.lines(p, lines, x, y + 62 * k, wait ? C.red : C.paper);
  }
  private fireOrder(p: Pen, f: HudFrame, x: number, y: number, wx: number, wz: number) {
    const { k } = p, at = f.vehicle!.pos, offer = artilleryOffer(f.session.world, f.me), why = this.refusal(f, wx, wz), wide = PANEL * k, wait = Math.ceil(offer.readyInS), r = x + wide - 14 * k, no = this.refused < 0.25;
    p.rect(x, y, wide, 392 * k, 'rgba(12,16,14,.92)');
    p.rect(x, y, wide, 42 * k, C.signal);
    p.text('ARTILLERY', x + 14 * k, y + 31 * k, 29, C.ink, -1, 'stencil', 0);
    p.text(offer.cost ? `${offer.cost} SP` : 'Free', x + 14 * k, y + 95 * k, 46, offer.can ? C.paper : C.red, -1, 'head', 0);
    p.text(offer.cost ? `You have ${Math.floor(f.me.sp)} SP` : `Again within ${ARTY.cooldownS} s: ${SP.artillery} SP`, x + 14 * k, y + 118 * k, 15, C.dim, -1, 'text', 0);
    const rows: [string, string][] = [['Area', `${Math.round(2 * artilleryRadius(at, wx, wz))} m across`], ['Distance', `${Math.round(Math.hypot(wx - at.x, wz - at.z) / 10) * 10} m`], ['First shell lands', `after ${ARTY.delayS} s`], ['Shells', `${ARTY.rounds} in ${ARTY.overS} s`], ...(wait ? [['Free again', `in ${wait} s`] as [string, string]] : [])];
    rows.forEach(([name, value], i) => {
      const q = y + (152 + i * 27) * k;
      p.rect(x + 14 * k, q - 18 * k, wide - 28 * k, k, C.hair);
      p.text(name, x + 14 * k, q, 15, C.dim, -1, 'text', 0);
      p.text(value, r, q, 16, i === 0 ? C.signal : C.paper, 1, 'text', 0);
    });
    if (why) {
      p.rect(x, y + 276 * k, wide, 32 * k, no ? C.red : 'rgba(244,88,79,.16)');
      p.text(why, x + 14 * k, y + 297 * k, Math.min(16, ((PANEL - 28) * k * 16) / p.width(why, 16)), no ? C.ink : C.red, -1, 'text', 0);
    }
    this.lines(p, [`[${either('Left mouse', 'A')}] calls it there`, `[${either('Right mouse', 'B')}] closes the map`], x, y + 340 * k);
  }
  private lines(p: Pen, lines: readonly string[], x: number, y: number, first: string = C.paper) {
    lines.forEach((t, i) => {
      const bits = hintBits(t), fit = Math.min(1, ((PANEL - 28) * p.k) / lineWidth(p, bits)), { c } = p;
      c.save();
      c.translate(x + 14 * p.k, y + i * 27 * p.k);
      c.scale(fit, 1);
      drawBits(p, bits, 0, 0, i ? C.paper : first);
      p.restore();
    });
  }
}
