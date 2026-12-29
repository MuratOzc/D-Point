import { useEffect, useState, type ReactNode } from 'react';
import { handheld } from '../../core/handheld.ts';
import type { Game } from '../../play/Game.ts';
import { cardOf } from '../../play/report/device.ts';
import { CAPS, FLOORS, LEVELS, TUNES, type Graphics, type Level, type Part, type Upscaling } from '../../view/gpu/quality.ts';
import { Opt, Seg, usePhone } from '../look/parts.tsx';
import { RowStep } from '../look/rows.tsx';
import { NoCard } from '../NoCard.tsx';
import { TOLD, isTold } from './graphicsTold.ts';
import { pct, useSettings } from './Settings.tsx';

const NAMES: Record<Level, string> = { off: 'Off', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const PRESETS: { id: Graphics['preset']; name: string; wide?: number }[] = [{ id: 'auto', name: 'Automatic', wide: 1.3 }, { id: 'phone', name: 'Phone' }, { id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }, { id: 'ultra', name: 'Ultra' }, { id: 'custom', name: 'Custom' }];
const FITS: Record<Exclude<Graphics['preset'], 'auto'>, string> = { phone: 'For phones and tablets.', low: 'For weak computers. No grass, no shadows and a soft picture.', medium: 'For laptops with built-in graphics. Thin grass and simple shadows.', high: 'For graphics cards made for games. A sharp picture, thick grass and shade in every corner.', ultra: 'For strong graphics cards. The sharpest picture, and thick grass far into the distance.', custom: 'Your own mix. Pick a level to undo it.' };
const UP: { id: Upscaling; name: string }[] = [{ id: 'off', name: 'Off' }, { id: 'quality', name: 'Quality' }, { id: 'balanced', name: 'Balanced' }, { id: 'performance', name: 'Performance' }];
const range = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => Math.round((from + i * by) * 100) / 100);
const STEPS: Record<keyof typeof TUNES | 'shake', readonly number[]> = { scale: [0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, 1.75, 2], brightness: range(0.7, 1.4, 0.05), bloom: range(0, 2, 0.25), sharpen: range(0, 3, 0.25), grain: range(0, 2, 0.25), shake: range(0, 1, 0.1) };
const ANGLES = range(50, 90, 4).map((id) => ({ id, name: `${id}°` })), SWITCH = [{ id: 0, name: 'Off' }, { id: 1, name: 'On' }];
const rates = (list: readonly number[], none: string, unit = '') => list.map((n) => ({ id: n as number, name: n ? `${n}${unit}` : none }));
const size = ([w, h]: readonly [number, number]) => `${w} × ${h}`;

function chosen(game: Game, preset: Graphics['preset']): string {
  if (preset !== 'auto') return FITS[preset];
  const { step, card } = game.picture.adviser, name = cardOf(card);
  return `Picks the level that fits: ${step === 'phone' ? 'Phone' : NAMES[step]}${/^(NVIDIA|AMD|Intel|Apple) (?!other)/.test(name) ? ` for your ${name}` : ''}.`;
}
function Readout({ game }: { game: Game }) {
  const [p, setP] = useState(game.picture.size);
  useEffect(() => { const t = setInterval(() => setP(game.picture.size), 500); return () => clearInterval(t); }, [game]);
  return <p className="readout">Right now: {p.fps} frames a second, drawn at {size(p.drawn)}{size(p.drawn) === size(p.window) ? '' : ` for a window of ${size(p.window)}`}</p>;
}
const Group = ({ name, children }: { name: string; children: ReactNode }) => <><h3>{name}</h3>{children}</>;

