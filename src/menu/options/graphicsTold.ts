import type { Part, TUNES } from '../../view/gpu/quality.ts';

type Told = Part | keyof typeof TUNES | 'up' | 'cap' | 'fps' | 'full' | 'fov' | 'shake' | 'shafts' | 'floor';
/** `scene`: a battle has to build its scene anew for it. */
export const TOLD: Record<Told, { name: string; text: string; scene?: true }> = {
  scale: { name: 'Resolution', text: 'How many pixels the game draws. 100 % fits your screen exactly.' },
  up: { name: 'Upscaling', text: 'Draws a smaller picture and rebuilds the rest: more frames a second, but blurrier while you move. Quality draws 67 to 84 % of the resolution, Balanced 50 to 67 %, Performance 30 to 50 %.' },
  cap: { name: 'Frame limit', text: 'Stops at this many frames a second. Saves battery and keeps the fans quiet.' },
  fps: { name: 'Show frame rate', text: 'Shows the frames a second during a battle.' },
  full: { name: 'Full screen', text: 'Fills the whole screen.' },
  fov: { name: 'Field of view', text: 'How much you see to the left and right.' },
  brightness: { name: 'Brightness', text: 'Makes the whole picture lighter or darker.' },
  shake: { name: 'Camera shake', text: 'How much hits and explosions shake the view.' },
  textures: { name: 'Textures', text: 'How sharp the ground, houses and vehicles look up close.', scene: true },
  distance: { name: 'Detail far away', text: 'How far away trees, houses and the ground keep their full shape.', scene: true },
  grass: { name: 'Grass', text: 'How thick the grass is and how far it reaches.', scene: true },
  shadows: { name: 'Shadows', text: 'Off leaves only a dark spot under vehicles. High has the sharpest edges.', scene: true },
  clouds: { name: 'Clouds', text: 'Flat is a painted sky. Medium and High have clouds with real depth.', scene: true },
  effects: { name: 'Smoke, fire and rain', text: 'How thick smoke, fire and rain are.', scene: true },
  debris: { name: 'Flying debris', text: 'How many pieces fly off when something breaks.', scene: true },
  shafts: { name: 'Sun rays', text: 'Beams of light when you look towards the sun.' },
  aa: { name: 'Smooth edges', text: 'Removes the small steps on slanted edges. Upscaling does this by itself.' },
  ao: { name: 'Shade in corners', text: 'Darkens corners and the ground under vehicles.' },
  bloom: { name: 'Glow', text: 'The light around fire, flashes and the sun.' },
  sharpen: { name: 'Sharpness', text: 'Makes fine lines crisper.' },
  grain: { name: 'Film grain', text: 'Fine noise, as in a film.' },
  floor: { name: 'Keep at least', text: 'Lowers the resolution for a moment whenever the game drops below this.' },
};
export const isTold = (k: string): k is Told => k in TOLD;
