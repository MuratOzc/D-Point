import './changing.css';
import type { VehicleId } from '../core/types/ids.ts';
import { useStore } from './parts.tsx';
import { Ridge } from './start/Loading.tsx';

export function Changing({ rider }: { rider: VehicleId }) {
  const { changing } = useStore();
  if (!changing) return null;
  const { f, held } = changing, words = <p className="loading-now" role="status"><b>{Math.round(f * 100)} %</b>Changing the graphics</p>;
  if (held) return <div className="changing changing-held loading"><Ridge rider={rider} f={f} />{words}</div>;
  return <div className="changing">{words}<i style={{ transform: `scaleX(${f})` }} /></div>;
}
