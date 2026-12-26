import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MANIFEST } from '../../src/content/sounds/manifest.ts';
import type { SoundName } from '../../src/content/sounds/names.ts';
import { Bank } from '../../src/sound/bank.ts';

type Row = readonly [lufs: number, dur: number, loop?: boolean];
const rows = (n: SoundName) => MANIFEST[n] as readonly Row[], names = Object.keys(MANIFEST) as SoundName[];
const many = names.find((n) => rows(n).length >= 4 && rows(n).every(([, dur, loop]) => dur >= 0.7 && !loop))!, loop = names.find((n) => rows(n).some((r) => r[2]))!;
let unpacked: string[] = [];
const ctx = { decodeAudioData: async (b: ArrayBuffer) => { const file = new TextDecoder().decode(b); unpacked.push(file); return { numberOfChannels: 1, file }; } } as unknown as BaseAudioContext;
const settled = () => new Promise((done) => { setTimeout(done, 1); });

globalThis.fetch = (async (url: string) => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode(url.split('/').at(-1)).buffer })) as unknown as typeof fetch;
const open = () => { unpacked = []; return new Bank(ctx); };

test('unpacks two of many long versions, and in time plays every one of them', async () => {
  const bank = open(), heard = new Set<string>();
  await bank.load([many]);
  assert.equal(unpacked.length, 2);
  let last = '';
  for (let i = 0; i < 200; i++) {
    const { file } = bank.get(many)!.buffer as unknown as { file: string };
    assert.notEqual(file, last);
    heard.add(last = file);
    await settled();
  }
  assert.equal(heard.size, rows(many).length);
});

test('has a version at hand while the next one is still packed', async () => {
  const bank = open();
  await bank.load([many]);
  for (let i = 0; i < 10; i++) assert.ok(bank.get(many));
});

test('never plays a version twice in a row, however fast the calls come', async () => {
  const slow = { decodeAudioData: async (b: ArrayBuffer) => { await new Promise((done) => { setTimeout(done, 5); }); return { numberOfChannels: 1, file: new TextDecoder().decode(b) }; } } as unknown as BaseAudioContext, bank = new Bank(slow);
  await bank.load([many]);
  let last: unknown = null;
  for (let i = 0; i < 300; i++) {
    const c = bank.get(many)!;
    assert.notEqual((c.buffer as unknown as { file: string }).file, last);
    last = (c.buffer as unknown as { file: string }).file;
    if (i % 3 === 0) await settled();
  }
});

test('unpacks loops as a whole', async () => {
  await open().load([loop]);
  assert.equal(unpacked.length, rows(loop).length);
});
