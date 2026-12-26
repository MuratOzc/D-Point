const at = (o, map, veh) => `map ${o.map ?? map} veh=${o.veh ?? veh} q=${o.q ?? 'low'}${o.weather ? ` weather=${o.weather}` : ''}`;
/** A situation is nothing but orders: `scene duel` gives them one after the other. */
export const SITUATIONS = {
  duel: { what: 'two tanks face each other at 80 m', orders: (o) => [at(o, 'valley', 'tiger1'), 'begin', `foe ${o.foe ?? 't34_85'} as=T1 at=me dist=${o.dist ?? 80} dir=front`] },
  wreck: { what: 'a burning tank 25 m off', orders: (o) => [at(o, 'valley', 'tiger1'), `foe ${o.foe ?? 't34_85'} as=T1 at=me dist=25 dir=front+15`, 'kill T1 fire', 'run 4'] },
  xray: { what: 'a hit with its X-ray view', orders: (o) => [at(o, 'city', 'tiger1'), `foe ${o.foe ?? 'panther_g'} as=T1 at=me dist=60 dir=front`, 'hit T1 by=me kill=1', 'run 1', 'xray T1 t=2'] },
  falling: { what: 'a plane shot down, still in the air', orders: (o) => [at(o, 'valley', 'tiger1'), `foe ${o.foe ?? 'bf109k'} as=T1 at=me dist=250 dir=front up=260`, 'kill T1 fire', 'run 1.5', 'cam T1 dist=30 dir=140 up=8'] },
  hover: { what: 'a helicopter that stands in the air', orders: (o) => [at(o, 'desert', 'ah64d'), 'run 2'] },
  capture: { what: 'you stand in a site and take it', orders: (o) => [at(o, 'valley', 'tiger1'), 'begin', 'put me site:1', 'run 4'] },
  landing: { what: 'a plane on its way down to its runway', orders: (o) => [at(o, 'valley', 'p51d'), 'approach', 'run 1'] },
  storm: { what: 'a thunderstorm at dusk', orders: (o) => [at({ ...o, weather: o.weather ?? 'storm@18.5' }, 'valley', 'tiger1'), 'run 2'] },
  dusk: { what: 'the darkest hour the game has', orders: (o) => [at({ ...o, weather: o.weather ?? 'clear@23' }, 'city', 'tiger1')] },
  lost: { what: 'your tank is destroyed, the menu after it', orders: (o) => [at(o, 'valley', 'tiger1'), 'begin', `foe ${o.foe ?? 't34_85'} as=T1 at=me dist=200 dir=front`, 'hit me by=T1 kill=1', 'run 16'] },
  ride: { what: 'you ride along with a teammate after a loss', orders: (o) => [at(o, 'valley', 'tiger1'), 'begin', 'friend t34_85 as=T1 at=me dist=60 dir=front+90', 'kill me', 'run 16', 'click Ride along', 'run 1'] },
  battle: { what: 'ten against ten, fifteen seconds in', orders: (o) => [`${at(o, 'valley', 'tiger1')} bots=${o.bots ?? 10} foes=${o.foes ?? 10}`, 'begin', 'run 15'] },
};
export function situation(name, o) {
  const s = SITUATIONS[name];
  if (!s) throw new Error(`no scene "${name}", only ${Object.keys(SITUATIONS).join(' ')}`);
  return s.orders(o);
}
