import type { AudioEngine } from '../sound/index.ts';
import { suggest } from '../view/gpu/pace.ts';
import { phone } from '../view/gpu/phone.ts';
import { presetFor, qualityOf, type Graphics, type Step } from '../view/gpu/quality.ts';
import { prime } from '../view/prepare/programs.ts';
import type { Input } from './input/Input.ts';
import type { Battle } from './session/battle.ts';
import type { Launch } from './session/launch.ts';
import type { Picture } from './stage/picture.ts';
import { store, type Settings } from './store.ts';

const RESTYLE_MS = 350;

export interface TuningParts { battle: Battle; picture: Picture; launch: Launch; audio: AudioEngine; input: Input; }

export class Tuning {
  private styling = 0;
  private readonly parts: TuningParts;

  constructor(parts: TuningParts) {
    this.parts = parts;
    const { grip } = parts.input;
    grip.onLeftFull = () => this.set({ fullScreen: false });
    addEventListener('click', () => { if (store.get().settings.fullScreen) void grip.setFull(true).catch(() => {}); });
  }

  apply() {
    const { battle, picture, launch, audio } = this.parts, s = store.get().settings;
    audio.setVolumes({ master: s.master, engines: s.engines, combat: s.combat, ui: s.ui });
    audio.setRadio(s.radioVoices);
    const q = qualityOf(s.graphics);
    if (q !== picture.quality && !battle.autoplay) {
      picture.quality = q;
      phone.on = q.phone;
      clearTimeout(this.styling);
      this.styling = window.setTimeout(() => { if (battle.session) void launch.restyle(battle.session); else prime(picture.renderer, picture.quality, false); }, RESTYLE_MS);
    }
    if (!battle.autoplay) picture.pace.hold(s.graphics.floor, s.graphics.cap);
    picture.refit();
  }
  set(patch: Partial<Settings>): void {
    store.set({ settings: { ...store.get().settings, ...patch } });
    if (patch.fullScreen !== undefined) void this.parts.input.grip.setFull(patch.fullScreen).catch(() => {});
    this.apply();
  }
  setPreset(p: 'auto' | Step) {
    const { picture } = this.parts, { graphics } = store.get().settings, tier = p !== 'auto' ? p : picture.lost ? (picture.quality.phone ? 'phone' : picture.quality.tier) : suggest(picture.renderer);
    picture.pace.reset();
    this.set({ graphics: { ...presetFor(tier, picture.large, graphics), preset: p } });
  }
  setGraphics(patch: Partial<Graphics>) {
    if ('scale' in patch || 'floor' in patch) this.parts.picture.pace.reset();
    const { graphics } = store.get().settings, own = 'floor' in patch;
    this.set({ graphics: { ...graphics, preset: own ? graphics.preset : 'custom', floorSet: own || graphics.floorSet, ...patch } });
  }
}
