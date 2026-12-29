import type { VehicleState, WorldState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { OfferWire } from '../../net/protocol.ts';
import { named, smallFirst, t } from '../../words/index.ts';

const NAMED = 2, AT_SITE_M = 90;
const metres = (m: number) => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
export const nearestSite = <T extends { x: number; z: number }>(zones: readonly T[], at: { x: number; z: number }): T => zones.reduce((a, b) => (Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a));
export function condition(v: VehicleState, def: VehicleDef): { tone: 'fine' | 'worn' | 'bad'; text: string } {
  const b = t().deploy.bot;
  const out = [...def.modules.flatMap((m, i) => (v.modules[i].hp <= 0 ? [b.broken(named(m.name))] : [])), ...def.crew.flatMap((c, i) => (v.crew[i].hp <= 0 ? [b.out(named(c.name))] : []))].map((s, i) => (i ? smallFirst(s) : s));
  if (v.fire > 0) return { tone: 'bad', text: [b.onFire, ...out.slice(0, 1)].join(', ') };
  if (out.length) return { tone: 'bad', text: `${out.slice(0, NAMED).join(', ')}${out.length > NAMED ? `, ${b.more(out.length - NAMED)}` : ''}` };
  return [...v.modules, ...v.crew].some((p) => p.hp < p.max * 0.95) ? { tone: 'worn', text: b.damaged } : { tone: 'fine', text: b.undamaged };
}
export function doing(v: VehicleState, def: VehicleDef, o: OfferWire, w: Pick<WorldState, 'zones'>, ground: number): string {
  const b = t().deploy.bot, off = (z: { x: number; z: number }) => Math.hypot(z.x - v.pos.x, z.z - v.pos.z), near = w.zones.reduce((a, z) => (off(z) < off(a) ? z : a)), goal = w.zones.find((z) => z.id === o.site) ?? near;
  const at = off(near) < AT_SITE_M ? b.atSite(near.id) : b.fromSite(metres(off(near)), near.id);
  const high = def.kind === 'air' && !v.grounded ? b.up(metres(v.pos.y - ground)) : at;
  switch (o.task) {
    case 'fight': return b.fight(high);
    case 'attack': return off(goal) < AT_SITE_M ? b.taking(goal.id) : b.heading(goal.id, metres(off(goal)));
    case 'hold': return off(goal) < AT_SITE_M ? b.holding(goal.id) : b.guarding(goal.id, metres(off(goal)));
    case 'repair': return b.repairing(at);
    case 'resupply': return b.resupplying(at);
    case 'patrol': return b.patrol(high);
    case 'strike': return b.strike(high);
    case 'home': return b.home;
  }
}
