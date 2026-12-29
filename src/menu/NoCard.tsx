import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Game } from '../play/Game.ts';
import { browserOf } from '../play/report/device.ts';
import { Opt, Sure } from './look/parts.tsx';
import { copyText } from './parts.tsx';

const PAGE: Partial<Record<ReturnType<typeof browserOf>, string>> = { chrome: 'chrome://settings/system', edge: 'edge://settings/system', opera: 'opera://settings/system' };

function Fix({ onClose }: { onClose: () => void }) {
  const browser = browserOf(navigator.userAgent), page = PAGE[browser], [copied, setCopied] = useState(false);
  const steps = page ? [<>Open <b>{page}</b> in a new tab.</>, <>Turn on “Use graphics acceleration when available”.</>] : browser === 'firefox' ? [<>Open the settings of Firefox and find “Performance”.</>, <>Turn on “Use recommended performance settings”.</>] : [<>Open the settings of your browser.</>, <>Turn on hardware acceleration.</>];
  return (
    <Sure title="Turn your graphics card on" yes={page ? (copied ? 'Copied' : 'Copy the address') : 'Reload the game'} no="Close" onNo={onClose} onYes={() => { if (page) setCopied(copyText(page)); else location.reload(); }}
      note={<>{[...steps, <>Close the browser completely and start it again.</>].map((s, i) => <span key={i} className="fix">{i + 1}. {s}</span>)}<span className="fix">Already on? Then update the driver of your graphics card.</span></>} />
  );
}
/** Without hardware acceleration the browser draws the game on the processor. */
export function NoCard({ game }: { game: Game }) {
  const [open, setOpen] = useState(false);
  if (!game.picture.adviser.software) return null;
  return (
    <>
      <aside className="nocard" role="alert"><p>Your browser does not use your graphics card. The game will be very slow.</p><Opt k="nocard" press onPick={() => setOpen(true)}>How to fix it</Opt></aside>
      {open && createPortal(<Fix onClose={() => setOpen(false)} />, document.querySelector('#root')!)}
    </>
  );
}
