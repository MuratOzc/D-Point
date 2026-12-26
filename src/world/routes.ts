import { Nav, type NavInput } from './nav.ts';

const NONE: ReadonlySet<number> = new Set();

export class Routes {
  private readonly ways: NavInput;
  private readonly nav: Nav;
  private frail: Nav | null = null;
  private readonly rerouted = new Map<string, [x: number, z: number, r: number]>();
  constructor(ways: NavInput, cost?: Uint8Array) {
    this.ways = ways;
    this.nav = new Nav(ways, false, cost);
  }
  get cost(): Uint8Array { return this.nav.cost; }
  over(gone: ReadonlySet<number>, frail?: boolean): Nav {
    if (!frail) return this.nav;
    if (!this.frail) { this.frail = new Nav(this.ways, true); for (const [x, z, r] of this.rerouted.values()) this.frail.refresh(x, z, r, gone); }
    return this.frail;
  }
  reopen(x: number, z: number, r: number, destroyed: ReadonlySet<number>) {
    this.rerouted.set(`${x},${z},${r}`, [x, z, r]);
    this.nav.refresh(x, z, r, destroyed);
    this.frail?.refresh(x, z, r, destroyed);
  }
  restore() {
    for (const [x, z, r] of this.rerouted.values()) { this.nav.refresh(x, z, r, NONE); this.frail?.refresh(x, z, r, NONE); }
    this.rerouted.clear();
  }
}
