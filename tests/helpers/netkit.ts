import { Quaternion, Vector3 } from 'three';
import { groupPose, type GroupPose } from '../../src/core/math.ts';
import type { Crater, VehicleState } from '../../src/core/types/state.ts';
import type { MapId } from '../../src/core/types/ids.ts';
import type { SimEvent } from '../../src/core/types/events.ts';
import { getDef } from '../../src/content/index.ts';
import { LobbyClient, type LobbyClientOptions, type SocketLike } from '../../src/net/client.ts';
import type { LobbySeat } from '../../src/net/protocol.ts';
import type { OnlineSession } from '../../src/net/session.ts';
import { neutralInput } from '../../src/battle/match/index.ts';
import './fixed-battle.ts';
import { createMap, storeEverywhere, type GameMap } from './maps.ts';

storeEverywhere();

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export async function until<T>(what: string, f: () => T | null | undefined | false, ms = 60_000): Promise<T> {
  const end = performance.now() + ms;
  for (;;) {
    const v = f();
    if (v) return v;
    if (performance.now() > end) throw new Error(`timed out waiting for ${what}`);
    await sleep(15);
  }
}
const maps = new Map<string, Promise<GameMap>>();
let beat = performance.now(), stalledAt = 0;
setInterval(() => { const n = performance.now(); if (n - beat > 70) stalledAt = n; beat = n; }, 10).unref();
export const calm = (s = 1.5): Promise<unknown> => (performance.now() - stalledAt > s * 1000 ? Promise.resolve() : until('the machine to run smoothly', () => performance.now() - stalledAt > s * 1000, 40_000));
export async function undisturbed(ms: number, take: () => void): Promise<void> {
  for (;;) {
    await calm();
    const from = performance.now();
    take();
    await sleep(ms);
    if (stalledAt < from) return;
  }
}
export async function sharedMap(id: MapId, seed: number): Promise<GameMap> {
  const key = `${id}${seed}`;
  if (!maps.has(key)) maps.set(key, createMap(id, seed));
  const real = await maps.get(key)!, seen = new Set<string>();
  return Object.create(real, { applyCrater: { value: (c: Crater) => { const k = `${c.x},${c.z},${c.depth}`; if (!seen.has(k)) seen.add(k); } } }) as GameMap;
}

/** Delays both directions of a socket while keeping message order, as TCP does. */
export function laggy(url: string, oneWayMs: number, jitterMs: number): SocketLike {
  const ws = new WebSocket(url), wait = () => oneWayMs + (Math.random() * 2 - 1) * jitterMs;
  const inbox: unknown[] = [], outbox: (string | Uint8Array<ArrayBuffer>)[] = [];
  let inAt = 0, outAt = 0;
  const s: SocketLike = {
    binaryType: 'arraybuffer', onopen: null, onclose: null, onerror: null, onmessage: null,
    get readyState() { return ws.readyState; },
    send(d) { outbox.push(d); outAt = Math.max(outAt, performance.now() + wait()); setTimeout(() => { const x = outbox.shift()!; if (ws.readyState === 1) ws.send(x); }, outAt - performance.now()); },
    close() { ws.close(); },
  };
  ws.binaryType = 'arraybuffer';
  ws.onopen = () => s.onopen?.(undefined as never);
  ws.onclose = () => s.onclose?.(undefined as never);
  ws.onerror = () => s.onerror?.(undefined as never);
  ws.onmessage = (e) => { inbox.push(e.data); inAt = Math.max(inAt, performance.now() + wait()); setTimeout(() => s.onmessage?.({ data: inbox.shift() }), inAt - performance.now()); };
  return s;
}

export class Bot {
  readonly lobby: LobbyClient;
  readonly input = neutralInput();
  readonly events: SimEvent[] = [];
  readonly name: string;
  session: OnlineSession | null = null;
  restarts = 0;
  lost: string | null = null;
  socket: SocketLike | null = null;
  seat: LobbySeat | null = null;
  bytesIn = 0;
  onFrame: ((dt: number) => void) | null = null;
  private readonly gun: GroupPose = { pos: new Vector3(), quat: new Quaternion() };
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = performance.now();

  constructor(port: number, name: string, lag: { ms: number; jitter: number } | null = null) {
    this.name = name;
    const o: LobbyClientOptions = {
      url: `ws://127.0.0.1:${port}/ws`,
      socket: (url) => {
        const s = lag ? laggy(url, lag.ms, lag.jitter) : (new WebSocket(url) as unknown as SocketLike);
        this.socket = s;
        return s;
      },
    };
    this.lobby = new LobbyClient(o);
    this.lobby.onLobby = (l) => { this.seat = l; };
  }
  async online() {
    const up = new Promise<void>((ok) => { this.lobby.onStatus = (s) => { if (s === 'online') ok(); }; });
    this.lobby.connect(this.name);
    await up;
    return this;
  }
  async enter(p: Promise<unknown>) {
    const s = (await p) as OnlineSession;
    const old = this.session;
    this.session = s;
    s.onLost = (r) => { this.lost = r; };
    s.onRestart = (next) => { this.restarts++; void this.enter(next); };
    old?.dispose();
    this.last = performance.now();
    this.timer ??= setInterval(() => this.frame(), 14);
    return s;
  }
  join(id: string) { return this.enter(this.lobby.join(id, sharedMap)); }
  private frame() {
    const t = performance.now(), dt = Math.min((t - this.last) / 1000, 0.1);
    this.last = t;
    const s = this.session;
    if (!s) return;
    this.onFrame?.(dt);
    s.setInput(this.input);
    s.update(dt);
    this.events.push(...s.drainEvents());
  }
  get me(): VehicleState | null {
    const w = this.session?.world, id = w?.players.get(this.session!.localPlayerId)?.vehicleId;
    const v = id == null ? undefined : w!.vehicles.get(id);
    return v ?? null;
  }
  get team(): string | undefined { return this.session?.world.players.get(this.session.localPlayerId)?.team; }
  sees(o: Bot) { const id = o.me?.id; return id === undefined ? undefined : this.session!.world.vehicles.get(id); }
  aimAt(p: Vector3) {
    const v = this.me, def = v && getDef(v.defId);
    if (v && def) this.input.aim.copy(p).sub(def.kind === 'ground' ? groupPose(v, { turret: def.turret.pivot, gun: def.gun.pivot }, 'gun', this.gun).pos : v.pos).normalize();
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.session?.dispose();
    this.session = null;
    this.lobby.disconnect();
  }
}
