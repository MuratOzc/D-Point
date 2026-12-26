import { PACKS } from '../../sound/radio/clips.ts';
import type { Game } from '../../play/Game.ts';
import { restartGuide } from '../../play/hud/guide.ts';
import type { Settings, TeamPalette } from '../../play/store.ts';
import { Choice, Slider, Toggle, useStore } from '../parts.tsx';

const TEAMS: { id: TeamPalette; name: string; note: string }[] = [
  { id: 'standard', name: 'Standard', note: 'Blue and red.' },
  { id: 'wide', name: 'Easier to tell apart', note: 'Lighter blue, deeper red, and a bar under enemy sites and marks on the map.' },
];
const REVERSE: { id: Settings['reverse']; name: string; note: string }[] = [
  { id: 'nose', name: 'Nose follows the key', note: 'The left key turns the nose left, forwards and backwards.' },
  { id: 'car', name: 'Like a car', note: 'Backing up, the left key takes the tail left and the nose right.' },
];
const VOICES: { id: Settings['radioVoices']; name: string; note: string }[] = [
  { id: 'all', name: 'Everyone', note: 'Your team and your own crew.' },
  { id: 'team', name: 'Team only', note: 'Your crew keeps quiet.' },
  { id: 'off', name: 'Off', note: 'Messages only as text.' },
];
const pct = (v: number) => `${Math.round(v * 100)} %`;

const useSettings = (game: Game) => ({ s: useStore().settings, set: (p: Partial<Settings>) => game.setSettings(p) });

export function SoundForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game), vol = (label: string, key: 'master' | 'engines' | 'combat' | 'ui') => <Slider label={label} value={s[key]} min={0} max={1} step={0.05} show={pct} onChange={(v) => set({ [key]: v })} />;
  return (
    <div className="form">
      {vol('Overall', 'master')}
      {vol('Engines', 'engines')}
      {vol('Guns and impacts', 'combat')}
      {vol('Interface and radio', 'ui')}
      {Object.keys(PACKS).length > 0 && <Choice label="Radio voices" value={s.radioVoices} options={VOICES} onChange={(v) => set({ radioVoices: v })} />}
    </div>
  );
}
export function MouseForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game);
  return (
    <div className="form">
      <Slider label="Sensitivity" value={s.sensitivity} min={0.2} max={3} step={0.05} show={(v) => v.toFixed(2)} onChange={(v) => set({ sensitivity: v })} />
      <Slider label="Sensitivity in the sight" value={s.sightSensitivity} min={0.2} max={3} step={0.05} show={(v) => v.toFixed(2)} onChange={(v) => set({ sightSensitivity: v })} />
      <Choice label="Steering in reverse" value={s.reverse} options={REVERSE} onChange={(v) => set({ reverse: v })} />
      <Toggle label="Invert pitch when flying" value={s.invertPitch} onChange={(v) => set({ invertPitch: v })} />
    </div>
  );
}
export function InterfaceForm({ game }: { game: Game }) {
  const { s, set } = useSettings(game);
  return (
    <div className="form">
      <div>
        <Choice label="Team colours" value={s.teamColours} options={TEAMS} onChange={(v) => set({ teamColours: v })} />
        <p className="pair" aria-hidden="true"><i className="blue">A</i><i>B</i><i className={`red ${s.teamColours === 'wide' ? 'foe' : ''}`}>D</i></p>
      </div>
      <Toggle label="Show where my hits land" value={s.hitcam} onChange={(v) => set({ hitcam: v })} />
      <Toggle label="Kill cam: show how I was destroyed" value={s.killCam} onChange={(v) => set({ killCam: v })} />
      <Toggle label="First battle tips" value={s.tips} onChange={(v) => { if (v) restartGuide(); set({ tips: v }); }} />
      <Toggle label="Hide swear words in chat and names" value={s.cleanWords} onChange={(v) => set({ cleanWords: v })} />
    </div>
  );
}
export function Goal() {
  return (
    <section className="goal">
      <h3>How to win</h3>
      <p>Hold more of the three sites than the enemy. Their tickets run down while you do, and each vehicle they lose costs them more. The side that reaches zero loses.</p>
      <p>Ten kills in one battle earn you a nuclear bomber. If it drops its bomb on the battle, your team wins at once.</p>
    </section>
  );
}
