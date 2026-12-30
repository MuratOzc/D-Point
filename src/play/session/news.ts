import type { AudioEngine } from '../../sound/index.ts';
import type { SimEvent } from '../../core/types/events.ts';
import type { HitCam } from '../../view/scenes/hitcam.ts';
import { type HitClock, worthShowing } from '../../view/xray/turn.ts';
import type { Cameraman } from '../camera/cameraman.ts';
import { guard } from '../guard.ts';
import type { HudOverlay } from '../hud/index.ts';
import type { Pad } from '../input/pad/Pad.ts';
import type { Life } from '../life.ts';
import type { Station } from '../station.ts';
import { startWait, store } from '../store.ts';
import type { Battle } from './battle.ts';
import type { Launch } from './launch.ts';

export interface NewsParts { battle: Battle; station: Station; life: Life; cameraman: Cameraman; launch: Launch; audio: AudioEngine; hud: HudOverlay; hits: HitCam; blindHits: HitClock; pad: Pad; }

export class News {
  private readonly parts: NewsParts;

  constructor(parts: NewsParts) { this.parts = parts; }

  tell(e: SimEvent) {
    const { battle, station, life, cameraman, launch, audio, hud, pad } = this.parts, s = battle.session!, st = battle.stage!, mine = battle.me?.vehicleId ?? null;
    guard(() => {
      if (e.t !== 'shot') return;
      st.rigs.get(e.vehicleId)?.recoil(e.weapon);
      if (e.vehicleId === mine) cameraman.feel.shot(e.shell, e.dir);
    });
    guard(() => { if (e.t === 'nuke') life.nukeNews(e); });
    guard(() => { if (e.t === 'lightning') st.sky.strike(e.pos, e.power); });
    guard(() => station.bombcam.onEvent(e));
    guard(() => { if (e.t === 'crater') st.terrain.applyCrater(e.crater); });
    guard(() => { if (e.t === 'ruins') { if (e.redraw) void launch.change.ask(true); else for (const c of e.craters) st.terrain.applyCrater(c); } });
    guard(() => { if (e.t === 'hit') { if (life.isMine(e.report.victimId)) life.struck(e.report); else if (e.report.shooterId === mine && e.report.outcome !== 'splash' && s.world.vehicles.get(e.report.victimId)?.team !== battle.me?.team) this.showHit(e); } });
    guard(() => { if (e.t === 'film') life.filmArrived(e); }, () => life.dropFilm());
    guard(() => st.fx.onEvent(e, s.world, st.rigs));
    guard(() => st.props.onEvent(e));
    guard(() => audio.onEvent(e, s.world, mine));
    guard(() => pad.feel(e, mine));
    guard(() => hud.onEvent(e, s));
    if (e.t === 'wait') startWait(e.what, e.s);
  }
  private showHit({ report }: Extract<SimEvent, { t: 'hit' }>) {
    const { life, hits, blindHits } = this.parts;
    if (!life.inBattle || !worthShowing(report)) return;
    const [on, off] = store.get().settings.hitcam ? [hits, blindHits] : [blindHits, hits];
    off.stop();
    on.play(report);
  }
}
