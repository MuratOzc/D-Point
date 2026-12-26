import type { IncomingMessage } from 'node:http';

export class Bucket {
  private level: number;
  private at = performance.now();
  private readonly rate: number;
  private readonly burst: number;
  constructor(rate: number, burst: number) { this.rate = rate; this.burst = this.level = burst; }
  take(n = 1) {
    const now = performance.now();
    this.level = Math.min(this.burst, this.level + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.level < n) return false;
    this.level -= n;
    return true;
  }
}

const PRIVATE = /^(::1$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|f[cd]|fe80:)/i;
const HEADER = process.env.IP_HEADER?.toLowerCase() ?? 'x-forwarded-for';
/** The player's address. The forwarding header counts only from a local proxy or tunnel, and of a list only the last entry: players can put anything before it. `shared` marks an address several players may sit behind. */
export function clientIp(req: IncomingMessage): { ip: string; shared: boolean } {
  const ip = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
  if (!PRIVATE.test(ip)) return { ip, shared: false };
  const via = String(req.headers[HEADER] ?? '').split(',').at(-1)!.trim().replace(/^::ffff:/, '');
  return { ip: via.slice(0, 64) || ip, shared: !via || /^(::1$|127\.)/.test(via) };
}
