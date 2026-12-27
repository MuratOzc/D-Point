import { useEffect, useState } from 'react';
import { handheld } from '../../core/handheld.ts';
import type { Game } from '../../play/Game.ts';
import { CAPS, FLOORS, LEVELS, TUNES, type Graphics, type Level, type Part } from '../../view/gpu/quality.ts';
import { Seg } from '../look/parts.tsx';
import { RowPick, RowSlide, RowSwitch } from '../look/rows.tsx';
import { pct, useSettings } from './Settings.tsx';

const NAMES: Record<Level, string> = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const PRESETS: { id: Graphics['preset']; name: string; wide?: number }[] = [{ id: 'auto', name: 'Automatic', wide: 1.3 }, { id: 'phone', name: 'Phone' }, { id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }, { id: 'ultra', name: 'Ultra' }, { id: 'custom', name: 'Custom' }];
const WORLD: [Part, string][] = [['textures', 'Textures'], ['distance', 'Far detail'], ['grass', 'Grass'], ['shadows', 'Shadows'], ['clouds', 'Clouds'], ['effects', 'Smoke, fire, rain'], ['debris', 'Debris'], ['aa', 'Edge smoothing'], ['ao', 'Contact shadows']];
const rates = (list: readonly number[], none: string, unit = '') => list.map((n) => ({ id: n as number, name: n ? `${n}${unit}` : none }));

function Readout({ game }: { game: Game }) {
  const [p, setP] = useState(game.picture.size);
  useEffect(() => { const t = setInterval(() => setP(game.picture.size), 500); return () => clearInterval(t); }, [game]);
  return <p className="readout">Drawn at {p.drawn[0]} × {p.drawn[1]} in a window of {p.window[0]} × {p.window[1]}, {p.fps} frames a second</p>;
}
export function GraphicsForm({ game, more }: { game: Game; more: boolean }) {
  const { s, set } = useSettings(game), g = s.graphics, put = (p: Partial<Graphics>) => game.setGraphics(p);
  const tune = (label: string, key: keyof typeof TUNES) => <RowSlide k={key} label={label} value={g[key]} min={TUNES[key][0]} max={TUNES[key][1]} step={0.05} show={pct} onChange={(v) => put({ [key]: v })} />;
  const cap = <RowPick k="cap" label="Frame limit" value={g.cap as number} of={rates(CAPS, 'None')} onChange={(v) => put({ cap: v })} />, fov = <RowSlide k="fov" label="Field of view" value={s.fov} min={50} max={90} step={1} show={(v) => `${v}°`} onChange={(v) => set({ fov: v })} />;
  const full = document.fullscreenEnabled && <RowSwitch k="full" label="Full screen" value={s.fullScreen} onChange={(v) => set({ fullScreen: v })} />, rate = <RowSwitch k="fps" label="Show frame rate" value={s.showFps} onChange={(v) => set({ showFps: v })} />;
  useEffect(() => { game.tuning.edit(true); return () => game.tuning.edit(false); }, [game]);
  return (
    <div className="form wide">
      <Seg g="quality" className="quality" value={g.preset} of={PRESETS.filter(({ id }) => (id !== 'phone' || g.preset === 'phone' || handheld()) && (id !== 'custom' || g.preset === 'custom'))} onPick={(v) => { if (v !== 'custom') game.setPreset(v); }} />
      {more ? (
        <>
          <div>
            {tune('Resolution', 'scale')}
            <RowPick k="floor" label="Lower it below" value={g.floor as number} of={rates(FLOORS, 'Never', ' fps')} onChange={(v) => put({ floor: v })} />
            {cap}
            {WORLD.map(([part, label]) => <RowPick key={part} k={part} label={label} value={g[part]} of={LEVELS[part].map((id) => ({ id, name: part === 'clouds' && id === 'off' ? 'Flat' : NAMES[id] }))} onChange={(v) => put({ [part]: v })} />)}
          </div>
          <div>
            {fov}
            {tune('Brightness', 'brightness')}
            {tune('Sharpness', 'sharpen')}
            {tune('Glow', 'bloom')}
            {tune('Film grain', 'grain')}
            <RowSlide k="shake" label="Camera shake" value={s.shake} min={0} max={1} step={0.05} show={pct} onChange={(v) => set({ shake: v })} />
            <RowSwitch k="shafts" label="Light shafts" value={g.shafts} onChange={(v) => put({ shafts: v })} />
            {full}
            {rate}
          </div>
          <Readout game={game} />
        </>
      ) : <><div>{tune('Resolution', 'scale')}{cap}{full}</div><div>{fov}{tune('Brightness', 'brightness')}{rate}</div></>}
    </div>
  );
}
