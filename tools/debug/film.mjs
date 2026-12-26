import { spawn } from 'node:child_process';
import { suffix } from './images.mjs';

export async function film(stage, file, o) {
  const fps = Number(o.fps ?? 30), secs = Number(o.s ?? 5), ticks = 60 / fps, made = [];
  if (!/\.mp4$/i.test(file ?? '')) throw new Error('film <file.mp4>');
  if (!Number.isInteger(ticks) || !(secs > 0)) throw new Error('fps= is 60, 30, 20, 15, 12 or 10, and s= the seconds');
  for (const s of stage.sides) {
    const to = s.old ? suffix(stage.file(file), '-old') : stage.file(file);
    await s.page.bringToFront();
    await s.page.evaluate(() => window.debug.picture());
    const mpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', to], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    let why = '';
    mpeg.stderr.on('data', (d) => { why += d; });
    mpeg.stdin.on('error', () => {});
    const end = new Promise((ok, no) => { mpeg.once('error', no); mpeg.once('close', (code) => (code ? no(new Error(`ffmpeg: ${why.trim()}`)) : ok())); });
    end.catch(() => {});
    try {
      for (let i = 0; i < Math.round(secs * fps) && mpeg.exitCode === null; i++) {
        await s.page.evaluate((n) => window.debug.filmed(n), ticks);
        await stage.bare(s, o.hud);
        const frame = await s.page.screenshot({ type: 'jpeg', quality: 95 });
        if (!mpeg.stdin.write(frame)) await Promise.race([new Promise((r) => mpeg.stdin.once('drain', r)), end]);
      }
    } finally { mpeg.stdin.end(); }
    await end;
    made.push(to);
  }
  return made.join(' ');
}
