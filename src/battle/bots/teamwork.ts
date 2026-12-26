import type { VehicleState, WorldState } from '../../core/types/state.ts';
import { getDef } from '../../content/index.ts';
import { arcOf, flatDist } from './context.ts';
import { give, type Crew, type Step, type View } from './orders.ts';
import type { Pt, Ways } from './ways.ts';
import { worthOf } from './worth.ts';

export interface Field {
  world: WorldState;
  away: Pt[];
  ways: Ways;
  known: () => Iterable<{ id: number; x: number; z: number; t: number }>;
  fireOn: ReadonlyMap<number, { by: number; t: number }>;
  friends: () => readonly VehicleState[];
}
const craft = (c: Crew) => c.craft ?? 0.65;
const mobile = (c: Crew) => !arcOf(c.def) && !c.def.airscrew && craft(c) > 0.45;

interface Raid { site: number; side: Crew; post: Pt; front: Crew[]; since: number; wait: number; go: number; }
const GATHER_S = 34, PUSH_S = 40, AGAIN_S = 25, REACH_M = 750;
const sneak = (c: Crew) => (c.nature?.cunning ?? 0.5) + worthOf(c.def).pace / 12 - worthOf(c.def).hard * 0.4;

export function raid(f: Field): Step {
  const raids: (Raid | undefined)[] = [], next: number[] = [];
  const near = (v: View, site: number, c: Crew) => { const s = v.sites[site].z, d = flatDist(c.v.pos, s); return mobile(c) && d < REACH_M && d > s.radius; };
  const plan = (v: View, site: number): Raid | null => {
    const s = v.sites[site], waiting = v.crews.filter((c) => !v.free.has(c) && c.order?.site === site && c.order.wait && near(v, site, c)), spare = [...v.free].filter((c) => near(v, site, c)), all = [...waiting, ...spare];
    if (s.foes < 1 || (s.mine && !s.pressed) || all.length < 2) return null;
    const side = [...(spare.length ? spare : waiting)].sort((a, b) => sneak(b) - sneak(a))[0], front = all.filter((c) => c !== side).slice(0, 4);
    const cx = front.reduce((x, c) => x + c.v.pos.x, 0) / front.length - s.z.x, cz = front.reduce((x, c) => x + c.v.pos.z, 0) / front.length - s.z.z, l = Math.hypot(cx, cz) || 1;
    const lean = Math.sign((side.v.pos.x - s.z.x) * cz - (side.v.pos.z - s.z.z) * cx) || 1, r = s.z.radius + 170;
    return { site, front, side, post: { x: s.z.x + (cz / l) * r * lean, z: s.z.z - (cx / l) * r * lean }, since: f.world.time, wait: Math.min(GATHER_S, (flatDist(side.v.pos, s.z) / worthOf(side.def).pace) * 0.6), go: 0 };
  };
  return (v) => {
    const { time } = f.world;
    if (v.few) return;
    v.sites.forEach((s, site) => {
      let now = raids[site];
      if (now) {
        now.front = now.front.filter((c) => c.v.alive && v.crews.includes(c));
        if (!now.front.length || (!now.side.v.alive && !now.go) || (s.mine && !s.pressed) || (now.go && time - now.go > PUSH_S)) { raids[site] = undefined; next[site] = time + AGAIN_S; now = undefined; }
      }
      if (!now && time >= (next[site] ?? 45)) {
        next[site] = time + 6;
        const fresh = plan(v, site);
        if (fresh) now = raids[site] = fresh;
      }
      if (!now) return;
      if (!now.go && (time - now.since > now.wait || flatDist(now.side.v.pos, now.post) < 90)) now.go = time;
      for (const c of [now.side, ...now.front]) {
        const spare = v.free.has(c);
        if (!spare && c.order?.site !== site) continue;
        if (now.go) { if (spare) give(v, c, site, 'take'); c.order!.wait = false; c.order!.raid = 'go'; } else if (c === now.side) { if (spare) give(v, c, site, 'take'); c.order!.wait = false; c.order!.at = now.post; c.order!.raid = 'side'; } else { if (spare) give(v, c, site, 'cover'); c.order!.raid = 'front'; }
      }
    });
  };
}

