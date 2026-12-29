import { ARTY, CAPTURE_S, SPAWN_PROTECT_S, SP } from '../../battle/match/consts.ts';
import { keyLabel, pairLabel } from '../../play/input/keys.ts';
import { either } from '../../play/input/pad/layout.ts';
import { phrase } from '../../words/index.ts';

export type Tip = string | (() => string);
export const EVERYONE: readonly Tip[] = [
  'Two of the three sites are enough. The other team loses tickets while you hold them.',
  `One crew takes a neutral site in ${CAPTURE_S} seconds. Three crews need half of that.`,
  'Ten kills in one battle earn a nuclear bomber. Expect the whole enemy team to hunt it.',
  'A nuclear bomber on the enemy side? Drop everything and look up.',
  'A dear vehicle pays more points when you destroy it. So does yours.',
  `Waiting pays points only up to ${SP.idleCap}. Everything dearer has to be earned.`,
  `Fresh from the start you are protected for ${SPAWN_PROTECT_S} seconds. Use them to leave.`,
  'Damage a tank and let a friend finish it: you both get points.',
  () => phrase`${keyLabel('ping')} shows your team the point you look at. It says more than a sentence.`,
  () => phrase`${keyLabel('radio')} opens the radio. "Attack B" is a plan, silence is not.`,
  'Short of points? A sled costs next to nothing and still takes a site.',
  'Bots fill the empty places. They fight for the sites too, so go with them.',
  'The scores show who wins. The three letters above show why.',
  'Losing one heavy tank costs your team more tickets than losing a light one.',
  'An enemy who has just fired is busy loading. That is your moment.',
];
export const GROUND: readonly Tip[] = [
  'Hull down means only your turret shows over the crest. It is the hardest target to kill.',
  'Turn your hull about 30 degrees off the enemy gun. Flat armour is thin armour.',
  'The small mark is where your gun points. Fire when it settles inside the ring.',
  'Fewer rounds aboard means fewer racks that can explode.',
  'If the front will not give, aim for the lower plate, the turret ring or a track.',
  'A broken track holds a tank still long enough for a friend to flank it.',
  'Stop before you shoot. A moving hull throws the gun off target.',
  'High explosive opens thin roofs and open-topped vehicles that armour piercing passes through.',
  'Smoke blocks sight both ways. Use it to back out, then repair.',
  'Craters are cover. A heavy shell can dig one where you need it.',
  'Repairs only go on while you stand still. Find a wall first.',
  'Stop inside a site your team holds: rounds, smoke and extinguishers come back, and the crew mends.',
  'A wreck is good cover. It has already been shot at.',
  'Back out the way you came. Your front plate then stays towards the trouble.',
  'Hit the side of the turret and you may find the ammunition. Hit the front and you find the paint.',
  'An enemy tank that turns its hull towards you has seen you.',
  'Fire has to be put out before anything else. Racks do not wait.',
  'A hollow charge goes through the same plate near or far. A solid shot loses strength on the way.',
  'The Vehicles page shows which shell goes through which plate. Look up what killed you.',
  () => phrase`Look at an enemy and press ${keyLabel('scout')} to mark them for your team. You earn points when a friend hits them.`,
  () => phrase`Raise the binoculars with ${keyLabel('binoculars', 'ground')} and ${either('click', `press ${keyLabel('fire', 'ground')}`)} to turn the gun to where you look.`,
  () => phrase`${keyLabel('freeLook', 'ground')} lets you look around while the turret stays still.`,
  () => phrase`Stuck friend? ${keyLabel('tow', 'ground')} hooks you on, and you pull them out.`,
  () => phrase`${keyLabel('artillery', 'ground')} calls artillery. It lands after ${ARTY.delayS} seconds, so aim where they will still be.`,
  () => phrase`One call for artillery every ${ARTY.cooldownS} seconds is free. ${keyLabel('artillery', 'ground')} opens the map for it.`,
];
export const WW2_GROUND: readonly Tip[] = [
  () => phrase`Your sight stays on the range you set. Measure with ${keyLabel('range', 'ground')}, then match it with ${pairLabel('zeroUp', 'zeroDown', 'ground')}.`,
  'Measuring a distance by eye takes your gunner two and a half seconds. Do it before the enemy shows up.',
  'No lasers here. The first shot tells you the distance, the second one counts.',
  'Tungsten rounds go through thick plate up close and lose their bite with distance.',
  'Sloped plates make a thin tank thick. Shoot from where the slope does not help it.',
];
export const MODERN_GROUND: readonly Tip[] = [
  'First to see usually wins. Stop, look with the thermal sight, then drive on.',
  () => phrase`${keyLabel('thermal', 'ground')} switches the thermal picture. Engines glow through dust and dusk.`,
  () => phrase`${keyLabel('range', 'ground')} fires the laser, and it sets the sight to the distance by itself.`,
  () => phrase`A missile on its way to you has to see you. ${keyLabel('smoke', 'ground')} takes that away.`,
  'Stabilised guns shoot on the move. Yours does, and so does theirs.',
  'Guided missiles are slow. See the launch and you still have time to get behind a wall.',
];
export const AIR: readonly Tip[] = [
  'Aircraft cannot take sites. Hit the vehicles that hold them.',
  'Your own airfield mends, refuels and rearms you while you stand on it.',
  'Do not attack the same tank twice from the same side. The flak has had time to think.',
  'A tank has its thinnest plates on top. That is your side of it.',
  () => phrase`${keyLabel('follow', 'air')} follows your bomb down. The aircraft flies level meanwhile.`,
  () => phrase`${keyLabel('freeLook', 'air')} looks around while the aircraft keeps its course. Look behind you often.`,
  'Fire short bursts from close by. Most long ones miss at both ends.',
  'Anti-aircraft tanks are the first target, not the last.',
  () => phrase`${keyLabel('cockpit', 'air')} switches to the cockpit. ${keyLabel('zoom', 'air')} helps to tell a friend from a target.`,
];
export const PLANE: readonly Tip[] = [
  'In the air, speed is height you have not used yet. Climb before you turn.',
  'Bombs fall short of where you point. Release when the ring at the end of the line covers the target.',
  'Pull out of the dive early. The ground never misses.',
  'Hard turns eat speed. Two in a row and you are a slow target.',
  'The yellow circle ahead of an enemy aircraft is where to aim. Bring the cross onto it, then fire.',
  () => phrase`${keyLabel('powerUp', 'air')} past 100 % gives emergency power. Take it for the climb and the escape.`,
  () => phrase`${keyLabel('salvo', 'air')} changes how many bombs or rockets leave with one press. One target rarely needs all of them.`,
  'Raise the landing gear and the flaps after take-off. Both cost speed.',
  'Low on fuel? The way home is part of the flight. Turn back while you still can choose how to land.',
  'Come in for landing slow, level and with the gear down. Then stop on the field: bombs, fuel and repairs come to you.',
  () => phrase`Bombers have a sight of their own. ${keyLabel('sight', 'air')} opens it, and the aircraft steers to the mark by itself.`,
];
export const JET: readonly Tip[] = ['A heat seeker follows engines. Drop flares, then turn across its path.', 'Behind you is where missiles come from. Never fly straight for long.'];
export const ROTOR: readonly Tip[] = [
  'A hill is the best armour a helicopter has. Rise, fire, sink.',
  () => phrase`${keyLabel('flaps', 'air')} stops you on the spot. Press it again to fly on.`,
  'Keep the nose on the target until the guided missile arrives.',
  'Low and slow is fine behind trees. Over open ground it is neither.',
];
