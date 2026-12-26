import { damp, smooth } from '../core/math.ts';
import type { SimEvent } from '../core/types/events.ts';
import type { WeatherNow } from '../core/types/weather.ts';
import { armed } from '../battle/match/consts.ts';
import type { GameMap } from '../world/map.ts';
import { dustAt } from '../world/weather.ts';
import { startLoop, type Bank } from './bank.ts';
import type { SoundName } from '../content/sounds/names.ts';
import { STRAYS, bedLevels, windSpeed, type Bed, type Place } from './beds.ts';
import { fall, point, type Point } from './ear.ts';
import { db, glide, type Mixer } from './mixer.ts';
import { emit, inside, vary, type Stage } from './stage.ts';

interface Chain { gain: GainNode; pan: StereoPannerNode; src: AudioBufferSourceNode | null; ref: number; sent: number; }
const KEY = -20, SAMPLE_S = 0.25, SLOPE_M = 12;

export class Ambience {
  map: GameMap | null = null;
  private readonly chains = new Map<Bed, Chain>();
  private readonly place: Place = { map: 'valley', high: 0, calm: 1, forest: 0, water: Infinity, flow: 0, battle: false };
  private readonly shore: Point = { x: 0, y: 0, z: 0 };
  private readonly due = STRAYS.map(() => 0);
  private sampledAt = -1;
  private dust = 0;
  private readonly ctx: BaseAudioContext;
  private readonly bank: Bank;
  private readonly mix: Mixer;

  constructor(ctx: BaseAudioContext, bank: Bank, mix: Mixer) {
    this.ctx = ctx;
    this.bank = bank;
    this.mix = mix;
  }
  startle(k: number) { this.place.calm = Math.min(this.place.calm, 1 - k); }

  update(s: Stage) {
    const p = this.place;
    p.map = s.world.mapId;
    p.battle = armed(s.world);
    p.high = smooth(20, 160, this.above(s));
    p.calm = damp(p.calm, 1, 0.09, s.dt);
    if (s.now - this.sampledAt >= SAMPLE_S || s.now < this.sampledAt) this.sample(s);
    const w = { ...s.world.weather, dust: this.dust }, levels = bedLevels(p, w);
    for (const name of Object.keys(levels) as Bed[]) this.level(name, levels[name], s);
    this.armour(s, w);
    this.strays(s, w);
  }
  private above(s: Stage) {
    const m = this.map, p = s.ear.pos;
    if (m) return p.y - Math.max(m.waterLevel, m.height(p.x, p.z));
    return s.own && !s.own.grounded && s.cabin !== 'hull' && s.own.throttle > 0 && s.own.vel.lengthSq() > 900 ? 200 : 0;
  }
  private sample(s: Stage) {
    this.sampledAt = s.now;
    const m = this.map, p = this.place, { x, z } = s.ear.pos;
    this.dust = dustAt(s.world.weatherPlan, s.world.weather, x, z);
    if (!m) return;
    p.forest = (m.forest(x, z) * 2 + m.forest(x + 25, z) + m.forest(x - 25, z) + m.forest(x, z + 25) + m.forest(x, z - 25)) / 6;
    p.water = m.shore(x, z);
    if (!Number.isFinite(p.water)) return;
    const gx = m.shore(x + SLOPE_M, z) - m.shore(x - SLOPE_M, z), gz = m.shore(x, z + SLOPE_M) - m.shore(x, z - SLOPE_M), g = Math.hypot(gx, gz) || 1, d = Math.max(0, p.water);
    this.shore.x = x - (gx / g) * d;
    this.shore.y = m.waterLevel;
    this.shore.z = z - (gz / g) * d;
    const f = m.flow(this.shore.x, this.shore.z);
    p.flow = Math.hypot(f.x, f.z);
  }

