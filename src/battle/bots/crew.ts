import type { Rng } from '../../core/math.ts';
import { getDef } from '../../content/index.ts';
import { botLook } from '../../content/looks.ts';
import { TICK, type MatchSim } from '../match/index.ts';
import type { BotBrain } from './brain.ts';

export interface Hand { brain: BotBrain; spawnAt: number; }
const THINK_EVERY = 3;

export function runHand(sim: MatchSim, h: Hand, turn: number, rng: Rng, taste: Rng): void {
  const w = sim.world, p = w.players.get(h.brain.playerId)!, v = p.vehicleId === null ? undefined : w.vehicles.get(p.vehicleId);
  if (!v?.alive) {
    if (w.phase === 'ended' || w.time < h.spawnAt) return;
    if (w.time < p.respawnAt) { h.spawnAt = p.respawnAt + rng.range(0.2, 5); return; }
    const pick = h.brain.chooseSpawn(sim);
    if (sim.spawn(p.id, pick.defId, { ...pick.opts, look: botLook(taste, getDef(pick.defId)) }) !== null) h.spawnAt = w.time + 1;
    return;
  }
  if (turn % THINK_EVERY) return;
  const { input, actions } = h.brain.think(sim, THINK_EVERY * TICK);
  sim.setInput(p.id, input);
  for (const a of actions) sim.act(p.id, a);
}
