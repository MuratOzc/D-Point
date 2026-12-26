import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GameSession } from '../../battle/session.ts';
import { inkRatio } from '../../core/handheld.ts';
import type { SpawnOptions } from '../../core/types/input.ts';
import type { Team } from '../../core/types/ids.ts';
import type { Game } from '../../play/Game.ts';
import { drawMapBase, drawMapCalls, drawMapName, drawMapSites, drawMapUnits, toMapX, toMapY, type MapView } from '../../play/hud/map/mapDraw.ts';
import { drawGrid } from '../../play/hud/map/mapImage.ts';
import { sheetMargin } from '../../play/hud/panels.ts';
import { onPhone, touching } from '../../play/input/touching.ts';
import { Pen } from '../../play/hud/pen.ts';
import { uiSound } from '../parts.tsx';
import { apart } from './apart.ts';

const FINGER_PX = 41;
export type Point = SpawnOptions['point'];
export const pointName = (p: Point): string => (p === 'air' ? 'In the air' : p === 'runway' ? 'Airfield' : `Spawn ${p + 1}`);

export function MapSheet({ game, session, team, children }: { game: Game; session: GameSession; team: Team; children: (at: (x: number, z: number) => { left: number; top: number }) => ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), mouse = useRef([-99, -99]), [size, setSize] = useState(0), map = session.map, H = map.groundHalf;
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize(Math.floor(Math.min(e.contentRect.width, e.contentRect.height))));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  const pad = size * 0.045, side = size - pad * 2;
  useEffect(() => {
    if (!size) return;
    const c = canvas.current!, p = new Pen(c.getContext('2d')!), m: MapView = { x: pad, y: pad, size: side, cx: 0, cz: 0, half: H, style: 'sheet' };
    p.ready = true;
    const draw = (): void => {
      const dpr = inkRatio(), px = Math.round(size * dpr);
      if (c.width !== px) c.width = c.height = px;
      p.begin(1600, 900, dpr);
      p.k = size / (onPhone() ? 420 : 640);
      p.rect(0, 0, size, size, '#d9d0b7');
      p.c.save();
      p.c.beginPath();
      p.c.rect(m.x, m.y, m.size, m.size);
      p.c.clip();
      drawMapBase(p, session, m);
      drawGrid(p, m, H);
      drawMapUnits(p, session, m, null, team, game.hudOverlay.feeds, 13 * p.k);
      p.c.restore();
      drawMapSites(p, m, session.world.zones);
      drawMapCalls(p, m, game.hudOverlay.feeds.notes);
      drawMapName(p, session, m, null, team, game.hudOverlay.feeds.notes, mouse.current[0]!, mouse.current[1]!);
      sheetMargin(p, m, pad);
    };
    draw();
    void document.fonts.ready.then(draw);
    const t = setInterval(draw, 200);
    return () => clearInterval(t);
  }, [size, session, team, H, game, pad, side]);
  const at = (v: number) => Math.min(size - pad * 1.9, Math.max(pad * 1.9, pad + ((v / H) * 0.5 + 0.5) * side));
  return (
    <div className="dmap" ref={box}>
      <div style={{ width: size, height: size }} onMouseMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); mouse.current = [e.clientX - b.left, e.clientY - b.top]; }} onMouseLeave={() => { mouse.current = [-99, -99]; }}>
        <canvas ref={canvas} style={{ width: size, height: size }} />
        {size > 0 && children((x, z) => ({ left: at(x), top: at(z) }))}
      </div>
    </div>
  );
}
export interface Site { id: string; x: number; z: number; m: number; }
export const siteWays = (session: GameSession, at: { x: number; z: number }): Site[] => session.world.zones.map((z) => ({ id: z.id, x: z.x, z: z.z, m: Math.hypot(z.x - at.x, z.z - at.z) })).sort((a, b) => a.m - b.m);
const nearestSite = (session: GameSession, at: { x: number; z: number }) => siteWays(session, at)[0];
export const metres = (m: number): string => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m / 10) * 10} m`);
function Way({ from, to, at }: { from: { x: number; z: number }; to: Site; at: (x: number, z: number) => { left: number; top: number } }) {
  const a = at(from.x, from.z), b = at(to.x, to.z);
  return <svg className="way" aria-hidden="true"><path d={`M${a.left} ${a.top}L${b.left} ${b.top}`} /><path d={`M${a.left} ${a.top}L${b.left} ${b.top}`} /></svg>;
}
export function MapPiece({ session, at }: { session: GameSession; at: { x: number; z: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null), to = nearestSite(session, at), { map } = session;
  useEffect(() => {
    const c = canvas.current!, dpr = inkRatio(), size = c.clientWidth, p = new Pen(c.getContext('2d')!);
    const m: MapView = { x: 0, y: 0, size, cx: (at.x + to.x) / 2, cz: (at.z + to.z) / 2, half: Math.max(Math.abs(at.x - to.x), Math.abs(at.z - to.z)) * 0.5 + 170, style: 'sheet' };
    const draw = (): void => {
      c.width = c.height = Math.round(size * dpr);
      p.begin(1600, 900, dpr);
      p.k = size / 82;
      drawMapBase(p, session, m);
      const [x0, y0, x1, y1] = [toMapX(m, at.x), toMapY(m, at.z), toMapX(m, to.x), toMapY(m, to.z)];
      p.path.start();
      p.path.dashes(x0, y0, x1, y1, 5 * p.k, 3 * p.k);
      p.ink('#ead94e', 2.4, 2.4);
      p.path.start();
      p.path.bow(x0, y0, 5 * p.k, 0, 7);
      p.path.fill('#ead94e');
      p.path.stroke('#0e1310', 2 * p.k);
      drawMapSites(p, m, session.world.zones.filter((z) => z.id === to.id));
    };
    draw();
    void document.fonts.ready.then(draw);
  }, [session, map, at.x, at.z, to.id, to.x, to.z]);
  return <canvas className="map-piece" ref={canvas} />;
}
export function DeployMap({ game, session, team, air, point, blocked, onPoint }: { game: Game; session: GameSession; team: Team; air: boolean; point: Point; blocked: (p: Point) => string | null; onPoint: (p: Point) => void }) {
  const { map } = session, H = map.groundHalf, own = map.spawns[team], points: { p: Point; x: number; z: number }[] = air
    ? [{ p: 'air', x: own.air.x - H * 0.32, z: Math.sign(own.air.z || 1) * H * 0.9 }, { p: 'runway', x: own.airfield.x + H * 0.32, z: Math.sign(own.airfield.z || 1) * H * 0.9 }]
    : own.ground.map((g, i) => ({ p: i, x: g.x, z: g.z }));
  return (
    <MapSheet game={game} session={session} team={team}>{(at) => { const real = points.map(({ x, z }) => at(x, z)), spots = touching.on ? apart(real, FINGER_PX) : real; return <>{own.ground[point as number] && <Way from={own.ground[point as number]} to={nearestSite(session, own.ground[point as number])} at={at} />}{points.map(({ p }, i) => (
      <button key={String(p)} type="button" className={`pt ${team} ${p === point ? 'on' : ''} ${typeof p === 'string' ? 'pt-air' : ''}`} aria-pressed={p === point} title={blocked(p) ?? pointName(p)} style={spots[i]} onClick={() => { uiSound('click'); onPoint(p); }}>
        {typeof p === 'number' ? p + 1 : pointName(p)}
      </button>
    ))}</>; }}</MapSheet>
  );
}
