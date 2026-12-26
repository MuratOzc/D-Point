import type { WorldState } from '../../src/core/types/state.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { encodeBreaks, packEvent, type ShellTable, type ServerMsg } from '../../src/net/protocol.ts';
import type { Seat, Seats } from './seat.ts';
import type { Post } from './post.ts';

export function sendEvents(w: WorldState, seats: Seats, post: Post, table: ShellTable, events: SimEvent[]) {
  const broken = events.filter((e) => e.t === 'prop'), here = broken.length ? [...seats.values()].flatMap((s) => (s.ready && s.cid !== null ? [s.cid] : [])) : [];
  if (here.length) post.send(here, encodeBreaks(w.time, broken));
  const list = events.filter((e) => e.t !== 'prop' && e.t !== 'shot' && e.t !== 'impact' && e.t !== 'armorHit' && e.t !== 'explosion' && e.t !== 'flare');
  if (!list.length) return;
  const packed = new Map(list.map((e) => [e, packEvent(e, table)]));
  const groups = new Map<string, number[]>();
  for (const s of seats.values()) {
    if (!s.ready || s.cid === null) continue;
    const mine = list.filter((e) => hears(w, s, e)).map((e) => packed.get(e));
    if (!mine.length) continue;
    const text = JSON.stringify({ t: 'ev', at: w.time, e: mine } satisfies ServerMsg), g = groups.get(text);
    if (g) g.push(s.cid);
    else groups.set(text, [s.cid]);
  }
  for (const [text, cids] of groups) post.send(cids, text);
}

function hears(w: WorldState, s: Seat, e: SimEvent) {
  const p = w.players.get(s.id);
  const mine = (id: number) => w.vehicles.get(id)?.playerId === s.id;
  switch (e.t) {
    case 'hit': return mine(e.report.shooterId) || mine(e.report.victimId) || p?.vehicleId === e.report.victimId;
    case 'reward': case 'film': return e.to === s.id;
    case 'notice': return e.to === null || e.to === s.id;
    case 'wait': return e.to === s.id;
    case 'chat': return !e.teamOnly || e.team === p?.team;
    case 'radio': case 'ping': case 'mark': return e.team === p?.team;
    case 'reloaded': return mine(e.vehicleId);
    case 'lased': return mine(e.victimId);
    default: return true;
  }
}
