import { roster } from '../../content/index.ts';
import { store } from '../../play/store.ts';
import type { Game } from '../../play/Game.ts';
import type { Opts, Orders } from './args.ts';
import { Held } from './held.ts';
import { Places } from './places.ts';
import { Camera } from './camera.ts';
import { Units } from './units.ts';
import { Hands } from './hands.ts';
import { Blows } from './blows.ts';
import { Bots } from './bots.ts';
import { Scene } from './scene.ts';
import { Menus } from './menus.ts';
import { Measures } from './measures.ts';
import { Feel } from './feel.ts';
import { Faults } from './faults.ts';
import { Read } from './read.ts';
import { Hide } from './hide.ts';
import { extras, script } from './script.ts';
import { orderLike } from './nearest.ts';

const nearest = (id: string): string => {
  const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), all = [...roster('ww2'), ...roster('modern')], want = plain(id), start = want.slice(0, 4), near = all.filter((d) => plain(d.id).includes(start) || plain(`${d.short}${d.name}`).includes(start));
  return near.length ? `nearest are ${near.map((d) => `${d.id} (${d.name})`).join(', ')}` : `only ${all.map((d) => d.id).join(' ')}`;
};
const words = (line: string) => (line.match(/(?:[^\s"]|"[^"]*")+/g) ?? []).map((w) => w.replaceAll('"', ''));

export class Debug {
  readonly game: Game;
  private readonly held: Held;
  private readonly places: Places;
  private readonly blows: Blows;
  private readonly measures: Measures;
  private readonly orders: Orders;
  private readonly feel: Feel;
  private readonly faulty: Faults;
  private readonly scene: Scene;

  constructor(game: Game) {
    this.game = game;
    const held = this.held = new Held(game, this), places = this.places = new Places(held), camera = new Camera(held, places), units = new Units(held, places, camera), hands = new Hands(held, places), blows = this.blows = new Blows(held, places), bots = new Bots(held, places, units, blows), hide = new Hide(held), scene = new Scene(held, places, camera, units, bots, hide), measures = this.measures = new Measures(held), menus = new Menus(held, hide);
    this.scene = scene;
    this.feel = new Feel(held, menus);
    const read = new Read(held, places, bots);
    this.faulty = new Faults(held, read, places);
    this.orders = {
      ...scene.orders, ...units.orders, ...camera.orders, ...hands.orders, ...bots.orders, ...blows.orders, ...menus.orders, ...measures.orders, ...read.orders, ...this.faulty.orders, ...hide.orders,
      eval: { opts: '', run: (_, __, rest) => script(rest)(this, game, game.session, game.session?.world, this.me, ...extras) },
    };
  }

  get clock() { return this.held.clock; }
  get film() { return this.held.film; }
  get solo() { return this.held.solo; }
  get me() { return this.held.me; }
  get log() { return this.held.log; }
  get names() { return this.places.names; }
  sit(who: string, was: string) { this.scene.sit(who, was); }
  picture() { return this.held.picture(); }
  blank() { return this.held.blank(); }
  beat(ticks: number) { return this.held.beat(ticks); }
  where(text: string) { return this.feel.where(text); }
  under(x: number, y: number) { return this.feel.under(x, y); }
  join(o: Parameters<Scene['join']>[0]) { return this.scene.join(o); }
  get lobby() { return store.get().lobby?.id ?? null; }
  faults(shown: boolean) { return this.faulty.list(shown); }
  felt() { return this.feel.felt(); }
  filmed(ticks: number) { return this.held.filmed(ticks); }
  blast(text: string, o: Opts) { return this.blows.blast(text, o); }
  state() { return this.measures.state(); }
  hash() { return this.measures.hash(); }

  async order(line: string) {
    const { held } = this, [verb = '', ...list] = words(line), order = this.orders[verb], o: Opts = {}, args: string[] = [], raw = verb === 'eval' || verb === 'state';
    if (!order) throw new Error(`no order "${verb}"${orderLike(verb, Object.keys(this.orders))}; all of them: --help`);
    if (!raw) for (const w of list) {
      const [, k, v] = /^([a-z]+)=(.*)$/s.exec(w) ?? [];
      if (!k) { args.push(w); continue; }
      if (!order.opts.split(' ').includes(k)) throw new Error(`${verb} knows no "${k}="${order.opts ? `, only ${order.opts}` : ''}`);
      o[k] = v!;
    }
    if (!['map', 'eval', 'page', 'click', 'scale', 'read', 'names', 'check', 'hide', 'wait'].includes(verb)) held.solo['smoother']?.restore();
    held.turn++;
    held.roll();
    if (!raw) held.fresh = true;
    try { return await order.run(args, o, line.trim().slice(verb.length).trim()); } catch (e) {
      const [, id] = /^unknown vehicle (\S+)$/.exec((e as Error).message) ?? [];
      throw id ? new Error(`no vehicle "${id}", ${nearest(id)}`) : e;
    }
  }
}
