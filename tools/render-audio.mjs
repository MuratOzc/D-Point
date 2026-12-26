// node tools/render-audio.mjs <out dir> [scene ...] [--port 5173]   Renders audio bench scenes offline to 16-bit WAV through tools/shot.mjs; measure them with tools/audio-synth/measure.py
import { spawn } from 'node:child_process';
import { closeSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), pi = args.indexOf('--port'), port = pi < 0 ? '5173' : args.splice(pi, 2)[1], [out = 'audio-render', ...only] = args;
/** Seconds of sound per browser: more would outlast the time shot.mjs gives one evaluation. */
const BATCH_S = 170;
mkdirSync(out, { recursive: true });

async function page(js) {
  const log = join(out, `.page-${process.pid}.txt`), fd = openSync(log, 'w');
  const code = await new Promise((done) => spawn(process.execPath, ['tools/shot.mjs', '/lab.html?bench=audio&norender=1', join(out, '.page.png'), '--port', port, '--wait', '0', '--size', '640x360', '--eval', js], { stdio: ['ignore', fd, 'inherit'], env: { ...process.env, STILL: '1' } }).on('close', done));
  closeSync(fd);
  const lines = readFileSync(log, 'utf8').split('\n'), found = lines.find((l) => l.startsWith('eval: '));
  for (const f of [log, join(out, '.page.png')]) rmSync(f, { force: true });
  for (const l of lines) if (l && !l.startsWith('eval: ') && !l.includes('.page.png')) console.log(l.slice(0, 600));
  if (code || !found) process.exitCode = 1;
  return found ? JSON.parse(found.slice(6)) : null;
}
function wav({ rate, left, right }) {
  const l = Buffer.from(left, 'base64'), r = Buffer.from(right, 'base64'), b = Buffer.alloc(44 + l.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + l.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(l.length * 2, 40);
  for (let i = 0; i < l.length; i += 2) { l.copy(b, 44 + i * 2, i, i + 2); r.copy(b, 46 + i * 2, i, i + 2); }
  return b;
}
const seconds = await page('return window.sceneSeconds;'), batches = [[]];
let sum = 0;
for (const name of only.length ? only : Object.keys(seconds ?? {})) {
  if (sum + seconds[name] > BATCH_S && batches.at(-1).length) { batches.push([]); sum = 0; }
  sum += seconds[name];
  batches.at(-1).push(name);
}
for (const names of batches) {
  const done = await page(`const out = {}; for (const n of ${JSON.stringify(names).replaceAll('"', "'")}) out[n] = await window.renderScene(n); return out;`);
  for (const [name, r] of Object.entries(done ?? {})) {
    writeFileSync(join(out, `${name}.wav`), wav(r));
    console.log(name.padEnd(18), `voices ${r.peakVoices}  loops ${r.peakLoops}  dropped ${r.stats.dropped}  stolen ${r.stats.stolen}  update ${r.ms.toFixed(3)} ms`);
  }
}
