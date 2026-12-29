import { smooth } from '../../core/math.ts';
import type { ShellState, WorldState } from '../../core/types/state.ts';
import { NUKE } from '../../battle/match/consts.ts';
import { dropCall } from './drift.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { C, teamColor } from '../../view/colours.ts';
import { touching } from '../input/touching.ts';
import type { Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';
import { fieldRadius, roundMask } from './sight.ts';
import { named, phrase } from '../../words/index.ts';

const at = spot();
const thousands = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)} ${String(n % 1000).padStart(3, '0')}` : String(n));
const STEPS = [10, 20, 50, 100, 200, 500, 1000];
const lost = (n: number) => (n === 1 ? phrase`1 vehicle destroyed` : phrase`${n} vehicles destroyed`);

export const fallingNuke = (w: WorldState): ShellState | null => { for (const s of w.shells.values()) if (s.def.type === 'NUKE') return s; return null; };
export const nukeLeft = (s: ShellState): number => Math.max(0, NUKE.fallS - s.age);

function squareMask(p: Pen, x: number, y: number, w: number, h: number, r: number) {
  const x0 = p.snap(x), y0 = p.snap(y), x1 = p.snap(x + w), y1 = p.snap(y + h), black = '#050706';
  p.rect(0, 0, p.w, y0, black);
  p.rect(0, y1, p.w, p.h - y1, black);
  p.rect(0, y0, x0, y1 - y0, black);
  p.rect(x1, y0, p.w - x1, y1 - y0, black);
  for (const right of [false, true]) for (const low of [false, true]) {
    p.c.save();
    p.clip(right ? x1 - r : x0, low ? y1 - r : y0, r, r);
    p.path.start();
    p.path.bow(right ? x1 - r : x0 + r, low ? y1 - r : y0 + r, r * 1.5, 0, 7);
    p.path.stroke(black, r);
    p.restore();
  }
}

export class BombView {
  private falling = false;
  private struckAt = 0;
  private near = Infinity;

  sight(p: Pen, f: HudFrame) {
    const b = f.bomb, v = f.vehicle, def = f.def;
    if (!b || !v || def?.kind !== 'air') return;
    const { k, w, h } = p, cx = w / 2, cy = h / 2, old = def.era === 'ww2', col = old || p.mark === C.etch ? p.mark : C.phosphor, R = fieldRadius(w, h), face = old ? 'text' as const : 'dial' as const;
    const scale = (f.pxPerMrad * 1000) / Math.max(1, f.camera.position.y - b.hit[1]), wd = def.weapons[v.activeWeapon], wind = f.session.world.weather.wind;
    if (old) roundMask(p, cx, cy, R); else squareMask(p, cx - R, 34 * k, R * 2, h - 68 * k, 18 * k);
    toScreen(f.camera, w, h, b.hit[0], b.hit[1], b.hit[2], at);
    const x = at.x, y = at.y, step = STEPS.find((s) => s * scale >= 46 * k) ?? 1000, px = step * scale, gap = 15 * k;

    p.path.start();
    p.path.move(x, y - gap); p.path.to(x, cy - R);
    p.path.move(x, y + gap); p.path.to(x, Math.min(cy + R, y + R * 0.42));
    for (const s of [-1, 1]) { p.path.move(x + s * gap, y); p.path.to(x + s * R * 0.62, y); }
    p.ink(col, 1.2, 1.8);
    p.path.start();
    for (let i = 1; i * px < R * 0.62; i++) for (const s of [-1, 1]) { p.path.move(x + s * i * px, y - 6 * k); p.path.to(x + s * i * px, y + 6 * k); }
    for (let i = 1; y - i * px > Math.max(0, cy - R); i++) { p.path.move(x - 6 * k, y - i * px); p.path.to(x + 6 * k, y - i * px); }
    p.ink(col, 1.2, 1.8);
    p.text(phrase`${step} m between marks`, x - R * 0.62, y - 12 * k, 13, col, -1, face, 2.4);

    const n = b.armed, len = (n - 1) * (wd?.salvoGapS ?? 0.12) * b.speedMs * scale;
    if (n > 0) {
      const wide = Math.max(9 * k, ((wd?.dispersionMrad ?? 1) / 1000) * b.speedMs * b.fallS * scale);
      const on = 5 * k, top = y - len / 2, foot = y + len / 2;
      p.path.start();
      let past = p.path.dashedArc(x, top, wide, -Math.PI / 2, 0, on, on);
      past = p.path.dashes(x + wide, top, x + wide, foot, on, on, past);
      past = p.path.dashedArc(x, foot, wide, 0, Math.PI, on, on, past);
      past = p.path.dashes(x - wide, foot, x - wide, top, on, on, past);
      p.path.dashedArc(x, top, wide, Math.PI, Math.PI * 1.5, on, on, past);
      p.ink(col, 1.3, 1.6);
      p.path.start();
      for (let i = 0; i < n; i++) p.path.bow(x, y + (n > 1 ? len * (i / (n - 1) - 0.5) : 0), 1.8 * k, 0, 7);
      p.path.fill(col);
    }

    if (f.aim.visible) {
      const q = 13 * k, a = 5 * k, mx = f.aim.x, my = f.aim.y;
      p.path.start();
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { p.path.move(mx + sx * q, my + sy * a); p.path.to(mx + sx * q, my + sy * q); p.path.to(mx + sx * a, my + sy * q); }
      p.ink(C.signal, 2.2, 2.2);
    }

    const left = Math.max(26 * k, cx - R - 156 * k), right = Math.min(w - 26 * k, cx + R + 156 * k), cell = (name: string, value: string, unit: string, cxx: number, yy: number, side: number) => {
      p.text(name, cxx, yy - 25 * k, 14, C.dim, side, face, 2.4);
      const vw = p.width(value, 24, 'head'), uw = unit ? p.width(unit, 13) + 5 * k : 0;
      p.text(value, side < 0 ? cxx : cxx - uw, yy, 24, C.paper, side, 'head');
      p.text(unit, side < 0 ? cxx + vw + 5 * k : cxx, yy, 13, C.dim, side);
    };
    if (!touching.on) {
      cell(phrase`Height above target`, thousands(Math.round(b.altM / 10) * 10), 'm', left, cy - 60 * k, -1);
      cell(phrase`Speed over ground`, String(Math.round(b.speedMs * 3.6)), named('km/h'), left, cy, -1);
      cell(phrase`Bombs fall for`, b.fallS.toFixed(1), named('s'), left, cy + 60 * k, -1);
    }
    cell(phrase`Wind`, String(Math.round(Math.hypot(wind[0], wind[1]) * 3.6)), named('km/h'), right, cy, 1);
    cell(phrase`Magnification`, `${f.zoom.toFixed(1)}×`, '', right, cy + 60 * k, 1);
  }

  call(p: Pen, f: HudFrame) {
    const b = f.bomb, st = f.vehicle?.weapons[f.vehicle.activeWeapon];
    if (!b || !st || !f.aim.visible) return;
    const { k, w, h } = p, scale = (f.pxPerMrad * 1000) / Math.max(1, f.camera.position.y - b.hit[1]), y = h - 228 * k;
    toScreen(f.camera, w, h, b.hit[0], b.hit[1], b.hit[2], at);
    const go = dropCall((at.y - f.aim.y) / scale, (f.aim.x - at.x) / scale, b.speedMs), wait = b.armed === 0 ? phrase`No bombs left` : st.reload > 0.4 ? phrase`Next bombs in ${Math.ceil(st.reload)} s` : null;
    const text = wait ?? (go.now ? phrase`Drop now` : go.s > 0 ? phrase`Drop in ${Math.ceil(go.s)} s` : ''), size = go.now && !wait ? 34 : 26, side = Math.abs(go.side) * scale > 14 * k ? (go.side > 0 ? phrase`${Math.round(Math.abs(go.side))} m to the right` : phrase`${Math.round(Math.abs(go.side))} m to the left`) : '';
    if (!text) return;
    const bw = Math.max(p.width(text, size, 'head'), p.width(side, 15)) + 28 * k;
    p.rect(w / 2 - bw / 2, y - 30 * k, bw, (side ? 62 : 40) * k, C.plate);
    p.text(text, w / 2, y, size, go.now && !wait ? C.signal : C.paper, 0, 'head', 0);
    if (side) p.text(side, w / 2, y + 22 * k, 15, C.paper, 0, 'text', 0);
  }

  camera(p: Pen, f: HudFrame, fd: Feeds) {
    const b = f.bomb;
    if (!b) return;
    const { k, c, w, h } = p, m = 13 * k, l = 34 * k, down = b.fallS <= 0;
    if (!down) { this.falling = true; this.near = Infinity; } else if (this.falling) {
      this.falling = false;
      this.struckAt = fd.clock;
      for (const o of f.session.world.vehicles.values()) if (o.alive && o.team !== f.me.team && o.spottedUntil > f.session.world.time) this.near = Math.min(this.near, Math.hypot(o.pos.x - b.hit[0], o.pos.z - b.hit[2]));
    }
    p.path.start();
    for (const sx of [0, 1]) for (const sy of [0, 1]) {
      const x = sx ? w - m : m, y = sy ? h - m : m, ux = sx ? -l : l, uy = sy ? -l : l;
      p.path.move(x + ux, y); p.path.to(x, y); p.path.to(x, y + uy);
    }
    p.ink(C.paper, 2, 2);
    const y = h - 84 * k;
    if (!down) {
      toScreen(f.camera, w, h, b.hit[0], b.hit[1], b.hit[2], at);
      if (at.depth > 1) {
        const r = (15 + Math.min(9, b.fallS) * 13) * k;
        p.arc(at.x, at.y, r, 0, 7, b.fallS < 1.5 ? C.signal : C.paper, 1.8, 2);
        p.arc(at.x, at.y, 2 * k, 0, 7, C.paper, 2, 2);
      }
      p.text(b.fallS.toFixed(1), w / 2, y, 58, b.fallS < 1.5 ? C.signal : C.paper, 0, 'head', 4.4);
      p.text(phrase`seconds to impact`, w / 2, y + 22 * k, 16, C.paper, 0);
      p.text(`${thousands(Math.round(b.altM))} m`, w / 2 - 130 * k, y, 30, C.paper, 1, 'head', 3.6);
      p.text(phrase`to fall`, w / 2 - 130 * k, y + 22 * k, 14, C.dim, 1);
      p.text(`${Math.round(b.speedMs * 3.6)} km/h`, w / 2 + 130 * k, y, 30, C.paper, -1, 'head', 3.6);
      p.text('speed', w / 2 + 130 * k, y + 22 * k, 14, C.dim, -1);
      p.back(w / 2 - 250 * k, y - 50 * k, 500 * k, 82 * k);
      return;
    }
    const age = fd.clock - this.struckAt, kills = fd.kills.reduce((n, q) => n + (q.mine && q.at >= this.struckAt - 0.3 ? 1 : 0), 0);
    if (age < 0.7) return;
    c.globalAlpha = smooth(0.7, 1, age);
    p.text(kills ? lost(kills) : phrase`Nobody destroyed`, w / 2, y, 40, kills ? C.signal : C.paper, 0, 'head', 4);
    if (!kills && this.near < 400) p.text(phrase`The nearest enemy was ${Math.round(this.near)} m from the impact`, w / 2, y + 24 * k, 16, C.paper, 0);
    p.back(w / 2 - 200 * k, y - 38 * k, 400 * k, (!kills && this.near < 400 ? 72 : 50) * k);
    c.globalAlpha = 1;
  }

  nuke(p: Pen, f: HudFrame, fd: Feeds) {
    const n = fd.nuke;
    if (!n || n.stage !== 'detonated') return;
    const { k, c, h } = p, age = fd.clock - n.at, a = smooth(2.6, 3.6, age), x = 70 * k, y = h - 150 * k;
    if (a <= 0) return;
    const shown = Math.round(n.killed * smooth(3.4, 6, age)), ours = n.team === f.me.team;
    c.globalAlpha = a;
    p.rect(x - 22 * k, y - 54 * k, 5 * k, 134 * k, C.halo);
    p.rect(x - 21 * k, y - 53 * k, 3 * k, 132 * k, teamColor(n.team));
    p.text(phrase`Nuclear strike`, x, y - 10 * k, 60, C.paper, -1, 'wide', 2);
    p.text(phrase`Dropped by ${n.by}. ${lost(shown)}`, x, y + 26 * k, 22, C.paper, -1, 'text', 3.4);
    p.text(ours ? phrase`We win the battle` : phrase`The enemy wins the battle`, x, y + 66 * k, 30, teamColor(n.team), -1, 'head', 3.8);
    c.globalAlpha = 1;
  }
}
