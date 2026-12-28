import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, test } from 'node:test';
import type { GameSession } from '../../src/battle/session.ts';
import { REPORT_DAYS, cleanReport, plainFault, type Report } from '../../src/net/report.ts';
import { browserOf, cardOf, systemOf } from '../../src/play/report/device.ts';
import { Reporter } from '../../src/play/report/index.ts';
import { Meter } from '../../src/play/report/meter.ts';
import { cleanSettings, store } from '../../src/play/store.ts';
import { QUALITY } from '../../src/view/gpu/quality.ts';

const choose = (reports: 'ask' | 'yes' | 'off') => store.set({ settings: { ...store.get().settings, reports } });
beforeEach(() => { store.set({ screen: 'battle' }); choose('yes'); });

function page(kept = new Map<string, string>()) {
  const sent: Report[] = [], battle = { session: null as GameSession | null, autoplay: false };
  const r = new Reporter({
    battle, picture: { size: { drawn: [1600, 900], window: [1920, 1080], fps: 0 }, quality: QUALITY.medium }, device: { card: 'NVIDIA RTX 30', browser: 'chrome', system: 'windows', phone: false, threads: 16 },
    send: (t) => { const raw = JSON.parse(t) as unknown; assert.deepEqual(Object.keys(cleanReport(raw) ?? assert.fail(`the server would refuse ${t}`)).sort(), Object.keys(raw as object).sort()); sent.push(raw as Report); },
    keep: { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { kept.set(k, v); }, removeItem: (k) => { kept.delete(k); } },
  });
  const world = { time: 0, phase: 'battle', mapId: 'city', weather: { kind: 'rain' }, vehicles: new Map([[1, {}], [2, {}]]) };
  const enter = () => { battle.session = { mode: 'solo', world } as unknown as GameSession; r.look(); };
  let now = 1000;
  const play = (seconds: number, fps = 50) => { for (let i = 0; i < seconds; i++) { for (let k = 0; k < fps; k++) r.frame(now += 1000 / fps, 4, 9, true); world.time++; r.look(); } };
  return { r, sent, battle, world, enter, play, kept };
}

test('the meter tells the average, the slowest hundredth and the freezes', () => {
  const m = new Meter();
  let now = 5000;
  m.frame(now, 0, 0);
  for (let i = 0; i < 1000; i++) m.frame(now += i % 50 === 0 ? 40 : 10, 3, i % 2 ? 6 : 0);
  assert.deepEqual([m.fps, m.low, m.freezes, m.workMs, m.gpuMs], [94, 25, 0, 3, 6]);
  m.skip();
  m.frame(now += 60_000, 3, 0);
  assert.ok(m.seconds < 11, 'time away from the battle does not count');
  m.frame(now += 180, 3, 0);
  assert.equal(m.freezes, 1);
  assert.deepEqual([new Meter().fps, new Meter().low], [null, null]);
});

test('one long freeze is seen in the slowest hundredth, and hardly moves the average', () => {
  const m = new Meter();
  let now = 5000;
  m.frame(now, 0, 0);
  for (let i = 0; i < 4000; i++) m.frame(now += i === 7 ? 4000 : 8, 3, 0);
  assert.deepEqual([m.fps, m.low, m.freezes], [124, 71, 1]);
});

test('the privacy page names the days a report is kept', () => {
  assert.match(readFileSync(new URL('../../public/privacy.html', import.meta.url), 'utf8'), new RegExp(`deleted after ${REPORT_DAYS} days`));
});

test('one report at the end of a battle, and a new one for the next', () => {
  const p = page();
  p.enter();
  p.play(60);
  p.world.phase = 'ended';
  p.r.look();
  p.r.look();
  assert.equal(p.sent.length, 1);
  const { end, map, mode, weather, vehicles, fps, minutes, quality, window, drawn, faults } = p.sent[0]!;
  assert.deepEqual({ end, map, mode, weather, vehicles, fps, minutes, quality, window, drawn, faults }, { end: 'over', map: 'city', mode: 'solo', weather: 'rain', vehicles: 2, fps: 50, minutes: 1, quality: 'medium', window: 2.1, drawn: 1.4, faults: [] });
  Object.assign(p.world, { phase: 'battle', time: 0 });
  p.r.look();
  p.play(30);
  p.battle.session = null;
  p.r.look();
  assert.deepEqual(p.sent.map((r) => r.end), ['over', 'left']);
  assert.equal(p.kept.size, 0);
});

