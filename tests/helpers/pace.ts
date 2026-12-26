const SIDE = 1024, ROUNDS = 24;

const spent = (from: NodeJS.CpuUsage) => { const t = process.cpuUsage(from); return (t.user + t.system) / 1000; };

function yardstick(): number {
  const from = process.cpuUsage(), a = new Float32Array(SIDE * SIDE), seen = new Map<number, number>();
  for (let r = 0; r < ROUNDS; r++) for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const o = j * SIDE + i, v = Math.sin(i * 0.013 + r) * Math.cos(j * 0.017) + Math.hypot(a[(o * 7919) % a.length], i - j) * 1e-3;
    a[o] = v;
    if (o % 64 === 0) seen.set(o % 4096, v);
  }
  if (!Number.isFinite(a[5]) || !seen.size) throw new Error('no yardstick');
  return spent(from);
}

export async function effort<T>(job: () => Promise<T>): Promise<{ made: T; units: number }> {
  const before = yardstick(), from = process.cpuUsage(), made = await job(), cost = spent(from);
  return { made, units: (2 * cost) / (before + yardstick()) };
}
export async function leastEffort(job: () => Promise<unknown>, enough: number): Promise<number> {
  let best = Infinity;
  for (let k = 0; k < 3 && best > enough; k++) best = Math.min(best, (await effort(job)).units);
  return best;
}
