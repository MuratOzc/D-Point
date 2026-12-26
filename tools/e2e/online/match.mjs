import { Player, check, slowLine, startServer } from '../kit.mjs';

export const LOBBY = 'Fox Company';
export const mb = (n) => `${(n / 1048576).toFixed(2)} MB`;

export async function openMatch() {
  const people = ['Ashdown', 'Birch', 'Corrigan', 'Dunmore'].map((n) => new Player(n)), [a, b, c, d] = people;
  return {
    people, a, b, c, d, server: await startServer('off'), line: slowLine(), lobbyId: '',
    all: (f) => Promise.all(people.map(f)),
    step: async (name, f) => { console.log(`\n# ${name}`); try { await f(); } catch (e) { check(name, false, e.message); await Promise.all(people.map((p, i) => p.page && p.shot(`fail-${name.replace(/\W+/g, '-')}-${i}`).catch(() => {}))); } },
  };
}

export async function castRoles(match) {
  const { people, a } = match, { players } = await a.state(), sideOf = (p) => players.find((x) => x.name === p.name).team;
  const foe = players.find((x) => x.team !== sideOf(a)).name;
  match.shooter = a;
  match.victim = people.find((p) => p.name === foe);
  match.rest = people.filter((p) => p !== match.shooter && p !== match.victim);
  [match.wing, match.ally] = match.rest;
}
