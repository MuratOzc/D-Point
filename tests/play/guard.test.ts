import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SimEvent } from '../../src/core/types/events.ts';
import type { GameSession } from '../../src/battle/session.ts';
import { duel, field } from '../helpers/match-range.ts';

Object.assign(globalThis, { addEventListener: () => {}, location: { search: '' } });
const { guard } = await import('../../src/play/guard.ts');
const { Life } = await import('../../src/play/life.ts');
const { News } = await import('../../src/play/session/news.ts');
const { store } = await import('../../src/play/store.ts');
const { Battle } = await import('../../src/play/session/battle.ts');
type LifeParts = import('../../src/play/life.ts').LifeParts;
type NewsParts = import('../../src/play/session/news.ts').NewsParts;

const heard = (job: () => void): unknown[] => {
  const out: unknown[] = [], { error } = console, w = globalThis as { reportError?: unknown }, had = w.reportError;
  w.reportError = undefined;
  console.error = (e: unknown) => { out.push(e); };
  try { job(); } finally { console.error = error; w.reportError = had; }
  return out;
};
const idle = (own: object): never => new Proxy(own, { get: (t, k) => (t as Record<PropertyKey, unknown>)[k] ?? (() => {}) }) as never;

test('a fault that comes back in every frame is told once, with its stack, whatever number it names', () => {
  let failed = 0;
  const told = heard(() => { for (let i = 0; i < 50; i++) guard(() => { throw new Error(`frame ${i}`); }, () => { failed++; }); });
  assert.equal(failed, 50);
  assert.equal(told.length, 1);
  assert.match((told[0] as Error).stack!, /guard\.test/);
  assert.equal(heard(() => guard(() => { throw new Error('another place'); })).length, 1);
});
test('an event that one part cannot take still reaches all others', () => {
  const got: string[] = [], battle = new Battle();
  battle.session = { world: { players: new Map() }, localPlayerId: 'b' } as unknown as GameSession;
  battle.stage = { rigs: new Map(), fx: idle({ onEvent: () => { throw new Error('no smoke'); } }), props: idle({ onEvent: () => { got.push('props'); } }) } as never;
  const news = new News({ battle, station: { bombcam: { onEvent: () => { throw new Error('no bomb'); } } }, life: idle({}), audio: idle({ onEvent: () => { got.push('sound'); } }), pad: idle({}), hud: idle({ onEvent: () => { got.push('hud'); } }) } as unknown as NewsParts);
  assert.equal(heard(() => news.tell({ t: 'notice' } as unknown as SimEvent)).length, 2);
  assert.deepEqual(got, ['props', 'sound', 'hud']);
});
test('a kill cam that breaks gives way to the deploy screen, even if it cannot be stopped cleanly', () => {
  const { sim, map } = duel('ww2'), battle = new Battle(), own = field(sim, 'b', 'tiger1', 0, 0, 0);
  battle.session = { mode: 'solo', world: sim.world, map, localPlayerId: 'b' } as unknown as GameSession;
  battle.stage = { rigs: new Map() } as never;
  const film = { on: false, rolling: false, over: false, t: 0, hitIn: 0, words: null, stop() { if (!this.on) return; this.on = false; throw new Error('half stopped'); }, update() {} };
  const life = new Life({ battle, station: idle({ view: 'chase' }), commands: idle({}), input: { release() {}, grip: { state: 'held', drop() {} } }, overlays: idle({}), picture: {}, muster: {}, hud: idle({ feeds: {} }), audio: idle({}), film } as unknown as LifeParts);
  store.set({ screen: 'battle' });
  life.track();
  sim.destroy(own.id, 'crew');
  life.track();
  assert.ok(life.died);
  film.on = film.rolling = true;
  life.track();
  assert.equal(store.get().screen, 'battle');
  heard(() => life.dropFilm());
  life.track();
  assert.deepEqual([film.on, store.get().screen], [false, 'deploy']);
});
