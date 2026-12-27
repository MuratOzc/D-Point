import type { Orders } from './args.ts';
import type { Held } from './held.ts';

const STYLE = 'debug-hide';

export class Hide {
  private readonly held: Held;
  private list: string[] = [];

  constructor(held: Held) { this.held = held; }

  private sites(on: boolean) { const stage = this.held.game.battle.stage; if (stage) if (on) stage.fx['border'].mesh.layers.enable(0); else stage.fx['border'].mesh.layers.disableAll(); return !!stage; }
  clear() { document.getElementById(STYLE)?.remove(); this.list = []; this.sites(true); }
  private hide(what: string[]) {
    if (what[0] === 'off') { this.clear(); return { hidden: [] }; }
    if (!what.length) throw new Error('hide sites|hud|<css selector> ...  or  hide off');
    for (const x of what) {
      if (x === 'sites') { if (!this.sites(false)) throw new Error('the sites belong to a battle: map first'); } else if (x !== 'hud' && !document.querySelector(x)) throw new Error(`nothing on the page is "${x}"`);
      if (!this.list.includes(x)) this.list.push(x);
    }
    const css = this.list.filter((x) => x !== 'sites').map((x) => (x === 'hud' ? '#hud' : x));
    const e = document.getElementById(STYLE) ?? document.head.appendChild(Object.assign(document.createElement('style'), { id: STYLE }));
    e.textContent = css.length ? `${css.flatMap((x) => [x, `${x} *`]).join(',')}{visibility:hidden!important}` : '';
    return { hidden: this.list };
  }

  readonly orders: Orders = { hide: { opts: '', run: (what) => this.hide(what) } };
}
