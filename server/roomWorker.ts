import { parentPort, workerData } from 'node:worker_threads';
import type { RoomOptions, ToRoom } from './roomTypes.ts';
import { runRoom } from './runner.ts';

const port = parentPort!;
const runner = runRoom(workerData as RoomOptions, (m) => {
  port.postMessage(m, m.k === 'out' ? m.list.flatMap(([, d]) => (typeof d === 'string' ? [] : [d.buffer])) : []);
});
port.on('message', (m: ToRoom) => runner.receive(m));