/** What the setting under the hand does. */
export function GraphicsHelp({ game, at }: { game: Game; at: string }) {
  if (!isTold(at)) return null;
  const { name, text, scene } = TOLD[at];
  return <aside className="help"><h3>{name}</h3><p>{text}</p>{scene && game.session && <em>Rebuilds the scene when you leave this page</em>}</aside>;
}
export function GraphicsForm({ game, at }: { game: Game; at: string }) {
  const { s, set } = useSettings(game), g = s.graphics, put = (p: Partial<Graphics>) => game.setGraphics(p), [fine, setFine] = useState(g.preset === 'custom'), ph = usePhone();
  const share = (k: keyof typeof STEPS, value: number, onChange: (v: number) => void) => <RowStep k={k} label={TOLD[k].name} value={value} text={pct(value)} of={STEPS[k].map((id) => ({ id, name: pct(id) }))} onChange={onChange} />;
  const tune = (key: keyof typeof TUNES) => share(key, g[key], (v) => put({ [key]: v })), turn = (k: 'fps' | 'full' | 'shafts', on: boolean, onChange: (on: boolean) => void) => <RowStep k={k} label={TOLD[k].name} value={+on} of={SWITCH} onChange={(v) => onChange(v === 1)} />;
  const level = (part: Part, off?: string | false) => <RowStep k={part} label={TOLD[part].name} value={g[part]} off={off} of={LEVELS[part].map((id) => ({ id, name: part === 'clouds' && id === 'off' ? 'Flat' : LEVELS[part].length === 2 && id !== 'off' ? 'On' : NAMES[id] }))} onChange={(v) => put({ [part]: v })} />;
  useEffect(() => { game.tuning.edit(true); return () => game.tuning.edit(false); }, [game]);
  return (
    <div className="form wide">
      <NoCard game={game} />
      <Seg g="quality" className="quality" value={g.preset} of={PRESETS.filter(({ id }) => (id !== 'phone' || g.preset === 'phone' || handheld()) && (id !== 'custom' || g.preset === 'custom'))} onPick={(v) => { if (v !== 'custom') game.setPreset(v); }} />
      <p className="fits">{chosen(game, g.preset)}</p>
      <div>
        <Group name="Speed">
          {tune('scale')}
          <RowStep k="up" label={TOLD.up.name} value={g.up} of={UP} onChange={(v) => put({ up: v })} />
          <RowStep k="cap" label={TOLD.cap.name} value={g.cap as number} of={rates(CAPS, 'None')} onChange={(v) => put({ cap: v })} />
          {turn('fps', s.showFps, (v) => set({ showFps: v }))}
        </Group>
      </div>
      <div>
        <Group name="View">
          {document.fullscreenEnabled && turn('full', s.fullScreen, (v) => set({ fullScreen: v }))}
          <RowStep k="fov" label={TOLD.fov.name} value={s.fov} text={`${s.fov}°`} of={ANGLES} onChange={(v) => set({ fov: v })} />
          {tune('brightness')}
          {share('shake', s.shake, (v) => set({ shake: v }))}
        </Group>
      </div>
      <Opt k="fine" press className={`fine ${fine ? 'open' : ''}`} onPick={() => setFine(!fine)}>{fine ? 'Fine tuning' : 'Fine tuning: 14 more settings'}</Opt>
      {fine && (
        <>
          <div>
            <Group name="World">{level('textures')}{level('distance')}{level('grass')}{level('shadows')}{level('clouds')}</Group>
            <Group name="Battle">{level('effects')}{level('debris')}{turn('shafts', g.shafts, (v) => put({ shafts: v }))}</Group>
          </div>
          <div>
            <Group name="Finish">{level('aa', g.up !== 'off' && 'Upscaling')}{level('ao')}{tune('bloom')}{tune('sharpen')}{tune('grain')}</Group>
            <Group name="When it gets slow"><RowStep k="floor" label={TOLD.floor.name} value={g.floor as number} of={rates(FLOORS, 'Off', ' fps')} onChange={(v) => put({ floor: v })} /></Group>
          </div>
        </>
      )}
      {!ph && <div className="below"><GraphicsHelp game={game} at={at} />{game.session && <Readout game={game} />}</div>}
    </div>
  );
}
