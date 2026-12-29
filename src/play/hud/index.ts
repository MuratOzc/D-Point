import type { GameSession } from '../../battle/session.ts';
import { inkRatio } from '../../core/handheld.ts';
import type { SimEvent } from '../../core/types/events.ts';
import { AirHud } from './air.ts';
import { Approach } from './approach.ts';
import { ActionBar, BAR_HIGH } from './bar.ts';
import { BigMap } from './map/bigMap.ts';
import { BombView } from './bombs.ts';
import { ChaseSight } from './chase.ts';
import { AssistStack, rehearseAssists } from './assists.ts';
import { barOf, drawFilm, rehearseFilm } from './film.ts';
import { Feeds, drawAlarms, drawChat, drawNotices } from './feeds.ts';
import type { HudFrame } from './frame.ts';
import { glare } from './glare.ts';
import { Guide } from './guide.ts';
import { HintLine, cap } from './hint.ts';
import { drawFrames, drawLanding, drawService } from './landing.ts';
import { drawKills, rehearseKills } from './kills.ts';
import { MapCursor } from './map/mapCursor.ts';
import { LossPlate } from './losses.ts';
import { alarm } from './marks.ts';
import { drawFoeMarks, drawPings, drawTeams } from './markers.ts';
import { drawInside, drawMinimap, drawScore } from './panels.ts';
import { C } from '../../view/colours.ts';
import { Pen, loadHudFonts } from './pen.ts';
import { ModernSight, Ww2Sight, drawBinocular } from './sight.ts';
import { drawSites } from './sites.ts';
import type { SmallScreen, Told } from './small.ts';
import { Stamp, drawStruck } from './stamp.ts';
import { StatusPanel } from './status.ts';
import { Threats, drawThreats, lookDial } from './threats.ts';
import { VerdictSign } from './verdict.ts';
import { BOUNDARY_S, lastStand } from '../../battle/match/consts.ts';
import { touching } from '../input/touching.ts';
import { store } from '../store.ts';
import { phrase } from '../../words/index.ts';

export type { HudFrame, ScreenPoint, ViewMode } from './frame.ts';

const EDGE_M = 12, FRESH_S = 4;

