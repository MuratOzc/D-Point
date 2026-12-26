import type { MapId } from '../../core/types/ids.ts';
import { LobbyClient, inviteQuery, type InviteLink, type NetSession, type NewLobby } from '../../net/client.ts';
import type { Wish } from '../../net/sides.ts';
import { fetchNeeds } from '../../view/prepare/needs.ts';
import { startWait, store } from '../store.ts';
import { setAddress } from '../touch/back.ts';
import type { Launch } from './launch.ts';

export class Online {
  readonly lobby = new LobbyClient();
  private readonly launch: Launch;

  constructor(launch: Launch) {
    this.launch = launch;
    this.lobby.onStatus = (netStatus) => store.set({ netStatus });
    this.lobby.onLobbies = (lobbies) => store.set({ lobbies });
    this.lobby.onBallot = (ballot) => store.set({ ballot });
    this.lobby.onWait = startWait;
    this.lobby.onLobby = (l) => {
      const was = store.get().lobby;
      store.set({ lobby: l && { id: l.id, name: l.name, host: l.host, private: l.private, invite: `${l.origin ?? location.origin}${inviteQuery({ lobby: l.id, by: l.me })}`, team: l.side, max: l.max, bots: l.bots }, ...(l?.note && { toast: l.note }) });
      if (l || was) setAddress(l ? `/?join=${l.id}` : '/');
    };
  }

  connect(): void { void fetchNeeds(); store.set({ screen: 'online' }); this.lobby.connect(store.get().callsign || 'Commander'); }
  async join(id: string, side: Wish = 'auto') { await this.enter(this.lobby.join(id, this.launch.loadMap, side)); }
  async create(o: NewLobby) { await this.enter(this.lobby.create(o, this.launch.loadMap)); }
  async accept({ lobby, by }: InviteLink) { this.connect(); await this.enter(this.lobby.whenOnline().then(() => this.lobby.join(lobby, this.launch.loadMap, 'auto', by))); }
  chooseTeam(side: Wish) { this.lobby.chooseSide(side); }
  kick(playerId: string) { this.lobby.kick(playerId); }
  vote(map: MapId) { this.lobby.vote(map); }

  private async enter(p: Promise<NetSession>) {
    const { launch } = this;
    try {
      const s = await p;
      s.onRestart = (next) => { void this.enter(next); };
      s.onLost = (reason) => { launch.leave(); store.set({ screen: 'online', toast: reason }); };
      await launch.begin(s);
    } catch (e) {
      launch.leave();
      store.set({ screen: 'online', loading: null, toast: e instanceof Error ? e.message : 'Could not join' });
    }
  }
}
