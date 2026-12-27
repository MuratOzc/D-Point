/** What the six battles cost a server of their own on this computer: node tools/load.ts [one|all] */
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import type { BattleSize } from '../src/core/types/lobby.ts';
import type { RunningServer } from '../server/index.ts';

const SELF = fileURLToPath(import.meta.url), [what = 'all', port, ...rooms] = process.argv.slice(2), HELPERS = 7, LOOK_MS = 12_000;
const sleep = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

async function people() {
  const { Bot } = await import('../tests/helpers/netkit.ts'), { enlisted } = await import('../src/content/index.ts');
  await Promise.all(rooms.map(async (room, i) => {
    const [lobby, n] = room.split(':'), b = await new Bot(Number(port), `P${n}`).online();
    await b.join(lobby!);
    let t = i * 1.7, askAt = 0;
    b.onFrame = (dt) => {
      const s = b.session!, me = s.world.players.get(s.localPlayerId);
      t += dt;
      b.input.throttle = 1;
      b.input.steer = Math.sin(t * 0.4) * 0.5;
      b.input.aim.set(Math.sin(t * 0.3), 0.03, Math.cos(t * 0.3)).normalize();
      b.input.fire = Math.sin(t * 2) > 0;
      if (!me || b.me?.alive || t < askAt) return;
      askAt = t + 1;
      const can = enlisted(s.world, me.team).filter((d) => d.kind === 'ground' && d.cost <= me.sp), d = can[Math.floor(Math.random() * can.length)];
      if (d) s.spawn(d.id, { point: Math.floor(Math.random() * 3) });
    };
  }));
  process.send!('in');
  process.on('message', () => process.exit());
}

async function look(srv: RunningServer, title: string, seats: Record<string, number>) {
  const from = process.cpuUsage(), t0 = performance.now(), sent = srv.stats().bytesOut, before = new Map(srv.stats().lobbies.map((l) => [l.id, l.ticks]));
  await sleep(LOOK_MS);
  const s = (performance.now() - t0) / 1000, used = process.cpuUsage(from), all = srv.stats(), n = Object.values(seats).reduce((a, b) => a + b, 0);
  console.log(`\n${title}: ${((used.user + used.system) / 1e6 / s).toFixed(2)} cores, ${(process.memoryUsage.rss() / 2 ** 20).toFixed(0)} MB${n ? `, ${((all.bytesOut - sent) / 1024 / s / n).toFixed(1)} KB/s per player` : ''}`);
  for (const l of all.lobbies) if (before.has(l.id)) console.log(`  ${srv.manager.lobbies.get(l.id)!.name.padEnd(28)} ${l.players} people, ${l.vehicles} vehicles, step ${l.tickMs.toFixed(2)} ms, worst ${l.tickMaxMs.toFixed(1)}, ${((l.ticks - before.get(l.id)!) / s).toFixed(1)} steps/s`);
}

async function measure() {
  const { startServer } = await import('../server/index.ts'), srv = await startServer({ port: 0, always: what === 'all', warmupS: 4, quiet: true, perIpConnections: 1000, maxConnections: 1000 });
  const list = [...srv.manager.lobbies.values()].filter((l) => what === 'all' || l.id === 'official-1'), seats: Record<string, number> = Object.fromEntries(list.map((l) => [l.id, (l.size as BattleSize) * 2]));
  if (what === 'all') { await sleep(18_000); await look(srv, 'Bots only', {}); }
  const names = list.flatMap((l) => Array.from({ length: seats[l.id]! }, (_, i) => `${l.id}:${i}`)), kids = Array.from({ length: HELPERS }, (_, k) => fork(SELF, ['people', String(srv.port), ...names.filter((_, i) => i % HELPERS === k)], { windowsHide: true, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] }));
  await Promise.race([Promise.all(kids.map((k) => new Promise((ok) => { k.once('message', ok); }))), sleep(25_000).then(() => console.log('not everybody got in within 25 s'))]);
  await sleep(8000);
  await look(srv, 'Full of people', seats);
  for (const k of kids) k.kill();
  await srv.close();
  process.exit();
}
await (what === 'people' ? people() : measure());
