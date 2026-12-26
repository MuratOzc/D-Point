import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LobbyClient, type SocketLike } from '../../src/net/client.ts';

async function line(run: (o: { pass(ms: number, talk: boolean): void; freeze(ms: number): void; sockets: SocketLike[] }) => void): Promise<void> {
  const real = { now: performance.now.bind(performance), set: globalThis.setTimeout, clear: globalThis.clearTimeout };
  let now = 1000, timers: { at: number; run: () => void }[] = [];
  performance.now = () => now;
  globalThis.setTimeout = ((f: () => void, ms = 0) => { const t = { at: now + ms, run: f }; timers.push(t); return t; }) as unknown as typeof setTimeout;
  globalThis.clearTimeout = ((t: never) => { timers = timers.filter((x) => x !== t); }) as unknown as typeof clearTimeout;
  const sockets: SocketLike[] = [], say = (m: object): void => sockets.at(-1)!.onmessage?.({ data: JSON.stringify(m) } as never);
  const due = (): void => { for (;;) { const t = timers.filter((x) => x.at <= now).sort((a, b) => a.at - b.at)[0]; if (!t) return; timers = timers.filter((x) => x !== t); t.run(); } };
  try {
    const c = new LobbyClient({ url: 'ws://test', socket: () => { const s: SocketLike = { binaryType: 'arraybuffer', readyState: 1, onopen: null, onclose: null, onerror: null, onmessage: null, send() {}, close() {} }; sockets.push(s); return s; } });
    c.connect('Alpha');
    say({ t: 'hi' });
    (c as unknown as { session: object }).session = { initialised: true, reconnecting: false, notice() {}, receive() {} };
    run({
      sockets,
      pass(ms, talk) { for (const end = now + ms; now < end;) { now += 100; if (talk) say({ t: 'lobbies', list: [] }); due(); } },
      freeze(ms) { now += ms; due(); say({ t: 'lobbies', list: [] }); },
    });
  } finally { performance.now = real.now; globalThis.setTimeout = real.set; globalThis.clearTimeout = real.clear; }
}

test('a page that freezes for 25 s while it loads keeps its line', () => line(({ pass, freeze, sockets }) => {
  pass(5000, true);
  freeze(25_000);
  pass(5000, true);
  assert.equal(sockets.length, 1);
}));
test('a line that is really dead is given up after about ten seconds, after a freeze as well', () => line(({ pass, freeze, sockets }) => {
  pass(5000, true);
  freeze(25_000);
  pass(8000, false);
  assert.equal(sockets.length, 1);
  pass(9000, false);
  assert.ok(sockets.length > 1);
}));
