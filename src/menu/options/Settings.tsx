import { PACKS } from '../../sound/radio/clips.ts';
import type { Game } from '../../play/Game.ts';
import { restartGuide } from '../../play/hud/guide.ts';
import type { Settings, TeamPalette } from '../../play/store.ts';
import { RowSeg, RowSlide, RowSwitch } from '../look/rows.tsx';
import { useStore } from '../parts.tsx';

const TEAMS: { id: TeamPalette; name: string }[] = [{ id: 'standard', name: 'Standard' }, { id: 'wide', name: 'Easier to tell' }];
const REVERSE: { id: Settings['reverse']; name: string }[] = [{ id: 'nose', name: 'Nose follows' }, { id: 'car', name: 'Like a car' }];
const VOICES: { id: Settings['radioVoices']; name: string }[] = [{ id: 'all', name: 'Everyone' }, { id: 'team', name: 'Team only' }, { id: 'off', name: 'Off' }];
export const pct = (v: number) => `${Math.round(v * 100)} %`;
export const times = (v: number) => v.toFixed(2);

export const useSettings = (game: Game) => ({ s: useStore().settings, set: (p: Partial<Settings>) => game.setSettings(p) });

export function SoundForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game), vol = (label: string, key: 'master' | 'engines' | 'combat' | 'ui') => <RowSlide k={key} label={label} value={s[key]} min={0} max={1} step={0.05} show={pct} onChange={(v) => set({ [key]: v })} />;
  return (
    <div className="form">
      {vol('Overall', 'master')}
      {vol('Engines', 'engines')}
      {vol('Guns and impacts', 'combat')}
      {vol('Interface and radio', 'ui')}
      {Object.keys(PACKS).length > 0 && <RowSeg k="voices" label="Radio voices" value={s.radioVoices} of={VOICES} onChange={(v) => set({ radioVoices: v })} />}
    </div>
  );
}
export function MouseForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game);
  return (
    <div className="form">
      <RowSlide k="sens" label="Sensitivity" value={s.sensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ sensitivity: v })} />
      <RowSlide k="sight" label="Sensitivity in the sight" value={s.sightSensitivity} min={0.2} max={3} step={0.05} show={times} onChange={(v) => set({ sightSensitivity: v })} />
      <RowSwitch k="pitch" label="Invert pitch when flying" value={s.invertPitch} onChange={(v) => set({ invertPitch: v })} />
      <RowSeg k="reverse" label="Steering in reverse" value={s.reverse} of={REVERSE} onChange={(v) => set({ reverse: v })} />
    </div>
  );
}
export function GameForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game);
  return (
    <div className="form">
      <RowSeg k="teams" label="Team colours" value={s.teamColours} of={TEAMS} onChange={(v) => set({ teamColours: v })} />
      <RowSwitch k="hitcam" label="Show where my hits land" value={s.hitcam} onChange={(v) => set({ hitcam: v })} />
      <RowSwitch k="killcam" label="Kill cam" value={s.killCam} onChange={(v) => set({ killCam: v })} />
      <RowSwitch k="tips" label="First battle tips" value={s.tips} onChange={(v) => { if (v) restartGuide(); set({ tips: v }); }} />
      <RowSwitch k="reports" label="Send performance reports" value={s.reports === 'on'} onChange={(v) => set({ reports: v ? 'on' : 'off' })} />
      <RowSwitch k="clean" label="Hide swear words" value={s.cleanWords} onChange={(v) => set({ cleanWords: v })} />
    </div>
  );
}
export const About = () => (
  <div className="about">
    <h2>How to win</h2>
    <p>Hold more of the three sites than the enemy. Their tickets run down while you do, and each vehicle they lose costs them more. The side that reaches zero loses.</p>
    <p>Ten kills in one battle earn you a nuclear bomber. If it drops its bomb on the battle, your team wins at once.</p>
    <p><a href="/privacy.html" target="_blank" rel="noopener">Privacy: what the game keeps about you</a></p>
  </div>
);