interface Feint { crews: Crew[]; site: number; posts: Map<Crew, Pt>; until: number; }
const SHOW_S = 48, FEINT_AGAIN_S = 85, FORCE = 3;

export function feint(f: Field): Step {
  let now: Feint | null = null, next = 0;
  return (v) => {
    const { time } = f.world;
    if (v.few || v.crews.length < 6) return;
    if (now) {
      now.crews = now.crews.filter((c) => c.v.alive && v.free.has(c));
      if (!now.crews.length || time > now.until || v.sites[now.site]!.mine) { now = null; next = time + FEINT_AGAIN_S; }
    }
    if (!now && time >= next) {
      next = time + 10;
      const main = v.sites.findIndex((s) => !s.mine && s.takers >= FORCE), site = v.sites.reduce((b, s, i) => (i !== main && !s.mine && (b < 0 || s.takers < v.sites[b].takers) ? i : b), -1);
      if (main < 0 || site < 0) return;
      const z = v.sites[site].z, crews = [...v.free].filter((c) => mobile(c) && flatDist(c.v.pos, z) < 950).sort((a, b) => sneak(b) + worthOf(b.def).pace / 10 - sneak(a) - worthOf(a.def).pace / 10).slice(0, 2);
      if (!crews.length) return;
      const posts = new Map(crews.map((c, i): [Crew, Pt] => { const a = Math.atan2(c.v.pos.x - z.x, c.v.pos.z - z.z) + (i ? 0.5 : -0.3), r = z.radius + 140; return [c, { x: z.x + Math.sin(a) * r, z: z.z + Math.cos(a) * r }]; }));
      now = { crews, site, posts, until: time + SHOW_S + Math.max(...crews.map((c) => flatDist(c.v.pos, z) / worthOf(c.def).pace)) };
    }
    if (now) for (const c of now.crews) { give(v, c, now.site, 'cover'); c.order!.at = now.posts.get(c)!; c.order!.raid = 'feint'; }
  };
}

interface Hunt { c: Crew; at: Pt; prey: number; until: number; }
const TRIP_S = 100, REST_S = 90, CAMP_M = 450;

