import type { MapId } from '../../core/types/ids.ts';
import type { Ways } from '../map.ts';
import { Canal, riverOf } from '../maps/city/layout.ts';

const WAYS: Partial<Record<MapId, () => Ways>> = { city: () => ({ shore: riverOf(new Canal()) }) };
export const waysOf = (id: MapId): Ways => WAYS[id]?.() ?? {};
