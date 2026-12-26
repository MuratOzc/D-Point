import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync } from 'node:zlib';
import { staticHandler } from '../../server/static.ts';
import { MAPS } from '../../src/world/maps/list.ts';

test('every file fetched ahead exists, and every map has a list', () => {
  const lists = JSON.parse(readFileSync(new URL('../../src/view/prepare/needs.json', import.meta.url), 'utf8')) as Record<string, string[]>, assets = fileURLToPath(new URL('../../public/assets/', import.meta.url));
  assert.deepEqual(Object.values(lists).flat().filter((f) => !existsSync(join(assets, f))), [], 'run tools/needs.mjs');
  for (const { id } of MAPS) assert.ok(lists[id]?.length, id);
});
test('a file is kept for good only under its own fingerprint, and goes out as the build packed it', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dpoint-static-')), model = Buffer.alloc(5000, 'model'), packed = brotliCompressSync(model);
  for (const d of ['assets', 'maps', 'vehicles']) mkdirSync(join(dir, d));
  writeFileSync(join(dir, 'maps', 'maps.json'), model);
  writeFileSync(join(dir, 'maps', 'city-abcdefgh1234.bin.br'), packed);
  writeFileSync(join(dir, 'vehicles', 'is1-0123456789ab.bin.br'), packed);
  writeFileSync(join(dir, 'assets', 'tank.glb.bin'), model);
  writeFileSync(join(dir, 'assets', 'tank.glb.bin.br'), packed);
  const handle = staticHandler(dir), server = createServer((q, r) => { void handle(q, r); });
  await new Promise<void>((r) => { server.listen(0, '127.0.0.1', r); });
  const get = async (v: string, coding: string, file = '/assets/tank.glb.bin') => { const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${file}${v}`, { headers: { 'accept-encoding': coding } }); return { status: r.status, type: r.headers.get('content-type'), keep: r.headers.get('cache-control')!, size: Number(r.headers.get('content-length')), body: Buffer.from(await r.arrayBuffer()) }; };
  try {
    const own = `?v=${createHash('sha1').update(model).digest('base64url').slice(0, 8)}`, a = await get(own, 'br');
    assert.match(a.keep, /immutable/);
    assert.equal(a.size, packed.length);
    for (const [v, coding] of [[own, 'identity'], [own, 'gzip'], ['?v=AAAAAAAA', 'br'], ['', 'br']]) assert.deepEqual((await get(v, coding)).body, model);
    assert.doesNotMatch((await get('?v=AAAAAAAA', 'br')).keep, /immutable/);
    assert.doesNotMatch((await get('', 'br')).keep, /immutable/);
    for (const coding of ['br', 'gzip', 'identity']) {
      const map = await get('', coding, '/maps/city-abcdefgh1234.bin');
      assert.deepEqual([map.status, map.type, map.body.equals(model)], [200, 'application/octet-stream', true], coding);
      assert.equal(map.size === model.length, coding === 'identity');
      assert.match(map.keep, /immutable/);
    }
    const tank = await get('', 'br', '/vehicles/is1-0123456789ab.bin');
    assert.ok(tank.size === packed.length && tank.body.equals(model) && /immutable/.test(tank.keep));
    assert.match((await get('', 'br', '/maps/maps.json')).keep, /no-cache/);
    assert.equal((await get('', 'br', '/maps/city-00000000old0.bin')).status, 404);
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});
