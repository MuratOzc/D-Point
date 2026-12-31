import { TICK } from '../src/battle/match/index.ts';
import { Room } from './room.ts';
import type { FromRoom, Payload, RoomInfo, RoomOptions, ToRoom } from './roomTypes.ts';

const STEP = TICK * 1000, MAX_CATCH_UP = 6, MAX_DEBT_MS = 500;
export interface RoomRunner { readonly room: Room; receive(m: ToRoom): void; stop(): void; }

export function runRoom(o: RoomOptions, post: (m: FromRoom) => void): RoomRunner {
  let out: [number[], Payload][] = [], next = 0, running = false, infoAt = 0, timer: ReturnType<typeof setTimeout> | null = null;
  let info: RoomInfo = { players: 0, seats: 0, sides: { blue: [], red: [] }, tickets: { blue: 0, red: 0 }, phase: 'warmup', clock: 0, map: o.map ?? o.first, host: null };
  const flush = (): void => {
    if (!out.length) return;
    const list = out;
    out = [];
    post({ k: 'out', list });
  };
  const room = new Room(o, {
    send(cids, data) { out.push([cids, data]); },
    drop(cid, reason) { flush(); post({ k: 'drop', cid, reason }); },
    info(i) { info = i; infoAt = performance.now(); post({ k: 'info', i, s: { ...room.stats }, n: room.note() }); },
  });
  const loop = (): void => {
    timer = null;
    if (room.empty) { running = false; flush(); return; }
    let now = performance.now();
    if (now - next > MAX_DEBT_MS) next = now - MAX_DEBT_MS;
    for (let n = 0; next <= now && n < MAX_CATCH_UP; n++) {
      room.tick(next);
      const done = performance.now(), ms = done - now, s = room.stats;
      s.ticks++;
      s.tickMs += (ms - s.tickMs) * 0.01;
      s.tickMaxMs = Math.max(ms, s.tickMaxMs * 0.9995);
      next += STEP;
      now = done;
    }
    flush();
    if (now - infoAt > 2000) { infoAt = now; post({ k: 'info', i: { ...info, clock: room.clock }, s: { ...room.stats }, n: room.note() }); }
    timer = setTimeout(loop, Math.max(0, next - performance.now()));
  };
  const wake = () => { if (!running && !room.empty) { running = true; next = performance.now(); timer = setTimeout(loop, 0); } };
  wake();
  return {
    room,
    receive(m) {
      switch (m.k) {
        case 'join': room.join(m.cid, m.name, m.token, m.ping, m.who, m.side, m.by); break;
        case 'leave': room.leave(m.cid, m.hard); break;
        case 'msg': room.message(m.cid, m.m); break;
        case 'input': room.input(m.cid, m.b); break;
        case 'ping': room.setPing(m.cid, m.ms); break;
        case 'busy': room.setBusy(m.cid, m.on); break;
        case 'retire': room.retire(); break;
        case 'test': room.testOrder(m.o); break;
      }
      flush();
      wake();
    },
    stop() { if (timer) clearTimeout(timer); running = true; },
  };
}
