import type { AudioEngine } from '../sound/index.ts';
import { presetFor, type Graphics, type Step } from '../view/gpu/quality.ts';
import { needs } from '../view/prepare/needs.ts';
import type { Input } from './input/Input.ts';
import { touching } from './input/touching.ts';
import type { Battle } from './session/battle.ts';
import type { Launch } from './session/launch.ts';
import { floorFor } from './slowness.ts';
import type { Picture } from './stage/picture.ts';
import { store, type Screen, type Settings } from './store.ts';

const FIGHTS = new Set<Screen>(['deploy', 'battle', 'results']), REST = new Set<Screen>(['menu', 'solo', 'online', 'hangar']);
const REST_MS = 3000, TESTS = 2;

export interface TuningParts { battle: Battle; picture: Picture; launch: Launch; audio: AudioEngine; input: Input; }

export class Tuning {
  private pages = 0;
  private readonly parts: TuningParts;

  constructor(parts: TuningParts) {
    this.parts = parts;
    const { grip } = parts.input;
    grip.onLeftFull = () => this.set({ fullScreen: false });
    addEventListener('click', () => { if (!touching.on && store.get().settings.fullScreen) void grip.setFull(true).catch(() => {}); });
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
    if (patch.graphics && this.pages) this.parts.launch.change.ahead();
  }
  async start() {
    const { picture, battle } = this.parts, { graphics } = store.get().settings;
    if (graphics.preset === 'auto') await picture.adviser.measure(this.calm);
    if (battle.session) return;
    if (graphics.preset !== 'custom') this.choose(graphics.preset);
    picture.adopt();
    void this.testAgain();
  }
  /** The first test runs while the page still loads, and that makes a card look slow. */
  private async testAgain() {
    const { picture: { adviser }, battle } = this.parts, may = () => store.get().settings.graphics.preset === 'auto' && !battle.session && REST.has(store.get().screen);
    for (let left = TESTS; left > 0;) {
      await new Promise((r) => { setTimeout(r, REST_MS); });
      const { got, all } = needs(), { step } = adviser;
      if (!may() || document.hidden || got < all) continue;
      left--;
      await adviser.measure(may, true);
      if (adviser.step === step || !may()) continue;
      this.choose('auto');
      this.settle();
    }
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
