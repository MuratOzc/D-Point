// node tools/voice/air.mjs <in dir> <out dir> [far 0..1]   Sends every WAV of a folder through the game's own radio set (src/sound/radio/set.ts) in an invisible, silent browser and writes 48 kHz WAVs of the same names. PORT=5491
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

const [from, to, far = '0.3'] = process.argv.slice(2), files = readdirSync(from).filter((f) => f.endsWith('.wav')), port = process.env.PORT ?? '5491';
mkdirSync(to, { recursive: true });
function wav(pcm, rate) {
  const b = Buffer.alloc(44 + pcm.length);
  b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(pcm.length, 40);
  pcm.copy(b, 44);
  return b;
}
const desk = createServer((q, r) => {
  const f = files[Number(q.url.slice(1))];
  r.setHeader('Access-Control-Allow-Origin', '*');
  if (!f) { r.writeHead(404).end(); return; }
  if (q.method !== 'POST') { r.end(readFileSync(join(from, f))); return; }
  const parts = [];
  q.on('data', (d) => parts.push(d)).on('end', () => { writeFileSync(join(to, f), wav(Buffer.concat(parts), 48000)); r.end(); });
}).listen(0, '127.0.0.1');
await new Promise((r) => desk.once('listening', r));
const js = `const {RadioSet}=await import('/src/sound/radio/set.ts'), at='http://127.0.0.1:${desk.address().port}/'; let n=0;
for(let i=0;i<${files.length};i++){ const raw=await (await fetch(at+i)).arrayBuffer(), probe=new OfflineAudioContext(1,1,48000), clip=await probe.decodeAudioData(raw), ctx=new OfflineAudioContext(1,Math.ceil((clip.duration+0.35)*48000),48000);
new RadioSet(ctx,ctx.destination).speak(clip,${Number(far)}); const out=await ctx.startRendering(); await fetch(at+i,{method:'POST',body:out.getChannelData(0)}); n++; } return n;`;
const code = await new Promise((done) => spawn(process.execPath, ['tools/shot.mjs', '/lab.html?bench=audio&norender=1', join(to, '.page.png'), '--port', port, '--wait', '0', '--size', '320x200', '--eval', js.replace(/\n/g, ' ')], { stdio: 'inherit' }).on('close', done));
desk.close();
process.exitCode = code;
