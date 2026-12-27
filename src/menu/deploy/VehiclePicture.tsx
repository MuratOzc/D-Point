import { asset } from '../../core/files.ts';
import type { VehicleId } from '../../core/types/ids.ts';

export const VehiclePicture = ({ id }: { id: VehicleId }) => <img src={asset(`cards/${id}.webp`)} alt="" draggable={false} />;
