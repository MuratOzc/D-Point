import './look/look.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { VehicleId } from '../core/types/ids.ts';
import { GROUND_IDS, fielded, getDef } from '../content/index.ts';
import { mapInfo } from '../world/maps/list.ts';
import type { Game } from '../play/Game.ts';
import { setAddress } from '../play/touch/back.ts';
import { setTeamPalette } from '../play/hud/pen.ts';
import { shown, store } from '../play/store.ts';
import { t, told } from '../words/index.ts';
import { invitedTo, type InviteLink } from '../net/client.ts';
import { Hangar } from '../view/scenes/hangar.ts';
import { Battle } from './battle/Battle.tsx';
import { Chat } from './battle/Talk.tsx';
import { Changing } from './Changing.tsx';
import { Deploy } from './deploy/Deploy.tsx';
import { Mending } from './Mending.tsx';
import { Loading } from './start/Loading.tsx';
import { AskReports } from './start/AskReports.tsx';
import { Invited, Main } from './start/Main.tsx';
import { Online } from './start/Online.tsx';
import { Solo } from './start/Solo.tsx';
import { hands } from './look/hands.ts';
import { Sure, Wait } from './look/parts.tsx';
import { bindSound, uiSound, useStore } from './parts.tsx';
import { Vehicles } from './garage/Vehicles.tsx';
import { End } from './war/End.tsx';
import { Pause } from './war/Pause.tsx';
import { Scores } from './war/Scores.tsx';
import './war/war.css';
import '../play/touch/touch.css';

const lastSeen = (): VehicleId => {
  try { const id = localStorage.getItem('hulldown.vehicle') as VehicleId | null; if (id) { getDef(id); return id; } } catch { }
  return GROUND_IDS[store.get().solo.era][3];
};
const STILL_MS = 1200, STILL_WIDTH = 2560;
/** index.html shows this picture until the live hangar stands. */
function keepStill(from: HTMLCanvasElement) {
  const k = Math.min(1, STILL_WIDTH / from.width), c = Object.assign(document.createElement('canvas'), { width: Math.round(from.width * k), height: Math.round(from.height * k) });
  c.getContext('2d')!.drawImage(from, 0, 0, c.width, c.height);
  c.toBlob((b) => {
    if (!b) return;
    const read = new FileReader();
    read.onload = () => {
      const url = read.result as string, wide = c.width / c.height;
      document.documentElement.style.setProperty('--still', `url(${url})`);
      document.documentElement.style.setProperty('--wide', String(wide));
      try { localStorage.setItem('hulldown.still', JSON.stringify({ url, wide })); } catch { }
    };
    read.readAsDataURL(b);
  }, 'image/webp', 0.82);
}
const HANGAR_SCREENS = new Set(['menu', 'solo', 'online', 'hangar']);
const COVERED = new Set(['solo', 'online']);
const FRAMING: Record<string, { yaw: number; pitch: number; zoom: number; x: number; y: number }> = {
  menu: { yaw: -50, pitch: 8, zoom: 0.95, x: 0.2, y: 0 },
  hangar: { yaw: -36, pitch: 6, zoom: 0.93, x: 0, y: 0 },
};

