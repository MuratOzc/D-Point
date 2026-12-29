export type QualityTier = 'low' | 'medium' | 'high' | 'ultra';
export const TIERS: readonly QualityTier[] = ['low', 'medium', 'high', 'ultra'];
export type Step = QualityTier | 'phone';
export type Part = 'textures' | 'distance' | 'grass' | 'shadows' | 'clouds' | 'ao' | 'effects' | 'debris' | 'aa';
export const PARTS: readonly Part[] = ['textures', 'distance', 'grass', 'shadows', 'clouds', 'ao', 'effects', 'debris', 'aa'];
export type Level = QualityTier | 'off';
export type Rank = Exclude<QualityTier, 'ultra'>;
const RANKS: readonly Rank[] = ['low', 'medium', 'high'];
export const LEVELS: Record<Part, readonly Level[]> = { textures: RANKS, distance: RANKS, grass: ['off', ...TIERS], shadows: ['off', 'medium', 'high'], clouds: ['off', 'medium', 'high'], ao: ['off', 'high'], effects: RANKS, debris: RANKS, aa: ['off', 'high'] };
export type Upscaling = 'off' | 'quality' | 'balanced' | 'performance';
export const UPSCALING: readonly Upscaling[] = ['off', 'quality', 'balanced', 'performance'];
export interface Tune {
  scale: number;
  floor: number;
  cap: number;
  bloom: number;
  shafts: boolean;
  sharpen: number;
  grain: number;
  brightness: number;
}
export interface Graphics extends Tune, Record<Part, Level> { preset: 'auto' | Step | 'custom'; phone: boolean; floorSet: boolean; up: Upscaling; }
type Levels = Record<Exclude<Part, 'grass'>, Rank> & { grass: QualityTier };
export interface Quality {
  key: string;
  tier: QualityTier;
  phone: boolean;
  levels: Levels;
  pixelRatio: number; shadowMap: number; shadowCascades: number; grass: number; clouds: boolean; ao: boolean; aa: boolean; gathers: boolean; particles: number;
}
const TUNE = { floor: 0, cap: 0, bloom: 1, sharpen: 1, grain: 1, brightness: 1, up: 'off' } as const;
const all = (l: Rank): Record<Part, Level> => ({ textures: l, distance: l, grass: l, shadows: l, clouds: l, ao: 'high', effects: l, debris: l, aa: 'high' });
const PRESET: Record<QualityTier, Omit<Graphics, 'preset' | 'scale' | 'phone' | 'floorSet'>> = {
  low: { ...all('low'), grass: 'off', shadows: 'off', clouds: 'off', ao: 'off', aa: 'off', ...TUNE, up: 'performance', bloom: 0, sharpen: 0, grain: 0, shafts: false },
  medium: { ...all('medium'), ao: 'off', ...TUNE, up: 'balanced', shafts: true },
  high: { ...all('high'), ...TUNE, shafts: true },
  ultra: { ...all('high'), grass: 'ultra', ...TUNE, shafts: true },
};
const SCALE: Record<QualityTier, readonly [small: number, large: number]> = { low: [1, 0.75], medium: [1, 0.75], high: [1, 0.75], ultra: [1.5, 1] };
const PHONE_SCALE = 0.7;
export const ENOUGH = 1536;
/** Small pixels hide that there are fewer of them, but a laptop of 1920 × 1080 has none to spare, however far its page is enlarged. */
export const isLarge = (pixels: number, ratio: number): boolean => pixels > (ratio >= 1.3 ? 3e6 : 5e6);
export function preset(step: Step, large = false): Graphics {
  const tier = step === 'phone' ? 'low' : step;
  return { preset: step, phone: step === 'phone', floorSet: false, scale: SCALE[tier][large ? 1 : 0], ...PRESET[tier], ...(step === 'phone' && { scale: PHONE_SCALE, aa: 'high', up: 'off' }) };
}
export const ownOf = ({ brightness, cap, floor, floorSet }: Graphics): Pick<Graphics, 'brightness' | 'cap' | 'floor' | 'floorSet'> => ({ brightness, cap, floor, floorSet });
export const presetFor = (step: Step, large: boolean, g: Graphics): Graphics => ({ ...preset(step, large), ...ownOf(g) });

