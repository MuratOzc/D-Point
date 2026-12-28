import type { VehicleId } from '../../src/core/types/ids.ts';
import { getDef, isSled, isVehicleId } from '../../src/content/index.ts';
import type { VehicleDef } from '../../src/core/types/vehicles.ts';
import { isMapId, mapInfo } from '../../src/world/maps/list.ts';

const KINDS: Record<VehicleDef['cls'], string> = { light: 'Light', medium: 'Medium tank', heavy: 'Heavy tank', mbt: 'Battle tank', ifv: 'Fighting vehicle', td: 'Tank destroyer', spaa: 'Anti-aircraft', fighter: 'Fighter', attacker: 'Attack aircraft', bomber: 'Bomber', helicopter: 'Helicopter' };
export const vehicleName = (id: string | null): string | null => (id && isVehicleId(id) ? getDef(id).name : id);
export const kindName = (id: VehicleId): string => { const d = getDef(id); return isSled(d) ? 'Sled' : KINDS[d.cls]; };
export const mapName = (id: string): string => (isMapId(id) ? mapInfo(id).name : id);
