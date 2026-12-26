import type { Spam } from '../../core/types/input.ts';

const LIMITS: Record<Spam, { burst: number; everyS: number }> = {
  chat: { burst: 5, everyS: 3 }, radio: { burst: 5, everyS: 3 }, mark: { burst: 3, everyS: 4 }, scout: { burst: 6, everyS: 3 },
  tow: { burst: 3, everyS: 8 }, bail: { burst: 2, everyS: 40 }, side: { burst: 3, everyS: 15 }, vote: { burst: 6, everyS: 3 },
  join: { burst: 6, everyS: 8 }, create: { burst: 3, everyS: 30 }, name: { burst: 4, everyS: 10 },
};
const TIMEOUTS_S = [5, 15, 30], AGAIN_S = 60;
const TWICE_S = 0.25, KEYS = new Set<Spam>(['chat', 'radio', 'mark', 'scout', 'tow', 'bail']);
interface Tally { left: number; at: number; until: number; step: number; }

export class Patience {
  private readonly all = new Map<Spam, Tally>();
  ask(what: Spam, now: number) {
    const { burst, everyS } = LIMITS[what], r = this.all.get(what) ?? { left: burst, at: -Infinity, until: -Infinity, step: 0 };
    this.all.set(what, r);
    if (now < r.until) return { ok: false, waitS: r.until - now };
    if (KEYS.has(what) && now - r.at < TWICE_S) return { ok: false, waitS: 0 };
    r.left = r.until > r.at ? burst - 1 : Math.min(burst, r.left + (now - r.at) / everyS) - 1;
    r.at = now;
    if (r.left >= 1) return { ok: true, waitS: 0 };
    r.step = now - r.until > AGAIN_S ? 0 : Math.min(r.step + 1, TIMEOUTS_S.length - 1);
    r.until = now + TIMEOUTS_S[r.step];
    return { ok: true, waitS: TIMEOUTS_S[r.step] };
  }
}
