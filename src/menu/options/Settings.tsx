import { PACKS } from '../../sound/radio/clips.ts';
import type { Game } from '../../play/Game.ts';
import { restartGuide } from '../../play/hud/guide.ts';
import type { Settings, TeamPalette } from '../../play/store.ts';
import { LANGS, LANG_NAMES, t, type Lang } from '../../words/index.ts';
import { RowSeg, RowSlide, RowSwitch } from '../look/rows.tsx';
import { useStore } from '../parts.tsx';

export const pct = (v: number) => t().common.percent(Math.round(v * 100));
export const times = (v: number) => v.toFixed(2);

export const useSettings = (game: Game) => ({ s: useStore().settings, set: (p: Partial<Settings>) => game.setSettings(p) });

export function SoundForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game), w = t().options.sound, vol = (label: string, key: 'master' | 'engines' | 'combat' | 'ui') => <RowSlide k={key} label={label} value={s[key]} min={0} max={1} step={0.05} show={pct} onChange={(v) => set({ [key]: v })} />;
  const voices: { id: Settings['radioVoices']; name: string }[] = [{ id: 'all', name: w.all }, { id: 'team', name: w.team }, { id: 'off', name: t().common.off }];
  return (
    <div className="form">
      {vol(w.overall, 'master')}
      {vol(w.engines, 'engines')}
      {vol(w.combat, 'combat')}
      {vol(w.ui, 'ui')}
      {Object.keys(PACKS).length > 0 && <RowSeg k="voices" label={w.radioVoices} value={s.radioVoices} of={voices} onChange={(v) => set({ radioVoices: v })} />}
    </div>
  );
}
export function MouseForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game), w = t().options.mouse;
  const reverse: { id: Settings['reverse']; name: string }[] = [{ id: 'nose', name: w.nose }, { id: 'car', name: w.car }];
  return (
    <div className="form">
      <RowSlide k="sens" label={w.sensitivity} value={s.sensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ sensitivity: v })} />
      <RowSlide k="sight" label={w.sightSensitivity} value={s.sightSensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ sightSensitivity: v })} />
      <RowSwitch k="pitch" label={w.invertPitch} value={s.invertPitch} onChange={(v) => set({ invertPitch: v })} />
      <RowSeg k="reverse" label={w.reverse} value={s.reverse} of={reverse} onChange={(v) => set({ reverse: v })} />
    </div>
  );
}
export function GameForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game), w = t().options.game;
  const teams: { id: TeamPalette; name: string }[] = [{ id: 'standard', name: w.standard }, { id: 'wide', name: w.wide }];
  const langs: { id: Lang; name: string }[] = LANGS.map((id) => ({ id, name: LANG_NAMES[id] }));
  return (
    <div className="form">
      <RowSeg k="lang" label={w.language} value={s.language} of={langs} onChange={(language) => set({ language })} />
      <RowSeg k="teams" label={w.teamColours} value={s.teamColours} of={teams} onChange={(v) => set({ teamColours: v })} />
      <RowSwitch k="hitcam" label={w.hitcam} value={s.hitcam} onChange={(v) => set({ hitcam: v })} />
      <RowSwitch k="killcam" label={w.killCam} value={s.killCam} onChange={(v) => set({ killCam: v })} />
      <RowSwitch k="tips" label={w.tips} value={s.tips} onChange={(v) => { if (v) restartGuide(); set({ tips: v }); }} />
      <RowSwitch k="reports" label={w.reports} value={s.reports === 'yes'} onChange={(v) => set({ reports: v ? 'yes' : 'off' })} />
      <RowSwitch k="clean" label={w.cleanWords} value={s.cleanWords} onChange={(v) => set({ cleanWords: v })} />
    </div>
  );
}
