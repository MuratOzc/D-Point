import type { ReactNode } from 'react';
import { uiSound } from '../parts.tsx';
import { Field, Notch, Seg, type Choice } from './parts.tsx';

export function RowSlide({ k, label, value, min, max, step, show, onChange }: { k: string; label: string; value: number; min: number; max: number; step: number; show: (v: number) => string; onChange: (v: number) => void }) {
  const set = (v: number) => { const to = Math.round(Math.min(max, Math.max(min, Math.round(v / step) * step)) * 1000) / 1000; if (to !== value) { uiSound('tick'); onChange(to); } };
  return <Field k={k} press className="row" lr={(d) => set(value + d * step)}><span>{label}</span><Notch at={(value - min) / (max - min)} onSlide={(f) => set(min + f * (max - min))} /><b>{show(value)}</b></Field>;
}
export function RowPick<T extends string | number>({ k, label, of, value, onChange }: { k: string; label: string; of: readonly { id: T; name: string }[]; value: T; onChange: (v: T) => void }) {
  const at = Math.max(0, of.findIndex((o) => o.id === value)), last = of.length - 1, set = (i: number) => { const to = Math.min(last, Math.max(0, i)); if (to !== at) onChange(of[to]!.id); };
  return <Field k={k} press className="row" lr={(d) => set(at + d)} onPick={() => set(at === last ? 0 : at + 1)}><span>{label}</span><Notch at={at / last} steps={of.length} onSlide={(f) => set(Math.round(f * last))} /><b>{of[at]!.name}</b></Field>;
}
export const RowSwitch = ({ k, label, value, onChange, off }: { k: string; label: string; value: boolean; onChange: (v: boolean) => void; off?: string | false }) => (
  <Field k={k} press off={!!off} className="row" lr={(d) => { if (!off && d > 0 !== value) onChange(!value); }} onPick={() => onChange(!value)}><span>{label}</span><span className={`swt ${value && !off ? 'on' : ''}`}><i /></span><b>{off || (value ? 'On' : 'Off')}</b></Field>
);
export const RowSeg = <T extends string>({ k, label, of, value, onChange }: { k: string; label: ReactNode; of: readonly Choice<T>[]; value: T; onChange: (v: T) => void }) => (
  <div className="row wide"><span>{label}</span><Seg g={k} of={of} value={value} onPick={onChange} /></div>
);
