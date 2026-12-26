import { createHash, createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { Bucket } from '../limits.ts';

const COOKIE = 'dpoint_stats', DAYS = 30;
const FREE_TRIES = 3, WAIT_MAX_S = 300, FORGET_MS = 3_600_000, KNOWN_MAX = 5000;
const digest = (s: string): Buffer => createHash('sha256').update(s).digest();

export class Door {
  private readonly password: Buffer;
  private readonly key: Buffer;
  private readonly wrong = new Map<string, { times: number; until: number; at: number }>();
  private readonly guesses = new Bucket(0.5, 60);

  constructor(password: string) { this.password = digest(password); this.key = scryptSync(password, 'dpoint-stats', 32); }

  enter(password: string, address: string, now = Date.now()): { ok: true; cookie: string } | { ok: false; waitS: number; tried: boolean } {
    const w = this.wrong.get(address);
    if (w && now < w.until) return { ok: false, waitS: Math.ceil((w.until - now) / 1000), tried: false };
    if (!this.guesses.take()) return { ok: false, waitS: 30, tried: false };
    if (timingSafeEqual(digest(password), this.password)) {
      this.wrong.delete(address);
      const until = String(now + DAYS * 86_400_000);
      return { ok: true, cookie: this.cookie(`${until}.${this.sign(until)}`, DAYS * 86_400) };
    }
    if (this.wrong.size >= KNOWN_MAX) for (const [a, x] of this.wrong) if (now - x.at > FORGET_MS || this.wrong.size > KNOWN_MAX) this.wrong.delete(a);
    const times = w && now - w.at < FORGET_MS ? w.times + 1 : 1, waitS = times < FREE_TRIES ? 0 : Math.min(WAIT_MAX_S, 2 ** (times - FREE_TRIES + 1));
    this.wrong.set(address, { times, until: now + waitS * 1000, at: now });
    return { ok: false, waitS, tried: true };
  }
  signedIn(req: IncomingMessage, now = Date.now()) {
    for (const part of (req.headers.cookie ?? '').split(';')) {
      const [name, value = ''] = part.trim().split('='), [until = '', mark = ''] = value.split('.');
      if (name !== COOKIE || !/^\d{13}$/.test(until) || Number(until) < now) continue;
      if (timingSafeEqual(digest(mark), digest(this.sign(until)))) return true;
    }
    return false;
  }
  get farewell(): string { return this.cookie('', 0); }
  private sign(until: string) { return createHmac('sha256', this.key).update(until).digest('base64url'); }
  private cookie(value: string, seconds: number) { return `${COOKIE}=${value}; Path=/stats; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`; }
}