const SHADOWS: Record<Rank, readonly [cascades: number, map: number]> = { low: [0, 0], medium: [3, 1024], high: [3, 2048] };
const GRASS: Record<QualityTier, number> = { low: 0.2, medium: 0.4, high: 1, ultra: 2 }, PARTICLES: Record<Rank, number> = { low: 0.2, medium: 0.65, high: 1 };
const made = new Map<string, Quality>();
export function qualityOf(g: Graphics): Quality {
  const phone = g.phone && g.textures === 'low', gathers = g.up !== 'off', key = `${PARTS.map((p) => g[p]).join()}${phone ? ',phone' : ''}${gathers ? ',gathers' : ''}`;
  let q = made.get(key);
  if (!q) {
    const levels = Object.fromEntries(PARTS.map((p) => [p, g[p] === 'off' ? 'low' : g[p]])) as Levels, [shadowCascades, shadowMap] = SHADOWS[levels.shadows];
    const tier = levels.distance === 'high' && levels.grass === 'ultra' ? 'ultra' : levels.distance;
    made.set(key, q = { key, tier, phone, levels, pixelRatio: phone ? PHONE_SCALE : SCALE[tier][0], shadowMap, shadowCascades, grass: g.grass === 'off' ? 0 : GRASS[levels.grass], clouds: g.clouds !== 'off', ao: g.ao !== 'off', aa: g.aa !== 'off', gathers, particles: PARTICLES[levels.effects] });
  }
  return q;
}
export type At<P extends Part> = Quality & { tier: Levels[P] };
export const at = <P extends Part>(q: Quality, part: P): At<P> => ({ ...q, tier: q.levels[part] });
/** Levels that older versions had, and that looked like another one. */
const gone = (p: Part, l: QualityTier): Level => (l === 'ultra' || LEVELS[p].length === 2 ? 'high' : 'off');
export const QUALITY: Record<Step, Quality> = { phone: qualityOf(preset('phone')), low: qualityOf(preset('low')), medium: qualityOf(preset('medium')), high: qualityOf(preset('high')), ultra: qualityOf(preset('ultra')) };

export const TUNES = { scale: [0.5, 2], bloom: [0, 2], sharpen: [0, 3], grain: [0, 2], brightness: [0.7, 1.4] } as const satisfies Partial<Record<keyof Tune, readonly [number, number]>>;
export const FLOORS = [0, 30, 45, 60, 90, 120] as const, CAPS = [0, 30, 60, 90, 120, 144] as const;
export function cleanGraphics(raw: unknown, old?: unknown): Graphics {
  const s = (typeof raw === 'object' && raw ? raw : {}) as Record<string, unknown>, isTier = (x: unknown): x is QualityTier => TIERS.includes(x as QualityTier), isStep = (x: unknown): x is Step => x === 'phone' || isTier(x);
  if (!raw && isTier(old)) return { ...preset(old), preset: old === 'high' ? 'auto' : old };
  const named = isStep(s.preset) ? s.preset : 'high', out: Graphics = { ...preset(named), preset: s.preset === 'custom' || isStep(s.preset) ? s.preset : 'auto' };
  for (const p of PARTS) { const l = s[p]; if (LEVELS[p].includes(l as Level)) out[p] = l as Level; else if (isTier(l)) out[p] = gone(p, l); }
  for (const [k, [lo, hi]] of Object.entries(TUNES) as [keyof typeof TUNES, readonly [number, number]][]) if (Number.isFinite(s[k])) out[k] = Math.min(hi, Math.max(lo, s[k] as number));
  // Files without `up` upscaled whenever the smoothing was on Medium.
  out.up = UPSCALING.includes(s.up as Upscaling) ? s.up as Upscaling : s.aa === 'medium' ? 'balanced' : out.up;
  const known = (FLOORS as readonly unknown[]).includes(s.floor);
  // Files without `floorSet` hold 60 because that was the default, unless the player mixed the graphics by hand.
  out.floorSet = typeof s.floorSet === 'boolean' ? s.floorSet : known && s.preset === 'custom';
  if (known && out.floorSet) out.floor = s.floor as number;
  if ((CAPS as readonly unknown[]).includes(s.cap)) out.cap = s.cap as number;
  if (typeof s.shafts === 'boolean') out.shafts = s.shafts;
  if (typeof s.phone === 'boolean') out.phone = s.phone;
  return out;
}