  private armour(s: Stage, { rain, dust }: WeatherNow) {
    const own = s.own, hull = inside(s);
    if (!own) return;
    if (rain > 0.05) s.loops.want(KEY, 'rain_hull', 'crew', (hull ? -38.5 : -47) + 6 * Math.log10(rain), s.cabin === 'cockpit' ? 1.2 : 1, hull ? 9000 : 5000, hull ? 0 : s.ear.pan(own.pos) * 0.6);
    if (dust > 0.1 && hull) s.loops.want(KEY - 1, 'amb_dust', 'crew', -43 + 14 * Math.log10(dust), 1.1, 1700);
  }
  private strays(s: Stage, w: WeatherNow) {
    const p = this.place, rough = w.rain > 0.3 || windSpeed(w) > 11 || w.dust > 0.3 || w.sunElevDeg < -4;
    STRAYS.forEach((d, i) => {
      if (this.due[i] > s.now) return;
      const first = this.due[i] === 0;
      this.due[i] = s.now + d.everyS * (0.45 + 1.1 * Math.random());
      if (first || !d.maps.includes(p.map) || p.high > 0.5 || (d.alive && (rough || p.calm < 0.7)) || (d.waterM !== undefined && p.water > d.waterM)) return;
      const a = Math.random() * 6.283, r = 25 + 70 * Math.random(), e = s.ear.pos;
      emit(s, { x: e.x + Math.sin(a) * r, y: e.y + d.upM, z: e.z + Math.cos(a) * r }, { name: d.name, lufs: d.lufs, ref: 25, exp: 0.6, bus: 'air', reach: 260, rate: vary(0.08), echo: -14, prio: -8 });
    });
  }

  thunder(s: Stage, e: Extract<SimEvent, { t: 'lightning' }>) {
    const at = point(e.pos), lift = 4 * (e.power - 0.6);
    at.y = 300;
    s.travel.send(at, s.now, (d, when) => {
      const lufs = -17 + lift - fall(d, 350, 0.62), play = (name: SoundName, share: number) => {
        if (share > 0.02) s.voices.play({ name, lufs: lufs + 10 * Math.log10(share), bus: 'air', at: when, pos: at, rate: vary(0.05), prio: 18 });
      };
      const mid = smooth(600, 1000, d), far = smooth(2300, 3600, d);
      play('thunder_near', 1 - mid);
      play('thunder_mid', mid * (1 - far));
      play('thunder_far', far);
      if (d < 1000) this.startle(0.6);
    }, true);
  }

  private level(name: Bed, lufs: number, s: Stage) {
    let c = this.chains.get(name);
    if (lufs < -70) { if (c?.src && c.sent > 0) this.stop(c, s.now); return; }
    if (!c) {
      const gain = this.ctx.createGain(), pan = this.ctx.createStereoPanner();
      gain.gain.value = 0;
      gain.connect(pan).connect(this.mix.bus.air);
      this.chains.set(name, (c = { gain, pan, src: null, ref: 0, sent: 0 }));
    }
    if (!c.src) {
      const clip = this.bank.get(name);
      if (!clip) return;
      c.src = startLoop(this.ctx, clip, s.now, true);
      c.src.connect(c.gain);
      c.ref = clip.lufs;
      c.sent = 0;
    }
    if (name === 'amb_surf' || name === 'amb_stream') glide(c.pan.pan, 0.8 * s.ear.pan(this.shore), s.now, 0.3);
    const g = db(lufs - c.ref);
    if (Math.abs(g - c.sent) < g * 0.02) return;
    c.sent = g;
    glide(c.gain.gain, g, s.now, 0.7);
  }
  private stop(c: Chain, now: number) {
    const src = c.src!;
    glide(c.gain.gain, 0, now, 0.3);
    src.stop(now + 2);
    src.onended = () => src.disconnect();
    c.src = null;
    c.sent = 0;
  }
  clear(now: number) {
    for (const c of this.chains.values()) if (c.src) this.stop(c, now);
    this.due.fill(0);
    this.place.calm = 1;
    this.sampledAt = -1;
  }
  dispose() {
    for (const c of this.chains.values()) {
      try { c.src?.stop(); } catch { }
      c.gain.disconnect();
      c.pan.disconnect();
    }
  }
}