test('nothing is sent or kept before the player has said yes, nor after a no', async () => {
  for (const answer of ['ask', 'off'] as const) {
    const p = page();
    choose(answer);
    p.r.fault(new Error('broken'));
    p.enter();
    p.play(40);
    p.r.hide();
    p.r.leave(0);
    p.battle.session = null;
    p.r.look();
    assert.deepEqual([p.sent.length, p.kept.size], [0, 0], answer);
  }
  const p = page();
  choose('yes');
  p.enter();
  p.play(40);
  assert.equal(p.kept.size, 1);
  choose('off');
  p.r.look();
  p.r.leave(0);
  assert.deepEqual([p.sent.length, p.kept.size], [0, 0]);
});

test('a page that died is told of by the next one, a page that lives in another window is not', async () => {
  const kept = new Map<string, string>(), dead = page(kept);
  dead.enter();
  dead.play(40);
  const next = page(kept);
  await next.r.recover(5);
  assert.deepEqual(next.sent.map((r) => [r.end, r.fps]), [['cut', 50]]);
  assert.equal(kept.size, 0);
  const alive = page(kept);
  alive.enter();
  alive.play(40);
  const beside = page(kept), done = beside.r.recover(20);
  alive.play(20);
  await done;
  assert.deepEqual([beside.sent.length, kept.size], [0, 1]);
});

test('a page closed by the phone while out of sight is no crash', async () => {
  const kept = new Map<string, string>(), p = page(kept);
  p.enter();
  p.play(40);
  p.r.hide();
  p.play(20);
  const next = page(kept);
  await next.r.recover(5);
  assert.deepEqual(next.sent.map((r) => r.end), ['left']);
});

test('a short look at a battle says nothing, a fault or a lost picture does', () => {
  const p = page();
  p.enter();
  p.play(5);
  p.battle.session = null;
  p.r.look();
  assert.equal(p.sent.length, 0);
  p.enter();
  p.r.fault('Script error.');
  for (let i = 0; i < 9; i++) p.r.fault(new Error(`no ${i % 6}`));
  p.r.loss();
  p.battle.session = null;
  p.r.look();
  assert.deepEqual([p.sent[0]!.lost, p.sent[0]!.faults.length], [1, 4]);
});

test('the time to load is told, unless the player looked away, and so is giving up', () => {
  const p = page(), load = (from: number, to: number, away = false) => { p.r.turned('menu', from); p.r.turned('loading', from); if (away) p.r.hide(); p.r.turned('deploy', to); p.r.show(); };
  load(0, 14_000);
  p.enter();
  p.play(30);
  p.battle.session = null;
  p.r.look();
  load(0, 60_000, true);
  p.enter();
  p.play(30);
  p.battle.session = null;
  p.r.look();
  assert.deepEqual(p.sent.map((r) => r.loadS), [14, null]);
  p.r.turned('loading', 1000);
  p.r.leave(41_000);
  assert.deepEqual([p.sent[2]!.end, p.sent[2]!.loadS, p.sent[2]!.mode], ['loading', 40, null]);
});

