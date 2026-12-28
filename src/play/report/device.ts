import type { Device } from '../../net/report.ts';

/** The family of a graphics card. The full name would help to tell people apart, so it stays on the player's device. */
export function cardOf(name: string): string {
  const hit = (re: RegExp) => re.exec(name), laptop = /laptop|mobile|max-q/i.test(name) ? ' laptop' : '';
  if (hit(/swiftshader|llvmpipe|software|basic render/i)) return 'No graphics card';
  const nvidia = hit(/\b(RTX|GTX|GT|MX)\s*(\d{3,4})/i);
  if (nvidia) return `NVIDIA ${nvidia[1]!.toUpperCase()} ${nvidia[2]!.length === 4 ? nvidia[2]!.slice(0, 2) : `${nvidia[2]![0]}00`}${laptop}`;
  if (hit(/nvidia|geforce|quadro/i)) return 'NVIDIA other';
  if (hit(/\barc\b/i)) return 'Intel Arc';
  if (hit(/intel/i)) return hit(/iris/i) ? 'Intel Iris' : hit(/uhd/i) ? 'Intel UHD' : 'Intel built-in';
  const rx = hit(/\bRX\s*(\d{3,4})/i);
  if (rx) return `AMD RX ${rx[1]![0]}${'0'.repeat(rx[1]!.length - 1)}`;
  if (hit(/radeon\(tm\) graphics|radeon graphics|vega \d\b|\b\d{3}M\b/i)) return 'AMD built-in';
  if (hit(/radeon|\bamd\b/i)) return 'AMD other';
  const apple = hit(/apple m(\d+)/i);
  if (apple) return `Apple M${apple[1]}`;
  if (hit(/apple/i)) return 'Apple other';
  const adreno = hit(/adreno\D*(\d)\d\d/i);
  if (adreno) return `Adreno ${adreno[1]}00`;
  return hit(/adreno/i) ? 'Adreno other' : hit(/mali/i) ? 'Mali' : hit(/xclipse/i) ? 'Xclipse' : hit(/powervr/i) ? 'PowerVR' : 'Unknown';
}
export function browserOf(agent: string): Device['browser'] {
  if (/\bEdg/.test(agent)) return 'edge';
  if (/\bOPR\//.test(agent)) return 'opera';
  if (/SamsungBrowser/.test(agent)) return 'samsung';
  if (/Firefox|FxiOS/.test(agent)) return 'firefox';
  if (/Chrome|CriOS/.test(agent)) return 'chrome';
  return /Safari/.test(agent) ? 'safari' : 'other';
}
/** An iPad calls itself a Mac, but no Mac has a touch screen. */
export function systemOf(agent: string, touches: number): Device['system'] {
  if (/iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touches > 1)) return 'ios';
  if (/Android/.test(agent)) return 'android';
  return /Windows/.test(agent) ? 'windows' : /Macintosh/.test(agent) ? 'mac' : /Linux|CrOS/.test(agent) ? 'linux' : 'other';
}
