import { clamp } from '../core/math.ts';
import type { AirDef } from '../core/types/vehicles.ts';
import type { SimEvent } from '../core/types/events.ts';
import { getDef } from '../content/index.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { nukeAt, shockArrival } from '../battle/explosions.ts';
import { point, type Ear, type Point } from './ear.ts';
import { inside, type Stage } from './stage.ts';

export type UiSound = 'click' | 'hover' | 'back' | 'tab' | 'tick' | 'select' | 'join' | 'start' | 'deploy' | 'error' | 'reward' | 'capture' | 'ready' | 'lock' | 'win' | 'lose' | 'switchOn' | 'switchOff' | 'switchNo';
type Ev<T extends SimEvent['t']> = Extract<SimEvent, { t: T }>;

export const UI: Record<UiSound, { name: SoundName; lufs: number; gap: number }> = {
  click: { name: 'ui_click', lufs: -39, gap: 0.04 }, hover: { name: 'ui_hover', lufs: -50, gap: 0.05 }, deploy: { name: 'ui_deploy', lufs: -34, gap: 0.3 }, error: { name: 'ui_error', lufs: -37, gap: 0.3 },
  back: { name: 'ui_back', lufs: -40, gap: 0.05 }, tab: { name: 'ui_tab', lufs: -42, gap: 0.04 }, tick: { name: 'ui_tick', lufs: -46, gap: 0.035 }, select: { name: 'ui_select', lufs: -38, gap: 0.08 }, join: { name: 'ui_join', lufs: -38, gap: 0.3 }, start: { name: 'ui_start', lufs: -35, gap: 1 },
  reward: { name: 'ui_reward', lufs: -35, gap: 0.6 }, capture: { name: 'ui_capture', lufs: -31, gap: 0.6 }, ready: { name: 'ui_ready', lufs: -36, gap: 0.15 },
  lock: { name: 'ui_lock', lufs: -34, gap: 0.3 }, win: { name: 'ui_win', lufs: -26, gap: 2 }, lose: { name: 'ui_lose', lufs: -27, gap: 2 },
  switchOn: { name: 'ui_switch_on', lufs: -41, gap: 0.05 }, switchOff: { name: 'ui_switch_off', lufs: -42, gap: 0.05 }, switchNo: { name: 'ui_switch_no', lufs: -42, gap: 0.15 },
};
const GROWL = -30, LOCK = -31, HORN = -32;
const TREMOR_S = 8.2, VERDICT_S = 6;
const PRAISE = ['praise_1', 'praise_2', 'praise_3', 'praise_4', 'praise_5', 'praise_6'] as const;

export class Cues {
  private readonly said = new Map<SoundName, number>();
  private locked = false;
  private warnAt = 0;
  private pullAt = 0;
  private sirenUntil = 0;
  private burst: { p: Point; at: number } | null = null;
  private verdict: 'win' | 'lose' | null = null;
  private praisedAt = -9;

  say(s: Pick<Stage, 'voices' | 'now'>, name: SoundName, lufs: number, gap: number, delay = 0, pan = 0) {
    if (s.now - (this.said.get(name) ?? -9) < gap) return;
    this.said.set(name, s.now);
    s.voices.play({ name, lufs, bus: 'ui', at: s.now + delay, pan, prio: 20 });
  }
  ui(s: Pick<Stage, 'voices' | 'now'>, k: UiSound, delay = 0) {
    const u = UI[k];
    this.say(s, u.name, u.lufs, u.gap, delay);
  }

  reward(s: Stage, e: Ev<'reward'>) {
    if (e.to !== s.me || e.sp + e.score < 40 || s.now - this.praisedAt < 1.2 || s.now - (this.said.get('ui_capture') ?? -9) < 1) return;
    this.ui(s, 'reward', 0.06);
  }
  praise(s: Pick<Stage, 'voices' | 'now' | 'mix'>, level: number) {
    const i = clamp(Math.round(level), 1, PRAISE.length) - 1;
    this.praisedAt = s.now;
    s.voices.play({ name: PRAISE[i], lufs: -25.5 + 0.9 * i, bus: 'ui', at: s.now, prio: 30 });
    s.mix.dip(2.5 + 0.4 * i, s.now + 0.09, 0.6 + 0.1 * i);
  }
  zone(s: Stage, e: Ev<'zone'>) {
    if (!s.team) return;
    if (e.team === s.team && e.state === 'captured') this.ui(s, 'capture');
    else if (e.team !== s.team) this.say(s, 'ui_lost', -34, 1);
  }
  notice(s: Stage, e: Ev<'notice'>) {
    if (e.to !== null && e.to !== s.me) return;
    if (e.tone === 'bad') this.ui(s, 'error');
    else if (e.tone === 'good') this.ui(s, 'ready');
  }
  chatter(s: Stage, mine: boolean) { if (mine) this.say(s, 'radio_blip', -38, 0.5); }
  phase(s: Stage, e: Ev<'phase'>) {
    if (e.phase !== 'ended') { this.calm(s); return; }
    if (!e.winner || !s.team) return;
    const k = e.winner === s.team ? 'win' : 'lose';
    if (this.burst) this.verdict = k; else this.ui(s, k, 0.8);
  }
  private calm(s: Stage) {
    this.burst = this.verdict = null;
    s.mix.unhush();
  }

