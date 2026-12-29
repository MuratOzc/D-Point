import { smooth } from '../../core/math.ts';
import { LAST_S, RESTART_S, lastStand } from '../../battle/match/consts.ts';
import { verdictOf, type Verdict } from '../verdict.ts';
import type { HudFrame } from './frame.ts';
import { C, teamColor } from '../../view/colours.ts';
import { glow } from './marks.ts';
import type { Pen } from './pen.ts';
import { t } from '../../words/index.ts';

const TITLE = 90, IN_S = 0.22;

export class VerdictSign {
  draw(p: Pen, f: HudFrame, top: number) {
    const { world } = f.session;
    if (!lastStand(world)) return top;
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
    const { c, w } = p, title = t().war.verdict[v.title], unit = s / p.k, cx = w / 2, on = smooth(0, IN_S, age), size = TITLE * unit, half = Math.max(p.width(title, size, 'wide'), p.width(v.why, 20 * unit)) / 2, zoom = 1 + 0.27 * (1 - on), mid = top + 74 * s;
    c.globalAlpha = on;
    glow(p, cx, mid + 14 * s, half * 3 + 80 * s, 300 * s);
    c.save();
    c.translate(cx, mid);
    c.scale(zoom, zoom);
    p.text(title, 0, 32 * s, size, teamColor(v.winner), 0, 'wide', 2);
    p.restore();
    p.text(v.why, cx, mid + 74 * s, 20 * unit, C.paper, 0);
    c.globalAlpha = 1;
    return top + 176 * s;
  }
}
