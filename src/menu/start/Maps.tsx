import type { CSSProperties } from 'react';
import type { MapId } from '../../core/types/ids.ts';
import { mapInfo } from '../../world/maps/list.ts';
import type { Ballot } from '../../net/protocol.ts';
import { uiSound, useWait } from '../parts.tsx';
import { asset } from '../../core/files.ts';

export type Mood = 'clear' | 'evening' | 'rough';
export const mapPicture = (id: MapId, mood: Mood | 'card' = 'card'): CSSProperties => ({ backgroundImage: `url(${asset(`maps/${id}-${mood}.webp`)})` });
export function MapVote({ ballot, onVote }: { ballot: Ballot; onVote: (id: MapId) => void }) {
  const wait = useWait('vote');
  return (
    <div className="vote" role="group" aria-label="Vote for the next map">
      <p>{wait ? `Again in ${wait} s` : 'Your vote'}</p>
      {ballot.maps.map((id, i) => {
        const n = ballot.votes[i] ?? 0;
        return (
          <button key={id} type="button" data-map={id} className={ballot.mine === id ? 'on' : ''} aria-pressed={ballot.mine === id} disabled={wait > 0} onMouseEnter={() => uiSound('hover')} onClick={() => { uiSound('select'); onVote(id); }}>
            <b>{mapInfo(id).name}</b><small>{n === 1 ? '1 vote' : `${n || 'No'} votes`}</small>
          </button>
        );
      })}
    </div>
  );
}
