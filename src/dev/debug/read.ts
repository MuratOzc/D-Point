import { DEG } from '../../core/math.ts';
import type { VehicleState } from '../../core/types/state.ts';
import type { AirDef } from '../../core/types/vehicles.ts';
import { getDef, roster } from '../../content/index.ts';
import { DECALS } from '../../content/looks.ts';
import { PAINTS } from '../../content/paints.ts';
import { store } from '../../play/store.ts';
import { TICK } from '../../battle/match/index.ts';
import type { SoloSession } from '../../battle/solo.ts';
import type { BotBrain } from '../../battle/bots/index.ts';
import { MAPS } from '../../world/maps/list.ts';
import { weatherKinds } from '../../world/weather.ts';
import { type Opts, type Orders, n1, need, num, yawOf } from './args.ts';
import type { Shown } from './boxes.ts';
import type { Bots } from './bots.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';

const PRESS = 'button, a[href], input, select, summary, [role="button"], [role="tab"]', GLIDE = Math.tan(4 * DEG), MOST = 90;
const plain = (e: Element) => ((e as HTMLElement).innerText || (e as HTMLElement).ariaLabel || '').replace(/\s+/g, ' ').trim();
const seen = (e: Element) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }); };

/** What is on the screen and in the battle, as short lines of text. */
export class Read {
  private readonly held: Held;
  private readonly places: Places;
  private readonly bots: Bots;

  constructor(held: Held, places: Places, bots: Bots) { this.held = held; this.places = places; this.bots = bots; }

