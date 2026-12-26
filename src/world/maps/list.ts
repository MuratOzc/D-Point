import type { Climate, MapId } from '../../core/types/ids.ts';

export interface MapInfo { id: MapId; name: string; place: string; blurb: string; climate: Climate; size: 'small' | 'large'; tickets: number; }
export const MAPS: readonly MapInfo[] = [
  { id: 'valley', name: 'Saint-Orme', place: 'Green river valley', blurb: 'Farms, hedges and deep woods around a crossroads town. Long lanes of fire end in close quarters.', climate: 'temperate', size: 'large', tickets: 1000 },
  { id: 'desert', name: 'Qasr Hadid', place: 'Desert oil town', blurb: 'Dunes, dry riverbeds and a walled old town beside a refinery. You see far, and so do they.', climate: 'arid', size: 'large', tickets: 850 },
  { id: 'snow', name: 'Hvitdal', place: 'Winter mountain pass', blurb: 'A frozen lake, a mining village and pine slopes under the peaks. Snow squalls close the view in minutes.', climate: 'snow', size: 'large', tickets: 700 },
  { id: 'city', name: 'Varnburg', place: 'Ruined city', blurb: 'Tram streets, factories and broken apartment blocks. Every corner is an ambush.', climate: 'temperate', size: 'small', tickets: 1200 },
  { id: 'coast', name: 'Porto Sereno', place: 'Harbour coast', blurb: 'White houses climb from the docks to terraced hills. Fight between cranes, cliffs and beaches.', climate: 'coastal', size: 'large', tickets: 800 },
];
export const mapInfo = (id: MapId): MapInfo => MAPS.find((m) => m.id === id)!;
export const isMapId = (x: unknown): x is MapId => MAPS.some((m) => m.id === x);
