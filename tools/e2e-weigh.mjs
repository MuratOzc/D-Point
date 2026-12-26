// node tools/e2e-weigh.mjs out.json [--root <folder of the game>] [--port 5190] [--maps valley,city,desert,snow,coast] [--against <folder> [--before before.json]]
// `--against`: weighs that build as well, map by map in turns, so that both see the same load on the machine. The graphics card is shared: only times of one such run compare.
// What a map costs to draw, from the same six places: triangles, draw calls, time on the graphics card, graphics memory.
// node tools/e2e-weigh.mjs --compare before.json after.json   prints the table
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { slot } from './slots.mjs';

const args = process.argv.slice(2);
if (args[0] === '--compare') {
  const [a, b] = args.slice(1, 3).map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const mean = (m, k) => m.places.reduce((s, p) => s + p[k], 0) / m.places.length;
  for (const id of Object.keys(b)) {
    if (!a[id]) continue;
    const cells = [['M triangles', (m) => mean(m, 'tris') / 1e6, 2], ['draw calls', (m) => mean(m, 'calls'), 0], ['GPU ms', (m) => mean(m, 'gpu'), 2], ['MB', (m) => m.megabytes, 0]].map(([name, of, digits]) => {
      const x = of(a[id]), y = of(b[id]);
      return `${name} ${x.toFixed(digits)} -> ${y.toFixed(digits)} (${y >= x ? '+' : ''}${((y / x - 1) * 100).toFixed(1)} %)`;
    });
    console.log(`${id.padEnd(7)} ${cells.join(' | ')}`);
    for (const k of Object.keys(b[id].parts ?? {})) {
      const x = a[id].parts?.[k], y = b[id].parts[k];
      if (x) console.log(`        ${k.padEnd(11)} ${(x.tris / 1e3).toFixed(0)}k -> ${(y.tris / 1e3).toFixed(0)}k triangles, ${x.calls.toFixed(0)} -> ${y.calls.toFixed(0)} calls, ${x.gpu.toFixed(2)} -> ${y.gpu.toFixed(2)} ms`);
    }
  }
  process.exit(0);
}
const opt = (k, d) => { const i = args.indexOf(`--${k}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const root = opt('root', process.cwd()), port = Number(opt('port', 5190)), maps = opt('maps', 'valley,city,desert,snow,coast').split(','), against = opt('against', null), beforeFile = opt('before', null), out = args[0];
const builds = [...(against ? [{ root: against, port: port + 1, out: beforeFile ?? out.replace(/\.json$/, '.before.json') }] : []), { root, port, out }].map((b) => ({ ...b, base: `http://localhost:${b.port}`, all: {} }));

function tally() {
  const P = WebGL2RenderingContext.prototype, held = new Map(), bound = new Map();
  const texel = { 0x8058: 4, 0x8c43: 4, 0x881a: 8, 0x8814: 16, 0x822e: 4, 0x822d: 2, 0x8229: 1, 0x822b: 2, 0x8230: 8, 0x822f: 4, 0x8c3a: 4, 0x8c3d: 4, 0x81a6: 4, 0x88f0: 4, 0x8cac: 4, 0x8cad: 8, 0x81a5: 2, 0x8236: 4, 0x8d70: 16, 0x8d7c: 4, 0x83f0: 0.5, 0x83f3: 1, 0x8c4c: 0.5, 0x8c4f: 1, 0x8dbb: 0.5, 0x8dbd: 1, 0x8e8c: 1, 0x8e8d: 1 };
  const size = (f) => texel[f] ?? 4, slots = (t) => (t >= 0x8515 && t <= 0x851a ? 0x8513 : t);
  const wrap = (name, f) => { const real = P[name]; P[name] = function (...a) { f.call(this, a); return real.apply(this, a); }; };
  let unit = 0;
  wrap('activeTexture', ([u]) => { unit = u; });
  wrap('bindTexture', ([t, o]) => { bound.set(`${unit}|${t}`, o); });
  wrap('bindBuffer', ([t, o]) => { bound.set(`b${t}`, o); });
  wrap('bindRenderbuffer', ([, o]) => { bound.set('r', o); });
  const put = (o, key, bytes) => { if (!o) return; let m = held.get(o); if (!m) held.set(o, (m = new Map())); m.set(key, bytes); };
  const tex = (t) => bound.get(`${unit}|${slots(t)}`);
  wrap('texStorage2D', ([t, n, f, w, h]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i); put(tex(t), 'all', s * size(f) * (t === 0x8513 ? 6 : 1)); });
  wrap('texStorage3D', ([t, n, f, w, h, d]) => { let s = 0; for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * (t === 0x806f ? Math.max(1, d >> i) : d); put(tex(t), 'all', s * size(f)); });
  wrap('texImage2D', (a) => { const pic = a.length < 9 ? a[5] : null, w = pic ? pic.width : a[3], h = pic ? pic.height : a[4]; put(tex(a[0]), `${a[0]}|${a[1]}`, w * h * size(a[2])); });
  wrap('texImage3D', (a) => { put(tex(a[0]), `${a[0]}|${a[1]}`, a[3] * a[4] * a[5] * size(a[2])); });
  wrap('compressedTexImage2D', (a) => { put(tex(a[0]), `${a[0]}|${a[1]}`, a[6]?.byteLength ?? 0); });
  wrap('bufferData', ([t, d]) => { put(bound.get(`b${t}`), 'all', typeof d === 'number' ? d : d?.byteLength ?? 0); });
  wrap('renderbufferStorage', ([, f, w, h]) => { put(bound.get('r'), 'all', w * h * size(f)); });
  wrap('renderbufferStorageMultisample', ([, n, f, w, h]) => { put(bound.get('r'), 'all', w * h * size(f) * Math.max(1, n)); });
  for (const n of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(n, ([o]) => { held.delete(o); });
  window.held = () => { const sum = { WebGLTexture: 0, WebGLBuffer: 0, WebGLRenderbuffer: 0 }; for (const [o, m] of held) for (const b of m.values()) sum[o.constructor.name] += b; return sum; };
}
async function weigh() {
  const { map, renderer, scene, cam } = window, gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'), z = map.zones, rows = [];
  const frame = { calls: 0, tris: 0 }, waiting = [], times = [], view = window.view;
  const NAMES = ['forest', 'structures', 'houses', 'grass', 'undergrowth'], groups = Object.fromEntries(NAMES.map((k) => [k, view[k].group])), parts = Object.fromEntries([...NAMES, 'terrain', 'rest'].map((k) => [k, { tris: 0, calls: 0, gpu: 0 }]));
  scene.traverse((o) => { if (o.name === 'terrain') groups.terrain = o.parent; });
  const owners = new Map(), owner = (o) => { let k = owners.get(o); if (!k) { let p = o; while (p && !Object.values(groups).includes(p)) p = p.parent; owners.set(o, (k = p ? Object.keys(groups).find((n) => groups[n] === p) : 'rest')); } return k; };
  const direct = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (c, s, g, m, o, x) { const { calls, triangles } = renderer.info.render; direct.call(this, c, s, g, m, o, x); if (times.on) { const p = parts[owner(o)]; p.calls += renderer.info.render.calls - calls; p.tris += renderer.info.render.triangles - triangles; } };
  let query = null, watch = null;
  const reset = renderer.info.reset.bind(renderer.info), render = renderer.render.bind(renderer);
  renderer.info.reset = () => {
    Object.assign(frame, { calls: renderer.info.render.calls, tris: renderer.info.render.triangles });
    watch?.();
    reset();
    if (ext && !query && times.on) { query = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, query); }
  };
  renderer.render = (s, c) => { render(s, c); if (query && s === scene && !renderer.getRenderTarget()) { gl.endQuery(ext.TIME_ELAPSED_EXT); waiting.push(query); query = null; } };
  const frames = (n, f = () => {}) => new Promise((done) => { watch = () => { f(); if (--n <= 0) { watch = null; done(); } }; });
  const look = (x, zz, h, tx, tz, pitch) => [x, h, zz, Math.atan2(x - tx, zz - tz) * 180 / Math.PI, pitch];
  const spawn = (t) => map.spawns[t].ground[0], [t1, t2] = Object.keys(map.spawns), mid = z[1];
  const places = [look(spawn(t1).x, spawn(t1).z, 2.6, mid.x, mid.z, -1), look(spawn(t2).x, spawn(t2).z, 2.6, mid.x, mid.z, -1), ...z.map((p, i) => { const q = z[(i + 1) % z.length]; return look(p.x, p.z, 3, q.x, q.z, -2); }), look(mid.x, mid.z, 28, z[0].x, z[0].z, -12)];
  const sample = async (n) => {
    const calls = [], tris = [];
    times.length = 0; times.on = true;
    await frames(n, () => { calls.push(frame.calls); tris.push(frame.tris); });
    times.on = false;
    for (let i = 0; i < 40 && waiting.length; i++) { await frames(1); while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) { times.push(gl.getQueryParameter(waiting[0], gl.QUERY_RESULT) / 1e6); gl.deleteQuery(waiting.shift()); } }
    const mean = (v) => v.reduce((x, y) => x + y, 0) / v.length, sorted = [...times].sort((x, y) => x - y);
    return { calls: Math.round(mean(calls)), tris: Math.round(mean(tris)), gpu: +(sorted[0] ?? 0).toFixed(3), gpuMid: +(sorted[sorted.length >> 1] ?? 0).toFixed(3) };
  };
  for (const c of places) {
    cam.splice(0, 5, ...c);
    await frames(14);
    rows.push({ at: c.map((v) => +v.toFixed(1)), ...await sample(16) });
  }
  for (const p of Object.values(parts)) { p.calls /= 16 * places.length; p.tris /= 16 * places.length; }
  renderer.renderBufferDirect = direct;
  for (const k in groups) {
    const shown = [];
    for (let i = 0; i < 2; i++) { groups[k].visible = !i; await frames(4); shown.push((await sample(10)).gpu); }
    groups[k].visible = true;
    parts[k].gpu = shown[0] - shown[1];
  }
  for (const g of Object.values(groups)) g.visible = false;
  await frames(4);
  parts.rest.gpu = (await sample(10)).gpu;
  for (const g of Object.values(groups)) g.visible = true;
  const m = window.held(), mb = (b) => +(b / 2 ** 20).toFixed(1);
  return { places: rows, parts, megabytes: mb(m.WebGLTexture + m.WebGLBuffer), textures: mb(m.WebGLTexture), buffers: mb(m.WebGLBuffer), props: map.props.length, stats: window.view.stats };
}