test('the model of a graphics card is told, and nothing else of its name', () => {
  for (const [name, model] of [
    ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Laptop GPU (0x00002520) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA RTX 3060 laptop'], ['ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 (0x00002F04) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'NVIDIA RTX 5070'],
    ['NVIDIA GeForce RTX 4070 Ti SUPER/PCIe/SSE2', 'NVIDIA RTX 4070 Ti Super'], ['ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 6GB Direct3D11)', 'NVIDIA GTX 1060'], ['ANGLE (NVIDIA, NVIDIA GeForce GTX 980 Direct3D11 vs_5_0 ps_5_0), or similar', 'NVIDIA GTX 980 or similar'],
    ['NVIDIA Quadro P2000', 'NVIDIA Quadro P2000'], ['NVIDIA RTX A2000 Laptop GPU', 'NVIDIA RTX A2000 laptop'], ['NVIDIA GeForce 940MX', 'NVIDIA other'],
    ['ANGLE (AMD, AMD Radeon RX 9070 XT (0x00007550) Direct3D11 vs_5_0 ps_5_0, D3D11)', 'AMD RX 9070 XT'], ['AMD Radeon RX 6600M', 'AMD RX 6600M'], ['AMD Radeon RX 580 Series', 'AMD RX 580'], ['AMD Radeon RX 6600 (radeonsi, navi23, LLVM 19.1.1, DRM 3.61, 6.14.0-37-generic)', 'AMD RX 6600'],
    ['ANGLE (AMD, Radeon R9 200 Series Direct3D11 vs_5_0 ps_5_0), or similar', 'AMD Radeon R9 200 or similar'], ['AMD Radeon 780M Graphics', 'AMD Radeon 780M'], ['AMD Radeon(TM) Vega 8 Graphics', 'AMD Radeon Vega 8'], ['Radeon RX Vega 56', 'AMD Radeon RX Vega 56'], ['AMD Radeon Pro 5500M', 'AMD Radeon Pro 5500M'], ['AMD Radeon Pro W6800', 'AMD Radeon Pro W6800'],
    ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11)', 'AMD built-in'], ['AMD Custom GPU 0405', 'AMD other'],
    ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11)', 'Intel Iris Xe'], ['ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00003EA0) Direct3D11)', 'Intel UHD 620'], ['ANGLE (Intel, Intel(R) UHD Graphics (0x00009A60) Direct3D11)', 'Intel UHD'], ['Intel(R) HD Graphics 400, or similar', 'Intel HD 400 or similar'], ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11)', 'Intel Arc A770'], ['Intel(R) Arc(TM) 140V GPU (16GB)', 'Intel Arc 140V'], ['Intel(R) Arc(TM) Graphics', 'Intel Arc'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro'], ['Apple GPU', 'Apple other'],
    ['Adreno (TM) 650', 'Adreno 650'], ['ANGLE (Qualcomm, Qualcomm(R) Adreno(TM) X1-85 GPU Direct3D11)', 'Adreno X1-85'], ['Mali-G78', 'Mali G78'], ['Mali-G715-Immortalis MC11', 'Mali G715'], ['PowerVR Rogue GE8320', 'PowerVR GE8320'],
    ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)', 'No graphics card'], ['', 'Unknown'],
  ] as const) assert.equal(cardOf(name), model, name);
});

test('a yes from the time when less was sent counts as no answer, and a no stays', () => {
  assert.deepEqual(['on', 'yes', 'off', 'ask'].map((reports) => cleanSettings({ reports }).reports), ['ask', 'yes', 'off', 'ask']);
});

test('browser and system are read from what the browser says of itself', () => {
  const tail = 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36', win = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${tail}`, mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
  assert.deepEqual([browserOf(win), browserOf(`${win} Edg/140.0`), browserOf(`${win} OPR/110.0`), browserOf(mac), browserOf('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')], ['chrome', 'edge', 'opera', 'safari', 'firefox']);
  assert.deepEqual([systemOf(win, 10), systemOf(mac, 0), systemOf(mac, 5), systemOf('Mozilla/5.0 (Linux; Android 15) Chrome/140', 5), systemOf('Mozilla/5.0 (X11; Linux x86_64)', 0)], ['windows', 'mac', 'ios', 'android', 'linux']);
});

test('a fault names the file, but no address, no lobby and no link', () => {
  assert.equal(plainFault('Error: x at f (https://play.example.com/assets/main-Ab1.js:12:345)'), 'Error: x at f (main-Ab1.js:12:345)');
  assert.equal(plainFault('failed https://play.example.com/?join=secret&by=ann now'), 'failed (page) now');
  assert.equal(plainFault('no answer from 192.168.1.20'), 'no answer from (address)');
});
