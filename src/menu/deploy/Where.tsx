import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { Vector3, type PerspectiveCamera } from 'three';
import type { GameSession } from '../../battle/session.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { Game } from '../../play/Game.ts';
import { t, told } from '../../words/index.ts';
import { Back, Board, Field, Icon, Screen, hands, usePhone } from '../look/parts.tsx';
import { useTick } from '../parts.tsx';
import { Score, SitePin, ownTeam } from '../war/Score.tsx';
import { battleKey } from '../war/keys.ts';
import { foesNear } from './near.ts';

export type Point = SpawnOptions['point'];
type At = readonly [x: number, y: number];
interface View { rem: number; edgeX: number; w: number; h: number; sites: At[]; starts: At[]; }

const AIR: readonly { p: Point; name: string; x: number; y: number }[] = [{ p: 'runway', name: 'Airfield', x: -0.36, y: 0.37 }, { p: 'air', name: 'In the air', x: 0.06, y: 0.31 }];
const UNITS_MS = 110, PICTURE_WIDE = 64 / 27, SAFE_REM = 240, v = new Vector3();
const px = (n: number) => n.toFixed(1);
const wayPath = (a: At, b: At, rem: number) => { const h = a[1] - b[1]; return `M${px(a[0])} ${px(a[1])}C${px(a[0])} ${px(a[1] - h * 0.5)} ${px(b[0] + (a[0] - b[0]) * 0.12)} ${px(b[1] + Math.min(h * 0.55, 24 * rem))} ${px(b[0])} ${px(b[1])}`; };

function onScreen(cam: PerspectiveCamera, session: GameSession, edgeX: number, x: number, z: number, y = session.map.height(x, z)): At {
  v.set(x, y, z).project(cam);
  return [(v.x * 0.5 + 0.5) * innerWidth - edgeX, (0.5 - v.y * 0.5) * innerHeight];
}
function viewOf(cam: PerspectiveCamera, session: GameSession, air: boolean, phone: boolean): View {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), edgeX = Math.max(0, (innerWidth - SAFE_REM * rem) / 2), w = innerWidth - 2 * edgeX, h = innerHeight;
  const sites = session.world.zones.map((s) => onScreen(cam, session, edgeX, s.x, s.z));
  const edge = (phone ? 7.4 : 12) * rem, boardX = w - (phone ? 29.5 : 57) * rem, boardY = h - (phone ? 11.4 : 22.5) * rem, tall = Math.max(h, w / PICTURE_WIDE);
  const starts = air
    ? AIR.map((a, i): At => [w / 2 + a.x * tall, Math.min(h / 2 + a.y * tall, h - (phone ? 5 : 12) * rem * (i ? 1.6 : 1))])
    : session.map.spawns[ownTeam(session)].ground.map((s): At => { const [x, y] = onScreen(cam, session, edgeX, s.x, s.z), at = Math.max(edge, Math.min(w - edge, x)); return [at, Math.min(y, at > boardX ? boardY : h - edge)]; });
  return { rem, edgeX, w, h, sites, starts };
}

function Units({ session, game, cam, edgeX }: { session: GameSession; game: Game; cam: PerspectiveCamera; edgeX: number }) {
  useTick(1000 / UNITS_MS);
  const w = session.world, own = ownTeam(session), dot = (key: string, side: string, [x, y]: At) => <i key={key} className={`un ${side}`} style={{ transform: `translate(${px(x)}px, ${px(y)}px)` }} />;
  return (
    <>
      {[...w.vehicles.values()].filter((u) => u.alive && u.team === own).map((u) => dot(`u${u.id}`, 'us', onScreen(cam, session, edgeX, u.pos.x, u.pos.z, u.pos.y)))}
      {game.hudOverlay.feeds.notes.filter((n) => n.foe).map((n) => dot(`f${n.foe!.id}`, 'them', onScreen(cam, session, edgeX, n.x, n.z)))}
    </>
  );
}

export function Where({ game, session, air, point, why, wait, onPoint, onDeploy, onBack }: { game: Game; session: GameSession; air: boolean; point: Point; why: string | null; wait: number; onPoint: (p: Point) => void; onDeploy: () => void; onBack: () => void }) {
  useTick(4);
  const d = t().deploy, c = t().common, phone = usePhone(), { overlook } = game, team = ownTeam(session), [view, setView] = useState<View | null>(null), size = useRef(''), spots: readonly { p: Point; name: string }[] = air ? AIR.map((a) => ({ p: a.p, name: a.p === 'runway' ? d.airfield : d.inAir })) : session.map.spawns[team].ground.map((_, i) => ({ p: i as Point, name: String(i + 1) }));
  const at = Math.max(0, spots.findIndex((s) => s.p === point)), near = air ? [] : foesNear(session, game.hudOverlay.feeds.notes);
  const pose = useCallback((cam: PerspectiveCamera) => {
    const key = `${innerWidth} ${innerHeight} ${cam.aspect} ${air}`;
    if (key === size.current) return;
    size.current = key;
    setView(viewOf(cam, session, air, phone));
  }, [session, air, phone]);
  useLayoutEffect(() => {
    size.current = '';
    overlook.begin(session.map, team);
    overlook.onPose = pose;
    return () => overlook.end();
  }, [overlook, session, team, pose]);
  const go = (i: number) => { const s = spots[Math.max(0, Math.min(spots.length - 1, i))]; onPoint(s.p); requestAnimationFrame(() => hands.putOn(`s${spots.indexOf(s)}`)); };
  const key = (code: string, down: boolean, e?: KeyboardEvent) => { const n = /^Digit([1-3])$/.exec(code); if (down && n && spots[Number(n[1]) - 1]) { go(Number(n[1]) - 1); return true; } return battleKey(code, down, e); };
  const off = wait > 0 || !!why, start = view?.starts[at];
  return (
    <Screen name="where" shades="t" hints={[['lr', c.choose]]} first={`[data-k="s${at}"]`} board={onDeploy} back={onBack} bump={(by) => go(at + by)} onKey={key}>
      <i className="shade wb" />
      {view && start && <svg className="ways" key={`${at} ${size.current}`} aria-hidden="true">{['u', ''].map((cl) => view.sites.map((s, i) => <path key={cl + i} className={cl} pathLength="1" d={wayPath([start[0], start[1] - 3.4 * (phone ? 0.6 : 1) * view.rem], s, view.rem)} />))}</svg>}
      <Back>{d.vehicle}</Back>
      <Score session={session} />
      {view && <Units session={session} game={game} cam={game.camera} edgeX={view.edgeX} />}
      {view?.sites.map(([x, y], i) => { const z = session.world.zones[i]; return z && <div key={z.id} className="wsite" style={{ left: x, top: y }}><SitePin site={z} own={team} /></div>; })}
      {view && spots.map((s, i) => view.starts[i] && (
        <Field key={s.name} k={`s${i}`} g="start" bare on={i === at} lr={(by) => go(i + by)} label={air ? s.name : d.startLabel(s.name)} className={`spawn ${air ? 'wide' : ''}`} style={{ left: view.starts[i][0], top: view.starts[i][1] }} onPick={() => onPoint(s.p)}>
          <i /><b>{s.name}</b>{near.includes(i) && <span className="sh"><Icon name="warn" />{d.enemyNear}</span>}
        </Field>
      ))}
      <Board className="go" off={off}>{wait > 0 ? d.readyIn(Math.ceil(wait)) : d.deploy}</Board>
      {why && !wait && <p className="why sh" role="status">{told(why)}</p>}
    </Screen>
  );
}
