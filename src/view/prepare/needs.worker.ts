const PARALLEL = 24, queue: string[] = [];
let busy = 0;
async function work() {
  busy++;
  for (let url = queue.shift(); url; url = queue.shift()) try { await (await fetch(url, { priority: 'low' })).arrayBuffer(); } catch { } finally { postMessage(1); }
  busy--;
}
onmessage = (e: MessageEvent<string[]>) => {
  queue.push(...e.data);
  while (busy < PARALLEL && busy < queue.length + busy) void work();
};