export function hunt(f: Field): Step {
  let out: Hunt[] = [];
  const rested = new Map<Crew, number>();
  const taste = (c: Crew) => (c.nature ? c.nature.cunning * 0.5 + c.nature.daring * 0.4 + c.nature.patience * 0.2 - c.nature.greed * 0.4 : 0.3) + worthOf(c.def).pace / 14;
  const aim = (c: Crew, v: View): Omit<Hunt, 'c'> | null => {
    const { time, vehicles } = f.world, planes = [...vehicles.values()].some((x) => x.alive && x.team === c.v.team && getDef(x.defId).kind === 'air');
    let best: Omit<Hunt, 'c'> | null = null, top = 0.4;
    for (const s of f.known()) {
      const e = vehicles.get(s.id), d = flatDist(s, c.v.pos);
      if (!e || d > 1100 || f.away.some((h) => flatDist(h, s) < CAMP_M) || v.sites.some((z) => flatDist(z.z, s) < z.z.radius * 2.5)) continue;
      const cls = getDef(e.defId).cls, score = 1.2 - d / 1000 + (cls === 'spaa' ? (planes ? 0.9 : 0.3) : 0) - (time - s.t) / 60, k = (c.nature?.hand ?? 1) * 0.9, a = Math.atan2(c.v.pos.x - s.x, c.v.pos.z - s.z) + k;
      if (score > top) { top = score; best = { at: { x: s.x + Math.sin(a) * 130, z: s.z + Math.cos(a) * 130 }, prey: s.id, until: time + TRIP_S }; }
    }
    if (best || !f.ways.ready || (c.nature?.patience ?? 0.5) < 0.35) return best;
    for (const n of f.ways.nodes) {
      const h = Math.min(...f.away.map((p) => flatDist(p, n))), d = flatDist(n, c.v.pos), z = Math.min(...v.sites.map((s) => flatDist(s.z, n)));
      if (h < CAMP_M || h > CAMP_M + 260 || z < 220 || d > 900) continue;
      const score = n.hidden * 0.5 - d / 1500 + 0.9;
      if (score > top) { top = score; best = { at: n, prey: -1, until: time + TRIP_S * 1.3 }; }
    }
    return best;
  };
  return (v) => {
    const { time, vehicles } = f.world, most = v.few || v.lead < 0 || time < 70 || v.crews.length < 6 ? 0 : v.lead > 0 && v.crews.length > 7 ? 2 : 1;
    out = out.filter((h) => { const ok = h.c.v.alive && v.free.has(h.c) && time < h.until && v.lead >= 0 && (h.prey < 0 || !!vehicles.get(h.prey)?.alive); if (!ok) rested.set(h.c, time + REST_S); return ok; });
    if (out.length < most) {
      const c = [...v.free].filter((x) => mobile(x) && time > (rested.get(x) ?? 0) && taste(x) > 0.75).sort((a, b) => taste(b) - taste(a))[0], goal = c && !out.some((h) => h.c === c) ? aim(c, v) : null;
      if (goal) out.push({ c: c, ...goal }); else if (c) rested.set(c, time + 15);
    }
    for (const h of out) {
      const site = v.sites.reduce((b, s, i) => (flatDist(s.z, h.at) < flatDist(v.sites[b].z, h.at) ? i : b), 0);
      give(v, h.c, site, 'hunt');
      h.c.order!.at = h.at;
    }
  };
}

export function help(f: Field): Step {
  const busy = new Map<Crew, { friend: number; at: Pt; until: number }>();
  return (v) => {
    const { time } = f.world;
    if (v.few) return;
    for (const [c, b] of busy) if (time > b.until || !c.v.alive || !v.free.has(c)) busy.delete(c);
    const foes = new Map([...f.known()].map((s) => [s.id, s]));
    for (const m of f.friends()) {
      const shot = f.fireOn.get(m.id), s = shot && time - shot.t < 4 ? foes.get(shot.by) : undefined;
      if (!s || busy.size >= Math.ceil(v.crews.length / 6) || [...busy.values()].some((b) => b.friend === m.id)) continue;
      const c = [...v.free].filter((x) => x.v !== m && mobile(x) && !busy.has(x) && (x.nature?.loyal ?? 0.5) > (f.world.players.get(m.playerId)?.bot === false ? 0.15 : 0.45) && flatDist(x.v.pos, s) < 520 && time - (f.fireOn.get(x.v.id)?.t ?? -99) > 8).sort((a, b) => flatDist(a.v.pos, s) - flatDist(b.v.pos, s))[0];
      if (!c) continue;
      const a = Math.atan2(m.pos.x - s.x, m.pos.z - s.z), side = Math.sign(Math.sin(Math.atan2(c.v.pos.x - s.x, c.v.pos.z - s.z) - a)) || 1;
      busy.set(c, { friend: m.id, at: { x: s.x + Math.sin(a + side * 1.35) * 150, z: s.z + Math.cos(a + side * 1.35) * 150 }, until: time + 28 });
    }
    for (const [c, b] of busy) if (v.free.has(c)) {
      give(v, c, v.sites.reduce((n, s, i) => (flatDist(s.z, b.at) < flatDist(v.sites[n].z, b.at) ? i : n), 0), 'hunt');
      c.order!.at = b.at;
    }
  };
}
