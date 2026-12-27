import type { GameSession } from '../../battle/session.ts';

const SEEN_M = 450;
/** The own starts where the team has just seen an enemy close by. */
export function foesNear(session: Pick<GameSession, 'world' | 'map' | 'localPlayerId'>, notes: readonly { x: number; z: number; foe?: unknown }[]): number[] {
  const foes = notes.filter((n) => n.foe);
  return session.map.spawns[session.world.players.get(session.localPlayerId)?.team ?? 'blue'].ground.flatMap((s, i) => (foes.some((n) => Math.hypot(n.x - s.x, n.z - s.z) < SEEN_M) ? [i] : []));
}
