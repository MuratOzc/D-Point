import { smooth } from '../../core/math.ts';
import type { ShellState, WorldState } from '../../core/types/state.ts';
import { NUKE } from '../../battle/match/consts.ts';
import { dropCall } from './drift.ts';
import type { Feeds } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { spot, toScreen } from './project.ts';
import { fieldRadius } from './sight.ts';

const at = spot();
const thousands = (n: number) => (n >= 1000 ? `${Math.floor(n / 1000)} ${String(n % 1000).padStart(3, '0')}` : String(n));
const STEPS = [10, 20, 50, 100, 200, 500, 1000];
const plural = (n: number) => `${n} ${n === 1 ? 'vehicle' : 'vehicles'}`;

export const fallingNuke = (w: WorldState): ShellState | null => { for (const s of w.shells.values()) if (s.def.type === 'NUKE') return s; return null; };
export const nukeLeft = (s: ShellState): number => Math.max(0, NUKE.fallS - s.age);

export class BombView {
  private falling = false;
  private struckAt = 0;
  private near = Infinity;

  sight(p: Pen, f: HudFrame) {
    const b = f.bomb, v = f.vehicle, def = f.def;
    if (!b || !v || def?.kind !== 'air') return;
    const { k, c, w, h } = p, cx = w / 2, cy = h / 2, old = def.era === 'ww2', col = old || p.mark === C.etch ? p.mark : C.phosphor, R = fieldRadius(w, h), face = old ? 'text' as const : 'dial' as const;
    const scale = (f.pxPerMrad * 1000) / Math.max(1, f.camera.position.y - b.hit[1]), wd = def.weapons[v.activeWeapon], wind = f.session.world.weather.wind;
    c.beginPath();
    c.rect(0, 0, w, h);
    if (old) c.arc(cx, cy, R, 0, Math.PI * 2, true); else c.roundRect(cx - R, 34 * k, R * 2, h - 68 * k, 18 * k);
    c.fillStyle = '#050706';
    c.fill('evenodd');
    toScreen(f.camera, w, h, b.hit[0], b.hit[1], b.hit[2], at);
    const x = at.x, y = at.y, step = STEPS.find((s) => s * scale >= 46 * k) ?? 1000, px = step * scale, gap = 15 * k;

    c.beginPath();
    c.moveTo(x, y - gap); c.lineTo(x, cy - R);
    c.moveTo(x, y + gap); c.lineTo(x, Math.min(cy + R, y + R * 0.42));
    for (const s of [-1, 1]) { c.moveTo(x + s * gap, y); c.lineTo(x + s * R * 0.62, y); }
    p.ink(col, 1.2, 1.8);
    c.beginPath();
    for (let i = 1; i * px < R * 0.62; i++) for (const s of [-1, 1]) { c.moveTo(x + s * i * px, y - 6 * k); c.lineTo(x + s * i * px, y + 6 * k); }
    for (let i = 1; y - i * px > Math.max(0, cy - R); i++) { c.moveTo(x - 6 * k, y - i * px); c.lineTo(x + 6 * k, y - i * px); }
    p.ink(col, 1.2, 1.8);
    p.text(`${step} m between marks`, x - R * 0.62, y - 12 * k, 13, col, -1, face, 2.4);

    const n = b.armed, len = (n - 1) * (wd?.salvoGapS ?? 0.12) * b.speedMs * scale;
    if (n > 0) {
      const wide = Math.max(9 * k, ((wd?.dispersionMrad ?? 1) / 1000) * b.speedMs * b.fallS * scale);
      c.setLineDash([5 * k, 5 * k]);
      c.beginPath();
      c.roundRect(x - wide, y - len / 2 - wide, wide * 2, len + wide * 2, wide);
      p.ink(col, 1.3, 1.6);
      c.setLineDash([]);
      c.fillStyle = col;
      for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x, y + (n > 1 ? len * (i / (n - 1) - 0.5) : 0), 1.8 * k, 0, 7); c.fill(); }
    }

    if (f.aim.visible) {
      const q = 13 * k, a = 5 * k, mx = f.aim.x, my = f.aim.y;
      c.beginPath();
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.moveTo(mx + sx * q, my + sy * a); c.lineTo(mx + sx * q, my + sy * q); c.lineTo(mx + sx * a, my + sy * q); }
      p.ink(C.signal, 2.2, 2.2);
    }

    const left = Math.max(26 * k, cx - R - 156 * k), right = Math.min(w - 26 * k, cx + R + 156 * k), cell = (name: string, value: string, unit: string, cxx: number, yy: number, side: number) => {
      p.text(name, cxx, yy - 25 * k, 14, C.dim, side, face, 2.4);
      const vw = p.width(value, 24, 'head'), uw = unit ? p.width(unit, 13) + 5 * k : 0;
      p.text(value, side < 0 ? cxx : cxx - uw, yy, 24, C.paper, side, 'head');
      p.text(unit, side < 0 ? cxx + vw + 5 * k : cxx, yy, 13, C.dim, side);
    };
    cell('Height above target', thousands(Math.round(b.altM / 10) * 10), 'm', left, cy - 60 * k, -1);
    cell('Speed over ground', String(Math.round(b.speedMs * 3.6)), 'km/h', left, cy, -1);
    cell('Bombs fall for', b.fallS.toFixed(1), 's', left, cy + 60 * k, -1);
    cell('Wind', String(Math.round(Math.hypot(wind[0], wind[1]) * 3.6)), 'km/h', right, cy, 1);
    cell('Magnification', `${f.zoom.toFixed(1)}×`, '', right, cy + 60 * k, 1);
  }

  call(p: Pen, f: HudFrame) {
    const b = f.bomb, st = f.vehicle?.weapons[f.vehicle.activeWeapon];
    if (!b || !st || !f.aim.visible) return;
    const { k, w, h } = p, scale = (f.pxPerMrad * 1000) / Math.max(1, f.camera.position.y - b.hit[1]), y = h - 228 * k;
    toScreen(f.camera, w, h, b.hit[0], b.hit[1], b.hit[2], at);
    const go = dropCall((at.y - f.aim.y) / scale, (f.aim.x - at.x) / scale, b.speedMs), wait = b.armed === 0 ? 'No bombs left' : st.reload > 0.4 ? `Next bombs in ${Math.ceil(st.reload)} s` : null;
    const text = wait ?? (go.now ? 'Drop now' : go.s > 0 ? `Drop in ${Math.ceil(go.s)} s` : ''), size = go.now && !wait ? 34 : 26, side = Math.abs(go.side) * scale > 14 * k ? `${Math.round(Math.abs(go.side))} m to the ${go.side > 0 ? 'right' : 'left'}` : '';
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
    c.beginPath();
    for (const sx of [0, 1]) for (const sy of [0, 1]) {
      const x = sx ? w - m : m, y = sy ? h - m : m, ux = sx ? -l : l, uy = sy ? -l : l;
      c.moveTo(x + ux, y); c.lineTo(x, y); c.lineTo(x, y + uy);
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
      p.text('seconds to impact', w / 2, y + 22 * k, 16, C.paper, 0);
      p.text(`${thousands(Math.round(b.altM))} m`, w / 2 - 130 * k, y, 30, C.paper, 1, 'head', 3.6);
      p.text('to fall', w / 2 - 130 * k, y + 22 * k, 14, C.dim, 1);
      p.text(`${Math.round(b.speedMs * 3.6)} km/h`, w / 2 + 130 * k, y, 30, C.paper, -1, 'head', 3.6);
      p.text('speed', w / 2 + 130 * k, y + 22 * k, 14, C.dim, -1);
      p.back(w / 2 - 250 * k, y - 50 * k, 500 * k, 82 * k);
      return;
    }
    const age = fd.clock - this.struckAt, kills = fd.kills.reduce((n, q) => n + (q.mine && q.at >= this.struckAt - 0.3 ? 1 : 0), 0);
    if (age < 0.7) return;
    c.globalAlpha = smooth(0.7, 1, age);
    p.text(kills ? `${plural(kills)} destroyed` : 'Nobody destroyed', w / 2, y, 40, kills ? C.signal : C.paper, 0, 'head', 4);
    if (!kills && this.near < 400) p.text(`The nearest enemy was ${Math.round(this.near)} m from the impact`, w / 2, y + 24 * k, 16, C.paper, 0);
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
    p.text('Nuclear strike', x, y - 10 * k, 60, C.paper, -1, 'stencil', 4.4);
    p.text(`Dropped by ${n.by}. ${plural(shown)} destroyed`, x, y + 26 * k, 22, C.paper, -1, 'text', 3.4);
    p.text(ours ? 'Your team wins the battle' : 'The enemy wins the battle', x, y + 66 * k, 30, teamColor(n.team), -1, 'head', 3.8);
    c.globalAlpha = 1;
  }
}
