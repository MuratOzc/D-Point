import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Game } from '../play/Game.ts';
import { browserOf } from '../play/report/device.ts';
import { t } from '../words/index.ts';
import { Opt, Sure } from './look/parts.tsx';
import { copyText } from './parts.tsx';

const PAGE: Partial<Record<ReturnType<typeof browserOf>, string>> = { chrome: 'chrome://settings/system', edge: 'edge://settings/system', opera: 'opera://settings/system' };

function Fix({ onClose }: { onClose: () => void }) {
  const s = t().start, browser = browserOf(navigator.userAgent), page = PAGE[browser], [copied, setCopied] = useState(false);
  const steps = page ? [<>{s.noCardOpenTab[0]}<b>{page}</b>{s.noCardOpenTab[1]}</>, s.noCardAccelOn] : browser === 'firefox' ? [s.noCardFirefox1, s.noCardFirefox2] : [s.noCardOther1, s.noCardOther2];
  return (
    <Sure title={s.noCardTitle} yes={page ? (copied ? t().common.copied : s.noCardCopy) : s.noCardReload} no={t().common.close} onNo={onClose} onYes={() => { if (page) setCopied(copyText(page)); else location.reload(); }}
      note={<>{[...steps, s.noCardRestart].map((line, i) => <span key={i} className="fix">{i + 1}. {line}</span>)}<span className="fix">{s.noCardDriver}</span></>} />
  );
}
/** Without hardware acceleration the browser draws the game on the processor. */
export function NoCard({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  if (!game.picture.adviser.software) return null;
  return (
    <>
      <aside className="nocard" role="alert"><p>{t().start.noCardWarn}</p><Opt k="nocard" press onPick={() => setOpen(true)}>{t().start.noCardFix}</Opt></aside>
      {open && createPortal(<Fix onClose={() => setOpen(false)} />, document.querySelector('#root')!)}
    </>
  );
}
