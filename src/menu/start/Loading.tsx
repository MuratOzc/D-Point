import './loading.css';
import { useEffect, useState } from 'react';
import type { VehicleId } from '../../core/types/ids.ts';
import { getDef, isSled } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { mapInfo } from '../../world/maps/list.ts';
import { smallField } from '../../world/maps/small.ts';
import { sideOf } from '../../net/sides.ts';
import { t, told } from '../../words/index.ts';
import { Back, Picture, Pin, Screen } from '../look/parts.tsx';
import { useStore } from '../parts.tsx';
import { tipsFor } from '../tips/index.ts';
import { SITES, SMALL_SITES, loadPicture } from './pictures.ts';

const TIP_MS = 7000, PICTURE = 64 / 27;
export function Progress({ f }: { f: number }) {
  return <><div className="pg"><i style={{ transform: `scaleX(${f})` }} /></div><div className="pc sh" role="status">{t().common.percent(Math.round(f * 100))}</div></>;
}
export function Loading({ game, rider }: { game: Game; rider: VehicleId }) {
  const { loading, battlefield, eased, lobby, lobbies, solo, drilling } = useStore(), c = t().common, map = mapInfo(battlefield), own = drilling ? undefined : lobbies.find((l) => l.id === lobby?.id), sleds = !drilling && (lobby ? !!own?.sleds : !!solo.sleds), picked = getDef(drilling ?? rider), seat = sleds && !isSled(picked) ? getDef('nkl42') : picked, era = own?.era ?? (drilling ? seat.era : solo.sleds ? 'ww2' : solo.era);
  const side = own && sideOf(own.max), small = !drilling && !!smallField(battlefield, side ?? solo.own, side ?? solo.foes);
  const [tips] = useState(() => tipsFor(battlefield, era, seat, undefined, small)), [n, setN] = useState(0);
  useEffect(() => { const timer = setInterval(() => setN((x) => x + 1), TIP_MS); return () => clearInterval(timer); }, []);
  const size = drilling ? t().start.loading.testDrive : lobby ? own?.size && `${own.size} v ${own.size}` : solo.foes ? `${solo.own} v ${solo.foes}` : t().start.solo.freeRoam, high = `max(100vh, 100vw / ${PICTURE})`;
  return (
    <>
      <Picture src={loadPicture(map.id)} silent />
      <Screen name="loading" shades="b t" back={() => { if (lobby) game.lobby.disconnect(); game.leave(); }}>
        {(small ? SMALL_SITES : SITES)[map.id].map(([letter, name, x, y]) => <div key={letter} className="site sh hold" style={{ left: `calc(50% + ${x} * ${high})`, top: `calc(50% - ${y} * ${high})` }}>{c.zones[name] ?? name}<Pin of={letter} /></div>)}
        <Back aside>{c.leave}</Back>
        {eased && <p className="eased sh">{told(eased)}</p>}
        <div className="lo sh"><h1>{c.maps[map.id]}</h1><p>{[sleds ? t().start.solo.sledsOnly : c.eras[era], size].filter(Boolean).join(', ')}</p></div>
        <p key={n} className="lt sh in2">{tips[n % tips.length]}</p>
        <Progress f={loading?.f ?? 0} />
      </Screen>
    </>
  );
}