  nuke(s: Stage, e: Ev<'nuke'>) {
    if (e.stage === 'ready') { if (s.team === e.team) this.ui(s, 'ready'); return; }
    if (e.stage === 'inbound') { if (s.team !== e.team) this.say(s, 'warn_soft', -31, 2); return; }
    if (e.stage === 'released') {
      s.voices.play({ name: 'nuke_siren', lufs: -27, bus: 'cine', prio: 40, lp: inside(s) ? 1400 : 9000 });
      this.sirenUntil = s.now + 26;
      return;
    }
    if (e.stage === 'stopped') {
      this.sirenUntil = 0;
      s.voices.stop('nuke_siren');
      if (s.team) this.ui(s, s.team === e.team ? 'error' : 'ready');
      return;
    }
    if (!e.pos) return;
    const p = point(e.pos), wait = shockArrival(s.ear.dist(p));
    this.sirenUntil = 0;
    this.burst = { p, at: s.now };
    s.mix.hush(s.now);
    s.voices.play({ name: 'nuke_flash', lufs: -31, bus: 'cine', at: s.now + 0.12, prio: 60 });
    if (wait > 1) s.voices.play({ name: 'nuke_ground', lufs: -23, bus: 'cine', at: s.now + Math.max(0.3, wait - TREMOR_S), from: Math.max(0, TREMOR_S - wait), prio: 60 });
  }
  private front(s: Stage) {
    const b = this.burst;
    if (!b) return;
    const d = s.ear.dist(b.p);
    if (nukeAt(s.now - b.at).shockM < d) return;
    this.burst = null;
    s.mix.unhush(s.now + 5, 5);
    s.voices.play({ name: 'nuke_blast', lufs: clamp(-8.5 - 3 * Math.log10(Math.max(1, d / 800)), -12, -8.5), bus: 'cine', prio: 80, lp: clamp(16000 / (1 + d / 900), 2500, 16000) });
    if (this.verdict) this.ui(s, this.verdict, VERDICT_S);
    this.verdict = null;
  }

  update(s: Stage) {
    this.front(s);
    if (this.sirenUntil && s.now > this.sirenUntil - 13) {
      this.sirenUntil = 0;
      s.voices.play({ name: 'nuke_siren', lufs: -27, bus: 'cine', prio: 40, lp: inside(s) ? 1400 : 9000 });
    }
    const v = s.own, def = v && getDef(v.defId);
    if (!v || !def) { this.locked = false; return; }
    const w = def.weapons[v.activeWeapon], seeker = v.lock ? v.lock.progress : -1, ir = w?.kind === 'aam';
    const on = seeker >= 1;
    if (on && !this.locked) this.ui(s, 'lock');
    this.locked = on;
    if (ir && seeker >= 0) s.loops.want(-10, on ? 'seeker_lock' : 'seeker_growl', 'tone', on ? LOCK : GROWL - 5 * (1 - seeker), on ? 1 : 0.9 + 0.12 * seeker);
    if (def.kind === 'air') this.flight(s, def);
  }
  private flight(s: Stage, def: AirDef) {
    const v = s.own!, speed = v.vel.length();
    if (!v.grounded) {
      const x = v.aoa / (def.aero.clMax / def.aero.clAlpha);
      if (def.rotor ? v.rpm < 0.88 : (x > 0.97 && speed < def.stallMs * 1.45) || speed < def.stallMs * 0.96) s.loops.want(-11, 'stall_horn', 'tone', HORN);
      this.terrain(s, s.ear, speed, !def.rotor && v.gearDown);
    }
    let close = Infinity;
    for (const sh of s.world.shells.values()) if (sh.targetId === v.id && sh.def.guidance && sh.team !== v.team) close = Math.min(close, sh.pos.distanceTo(v.pos));
    if (close < 6000 && def.era === 'modern' && s.now >= this.warnAt) {
      this.warnAt = s.now + clamp(close / 3500, 0.32, 0.9);
      s.voices.play({ name: 'warn_missile', lufs: -30, bus: 'tone', prio: 20 });
    }
  }
  private terrain(s: Stage, ear: Ear, speed: number, landing: boolean) {
    const v = s.own!, m = ear.map;
    if (!m || landing || speed < 30 || s.now < this.pullAt || v.vel.y > -8) return;
    for (const t of [1.2, 2.2, 3.2]) {
      if (v.pos.y + v.vel.y * t > Math.max(m.waterLevel, m.height(v.pos.x + v.vel.x * t, v.pos.z + v.vel.z * t)) + 12) continue;
      this.pullAt = s.now + 0.85;
      s.voices.play({ name: 'warn_pullup', lufs: -29, bus: 'tone', prio: 24 });
      return;
    }
  }
  damaged(s: Stage) {
    if (s.now - (this.said.get('warn_soft') ?? -9) < 4) return;
    this.said.set('warn_soft', s.now);
    s.voices.play({ name: 'warn_soft', lufs: -34, bus: 'tone', at: s.now + 0.5, prio: 10 });
  }
  reset() {
    this.locked = false;
    this.sirenUntil = 0;
    this.burst = this.verdict = null;
  }
  delay(sec: number) {
    if (this.burst) this.burst.at += sec;
    if (this.sirenUntil) this.sirenUntil += sec;
  }
}
