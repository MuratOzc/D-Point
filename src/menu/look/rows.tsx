import type { ReactNode } from 'react';
import { t } from '../../words/index.ts';
import { uiSound } from '../parts.tsx';
import { Field, Notch, Seg, type Choice } from './parts.tsx';

export function RowSlide({ k, label, value, min, max, step, show, onChange }: { k: string; label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => { const to = Math.round(Math.min(max, Math.max(min, Math.round(v / step) * step)) * 1000) / 1000; if (to !== value) { uiSound('tick'); onChange(to); } };
  return <Field k={k} press className="row" lr={(d) => set(value + d * step)}><span>{label}</span><Notch at={(value - min) / (max - min)} onSlide={(f) => set(min + f * (max - min))} /><b>{show(value)}</b></Field>;
}
/** ‹ value ›. A value that is none of the choices goes to the nearest one on either side. */
export function RowStep<T extends string | number>({ k, label, of, value, text, onChange, off }: { k: string; label: string; of: readonly { id: T; name: string }[]; value: T; text?: string; onChange: (v: T) => void; off?: string | false }) {
  const at = of.findIndex((o) => o.id === value), near = (d: 1 | -1) => (at >= 0 ? of[at + d] : d > 0 ? of.find((o) => o.id > value) : of.findLast((o) => o.id < value));
  const go = (to: { id: T } | undefined) => { if (to && to.id !== value) onChange(to.id); };
  if (off) return <Field k={k} press off bare className="row step"><span>{label}</span><b>{off}</b></Field>;
  const arrow = (d: 1 | -1, sign: string) => <i className={near(d) ? '' : 'end'} onClick={(e) => { e.stopPropagation(); if (!near(d)) return; uiSound('tick'); go(near(d)); }}>{sign}</i>;
  return <Field k={k} press bare className="row step" lr={(d) => go(near(d))} onPick={() => go(near(1) ?? of[0])}><span>{label}</span><span className="val">{arrow(-1, '‹')}<b>{of[at]?.name ?? text}</b>{arrow(1, '›')}</span></Field>;
}
export const RowSwitch = ({ k, label, value, onChange, off }: { k: string; label: string; value: boolean; onChange: (v: boolean) => void; off?: string | false }) => (
  <Field k={k} press off={!!off} className="row" lr={(d) => { if (!off && d > 0 !== value) onChange(!value); }} onPick={() => onChange(!value)}><span>{label}</span><span className={`swt ${value && !off ? 'on' : ''}`}><i /></span><b>{off || (value ? t().common.on : t().common.off)}</b></Field>
);
export const RowSeg = <T extends string>({ k, label, of, value, onChange }: { k: string; label: ReactNode; of: readonly Choice<T>[]; value: T; onChange: (v: T) => void }) => (
  <div className="row wide"><span>{label}</span><Seg g={k} of={of} value={value} onPick={onChange} /></div>
);
