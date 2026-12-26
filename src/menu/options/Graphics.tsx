import { useEffect, useState } from 'react';
import { handheld } from '../../core/handheld.ts';
import type { Game } from '../../play/Game.ts';
import type { Settings } from '../../play/store.ts';
import { CAPS, FLOORS, LEVELS, TUNES, type Graphics, type Level, type Part } from '../../view/gpu/quality.ts';
import { Choice, Slider, Toggle, uiSound, useStore } from '../parts.tsx';

const NAMES: Record<Level, string> = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const PRESETS: { id: Graphics['preset']; name: string; note: string }[] = [
  { id: 'auto', name: 'Automatic', note: 'The game picks what suits this device.' },
  { id: 'phone', name: 'Phone', note: 'Low with smaller textures and smooth edges, for phones and tablets.' },
  { id: 'low', name: 'Low', note: 'For integrated graphics. No grass, and flat clouds.' },
  { id: 'medium', name: 'Medium', note: 'Shorter grass and lighter shadows.' },
  { id: 'high', name: 'High', note: 'The intended look on a mid-range card.' },
  { id: 'ultra', name: 'Ultra', note: 'Everything at its best. Needs a strong card.' },
];
const OWN = { id: 'custom', name: 'Custom', note: 'Your own mix. Pick a preset to start over.' } as const;
const WORLD: [Part, string][] = [['textures', 'Textures'], ['distance', 'Detail at a distance'], ['grass', 'Grass and plants'], ['shadows', 'Shadows'], ['clouds', 'Clouds'], ['effects', 'Smoke, fire and rain'], ['debris', 'Debris']];
const FINISH: [Part, string][] = [['aa', 'Edge smoothing'], ['ao', 'Contact shadows']];
const pct = (v: number) => `${Math.round(v * 100)} %`;
const rates = (list: readonly number[], none: string) => list.map((n) => ({ id: String(n), name: n ? String(n) : none }));

function Readout({ game }: { game: Game }) {
  const [p, setP] = useState(game.picture.size);
  useEffect(() => { const t = setInterval(() => setP(game.picture.size), 500); return () => clearInterval(t); }, [game]);
  return <p className="note readout">Drawn at {p.drawn[0]} × {p.drawn[1]} in a window of {p.window[0]} × {p.window[1]}, {p.fps} frames a second.</p>;
}
export function GraphicsForm({ game, deep, onDeep }: { game: Game; deep: boolean; onDeep: () => void }) {
  const { settings: s, touch } = useStore(), g = s.graphics, put = (p: Partial<Graphics>) => game.setGraphics(p), set = (p: Partial<Settings>) => game.setSettings(p);
  const level = ([part, label]: [Part, string]) => <Choice key={part} label={label} value={g[part]} options={LEVELS[part].map((id) => ({ id, name: part === 'clouds' && id === 'off' ? 'Flat' : NAMES[id] }))} onChange={(v) => put({ [part]: v })} />;
  const tune = (label: string, key: keyof typeof TUNES, note?: string) => <Slider label={label} value={g[key]} min={TUNES[key][0]} max={TUNES[key][1]} step={0.05} show={pct} onChange={(v) => put({ [key]: v })} note={note} />;
  const presets = PRESETS.filter(({ id }) => id !== 'phone' || g.preset === 'phone' || handheld());
  useEffect(() => { game.tuning.edit(true); return () => game.tuning.edit(false); }, [game]);
  const [open, setOpen] = useState(g.preset === 'custom'), all = touch ? deep : open;
  return (
    <>
      {!deep && <div className="form">
        <Choice label="Quality" value={g.preset} options={g.preset === 'custom' ? [...presets, OWN] : presets} onChange={(v) => { if (v !== 'custom') game.setPreset(v); }} />
        <Slider label="Field of view" value={s.fov} min={50} max={90} step={1} show={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />
        {tune('Brightness', 'brightness')}
        {document.fullscreenEnabled && <Toggle label="Full screen" value={s.fullScreen} onChange={(v) => set({ fullScreen: v })} />}
        <Toggle label="Show frame rate" value={s.showFps} onChange={(v) => set({ showFps: v })} />
        <button type="button" className="btn btn-line more" aria-expanded={all} onClick={() => { uiSound('tab'); if (touch) onDeep(); else setOpen(!all); }}>{all ? 'Fewer options' : 'More options'}</button>
      </div>}
      {all && (
        <div className="form form-wide">
          <section>
            {tune('Resolution', 'scale', 'Share of the pixels your window has. Costs the most speed.')}
            <Choice label="Lower the resolution below (frames a second)" value={String(g.floor)} options={rates(FLOORS, 'Never')} onChange={(v) => put({ floor: Number(v) })} />
            <Choice label="Frame rate limit" value={String(g.cap)} options={rates(CAPS, 'None')} onChange={(v) => put({ cap: Number(v) })} />
            <Readout game={game} />
          </section>
          <section>{WORLD.map(level)}</section>
          <section>
            {FINISH.map(level)}
            {tune('Sharpness', 'sharpen')}
            {tune('Glow', 'bloom')}
            {tune('Film grain', 'grain')}
            <Slider label="Camera shake" value={s.shake} min={0} max={1} step={0.05} show={pct} onChange={(v) => set({ shake: v })} />
            <Toggle label="Light shafts" value={g.shafts} onChange={(v) => put({ shafts: v })} />
          </section>
        </div>
      )}
    </>
  );
}
