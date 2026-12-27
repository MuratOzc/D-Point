import { DEG } from '../../core/math.ts';
import type { ViewMode } from '../../play/hud/index.ts';
import { type Opts, type Orders, num, ahead, yawOf } from './args.ts';
import type { Held } from './held.ts';
import type { Places } from './places.ts';

const VIEWS: readonly ViewMode[] = ['orbit', 'chase', 'sight', 'binocular', 'cockpit', 'bombsight', 'spectate'];

export class Camera {
  private scale: number | null = null;
  private readonly held: Held;
  private readonly places: Places;

  constructor(held: Held, places: Places) { this.held = held; this.places = places; }

  view(name: string) { if (!VIEWS.includes(name as ViewMode)) throw new Error(`views are ${VIEWS.join(' ')}`); this.held.film = null; this.held.game.station.view = name as ViewMode; }
  private camera(args: string[], o: Opts) {
    const [text = 'off'] = args, fov = num(o.fov, 55), { game, map } = this.held;
    if (text === 'off') { this.held.film = null; return; }
    const v = this.places.vehicle(text), pitch = num(o.pitch, 0), fixed = (t: string) => { if (this.places.vehicle(t)) return () => this.places.spot(t); const p = this.places.spot(t); return () => p; };
    const orbit = v || o.dist !== undefined, centre = orbit ? fixed(text) : null, look = o.look === undefined ? null : fixed(o.look), stand = orbit ? null : this.places.place(text, {});
    const sun = game.battle.stage?.sky.sunDir, way = () => (/^sun([+-]\d+)?$/.test(o.dir ?? '') && sun ? Math.atan2(sun.x, sun.z) / DEG + Number(o.dir!.slice(3)) : num(o.dir, 160) + (v ? yawOf(v) / DEG : 0));
    if (orbit) way();
    const pan = -num(o.pan, 0) * DEG, tilt = num(o.tilt, 0) * DEG, roll = num(o.roll, 0) * DEG;
    if (game.station.view !== 'spectate' && game.station.view !== 'orbit') game.station.view = 'chase';
    this.held.film = (cam) => {
      if (centre) {
        const at = centre(), d = num(o.dist, 14);
        cam.position.copy(at).addScaledVector(ahead(way()), d);
        cam.position.y = Math.max(at.y + num(o.up, d * 0.25), map.height(cam.position.x, cam.position.z, at.y) + 0.4);
        cam.lookAt(look?.() ?? at);
      } else {
        const { at, deg } = stand!;
        cam.position.copy(at);
        cam.lookAt(look?.() ?? at.clone().add(ahead(deg)).setY(at.y + Math.tan(pitch * DEG)));
      }
      if (pan) cam.rotateY(pan);
      if (tilt) cam.rotateX(tilt);
      if (roll) cam.rotateZ(roll);
      cam.fov = fov;
      cam.near = 0.25;
      cam.updateProjectionMatrix();
      cam.updateMatrixWorld();
    };
  }
  sharp() { const { game } = this.held; if (this.scale) game.picture.quality = { ...game.picture.quality, pixelRatio: this.scale }; if (game.battle.stage) game.picture.resize(); }

  readonly orders: Orders = {
    view: { opts: '', run: ([name = 'chase']) => { this.view(name); } },
    cam: { opts: 'look dist dir up fov pitch pan tilt roll', run: (args, o) => { this.camera(args, o); } },
    head: { opts: '', run: ([yaw = 'off', pitch]) => { this.held.head = yaw === 'off' ? null : { yaw: -num(yaw, 0) * DEG, pitch: num(pitch, 0) * DEG }; if (!this.held.head) this.held.game.station.pilot['free'] = false; } },
    scale: { opts: '', run: ([x = '1']) => { this.scale = num(x, 1); this.sharp(); } },
  };
}
