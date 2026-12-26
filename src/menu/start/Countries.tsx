import './countries.css';
import type { Bloc, Era } from '../../core/types/ids.ts';
import { BLOC, BLOCS } from '../../content/blocs.ts';
import { BLOC_SIGN } from '../../play/hud/glyphs.ts';
import { OneOf, Toggle } from '../parts.tsx';

export function Country({ bloc }: { bloc: Bloc | undefined }) {
  if (!bloc) return null;
  return <em className="country"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={BLOC_SIGN[bloc]} fill="currentColor" /></svg>{BLOC[bloc].name}</em>;
}
export function CountrySwitch({ era, value, off, onChange }: { era: Era; value: boolean; off: string | false; onChange: (on: boolean) => void }) {
  const said = (e: Era) => `${BLOC[BLOCS[e][0]].name} against ${BLOC[BLOCS[e][1]].the}`, open = 'Every vehicle for both sides';
  return (
    <div className="countries">
      <Toggle label="Country teams" value={value && !off} off={!!off} onChange={onChange} />
      <OneOf of={[said('ww2'), said('modern'), open]} show={off || (value ? said(era) : open)} />
    </div>
  );
}
