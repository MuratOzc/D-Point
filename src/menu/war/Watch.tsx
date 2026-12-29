import { useEffect, useRef } from 'react';
import { spawnCost } from '../../battle/match/index.ts';
import { waitingPays } from '../../battle/match/size.ts';
import { enlisted, getDef } from '../../content/index.ts';
import type { Game } from '../../play/Game.ts';
import { shown } from '../../play/store.ts';
import { t } from '../../words/index.ts';
import { Board, Icon, KindIcon, Opt, Screen, kindOf, useHand } from '../look/parts.tsx';
import { uiSound, useStore, useTick } from '../parts.tsx';
import { battleKey, openPause } from './keys.ts';
import { clockOf } from './Score.tsx';

const TURN_PX = 1000, SURE_S = 1.5, NEXT = new Set(['ArrowRight', 'KeyD']), BEFORE = new Set(['ArrowLeft', 'KeyA']);
/** How fast points come in just by waiting, read from the points themselves. */
function useIncome(sp: number, now: number): number {
  const from = useRef({ sp, now });
  if (sp < from.current.sp || now < from.current.now) from.current = { sp, now };
  const s = now - from.current.now;
  return s < SURE_S ? 0 : (sp - from.current.sp) / s;
}
export function Watch({ game }: { game: Game }) {
  useTick(5);
  const { hand } = useHand(), { filmed } = useStore(), { life, input } = game, s = game.session!, w = s.world, me = w.players.get(s.localPlayerId), words = life.ride.words, seen = game.battle.watched, income = useIncome(me?.sp ?? 0, w.time);
  useEffect(() => { input.grip.drop(); }, [input]);
  if (!me || !words || !seen) return null;
  const need = Math.min(...enlisted(w, me.team).map((d) => spawnCost(d))), ready = me.sp >= need && w.phase !== 'ended', left = income > 0 && waitingPays(w) ? (need - me.sp) / income : null, def = getDef(seen.defId);
  const turn = (by: 1 | -1) => { uiSound('tab'); life.ride.turn(by); };
  const key = (code: string, down: boolean, e?: KeyboardEvent) => {
    if (down && (NEXT.has(code) || BEFORE.has(code))) { turn(NEXT.has(code) ? 1 : -1); return true; }
    if (down && code === 'KeyK' && filmed) { life.playKillCam(); return true; }
    return battleKey(code, down, e);
  };
  const tx = t();
  return (
    <Screen name="watch" shades="b" steps={false} first="[data-board]" board={ready ? () => life.choose() : undefined} back={openPause} bump={turn} trig={turn} y={() => { if (filmed) life.playKillCam(); }} onKey={key}
      pad={(step) => { if (step !== 'left' && step !== 'right') return false; turn(step === 'right' ? 1 : -1); return true; }}
      drag={(dx, dy) => { input.dx -= dx * 1.4; input.dy -= dy * 1.4; }} stick={(x, y) => { input.dx += x * TURN_PX; input.dy += y * TURN_PX; }} wheel={(dy) => { game.looking.steps += Math.sign(dy); }} hints={[['lr', tx.war.anotherMate]]}>
      <button type="button" tabIndex={-1} className="mesc" aria-label={tx.war.pause} onClick={() => { uiSound('click'); openPause(); }}>{hand === 'keys' && 'Esc'}<svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg></button>
      <div className="who sh">
        <button type="button" tabIndex={-1} className="ab" aria-label={tx.war.previous} onClick={() => turn(-1)}><Icon name="back" /></button>
        <div><h1 className="us">{shown(words.name)}</h1><p><KindIcon kind={kindOf(def)} />{def.short}</p></div>
        <button type="button" tabIndex={-1} className="ab" aria-label={tx.war.next} onClick={() => turn(1)}><Icon name="next" /></button>
      </div>
      {filmed && <Opt k="film" press className="again" onPick={() => life.playKillCam()}>{tx.war.killCamAgain}</Opt>}
      {ready ? <Board className="go">{tx.war.chooseVehicle}</Board> : w.phase !== 'ended' && (
        <div className="due"><i style={{ width: `${Math.min(100, (me.sp / need) * 100)}%` }} /><span>{left !== null ? tx.war.vehicleIn(clockOf(left)) : tx.war.vehicle}</span><em className="pts">{tx.common.ofTotal(Math.floor(me.sp), need)}</em></div>
      )}
    </Screen>
  );
}
