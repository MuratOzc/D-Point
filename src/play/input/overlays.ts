import type { HitCam } from '../../view/scenes/hitcam.ts';
import type { HudOverlay } from '../hud/index.ts';
import type { Battle } from '../session/battle.ts';
import { store, type ClientState } from '../store.ts';
import type { Input } from './Input.ts';
import { touching } from './touching.ts';

const SAME_PRESS_MS = 400;

export class Overlays {
  private readonly input: Input;
  private readonly battle: Battle;
  private readonly inset: HitCam;
  private readonly hud: HudOverlay;
  /** When Escape last closed the map: the browser may take the mouse for the same press, and that must not open the menu. */
  private escaped = -Infinity;

  constructor(input: Input, battle: Battle, inset: HitCam, hud: HudOverlay) {
    this.input = input;
    this.battle = battle;
    this.inset = inset;
    this.hud = hud;
    input.onRelease = () => this.setMap('off');
    input.grip.onState = (mouse) => store.set({ mouse });
    input.grip.onLost = () => {
      if (hud.chatOpen && document.hasFocus()) (document.activeElement as HTMLElement | null)?.blur();
      else if (document.hasFocus() && (store.get().mapMode !== 'off' || performance.now() - this.escaped < SAME_PRESS_MS)) this.setMap('off');
      else this.openMenu();
    };
  }

  get chatOpen(): boolean { return this.hud.chatOpen; }
  get paused(): boolean {
    const { screen, escOpen, mending, changing } = store.get();
    return this.battle.session?.mode === 'solo' && (escOpen || mending || changing?.held || (screen === 'battle' && this.input.grip.waiting && (this.battle.vehicle ?? this.battle.watched) !== null));
  }
  takeMouse() { if (!this.battle.autoplay && !touching.on) this.input.grip.want(); }
  openMenu() {
    this.input.release();
    this.input.grip.drop();
    if (store.get().screen === 'battle') store.set({ escOpen: true });
  }
  resume() { store.set({ escOpen: false }); if (this.battle.vehicle) this.takeMouse(); }
  escape() {
    if (store.get().mapMode === 'off') { this.openMenu(); return; }
    this.escaped = performance.now();
    this.setMap('off');
  }
  setMap(mapMode: ClientState['mapMode']) {
    if (store.get().mapMode === mapMode) return;
    store.set({ mapMode });
    this.inset.canvas.style.visibility = mapMode === 'off' ? '' : 'hidden';
  }
}