function Backdrop({ id, page, quiet, onReady }: { id: VehicleId; page: string; quiet: boolean; onReady: (h: Hangar | null) => void }) {
  const { look, paints, solo, hangarOut, pictureLost } = useStore(), wanted = fielded(id, mapInfo(solo.map).climate), [stood, setStood] = useState<VehicleId | null>(null), canvas = useRef<HTMLCanvasElement>(null), hangar = useRef<Hangar | null>(null), frame = useRef(FRAMING.menu), [stands, setStands] = useState(0);
  useEffect(() => {
    const h = new Hangar(canvas.current!);
    hangar.current = h;
    let first = true;
    h.onReady = (now) => { h.view(frame.current.yaw, frame.current.pitch, frame.current.zoom); if (first) h.rest(); first = false; setStood(now); setStands((n) => n + 1); };
    h.start();
    onReady(h);
    return () => { h.stop(); h.dispose(); hangar.current = null; onReady(null); };
  }, [onReady]);
  useEffect(() => { hangar.current?.setLook(look, paints); }, [look, paints]);
  useEffect(() => { hangar.current?.show(wanted); }, [wanted]);
  useEffect(() => {
    const h = hangar.current;
    if (!h) return;
    if (COVERED.has(page)) { h.stop(); return; }
    h.start();
    const f = frame.current = FRAMING[page]!;
    if (page !== 'hangar') h.setMode('showcase');
    h.setOffset(f.x, f.y);
    const t = setTimeout(() => h.view(f.yaw, f.pitch, f.zoom), 60);
    return () => clearTimeout(t);
  }, [page]);
  useEffect(() => {
    if (!stands || page !== 'menu') return;
    const t = setTimeout(() => keepStill(canvas.current!), STILL_MS);
    return () => clearTimeout(t);
  }, [stands, page, look, paints]);
  return <><canvas ref={canvas} className={`backdrop backdrop-${page}`} /><i className={`key-art ${stood ? 'gone' : ''}`} /><Wait on={stood !== wanted && !COVERED.has(page) && !quiet && !hangarOut && !pictureLost}>{t().start.loadingVehicle}</Wait></>;
}
function Toast() {
  const { toast, pictureLost } = useStore();
  useEffect(() => { if (!toast) return; const t = setTimeout(() => store.set({ toast: null }), 6000); return () => clearTimeout(t); }, [toast]);
  if (pictureLost) return <Sure title={t().start.pictureLost} yes={t().common.reload} no={t().common.close} onYes={() => location.reload()} onNo={() => store.set({ pictureLost: false })} />;
  if (!toast) return null;
  return <div className="say toast" role="alert"><p>{told(shown(toast))}</p><button type="button" onClick={() => store.set({ toast: null })}>{t().common.close}</button></div>;
}
export function App({ game }: { game: Game }) {
  const s = useStore(), [shown, setShown] = useState<VehicleId>(lastSeen), [hangar, setHangar] = useState<Hangar | null>(null);
  const [invite, setInvite] = useState(() => invitedTo(location.search));
  const follow = (link: InviteLink) => { setInvite(null); void game.joinInvite(link); };
  useEffect(() => { if (invite && store.get().callsign.trim().length >= 2) follow(invite); }, []);
  useEffect(() => bindSound(game), [game]);
  useEffect(() => { game.pad.menu = hands; }, [game]);
  const asks = s.screen === 'menu' && s.settings.reports === 'ask' && !navigator.webdriver;
  const before = useRef(s.screen);
  useEffect(() => { if (before.current === 'loading' && s.screen === 'deploy') uiSound('start'); before.current = s.screen; }, [s.screen]);
  useLayoutEffect(() => { setTeamPalette(s.settings.teamColours); document.documentElement.dataset.teams = s.settings.teamColours; }, [s.settings.teamColours]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { const { screen, escOpen } = store.get(); if ((screen !== 'battle' || escOpen) && /^(Tab|Space|Arrow|Page)/.test(e.code)) e.stopPropagation(); };
    addEventListener('keydown', on, true);
    return () => removeEventListener('keydown', on, true);
  }, []);
  useEffect(() => { try { localStorage.setItem('hulldown.vehicle', shown); } catch { } }, [shown]);
  return (
    <>
      {HANGAR_SCREENS.has(s.screen) && <Backdrop key={s.hangars} id={shown} page={s.screen} quiet={asks} onReady={setHangar} />}
      {s.screen === 'menu' && !asks && invite && <Invited hangar={hangar} onGo={() => follow(invite)} onBack={() => { setInvite(null); setAddress('/'); }} />}
      {s.screen === 'menu' && !asks && !invite && <Main game={game} hangar={hangar} onPage={(screen) => store.set({ screen })} />}
      {asks && <AskReports game={game} />}
      {s.screen === 'solo' && <Solo game={game} onEra={(e) => setShown(GROUND_IDS[e][3])} />}
      {s.screen === 'online' && <Online game={game} />}
      {s.screen === 'hangar' && <Vehicles game={game} hangar={hangar} id={shown} onPick={setShown} onBack={() => store.set({ screen: 'menu' })} />}
      {s.screen === 'loading' && <Loading game={game} rider={shown} />}
      {(s.screen === 'deploy' || s.rehearsal) && <Deploy key="deploy" game={game} />}
      {s.screen === 'deploy' && s.scoreboard && <Scores game={game} />}
      {s.screen === 'deploy' && s.escOpen && <Pause game={game} onResume={() => store.set({ escOpen: false })} />}
      {s.screen === 'results' && <End game={game} />}
      {s.screen === 'battle' && <Battle game={game} />}
      {(s.screen === 'battle' || s.screen === 'deploy' || s.screen === 'results') && !s.escOpen && !s.rehearsal && <Chat game={game} screen={s.screen} />}
      {s.dusk && <i className="dusk" />}
      <Mending />
      <Changing />
      <Toast />
    </>
  );
}