export class HudOverlay {
  readonly canvas: HTMLCanvasElement;
  readonly feeds = new Feeds();
  readonly losses = new LossPlate();
  chatOpen = false;
  lowDpr = false;
  small: SmallScreen | null = null;
  set onPraise(f: (level: number) => void) { this.stamp.onPraise = f; }
  set onPress(f: ActionBar['onPress']) { this.bar.onPress = f; }
  private readonly stamp = new Stamp();
  private readonly assists = new AssistStack();
  private readonly verdict = new VerdictSign();
  private readonly pen: Pen;
  private readonly status = new StatusPanel();
  private readonly bar = new ActionBar();
  private readonly chase = new ChaseSight();
  private readonly glass = new Ww2Sight();
  private readonly display = new ModernSight();
  private readonly air = new AirHud();
  private readonly bombs = new BombView();
  readonly cursor = new MapCursor();
  private readonly sheet = new BigMap();
  private readonly threats = new Threats();
  private readonly approach = new Approach();
  private readonly guide = new Guide();
  private readonly hint = new HintLine();
  private outS = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = new Pen(canvas.getContext('2d')!);
    void this.bar.pictures.load();
    void loadHudFonts().then(() => { this.pen.ready = true; });
  }
  /** Draws out of sight what first shows in the middle of a fight. The browser builds a program for each at its first use, and the picture stands still for that. */
  rehearse() {
    for (const part of [this.stamp, this.status, this.losses]) this.aside(256, 256, 1, (p) => { part.rehearse(p); });
    this.aside(innerWidth, innerHeight, inkRatio(), rehearseFilm);
    this.aside(innerWidth, innerHeight, inkRatio(), rehearseKills);
    this.aside(innerWidth, innerHeight, inkRatio(), rehearseAssists);
    this.aside(innerWidth, innerHeight, inkRatio(), (p) => { this.verdict.rehearse(p); });
  }
  unroll(s: GameSession) {
    this.aside(innerWidth, innerHeight, inkRatio(), (p) => { this.sheet.unroll(p, s); });
  }
  private aside(w: number, h: number, dpr: number, draw: (p: Pen) => void) {
    const cv = new OffscreenCanvas(256, 256), p = new Pen(cv.getContext('2d') as unknown as CanvasRenderingContext2D);
    p.begin(w, h, dpr);
    // A canvas of its own, cleared first: otherwise the browser builds other programs than the ones the fight needs.
    p.c.clearRect(0, 0, w, h);
    draw(p);
    cv.transferToImageBitmap().close();
  }
  onEvent(e: SimEvent, session: GameSession) { this.feeds.onEvent(e, session); this.threats.onEvent(e, session, this.feeds.clock); }
  draw(f: HudFrame) {
    const dpr = this.lowDpr ? 1 : inkRatio(), p = this.pen, cw = Math.round(f.width * dpr), ch = Math.round(f.height * dpr), v = f.vehicle, fd = this.feeds, { small } = this, room = small?.room;
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    p.begin(f.width, f.height, dpr, !small && f.height <= 520 ? 0.62 : undefined);
    p.glare = f.thermal && f.view === 'sight' ? 0.2 : glare(f.session.world.weather, f.session.map.climate);
    p.c.clearRect(0, 0, f.width, f.height);
    fd.tick(Math.max(0, f.dt));
    if (v && v.id !== this.bar.id) this.threats.clear();
    this.threats.tick(fd.clock);
    this.cursor.tick(f.dt, f.keysHeld.map && !!v, !!v);
    const home = v && f.def?.kind === 'air' && !f.def.rotor ? this.approach.next(v, f.def, f.session.map) : null, hint = this.guide.next(f, home !== null, this.threats.under(fd.clock)), told = (): Told => ({ slots: v ? this.bar.read(f) : [], pictures: this.bar.pictures, feeds: fd, home, hint, cursor: this.cursor });

    if (f.view === 'nuke') { this.bombs.nuke(p, f, fd); if (this.chatOpen || !fd.nuke || fd.clock - fd.nuke.at > 3) drawChat(p, fd, this.chatOpen); return; }
    if (f.view === 'killcam') { if (f.film) drawFilm(p, f.film, room?.edge); this.verdict.draw(p, f, barOf(p) + 10 * p.k); return; }
    if (f.keysHeld.map && v) { this.sheet.draw(p, f, fd, this.cursor, this.threats); if (small) small.draw(p, f, told()); else { drawScore(p, f); this.status.draw(p, f, dpr); drawKills(p, fd.kills, fd.clock); } this.verdict.draw(p, f, 13 * p.r); return; }
    this.sheet.shut();
    const ground = f.def?.kind === 'ground', film = f.view === 'bombcam', away = film || f.view === 'bombsight';
    if (v && ground && f.view === 'sight') (f.def!.era === 'ww2' ? this.glass : this.display).draw(p, f);
    else if (f.view === 'binocular') drawBinocular(p, f);
    else if (f.view === 'bombsight') this.bombs.sight(p, f);
    else if (film) this.bombs.camera(p, f, fd);
    drawTeams(p, f);
    if (home && !away) drawFrames(p, f, home);
    if (!film) drawSites(p, f, home, fd.nuke, this.losses.low, room?.sites);
    if (f.view === 'bombsight') this.bombs.call(p, f);
    drawFoeMarks(p, f, fd.notes);
    drawPings(p, f, fd.notes);
    if (v && ground && f.view === 'chase') this.chase.draw(p, f);
    let y = this.air.top = room?.top ?? 13 * p.r;
    if (v && away) this.air.drawAway(p, f);
    else if (v && f.def?.kind === 'air') this.air.draw(p, f, home?.leg === 'final' || home?.leg === 'flare');
    if (v && !ground) y = this.air.top;
    if (v) drawThreats(p, this.threats.list, fd.clock, lookDial(p, f));
    if (small) small.draw(p, f, told()); else drawScore(p, f);
    if (v) y = this.trouble(p, f, y, home !== null);
    if (!film) y = drawInside(p, f, y);
    let floor = f.height - BAR_HIGH * p.k;
    if (v && !film) {
      if (!small) this.status.draw(p, f, dpr);
      floor = room?.floor ?? this.bar.draw(p, f, fd, this.cursor.bail);
      if (home && !away) drawLanding(p, home, v.service ?? null, floor);
      else if (v.service && (ground || v.service.left > 0) && f.view === 'chase') drawService(p, v.service, phrase`Taking on ammunition and repairing`, floor);
      if (!store.get().scoreboard && !small) drawMinimap(p, f, fd);
      this.hint.draw(p, this.chatOpen || store.get().scoreboard || (ground && f.vehicle!.fire > 0) || (small && (this.stamp.busy || y > small.room.top || fd.notices.some((n) => fd.clock - n.at < FRESH_S) || lastStand(f.session.world))) ? null : hint, small ? 'middle' : 3 * p.r, room?.hint ?? f.height - 27 * p.r, f.dt);
    }
    this.losses.draw(p, f, fd.paid, room?.loss);
    drawStruck(p, f, fd);
    drawKills(p, fd.kills, fd.clock, room?.kills);
    if (!small || !this.stamp.busy) drawChat(p, fd, this.chatOpen, room?.chat);
    y = this.stamp.draw(p, fd, Math.max(drawAlarms(p, f, fd, y), small ? 0 : 14 * p.r), !!small, f.dt);
    y = this.verdict.draw(p, f, drawNotices(p, fd, y, this.stamp.busy));
    this.assists.draw(p, fd.assists, fd.clock, f.dt, y, this.stamp.busy);
    if (f.film) drawFilm(p, f.film, room?.edge);
    if (store.get().settings.showFps) p.text(`${store.get().fps} fps`, room?.fps.x ?? 12 * p.k, room?.fps.y ?? 18 * p.k, 13, C.dim);
  }
  private trouble(p: Pen, f: HudFrame, top: number, homeward: boolean) {
    const v = f.vehicle!, { map } = f.session, ground = f.def!.kind === 'ground', half = ground ? map.groundHalf : map.airHalf, far = Math.max(Math.abs(v.pos.x), Math.abs(v.pos.z));
    let y = top;
    this.outS = far > half ? this.outS + f.dt : 0;
    if (far > (ground ? half - EDGE_M : homeward ? half : half * 0.94)) y = alarm(p, y, phrase`Turn back`, this.outS > 0 ? phrase`${Math.max(0, Math.ceil(BOUNDARY_S - this.outS))} s` : '');
    if (ground && v.fire > 0 && v.repair.kind !== 'extinguish') y = alarm(p, y, phrase`Fire`, v.fpe <= 0 ? phrase`No extinguisher left` : touching.on ? phrase`Put it out` : phrase`${cap('extinguish', 'ground')} Put it out`);
    return y;
  }
  clear() { const c = this.pen.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); this.bar.id = this.approach.id = -1; this.threats.clear(); }
}
