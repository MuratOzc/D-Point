import { needs } from '../../view/prepare/needs.ts';
import { store } from '../store.ts';

type Part = 'map' | 'files' | 'vehicles' | 'graphics';
const SHARE: Record<Part, number> = { map: 0.24, files: 0.42, vehicles: 0.14, graphics: 0.18 };

export class Progress {
  private at: Record<Part, number> = { map: 0, files: 0, vehicles: 0, graphics: 0 };
  private step = '';
  private shown = 0;
  private timer = 0;
  begin(): void {
    this.end();
    this.at = { map: 0, files: 0, vehicles: 0, graphics: 0 };
    this.shown = 0;
    this.step = 'Preparing the battlefield';
    this.timer = window.setInterval(() => this.show(), 100);
    this.show();
  }
  end(): void { clearInterval(this.timer); this.timer = 0; }
  map(step: string, f: number): void { this.step = step; this.set('map', f); }
  set(part: Part, f: number): void { this.at[part] = Math.max(this.at[part], f); this.show(); }
  private show(): void {
    if (!this.timer) return;
    const { got, all } = needs(), { at } = this;
    at.files = all ? got / all : at.map < 1 ? 0 : 1;
    const label = at.map < 1 ? this.step : at.files < 1 ? `Downloading, ${got} of ${all} files` : at.vehicles < 1 ? 'Building vehicles' : at.graphics < 1 ? 'Preparing the graphics' : 'Taking positions';
    this.shown = Math.max(this.shown, (Object.keys(SHARE) as Part[]).reduce((n, k) => n + SHARE[k] * at[k], 0));
    const was = store.get().loading, f = Math.round(this.shown * 100) / 100;
    if (was?.label !== label || was.f !== f) store.set({ loading: { label, f } });
  }
}
