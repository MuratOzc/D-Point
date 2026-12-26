// node tools/voice/battle.ts [map] [era] [seed] [per side]   A whole battle of bots without picture or sound: what one of them hears on the radio, and when. Needs no voice files.
import { readFileSync } from 'node:fs';
import { Desk } from '../../src/sound/radio/desk.ts';
import { LINES, type LineId } from '../../src/sound/radio/lines.ts';
import { Watch } from '../../src/sound/radio/watch.ts';
import { Rng } from '../../src/core/math.ts';
import type { Era, MapId } from '../../src/core/types/ids.ts';
import { BOT_NAMES, BotBrain, runHand } from '../../src/battle/bots/index.ts';
import { MatchSim, TICK } from '../../src/battle/match/index.ts';
import { stakesFor } from '../../src/battle/match/size.ts';
import { createMap } from '../../src/world/map.ts';
import { planWeather } from '../../src/world/weather.ts';

const [mapId = 'valley', era = 'ww2', seedText = '7', side = '10'] = process.argv.slice(2), seed = Number(seedText), per = Number(side), ME = 'local';
const texts = new Map([...readFileSync(new URL('lines.py', import.meta.url), 'utf8').matchAll(/^ {4}"(\w+)": (\[.*\]),$/gm)].map((m) => [m[1] as LineId, JSON.parse(m[2]!) as string[]]));
const rng = new Rng(seed), taste = new Rng(seed + 1), pick = new Rng(seed + 2);
const map = await createMap(mapId as MapId, seed), sim = new MatchSim({ era: era as Era, map, weather: planWeather(map.climate, seed), seed, stakes: stakesFor(map.id, per, per) }), w = sim.world;
const hands = Array.from({ length: per * 2 }, (_, i) => {
  const id = i ? `bot${i}` : ME;
  sim.addPlayer(id, i ? BOT_NAMES[i % BOT_NAMES.length]! : 'Murat', i > 0, i % 2 ? 'red' : 'blue');
  return { brain: new BotBrain(id, 'regular', seed * 100 + i), spawnAt: rng.range(0.3, 6) };
});
const me = w.players.get(ME)!, desk = new Desk((l) => texts.get(l)!.map((_, i) => i), () => pick.next()), asked = new Map<LineId, number>(), said: { t: number; line: LineId; sec: number; busy: boolean }[] = [];
const watch = new Watch((l, s, now) => { asked.set(l, (asked.get(l) ?? 0) + 1); return desk.ask(l, s, now); });
const clock = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const shots: number[] = [];
let over = 0, fighting = 0, alive = 0;
const THICK = 3;
for (let n = 0; over < 8 && w.time < 1500; n++) {
  hands.forEach((h, i) => runHand(sim, h, n + i, rng, taste));
  sim.step(TICK);
  const now = w.time, own = me.vehicleId === null ? undefined : w.vehicles.get(me.vehicleId);
  for (const e of sim.drainEvents()) {
    watch.onEvent(e, w, ME, now);
    if (e.t === 'shot' && own?.alive && e.shell.caliberMm >= 37 && Math.hypot(e.pos[0] - own.pos.x, e.pos[2] - own.pos.z) < 700) shots.push(now);
  }
  watch.update(w, ME, now);
  while (shots.length && now - shots[0]! > 30) shots.shift();
  if (own?.alive) { alive += TICK; if (shots.length >= THICK) fighting += TICK; }
  const s = desk.next(now);
  if (s) {
    const text = texts.get(s.line)![s.version]!, sec = 0.45 + text.length * 0.062;
    desk.started(now + sec);
    said.push({ t: now, line: s.line, sec, busy: !!own?.alive && shots.length >= THICK });
    console.log(clock(now).padStart(6), `${s.speaker.part} ${s.speaker.voice}`.padEnd(8), s.speaker.far.toFixed(1), text);
  }
  if (w.phase === 'ended') over += TICK;
}
const gaps = (l: typeof said): string => { const g = l.slice(1).map((x, i) => x.t - l[i]!.t - l[i]!.sec).sort((a, b) => a - b); return g.length ? `${g[Math.floor(g.length * 0.1)]!.toFixed(0)} / ${g[Math.floor(g.length / 2)]!.toFixed(0)} / ${g[Math.floor(g.length * 0.9)]!.toFixed(0)} s` : '-'; };
const by = (rank: (r: number) => boolean): number => said.filter((s) => rank(LINES[s.line].rank)).length;
console.log(`\n${mapId} ${era} ${seed}: ${clock(w.time)}, winner ${w.winner}, ${said.length} lines, one every ${(w.time / said.length).toFixed(0)} s, speaking ${((said.reduce((a, s) => a + s.sec, 0) / w.time) * 100).toFixed(1)} % of the time`);
console.log(`silence between lines (10 % / middle / 90 %): ${gaps(said)}; alive ${clock(alive)}, in the thick of it ${clock(fighting)} with one line every ${(fighting / Math.max(1, said.filter((s) => s.busy).length)).toFixed(0)} s; urgent ${by((r) => r >= 74)}, news ${by((r) => r >= 54 && r < 74)}, rest ${by((r) => r < 54)}`);
console.log('said:', [...said.reduce((m, s) => m.set(s.line, (m.get(s.line) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
console.log('wanted, never said:', [...asked.keys()].filter((k) => !said.some((s) => s.line === k)).join(', ') || '-');
