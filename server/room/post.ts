import type { ServerMsg } from '../../src/net/protocol.ts';
import type { RoomHost, Payload } from '../roomTypes.ts';
import type { Seat, Seats } from './seat.ts';

export class Post {
  private readonly host: RoomHost;
  private readonly seats: Seats;
  constructor(host: RoomHost, seats: Seats) {
    this.host = host;
    this.seats = seats;
  }
  send(cids: number[], data: Payload) { this.host.send(cids, data); }
  tell(s: Seat, m: ServerMsg) { if (s.cid !== null) this.host.send([s.cid], JSON.stringify(m)); }
  toReady(m: ServerMsg) {
    const cids = [...this.seats.values()].filter((s) => s.ready && s.cid !== null).map((s) => s.cid!);
    if (cids.length) this.host.send(cids, JSON.stringify(m));
  }
  say(s: Seat, at: number, text: string, tone: 'info' | 'good' | 'bad') { if (s.ready) this.tell(s, { t: 'ev', at, e: [{ t: 'notice', to: s.id, text, tone }] }); }
}
