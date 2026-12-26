import { smooth } from '../../core/math.ts';
import { LAST_S, RESTART_S, lastStand } from '../../battle/match/consts.ts';
import { verdictOf, type Verdict } from '../verdict.ts';
import type { HudFrame } from './frame.ts';
import { C, teamColor } from '../../view/colours.ts';
import type { Pen } from './pen.ts';
import { stencil, type Art } from './stamp.ts';

const TITLE = 84, IN_S = 0.22;

export class VerdictSign {
  private art: Art | null = null;
  private key = '';

  draw(p: Pen, f: HudFrame, top: number) {
    const { world } = f.session;
    if (!lastStand(world)) { this.art = null; this.key = ''; return top; }
    const close = f.view === 'sight' || f.view === 'binocular' || f.view === 'bombsight' || f.view === 'killcam';
    return this.paint(p, verdictOf(world, f.me.team), top, p.k * (close ? 0.8 : 1), LAST_S + RESTART_S - world.clock);
  }
  rehearse(p: Pen): void {
    const { c, w, k } = p, v: Verdict = { title: 'Draw', side: 'Nobody wins', why: 'Time ran out with the teams level.', winner: null };
    p.ready = true;
    c.save();
    c.translate(128 - w / 2, 0);
    for (let i = 0; i < 10; i++) this.paint(p, v, 40 * k, k, i / 20);
    c.restore();
  }
  private paint(p: Pen, v: Verdict, top: number, s: number, age: number) {
    const { c, w } = p, t = s / p.k, hue = teamColor(v.winner), cx = w / 2, base = top + 103 * s, on = smooth(0, IN_S, age), zoom = 1 + 0.5 * (1 - on), key = `${v.title}${hue}${s}${p.dpr}`;
    if (key !== this.key || !this.art) { this.key = key; this.art = stencil(p, v.title.toUpperCase(), TITLE * s, hue, 0); }
    const { art } = this, wide = (art.w + art.pad * 2) * zoom, half = Math.max(art.w / 2, p.width(v.why, 20 * t) / 2) + 22 * s, middle = base - art.h * 0.36;
    c.clearRect(cx - half, top - 2 * s, half * 2, 146 * s);
    c.globalAlpha = on;
    p.text(v.side, cx, top + 23 * s, 25 * t, hue, 0, 'head', 3.6);
    c.drawImage(art.image, cx - wide / 2, middle + (base - art.rise - middle) * zoom, wide, (art.image.height / art.image.width) * wide);
    p.text(v.why, cx, base + 30 * s, 20 * t, C.paper, 0, 'text', 3.4);
    p.back(cx - half, top - 2 * s, half * 2, 146 * s, 0.5);
    c.globalAlpha = 1;
    return top + 150 * s;
  }
}
