import type { GameSession } from '../../battle/session.ts';
import type { VehicleId } from '../../core/types/ids.ts';
import { myId, randomId } from '../../net/person.ts';
import { store } from '../store.ts';

const LOOK_MS = 1000;
interface Battle { id: string; session: GameSession; time: number; secs: number; used: Map<VehicleId, number>; told: boolean; over: boolean; }

export function reportSolo(game: { readonly session: GameSession | null }): void {
  let b: Battle | null = null;
  const tell = (x: Battle, end: 'open' | 'won' | 'lost' | 'draw' | 'left') => {
    const w = x.session.world, me = w.players.get(x.session.localPlayerId), vehicle = [...x.used].sort((a, c) => c[1] - a[1])[0]?.[0];
    if (me && vehicle) navigator.sendBeacon('/solo', JSON.stringify({ battle: x.id, who: myId(), name: store.get().callsign, map: w.mapId, vehicle, secs: Math.round(x.secs), end, kills: me.kills, deaths: me.deaths, ...(x.session.drill && { drill: true }) }));
  };
  const leave = (): void => { if (b?.told && !b.over) tell(b, 'left'); };
  setInterval(() => {
    const s = game.session?.mode === 'solo' ? game.session : null, w = s?.world;
    if (b && (b.session !== s || w!.time < b.time || (b.over && w!.phase !== 'ended'))) { leave(); b = null; }
    if (!s || !w) return;
    b ??= { id: randomId(8), session: s, time: w.time, secs: 0, used: new Map(), told: false, over: w.phase === 'ended' };
    const me = w.players.get(s.localPlayerId), v = me?.vehicleId == null ? undefined : w.vehicles.get(me.vehicleId), dt = w.time - b.time;
    b.time = w.time;
    if (b.over) return;
    b.secs += dt;
    if (v?.alive) b.used.set(v.defId, (b.used.get(v.defId) ?? 0) + dt);
    if (!b.told && b.used.size) { b.told = true; tell(b, 'open'); }
    if (w.phase !== 'ended') return;
    b.over = true;
    if (b.told) tell(b, w.winner === null ? 'draw' : w.winner === me?.team ? 'won' : 'lost');
  }, LOOK_MS);
  addEventListener('pagehide', leave);
}
