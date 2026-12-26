const PARALLEL = 24, queue: string[] = [];
let busy = 0;
/** Only fills the cache of the browser. Read as a whole, every file would stay in memory until the next clean-up. */
async function pass(url: string) {
  const from = (await fetch(url, { priority: 'low' })).body?.getReader();
  while (from && !(await from.read()).done);
}
async function work() {
  busy++;
  for (let url = queue.shift(); url; url = queue.shift()) try { await pass(url); } catch { } finally { postMessage(1); }
  busy--;
}
onmessage = (e: MessageEvent<string[]>) => {
  queue.push(...e.data);
  while (busy < PARALLEL && busy < queue.length + busy) void work();
};
