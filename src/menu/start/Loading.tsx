import { useLayoutEffect, useRef, useState } from 'react';
import type { VehicleId } from '../../core/types/ids.ts';
import { getDef } from '../../content/index.ts';
import { mapInfo } from '../../world/maps/list.ts';
import type { ClientState } from '../../play/store.ts';
import { mapPicture } from './Maps.tsx';
import { useStore } from '../parts.tsx';
import { shape } from '../Silhouette.tsx';
import { mapTip } from '../words.ts';

const LINE = 'M0 640 C140 630 230 566 360 566 C500 566 560 640 700 634 C830 628 880 520 1020 510 C1150 500 1210 566 1340 560 C1450 555 1520 516 1600 512';
function moodOf({ lobby, solo }: ClientState, seed: number) {
  if (lobby || solo.weather === 'changing') return (['clear', 'evening', 'rough'] as const)[Math.floor(seed) % 3];
  if (solo.weather !== 'clear' && solo.weather !== 'fair') return 'rough';
  return solo.daytime === 'evening' || solo.daytime === 'dawn' ? 'evening' : 'clear';
}
export function Ridge({ rider, f }: { rider: VehicleId; f: number }) {
  const path = useRef<SVGPathElement>(null), [at, setAt] = useState({ x: 0, y: 640, a: 0, len: 1, on: 0 }), def = getDef(rider), ride = shape(def.kind === 'ground' ? def : getDef(def.era === 'ww2' ? 'tiger1' : 'm1a2'));
  useLayoutEffect(() => {
    const p = path.current!, len = p.getTotalLength(), on = len * (0.04 + 0.92 * f), q = p.getPointAtLength(on), r = p.getPointAtLength(Math.min(len, on + 14));
    setAt({ x: q.x, y: q.y, a: (Math.atan2(r.y - q.y, r.x - q.x) * 180) / Math.PI, len, on });
  }, [f]);
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <path d={`${LINE} L1600 900 L0 900Z`} fill="#0e1310" />
      {[1, 2, 3, 4, 5].map((i) => <path key={i} d={LINE} fill="none" stroke="#ece6d7" strokeOpacity={0.08} transform={`translate(0 ${i * 24 + i * i * 4})`} />)}
      <path ref={path} d={LINE} fill="none" stroke="#4b534c" strokeWidth="3" />
      <path d={LINE} fill="none" stroke="#ead94e" strokeWidth="4" strokeDasharray={`${at.on} ${at.len}`} />
      <g transform={`translate(${at.x} ${at.y}) rotate(${at.a})`} fill="#0e1310" className="crawler">
        <g transform="scale(19)">
          <path d={ride.d} stroke="#0e1310" strokeWidth="0.05" strokeLinejoin="round" />
          {ride.wheels.map((w, i) => <circle key={i} cx={w.x} cy={w.y} r={w.r * 0.8} fill="none" stroke="#4b534c" strokeWidth="0.07" />)}
        </g>
      </g>
    </svg>
  );
}
export function Loading({ rider }: { rider: VehicleId }) {
  const s = useStore(), { loading, battlefield, eased } = s, f = loading?.f ?? 0, map = mapInfo(battlefield), [seed] = useState(() => Math.random() * 1000), [mood] = useState(() => moodOf(s, seed));
  return (
    <main className="loading">
      <i style={mapPicture(map.id, mood)} />
      <Ridge rider={rider} f={f} />
      {eased && <p className="loading-eased">{eased}</p>}
      <div className="loading-map"><h1>{map.name}</h1><p>{map.place}. {map.blurb}</p></div>
      <p className="loading-tip">{mapTip(map.id, seed)}</p>
      <p className="loading-now" role="status"><b>{Math.round(f * 100)} %</b>{loading?.label ?? 'Loading'}</p>
    </main>
  );
}
