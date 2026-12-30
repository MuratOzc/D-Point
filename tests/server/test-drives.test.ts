import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mock, test } from 'node:test';
import type { VehicleId } from '../../src/core/types/ids.ts';
import { DrillSession } from '../../src/battle/drill.ts';
import type { GameSession } from '../../src/battle/session.ts';
import { getDef } from '../../src/content/index.ts';
import { reportSolo } from '../../src/play/session/soloReport.ts';
import { startServer } from '../../server/index.ts';
import { Archive, type Digest } from '../../server/stats/digest.ts';
import type { Happening, Line } from '../../server/stats/lines.ts';
import { createMap } from '../helpers/maps.ts';

const query = { from: 0, now: Date.parse('2026-12-01T20:00Z'), zone: 'UTC', run: 'r1', people: 50, visits: 50, battles: 50, log: 50 };

test('test drives are no battles, but the visit counts', () => {
  const a = new Archive(), solo = (n: number, vehicle: VehicleId, more: Partial<Extract<Happening, { what: 'solo' }>>) => a.take(JSON.stringify({ at: '2026-12-01T11:10:00.000Z', run: 'r1', what: 'solo', battle: `solo${n}`, who: 'ann', name: 'ann', map: 'desert', vehicle, secs: 300, end: 'left', kills: 0, deaths: 0, ...more } satisfies Line));
  solo(1, 'f16c', { drill: true });
  solo(2, 'f16c', { drill: true });
  solo(3, 'tiger1', { map: 'snow' });
  const d = a.sum(query), [ann] = d.people.rows, tiger = getDef('tiger1').name, f16 = getDef('f16c').name;
  assert.deepEqual([d.totals.solo, d.totals.drills, d.totals.visits, d.battles.total], [1, 2, 1, 1]);
  assert.deepEqual([ann.solo, ann.drills, ann.vehicle, ann.map], [1, 2, tiger, 'Hvitdal']);
  assert.deepEqual([d.visits.rows[0].solo, d.visits.rows[0].drills], [['Hvitdal'], [f16, f16]]);
  assert.deepEqual([d.balance.maps.map((m) => m.name), d.balance.eras.flatMap((e) => e.vehicles.map((v) => v.name))], [['Hvitdal'], [tiger]]);
  const csv = a.csv(query, ',');
  assert.deepEqual([csv.match(/,test drive,/g)?.length, csv.match(/,battle alone,/g)?.length], [2, 1]);
});

test('the game tells a test drive apart, and the server shows it so, now and later', async (t) => {
  const told: string[] = [], game: { session: GameSession | null } = { session: null }, clock = mock.method(globalThis, 'setInterval', () => 0);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: (_: string, text: string) => told.push(text) } });
  Object.assign(globalThis, { addEventListener: () => {} });
  reportSolo(game);
  const look = clock.mock.calls[0]!.arguments[0] as () => void;
  clock.mock.restore();
  const s = new DrillSession({ map: await createMap('desert'), vehicle: 'f16c', load: {}, callsign: 'Cem', seed: 5 });
  game.session = s;
  look();
  s.update(0.1);
  look();
  game.session = null;
  look();
  assert.equal(told.length, 2);

  const dataFolder = await mkdtemp(join(tmpdir(), 'dpoint-drives-')), server = await startServer({ port: 0, host: '127.0.0.1', quiet: true, statsPassword: 'a test password', dataFolder });
  t.after(async () => { await server.close(); await rm(dataFolder, { recursive: true, force: true }); });
  const url = `http://127.0.0.1:${server.port}`, tell = async (body: string) => assert.equal((await fetch(`${url}/solo`, { method: 'POST', body })).status, 204);
  const cookie = (await fetch(`${url}/stats/in`, { method: 'POST', body: new URLSearchParams({ password: 'a test password' }), redirect: 'manual' })).headers.get('set-cookie')!.split(';')[0];
  const json = async <T>(path: string) => await (await fetch(url + path, { headers: { cookie } })).json() as T;
  await tell(told[0]);
  assert.deepEqual((await json<{ people: { where: string }[] }>('/stats/now')).people.map((p) => p.where), ['drill']);
  await tell(told[1]);
  const { battles, totals } = await json<Digest>('/stats/past?from=0');
  assert.deepEqual([totals.solo, totals.drills, battles.total], [0, 1, 0]);
});
