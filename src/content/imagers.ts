export interface Imager {
  cols: number;
  rows: number;
  label: string;
  noise: number;
  lines: number;
  droop: number;
  lagS: number;
  reachM: number;
  tint: readonly [number, number, number];
}
export const IMAGERS: Record<1 | 2 | 3, Imager> = {
  1: { cols: 500, rows: 300, label: '1st generation', noise: 0.17, lines: 0.2, droop: 0.4, lagS: 0.05, reachM: 2600, tint: [0.8, 1, 0.82] },
  2: { cols: 800, rows: 600, label: '2nd generation', noise: 0.08, lines: 0.05, droop: 0.12, lagS: 0.018, reachM: 4200, tint: [0.94, 1, 0.96] },
  3: { cols: 1200, rows: 800, label: '3rd generation', noise: 0.03, lines: 0, droop: 0, lagS: 0, reachM: 9000, tint: [0.98, 1, 0.99] },
};
