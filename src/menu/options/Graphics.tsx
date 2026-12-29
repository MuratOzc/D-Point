import { useEffect, useState, type ReactNode } from 'react';
import { handheld } from '../../core/handheld.ts';
import type { Game } from '../../play/Game.ts';
import { cardOf } from '../../play/report/device.ts';
import { CAPS, FLOORS, LEVELS, TUNES, type Graphics, type Part, type Upscaling } from '../../view/gpu/quality.ts';
import { t } from '../../words/index.ts';
import { Opt, Seg, usePhone } from '../look/parts.tsx';
import { RowStep } from '../look/rows.tsx';
import { NoCard } from '../NoCard.tsx';
import { isTold, needsScene } from './graphicsTold.ts';
import { pct, useSettings } from './Settings.tsx';

const PRESET_IDS: readonly { id: Graphics['preset']; wide?: number }[] = [{ id: 'auto', wide: 1.3 }, { id: 'phone' }, { id: 'low' }, { id: 'medium' }, { id: 'high' }, { id: 'ultra' }, { id: 'custom' }];
const UP_IDS: readonly Upscaling[] = ['off', 'quality', 'balanced', 'performance'];
const range = (from: number, to: number, by: number) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => Math.round((from + i * by) * 100) / 100);
const STEPS: Record<keyof typeof TUNES | 'shake', readonly number[]> = { scale: [0.5, 0.65, 0.75, 0.85, 1, 1.25, 1.5, 1.75, 2], brightness: range(0.7, 1.4, 0.05), bloom: range(0, 2, 0.25), sharpen: range(0, 3, 0.25), grain: range(0, 2, 0.25), shake: range(0, 1, 0.1) };
const ANGLES = range(50, 90, 4).map((id) => ({ id, name: `${id}°` }));
const rates = (list: readonly number[], none: string, unit = '') => list.map((n) => ({ id: n as number, name: n ? `${n}${unit}` : none }));
const size = ([w, h]: readonly [number, number]) => `${w} × ${h}`;

function chosen(game: Game, preset: Graphics['preset']): string {
  const g = t().graphics;
  if (preset !== 'auto') return g.fits[preset];
  const { step, card } = game.picture.adviser, name = cardOf(card);
  return g.autoFits(step === 'phone' ? g.presets.phone : g.levels[step], /^(NVIDIA|AMD|Intel|Apple) (?!other)/.test(name) ? name : null);
}
function Readout({ game }: { game: Game }) {
  const [p, setP] = useState(game.picture.size);
  useEffect(() => { const timer = setInterval(() => setP(game.picture.size), 500); return () => clearInterval(timer); }, [game]);
  return <p className="readout">{t().graphics.readout(p.fps, size(p.drawn), size(p.drawn) === size(p.window) ? null : size(p.window))}</p>;
}
const Group = ({ name, children }: { name: string; children: ReactNode }) => <><h3>{name}</h3>{children}</>;

/** What the setting under the hand does. */
export function GraphicsHelp({ game, at }: { game: Game; at: string }) {
  if (!isTold(at)) return null;
  const g = t().graphics, { name, text } = g.told[at];
  return <aside className="help"><h3>{name}</h3><p>{text}</p>{needsScene(at) && game.session && <em>{g.rebuildsScene}</em>}</aside>;
}
export function GraphicsForm({ game, at }: { game: Game; at: string }) {
  const { s, set } = useSettings(game), g = s.graphics, w = t().graphics, c = t().common, put = (p: Partial<Graphics>) => game.setGraphics(p), [fine, setFine] = useState(g.preset === 'custom'), ph = usePhone();
  const sw = [{ id: 0, name: c.off }, { id: 1, name: c.on }];
  const presets = PRESET_IDS.filter(({ id }) => (id !== 'phone' || g.preset === 'phone' || handheld()) && (id !== 'custom' || g.preset === 'custom')).map((p) => ({ ...p, name: w.presets[p.id] }));
  const up = UP_IDS.map((id) => ({ id, name: w.upscaling[id] }));
  const share = (k: keyof typeof STEPS, value: number, onChange: (v: number) => void) => <RowStep k={k} label={w.told[k].name} value={value} text={pct(value)} of={STEPS[k].map((id) => ({ id, name: pct(id) }))} onChange={onChange} />;
  const tune = (key: keyof typeof TUNES) => share(key, g[key], (v) => put({ [key]: v })), turn = (k: 'fps' | 'full' | 'shafts', on: boolean, onChange: (on: boolean) => void) => <RowStep k={k} label={w.told[k].name} value={+on} of={sw} onChange={(v) => onChange(v === 1)} />;
  const level = (part: Part, off?: string | false) => <RowStep k={part} label={w.told[part].name} value={g[part]} off={off} of={LEVELS[part].map((id) => ({ id, name: part === 'clouds' && id === 'off' ? w.flat : LEVELS[part].length === 2 && id !== 'off' ? c.on : w.levels[id] }))} onChange={(v) => put({ [part]: v })} />;
  useEffect(() => { game.tuning.edit(true); return () => game.tuning.edit(false); }, [game]);
  return (
    <div className="form wide">
      <NoCard game={game} />
      <Seg g="quality" className="quality" value={g.preset} of={presets} onPick={(v) => { if (v !== 'custom') game.setPreset(v); }} />
      <p className="fits">{chosen(game, g.preset)}</p>
      <div>
        <Group name={w.groups.speed}>
          {tune('scale')}
          <RowStep k="up" label={w.told.up.name} value={g.up} of={up} onChange={(v) => put({ up: v })} />
          <RowStep k="cap" label={w.told.cap.name} value={g.cap as number} of={rates(CAPS, c.none)} onChange={(v) => put({ cap: v })} />
          {turn('fps', s.showFps, (v) => set({ showFps: v }))}
        </Group>
      </div>
      <div>
        <Group name={w.groups.view}>
          {document.fullscreenEnabled && turn('full', s.fullScreen, (v) => set({ fullScreen: v }))}
          <RowStep k="fov" label={w.told.fov.name} value={s.fov} text={`${s.fov}°`} of={ANGLES} onChange={(v) => set({ fov: v })} />
          {tune('brightness')}
          {share('shake', s.shake, (v) => set({ shake: v }))}
        </Group>
      </div>
      <Opt k="fine" press className={`fine ${fine ? 'open' : ''}`} onPick={() => setFine(!fine)}>{fine ? w.fineOpen : w.fineClosed}</Opt>
      {fine && (
        <>
          <div>
            <Group name={w.groups.world}>{level('textures')}{level('distance')}{level('grass')}{level('shadows')}{level('clouds')}</Group>
            <Group name={w.groups.battle}>{level('effects')}{level('debris')}{turn('shafts', g.shafts, (v) => put({ shafts: v }))}</Group>
          </div>
          <div>
            <Group name={w.groups.finish}>{level('aa', g.up !== 'off' && w.usingUpscaling)}{level('ao')}{tune('bloom')}{tune('sharpen')}{tune('grain')}</Group>
            <Group name={w.groups.slow}><RowStep k="floor" label={w.told.floor.name} value={g.floor as number} of={rates(FLOORS, c.off, ' fps')} onChange={(v) => put({ floor: v })} /></Group>
          </div>
        </>
      )}
      {!ph && <div className="below"><GraphicsHelp game={game} at={at} />{game.session && <Readout game={game} />}</div>}
    </div>
  );
}
