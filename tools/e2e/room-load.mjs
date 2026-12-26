// Cost of one room full of bots, or of one with a single person in it: node tools/e2e/room-load.mjs <map> <era> [seconds] [people]
import { Room } from '../../server/room.ts';
import { BUILT, madeMaps } from '../made-maps.ts';

madeMaps();
process.env.MAPS_FOLDER = BUILT;

const [map = 'city', era = 'modern', seconds = '90', people = '1'] = process.argv.slice(2);
let bytes = 0;
const room = new Room({ id: 'load', name: 'Load', official: true, private: false, era, max: 20, bots: 'mixed', map, first: map, origin: null, warmupS: 0, durationS: 1e6, tickets: 1e6 }, { send: (c, d) => { bytes += d.length * c.length; }, drop() {}, info() {} });
for (let i = 1; i <= Number(people); i++) room.join(i, `P${i}`, null, 40, `ip${i}`);
while (!room.sim) await new Promise((r) => setTimeout(r, 5));
for (let i = 1; i <= Number(people); i++) room.message(i, { t: 'ready', match: 1, map: room.sim.map.print });
const ms = [], from = performance.now(), SKIP = 600;
let busy = process.cpuUsage();
for (let n = 0; n < Number(seconds) * 60; n++) {
  if (n === SKIP) busy = process.cpuUsage();
  const t = performance.now();
  room.tick(from + n * (1000 / 60));
  ms.push(performance.now() - t);
}
const spent = process.cpuUsage(busy), late = ms.slice(SKIP), sorted = [...late].sort((a, b) => a - b), at = (p) => sorted[Math.floor(sorted.length * p)].toFixed(2), m = process.memoryUsage();
console.log(`${map} ${era}: processor ${((spent.user + spent.system) / 1000 / late.length).toFixed(2)} ms a tick; mean ${(late.reduce((a, b) => a + b, 0) / late.length).toFixed(2)} ms, p50 ${at(0.5)}, p99 ${at(0.99)}, max ${sorted.at(-1).toFixed(1)}; ${room.sim.world.vehicles.size} vehicles; ${(bytes / Number(seconds) / 1024 / Number(people)).toFixed(1)} KB/s a person; rss ${Math.round(m.rss / 1048576)} MB, heap ${Math.round(m.heapUsed / 1048576)} MB, buffers ${Math.round(m.arrayBuffers / 1048576)} MB`);