  /** Every text the battle display draws, with its box in pixels of the page. */
  drawn(): Shown[] {
    const { game } = this.held, list: Shown[] = [];
    if (store.get().screen !== 'battle' || !this.held.clock.held) return list;
    const pen = game.hudOverlay['pen'], text = pen.text.bind(pen), dark = this.held.dark;
    pen.text = (s, x, y, size, color, align = -1, face = 'text', halo = 3) => {
      const m = pen.c.getTransform(), k = pen.dpr;
      if (pen.c.globalAlpha > 0.1 && s && Math.abs(m.b) + Math.abs(m.c) < 0.01) {
        const w = pen.width(s, size, face), px = Math.max(11, size * pen.k), left = x - (align < 0 ? 0 : align > 0 ? w : w / 2), top = y - px * 0.74;
        list.push({ text: s, x: (m.a * left + m.e) / k, y: (m.d * top + m.f) / k, w: (w * m.a) / k, h: (px * 0.76 * m.d) / k, size: px });
      }
      text(s, x, y, size, color, align, face, halo);
    };
    this.held.dark = false;
    try { this.held.step(0); } finally { this.held.dark = dark; delete (pen as { text?: unknown }).text; }
    return list;
  }
  private page(): string[] {
    const root = document.querySelector('#root'), out: string[] = [];
    if (!root) return out;
    for (const e of root.querySelectorAll<HTMLElement>(`${PRESS}, h1, h2, h3, p, li, dt, dd, th, td, small, b, span`)) {
      const press = e.matches(PRESS), own = [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim());
      if (!seen(e) || (!press && (!own || e.closest(PRESS)))) continue;
      const box = e instanceof HTMLInputElement ? e.closest('label') ?? e : e, r = box.getBoundingClientRect(), field = e instanceof HTMLInputElement || e instanceof HTMLSelectElement ? e : null;
      const on = e.matches('.on, [aria-pressed="true"], [aria-selected="true"], :checked'), state = [on && 'on', e.matches(':disabled') && 'off', e === document.activeElement && 'marked', field && !/radio|checkbox/.test(field.type) && `is ${field.value}`].filter(Boolean).join(', ');
      out.push(`${`${Math.round(r.left)},${Math.round(r.top)}`.padEnd(9)} ${`${Math.round(r.width)}x${Math.round(r.height)}`.padEnd(8)} ${press ? '[' : ' '}${(plain(box) || e.tagName.toLowerCase()).slice(0, 90)}${press ? ']' : ''}${state ? ` (${state})` : ''}`);
    }
    return [...new Set(out)];
  }
  private brain(v: VehicleState): BotBrain | null { return this.bots.minds.get(v.playerId)?.brain ?? (this.held.solo['bots'] ?? []).find((b) => b.brain.playerId === v.playerId)?.brain ?? null; }
  private vehicles(): string[] {
    const s = this.held.solo as { rtt?: number; corrections?: number } & SoloSession, w = s.world, me = this.held.me, names = new Map([...this.places.names].map(([k, id]) => [id, k]));
    const net = s.rtt === undefined ? [] : [`${Math.round(s.rtt * 1000)} ms there and back, ${s.corrections} corrections of your own vehicle`];
    return net.concat([...w.vehicles.values()].map((v) => {
      const def = getDef(v.defId), hurt = def.modules.flatMap((m, i) => (v.modules[i]!.hp < v.modules[i]!.max * 0.5 ? [`${m.type}${v.modules[i]!.hp <= 0 ? ' gone' : ''}`] : [])), men = v.crew.filter((c) => c.hp <= 0).length, brain = this.brain(v), task = brain?.task, far = me && v !== me ? ` ${Math.round(v.pos.distanceTo(me.pos))} m off` : '';
      const plan = task ? `; wants to ${task.task}${task.site ? ` at ${task.site}` : ''}, ${Object.entries(brain!.debug).filter(([, x]) => x !== null && x !== undefined && x !== false && x !== 0 && typeof x !== 'object').slice(0, 7).map(([k, x]) => `${k} ${typeof x === 'number' ? n1(x) : String(x)}`).join(', ')}` : '';
      return `${v === me ? 'me' : names.get(v.id) ?? `#${v.id}`} ${v.defId} ${v.team}${v.alive ? '' : ` destroyed (${v.deathCause})`} at ${n1(v.pos.x)},${n1(v.pos.y)},${n1(v.pos.z)}@${Math.round(yawOf(v) / DEG)}${far}, ${n1(v.vel.length() * 3.6)} km/h${v.fire ? ', burns' : ''}${men ? `, ${men} men out` : ''}${hurt.length ? `, hurt: ${hurt.join(' ')}` : ''}${v.alive ? plan : ''}`;
    }));
  }
  read(what = 'screen'): string {
    const { screen, escOpen, toast, scoreboard } = store.get(), s = this.held.game.session, head = `${escOpen ? `${screen} with the pause menu` : screen}${scoreboard ? ' with the scores' : ''}, ${innerWidth}x${innerHeight}${toast ? `, message "${typeof toast === 'string' ? toast : JSON.stringify(toast)}"` : ''}`;
    if (what === 'vehicles') return `\n${this.vehicles().join('\n')}`;
    if (what !== 'screen') throw new Error('read screen|vehicles');
    const display = this.drawn().map((t) => `${`${Math.round(t.x)},${Math.round(t.y)}`.padEnd(9)} ${`${Math.round(t.w)}x${Math.round(t.h)}`.padEnd(8)}  ${t.text}`), page = this.page(), w = s?.world;
    const battle = w ? [`battle: ${w.phase}, ${n1(w.time)} s, ${this.held.game.station.view}, tickets ${Math.round(w.tickets.blue)}:${Math.round(w.tickets.red)}, ${w.zones.map((z) => `${z.id} ${z.owner ?? 'nobody'}`).join(', ')}`] : [];
    const lines = [...battle, ...(page.length ? ['page:', ...page] : []), ...(display.length ? ['display:', ...new Set(display)] : [])];
    return `${head}\n${lines.slice(0, MOST).join('\n')}${lines.length > MOST ? `\n... and ${lines.length - MOST} more` : ''}`;
  }
  private starts() { return (['blue', 'red'] as const).map((t) => { const s = this.held.map.spawns[t], at = (p: { x: number; z: number; yaw: number }) => `${Math.round(p.x)},${Math.round(p.z)}@${Math.round(p.yaw / DEG)}`; return `\nspawn:${t} ${s.ground.map((p, i) => `${i} at ${at(p)}`).join(', ')}; runway:${t} at ${at(s.airfield)}, ${Math.round(s.airfield.length)} m; planes come in at ${at(s.air)}`; }).join(''); }
  private names(kind = ''): unknown {
    const all: Record<string, () => unknown> = {
      vehicles: () => ['ww2', 'modern'].map((e) => `\n${e}: ${roster(e as 'ww2').map((d) => `${d.id} (${d.short})`).join(', ')}`).join(''), maps: () => MAPS.map((m) => `${m.id} (${m.name})`).join(', '), decals: () => DECALS.map((d) => d.id).join(' '), paints: () => PAINTS.map((p) => `${p.id} (${p.name})`).join(', '),
      weather: () => MAPS.map((m) => `\n${m.id}: ${weatherKinds(m.climate).join(' ')} golden dawn changing`).join(''), props: () => [...new Set(this.held.map.props.map((p) => p.kind))].sort().join(' '), sites: () => this.held.solo.world.zones.map((z) => `site:${z.id} at ${Math.round(z.x)},${Math.round(z.z)}, ${Math.round(z.radius)} m`).join('; '), spawns: () => this.starts(),
    };
    if (!kind) return `${Object.keys(all).join(' ')}\nmaps: ${String(all['maps']!())}${this.held.game.session ? `\nsites: ${String(all['sites']!())}${this.starts()}` : ''}`;
    return need(all[kind], `names ${Object.keys(all).join('|')}`)();
  }
  private async begin(): Promise<object> {
    const w = this.held.solo.world;
    if (w.phase === 'warmup') { w.clock = 0; await this.held.run(TICK * 2); }
    return { phase: w.phase };
  }
  private approach(o: Opts): object {
    const v = this.held.mine, def = getDef(v.defId), f = this.held.map.spawns[v.team].airfield, far = num(o.dist, 1800), x = f.x - Math.sin(f.yaw) * (f.length / 2 + far), z = f.z - Math.cos(f.yaw) * (f.length / 2 + far);
    if (def.kind !== 'air' || (def as AirDef).rotor) throw new Error('approach is for a plane: veh p51d');
    const y = this.held.map.height(f.x, f.z) + far * GLIDE + def.gearHeight;
    this.places.put(v, `${x},${Math.max(y, this.held.map.height(x, z) + 61)},${z}@${f.yaw / DEG}`, { kmh: o.kmh ?? '240' });
    v.gearDown = true;
    return { runwayM: far, highM: Math.round(v.pos.y - this.held.map.height(f.x, f.z)) };
  }

  readonly orders: Orders = {
    read: { opts: '', run: ([what]) => this.read(what) },
    names: { opts: '', run: (_, __, rest) => this.names(rest) },
    begin: { opts: '', run: () => this.begin() },
    approach: { opts: 'dist kmh', run: (_, o) => this.approach(o) },
    step: { opts: '', run: ([n = '1']) => this.held.run(num(n, 1) * TICK) },
  };
}
