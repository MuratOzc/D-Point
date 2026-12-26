import type { Bank } from './bank.ts';

export interface VolumeMix { master: number; engines: number; combat: number; ui: number; }
export type Bus = 'engine' | 'own' | 'combat' | 'crew' | 'air' | 'tone' | 'ui' | 'cine';
export type Cabin = 'open' | 'hull' | 'cockpit';

export const NOMINAL: VolumeMix = { master: 0.45, engines: 0.5, combat: 0.8, ui: 0.6 };
const taper = (v: number, nominal: number) => (v > 0 ? (v / nominal) ** 1.2 : 0);
export const db = (x: number): number => 10 ** (x / 20);
export const glide = (p: AudioParam, v: number, at: number, tc: number): void => { p.setTargetAtTime(v, at, tc); };

const TALK_DB = -3.5, BACK_DB = -15;
const OUTSIDE: Record<Cabin, { hz: number; db: number }> = { open: { hz: 22000, db: 0 }, hull: { hz: 750, db: -6 }, cockpit: { hz: 1300, db: -7 } };
const OWN: Record<Cabin, number> = { open: 22000, hull: 820, cockpit: 1500 };

function compressor(ctx: BaseAudioContext, threshold: number, ratio: number, attack: number, release: number): { in: AudioNode; out: GainNode } {
  const c = ctx.createDynamicsCompressor(), g = ctx.createGain();
  c.threshold.value = threshold;
  c.ratio.value = ratio;
  c.knee.value = 0;
  c.attack.value = attack;
  c.release.value = release;
  g.gain.value = db(0.6 * threshold * (1 - 1 / ratio));
  c.connect(g);
  return { in: c, out: g };
}
function ceiling(ctx: BaseAudioContext) {
  const pre = ctx.createGain(), w = ctx.createWaveShaper(), n = 4097, curve = new Float32Array(n), span = 4, bend = 0.56, top = 0.85;
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * span, a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < bend ? a : bend + (top - bend) * Math.tanh((a - bend) / (top - bend)));
  }
  pre.gain.value = 1 / span;
  w.curve = curve;
  pre.connect(w);
  return { in: pre, out: w };
}

export class Mixer {
  readonly bus: Record<Bus, GainNode>;
  readonly echo: GainNode;
  readonly out: AudioNode;
  private readonly ctx: BaseAudioContext;
  private readonly vol: Record<'engines' | 'own' | 'combat' | 'crew' | 'air' | 'tone' | 'ui' | 'cine', GainNode>;
  private readonly duck: GainNode;
  private readonly ownDuck: GainNode;
  private readonly outside: BiquadFilterNode;
  private readonly outsideGain: GainNode;
  private readonly ownTone: BiquadFilterNode;
  private readonly world: GainNode;
  private readonly quiet: GainNode;
  private readonly under: GainNode;
  private readonly back: GainNode;
  private readonly master: GainNode;
  private readonly hall: ConvolverNode;
  private readonly nodes: AudioNode[] = [];
  private cabin: Cabin = 'open';
  private audible = false;
  private talked = false;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const gain = (to?: AudioNode, v = 1) => {
      const g = ctx.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      this.nodes.push(g);
      return g;
    };
    const low = (to: AudioNode, hz: number) => {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = -3;
      f.frequency.value = Math.min(hz, ctx.sampleRate / 2);
      f.connect(to);
      this.nodes.push(f);
      return f;
    };
    const top = ceiling(ctx), limit = compressor(ctx, -6, 20, 0.003, 0.16), glue = compressor(ctx, -14, 1.7, 0.03, 0.3);
    this.nodes.push(top.in, top.out, limit.in, limit.out, glue.in, glue.out);
    limit.out.connect(top.in);
    this.out = top.out;
    this.master = gain(limit.in);
    glue.out.connect(this.master);
    this.under = gain(glue.in);
    this.back = gain(this.under);
    this.quiet = gain(this.back);
    this.world = gain(this.quiet, 0);
    this.outsideGain = gain(this.world);
    this.outside = low(this.outsideGain, 22000);
    this.duck = gain(this.outside);
    this.ownDuck = gain(this.world);
    this.ownTone = low(this.ownDuck, 22000);
    this.vol = {
      engines: gain(this.duck), own: gain(this.ownTone), combat: gain(this.outside), crew: gain(this.world), air: gain(this.duck), tone: gain(this.world),
      ui: gain(this.master), cine: gain(this.master),
    };
    const v = this.vol;
    this.bus = { engine: v.engines, own: v.own, combat: v.combat, crew: v.crew, air: v.air, tone: v.tone, ui: v.ui, cine: v.cine };
    this.hall = ctx.createConvolver();
    this.nodes.push(this.hall);
    this.hall.connect(this.vol.combat);
    this.echo = gain(this.hall);
  }

  async loadEcho(bank: Bank) {
    await bank.load(['ir_valley']);
    const c = bank.get('ir_valley');
    if (c) this.hall.buffer = c.buffer;
  }
  setVolumes(m: VolumeMix) {
    const t = this.ctx.currentTime, e = taper(m.engines, NOMINAL.engines), c = taper(m.combat, NOMINAL.combat), set = (g: GainNode, v: number) => glide(g.gain, v, t, 0.06);
    set(this.master, taper(m.master, NOMINAL.master));
    set(this.vol.engines, e);
    set(this.vol.own, e);
    set(this.vol.combat, c);
    set(this.vol.crew, c);
    set(this.vol.cine, c);
    set(this.vol.air, Math.sqrt(e * c));
    set(this.vol.tone, Math.sqrt(c * taper(m.ui, NOMINAL.ui)));
    set(this.vol.ui, taper(m.ui, NOMINAL.ui));
  }
  setWorld(on: boolean, tc = 0.05) {
    if (on === this.audible) return;
    this.audible = on;
    glide(this.world.gain, on ? 1 : 0, this.ctx.currentTime, tc);
  }
  setCabin(c: Cabin) {
    if (c === this.cabin) return;
    this.cabin = c;
    const t = this.ctx.currentTime, top = this.ctx.sampleRate / 2;
    glide(this.outside.frequency, Math.min(OUTSIDE[c].hz, top), t, 0.035);
    glide(this.outsideGain.gain, db(OUTSIDE[c].db), t, 0.035);
    glide(this.ownTone.frequency, Math.min(OWN[c], top), t, 0.035);
  }
  dip(depthDb: number, at: number, recover = 0.32) {
    for (const [g, k] of [[this.duck, 1], [this.ownDuck, 0.7]] as const) {
      g.gain.cancelScheduledValues(at);
      glide(g.gain, db(-depthDb * k), at, 0.012);
      glide(g.gain, 1, at + 0.16, recover);
    }
  }
  talk(on: boolean) {
    if (on === this.talked) return;
    this.talked = on;
    glide(this.under.gain, on ? db(TALK_DB) : 1, this.ctx.currentTime, on ? 0.07 : 0.3);
  }
  stepBack(on: boolean) { glide(this.back.gain, on ? db(BACK_DB) : 1, this.ctx.currentTime, on ? 0.12 : 0.4); }
  hush(at: number) {
    const g = this.quiet.gain;
    g.cancelScheduledValues(at);
    glide(g, 0.02, at, 0.05);
  }
  unhush(at = this.ctx.currentTime, tc = 0.5) {
    const g = this.quiet.gain;
    g.cancelScheduledValues(this.ctx.currentTime);
    glide(g, 1, at, tc);
  }
  dispose() { for (const n of [...this.nodes, this.out]) n.disconnect(); }
}