const vites = [];
process.on('exit', () => { for (const v of vites) v.kill(); });
for (const { root: cwd, port: p, base } of builds) {
  const up = () => fetch(base).then(() => true, () => false);
  if (await up()) throw new Error(`port ${p} is taken`);
  vites.push(spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(p), '--strictPort'], { cwd, stdio: 'ignore', windowsHide: true }));
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
}
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
await slot('browser', 2);
const browser = await puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 240000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--force_high_performance_gpu', '--autoplay-policy=no-user-gesture-required'] });
let errors = 0;
for (const id of maps) for (const { base, all, root: from } of errors ? [] : builds) {
  const page = await browser.newPage(), t = Date.now();
  await page.setViewport({ width: 1600, height: 900 });
  await page.evaluateOnNewDocument(tally);
  const broken = new Promise((ok) => page.on('pageerror', (e) => { errors++; console.log('PAGE ERROR', id, e.stack ?? e.message); ok(true); }));
  await page.goto(`${base}/lab.html?bench=props&scene=map&map=${id}&weather=clear&q=high`, { waitUntil: 'load', timeout: 60000 });
  if (await Promise.race([broken, page.waitForFunction('window.ready === true && window.view', { timeout: 120000 }).then(() => false)])) break;
  const loaded = Date.now() - t;
  all[id] = { ...await page.evaluate(weigh), loaded };
  console.log(id, from, JSON.stringify(all[id]));
  await page.close();
}
await browser.close();
for (const b of builds) writeFileSync(b.out, JSON.stringify(b.all, null, 1));
process.exit(errors ? 1 : 0);
