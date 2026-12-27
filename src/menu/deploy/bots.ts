import type { VehicleState, WorldState } from '../../core/types/state.ts';
import type { VehicleDef } from '../../core/types/vehicles.ts';
import type { OfferWire } from '../../net/protocol.ts';

const NAMED = 2, AT_SITE_M = 90;
const metres = (m: number) => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(10, Math.round(m / 10) * 10)} m`);
export const nearestSite = <T extends { x: number; z: number }>(zones: readonly T[], at: { x: number; z: number }): T => zones.reduce((a, b) => (Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a));
export function condition(v: VehicleState, def: VehicleDef): { tone: 'fine' | 'worn' | 'bad'; text: string } {
  const out = [...def.modules.flatMap((m, i) => (v.modules[i].hp <= 0 ? [`${m.name} broken`] : [])), ...def.crew.flatMap((c, i) => (v.crew[i].hp <= 0 ? [`${c.name} out`] : []))].map((t, i) => (i ? t.charAt(0).toLowerCase() + t.slice(1) : t));
  if (v.fire > 0) return { tone: 'bad', text: ['On fire', ...out.slice(0, 1)].join(', ') };
  if (out.length) return { tone: 'bad', text: `${out.slice(0, NAMED).join(', ')}${out.length > NAMED ? `, ${out.length - NAMED} more` : ''}` };
  return [...v.modules, ...v.crew].some((p) => p.hp < p.max * 0.95) ? { tone: 'worn', text: 'Damaged, everything works' } : { tone: 'fine', text: 'Undamaged' };
}
export function doing(v: VehicleState, def: VehicleDef, o: OfferWire, w: Pick<WorldState, 'zones'>, ground: number): string {
  const off = (z: { x: number; z: number }) => Math.hypot(z.x - v.pos.x, z.z - v.pos.z), near = w.zones.reduce((a, b) => (off(b) < off(a) ? b : a)), goal = w.zones.find((z) => z.id === o.site) ?? near;
  const at = off(near) < AT_SITE_M ? `at ${near.id}` : `${metres(off(near))} from ${near.id}`;
  const high = def.kind === 'air' && !v.grounded ? `${metres(v.pos.y - ground)} up` : at;
  switch (o.task) {
    case 'fight': return `In a fight, ${high}`;
    case 'attack': return off(goal) < AT_SITE_M ? `Taking ${goal.id}` : `Heading for ${goal.id}, ${metres(off(goal))} to go`;
    case 'hold': return off(goal) < AT_SITE_M ? `Holding ${goal.id}` : `Guarding ${goal.id}, ${metres(off(goal))} away`;
    case 'repair': return `Repairing, ${at}`;
    case 'resupply': return `Fetching ammunition, ${at}`;
    case 'patrol': return `On patrol, ${high}`;
    case 'strike': return `Hunting tanks, ${high}`;
    case 'home': return 'Flying home';
  }
}
