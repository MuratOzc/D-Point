import type { MapId } from '../../core/types/ids.ts';

export const SMALL_TIPS: Record<MapId, readonly string[]> = {
  valley: [
    'The hedges hide a tank and stop nothing. Move after you fire.',
    'A and D lie on the main road, just outside the town. From the edge of the town a gun covers either of them.',
    'Saint-Orme lies at a crossroads. Long lanes of fire outside, close quarters inside.',
    'Both teams start behind a rise. Look over the top before you drive over it.',
    'Fog in the valley makes every fight a short one. Creep, stop, listen.',
  ],
  desert: [
    'The old town stands on a rise between the two roads. Long guns are least use inside its walls.',
    'A is the caravan road, B the old town, D the road to the east.',
    'Dunes are ready-made cover. Climb until only your turret looks over the top.',
    'When the dust wall comes, close in. Long guns lose their advantage inside it.',
    'You see far here, and so do they. Never stop on top of a dune.',
  ],
  snow: [
    'A lies on the road to the mine, B in the village, D on the shore of the frozen lake.',
    'The fields around the village are flat and open. Go from house to house.',
    'A squall blinds both sides. Use it to change position, not to stand still.',
    'Whitewash suits this place. Paint your tank before you come back.',
    'In a blizzard your ears see further than your eyes.',
  ],
  city: [
    'The canal parts A from the square. Whoever watches the bridges decides who comes over.',
    'A is the west bank, B the Tram Square, D the road to the station.',
    'Walls and houses give way to high explosive. Make your own way round.',
    'Every corner is an ambush. Look round it with the camera before the tank goes.',
    'Fast turrets win street corners. With a slow one, turn the hull along with it.',
  ],
  coast: [
    'All three sites lie on one long street that climbs from A to D. Do not drive up it in the open.',
    'White houses climb from the docks to the hills. Whoever holds the height sees the streets.',
    'A is the street to the harbour, B the piazza, D the upper end of the town.',
    'Olive trees hide you from above and from afar. They do not stop a shell.',
  ],
};
export const MAP_TIPS: Record<MapId, readonly string[]> = {
  valley: [
    'The hedges hide a tank and stop nothing. Move after you fire.',
    'Woods cover the way to both outer sites. Slower than the road, and far safer.',
    'The river can be crossed at the bridges and the fords. Expect a gun on each of them.',
    'Saint-Orme lies at a crossroads. Long lanes of fire outside, close quarters inside.',
    'A is the watermill, B the town, D the quarry. The town sees the most visitors.',
    'Fog in the valley makes every fight a short one. Creep, stop, listen.',
  ],
  desert: [
    'The dry riverbed is five metres deep. It hides a tank all the way to the oasis.',
    'Dunes are ready-made cover. Climb until only your turret looks over the top.',
    'When the dust wall comes, close in. Long guns lose their advantage inside it.',
    'You see far here, and so do they. Never stop on top of a dune.',
    'A is the oasis, B the old town, D the refinery. The old town is where long guns are least use.',
    'Nothing hides an aircraft in a clear desert sky. Come in low or come from the sun.',
  ],
  snow: [
    'The ice on the lake holds. The flagged thin places break under 42 tonnes and more.',
    'The forest road below the mountain leads to the mine without a single open field.',
    'A squall blinds both sides. Use it to change position, not to stand still.',
    'Whitewash suits this place. Paint your tank before you come back.',
    'A is the mine, B the village, D the sawmill. The village lies on the shore of the frozen lake.',
    'In a blizzard your ears see further than your eyes.',
  ],
  city: [
    'Slipways lead down into the canal. Its bed is a hidden way across the city.',
    'Walls and houses give way to high explosive. Make your own way round.',
    'Each team drives into Central Station through its own arch. Expect a gun behind the other one.',
    'Every corner is an ambush. Look round it with the camera before the tank goes.',
    'A is the ironworks, B the Tram Square, D Central Station. The square is open from all sides.',
    'Fast turrets win street corners. With a slow one, turn the hull along with it.',
  ],
  coast: [
    'A tunnel runs below the castle to the beach road. It comes out behind the harbour.',
    'Cranes and containers block shells. Find the gaps before the enemy does.',
    'The monastery looks down over olives and vineyards. Long guns belong there.',
    'White houses climb from the docks to the hills. Whoever holds the height sees the streets.',
    'A is the harbour, B the piazza, D the monastery. Three fights that have nothing in common.',
    'Olive trees hide you from above and from afar. They do not stop a shell.',
  ],
};
