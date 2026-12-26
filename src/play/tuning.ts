import type { AudioEngine } from '../sound/index.ts';
import { presetFor, type Graphics, type Step } from '../view/gpu/quality.ts';
import type { Input } from './input/Input.ts';
import type { Battle } from './session/battle.ts';
import type { Launch } from './session/launch.ts';
import { floorFor } from './slowness.ts';
import type { Picture } from './stage/picture.ts';
import { store, type Screen, type Settings } from './store.ts';

const FIGHTS = new Set<Screen>(['deploy', 'battle', 'results']);

export interface TuningParts { battle: Battle; picture: Picture; launch: Launch; audio: AudioEngine; input: Input; }

export class Tuning {
  private pages = 0;
  private readonly parts: TuningParts;

  constructor(parts: TuningParts) {
    this.parts = parts;
    const { grip } = parts.input;
    grip.onLeftFull = () => this.set({ fullScreen: false });
    addEventListener('click', () => { if (store.get().settings.fullScreen) void grip.setFull(true).catch(() => {}); });
  }

  apply() {
    const { battle, picture, audio } = this.parts, s = store.get().settings;
    audio.setVolumes({ master: s.master, engines: s.engines, combat: s.combat, ui: s.ui });
    audio.setRadio(s.radioVoices);
    if (!battle.autoplay) picture.pace.hold(s.graphics.floor, s.graphics.cap);
    picture.finish();
    picture.refit();
  }
  set(patch: Partial<Settings>): void {
    store.set({ settings: { ...store.get().settings, ...patch } });
    if (patch.fullScreen !== undefined) void this.parts.input.grip.setFull(patch.fullScreen).catch(() => {});
    this.apply();
  }
  async start() {
    const { picture, battle } = this.parts, { graphics } = store.get().settings;
    if (graphics.preset === 'auto') await picture.adviser.measure(this.calm);
    if (battle.session) return;
    if (graphics.preset !== 'custom') this.choose(graphics.preset);
    picture.adopt();
  }
  edit(on: boolean) {
    this.pages += on ? 1 : -1;
    setTimeout(() => this.settle());
  }
  private settle() { if (!this.pages && this.parts.picture.stale) void this.parts.launch.change.ask(); }
  private readonly calm = () => !FIGHTS.has(store.get().screen);
  setPreset(p: 'auto' | Step) {
    const { adviser } = this.parts.picture;
    this.choose(p);
    if (p !== 'auto' || adviser.knows || !this.calm()) return;
    void adviser.measure(this.calm).then(() => {
      if (store.get().settings.graphics.preset !== 'auto' || this.parts.battle.session) return;
      this.choose('auto');
      this.settle();
    });
  }
  private choose(p: 'auto' | Step) {
    const { picture } = this.parts, { graphics } = store.get().settings, { adviser, pace, large } = picture;
    const tier = p !== 'auto' ? p : adviser.knows || !picture.lost ? adviser.step : picture.quality.phone ? 'phone' : picture.quality.tier;
    pace.reset();
    this.set({ graphics: { ...presetFor(tier, large, graphics), preset: p } });
  }
  answer(yes: boolean) { this.setGraphics({ floor: yes ? floorFor(store.get().slow ?? 0, this.parts.picture.pace.least) : 0 }); }
  setGraphics(patch: Partial<Graphics>) {
    if ('floor' in patch) store.set({ slow: null });
    if ('scale' in patch || 'floor' in patch) this.parts.picture.pace.reset();
    const { graphics } = store.get().settings, own = 'floor' in patch;
    this.set({ graphics: { ...graphics, preset: own ? graphics.preset : 'custom', floorSet: own || graphics.floorSet, ...patch } });
  }
}
