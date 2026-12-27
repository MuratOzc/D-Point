import { gzipSync } from 'node:zlib';
import { PORT, PUBLIC_HOST, Player, TLS, check, note, sleep, tunnel } from '../kit.mjs';
import { mb } from './match.mjs';

export async function deliver(match) {
  const { step } = match;
  await step('compression, caching and a public address', async () => {
    const base = `http://127.0.0.1:${PORT}`, html = await (await fetch(base)).text(), js = /src="(\/assets\/[^"]+\.js)"/.exec(html)[1];
    const enc = async (accept) => { const r = await fetch(base + js, { headers: { 'accept-encoding': accept, host: PUBLIC_HOST } }), body = Buffer.from(await r.arrayBuffer()); return { enc: r.headers.get('content-encoding'), cache: r.headers.get('cache-control'), length: Number(r.headers.get('content-length')), body }; };
    const br = await enc('gzip, deflate, br'), gz = await enc('gzip'), raw = await enc('identity');
    check('brotli and gzip are served', br.enc === 'br' && gz.enc === 'gzip' && raw.enc === null, `script ${mb(raw.length)} raw, ${mb(gz.length)} gzip, ${mb(br.length)} brotli (${mb(gzipSync(raw.body).length)} by zlib default)`);
    check('hashed files are cached for good', /immutable/.test(br.cache));
    const t = tunnel();
    if (!t) { note('public address', 'openssl not found, skipped'); return; }
    const p = new Player('Tunnel');
    try {
      await p.open(`https://${PUBLIC_HOST}`, ['--ignore-certificate-errors', `--host-resolver-rules=MAP ${PUBLIC_HOST}:443 127.0.0.1:${TLS}`]);
      await p.goOnline();
      await p.join('Modern, 32 v 32');
      check('wss through a tunnel with a foreign Host header', (await p.state()).players.length === 1 && p.errors.length === 0, await p.eval(() => location.href));
      await p.deploy('Leo 2A7');
      const kinds = {};
      for (const r of p.requests) { const k = kinds[r.type] ??= [0, 0]; k[0]++; k[1] += r.bytes; }
      note('total download, menu to battle', `${mb(p.bytes)} in ${p.requests.length} files: ${Object.entries(kinds).map(([k, [n, z]]) => `${k} ${n} / ${mb(z)}`).join(', ')}`);
      note('load', `menu ${Math.round(p.menuMs)} ms, join ${(p.joinMs / 1000).toFixed(1)} s`);
      await sleep(1000);
      await p.shot('19-tunnel');
    } finally { await p.close(); t.close(); t.closeAllConnections(); }
  });
}
