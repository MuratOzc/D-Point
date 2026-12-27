import type { MapId } from '../../core/types/ids.ts';
import type { SurfaceKind } from '../../core/types/events.ts';
import type { V3 } from '../../core/types/ids.ts';
import type { Deck } from '../design/scatter.ts';
import { World, type GameMap, type MapParts } from '../map.ts';
import { raiseBuildings } from '../structures/place.ts';
import type { BuildingShape, Placed } from '../structures/types.ts';
import { IceSheet, type IceSpec } from '../terrain/ice.ts';
import { Ledges, type Floor } from '../terrain/ledges.ts';
import type { Battlefield } from '../maps/small.ts';
import type { MapProp, PropKind } from '../types.ts';
import type { Cells, Head } from './sheets.ts';
import { formulasOf } from './ways.ts';

export const COLUMNS = 17, SOLID = 1, DECK = 2, LEANS = 4, FLOE = 8;
type Kept = 'seed' | 'size' | 'water' | 'zones' | 'spawns' | 'roads' | 'bores' | 'runways' | 'fieldAngle' | 'sceneryKinds';
export interface Rest extends Pick<MapParts, Kept> {
  id: MapId;
  base: SurfaceKind;
  splat: { n: number; cell: number };
  kinds: PropKind[];
  shapes: BuildingShape[];
  placed: (Omit<Placed, 'shape'> & { shape: number })[];
  decks: (Omit<Deck, 'prop'> & { prop: number })[];
  ledges: [prop: number, depth: number, cap: number, foot: number][];
  floors: readonly Floor[];
  ice: Omit<IceSpec, 'inside'> | null;
}
export interface MadeFile { head: Head; sheets: Record<string, Cells>; }

function propsFrom(d: Float64Array, kinds: readonly PropKind[]): MapProp[] {
  const n = d.length / COLUMNS, out: MapProp[] = [];
  for (let id = 0; id < n; id++) {
    const at = (column: number) => d[column * n + id], flags = at(1), half: V3 = [at(7), at(8), at(9)];
    const p: MapProp = { id, kind: kinds[at(0)], x: at(2), y: at(3), z: at(4), yaw: at(5), scale: at(6), half, crushT: at(10), hp: at(11), solid: (flags & SOLID) > 0, variant: at(12) };
    if (at(13)) p.slope = at(13);
    if (flags & LEANS) p.lean = [at(14), at(15)];
    if (flags & DECK) p.deck = true;
    if (flags & FLOE) p.floe = true;
    out.push(p);
  }
  return out;
}

export function mapFrom({ head, sheets }: MadeFile, field?: Battlefield): GameMap {
  const { id, base, splat, kinds, shapes, placed, decks, ledges, floors, ice, ...rest } = JSON.parse(new TextDecoder().decode(sheets.rest)) as Rest, f32 = (name: string) => sheets[name] as Float32Array, u8 = (name: string) => sheets[name] as Uint8Array;
  const props = propsFrom(sheets.props as Float64Array, kinds), banks = new Ledges(floors);
  for (const [prop, depth, cap, foot] of ledges) banks.add(props[prop], depth, cap, foot);
  banks.close();
  const on = decks.map((d): Deck => ({ ...d, prop: props[d.prop] })), buildings = raiseBuildings(props, placed.map((b) => ({ ...b, shape: shapes[b.shape] })));
  const { ways, ice: inside } = formulasOf(id, rest.seed), floes = props.filter((p) => p.floe).values();
  return new World({
    ...rest, id, base, props, buildings, decks: on, ledges: banks, ways, ice: ice && inside ? new IceSheet({ ...ice, inside }, rest.seed, () => floes.next().value!) : null, print: head.print, field,
    core: f32('core'), coarse: f32('coarse'), roadMap: u8('roads'), splat: { ...splat, data: u8('splat') }, wood: f32('wood'), scenery: f32('scenery'), wide: { data: u8('wide'), houses: f32('houses'), farm: f32('farm') }, cost: u8('cost'),
  });
}
