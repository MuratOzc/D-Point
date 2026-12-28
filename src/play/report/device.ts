import type { Device } from '../../net/report.ts';

/** Only names known here leave the device: the raw text can hold driver and kernel versions, which help to tell people apart. */
export function cardOf(raw: string): string {
  const name = raw.replace(/\((R|TM)\)/gi, ' ').replace(/\s+/g, ' '), hit = (re: RegExp) => re.exec(name);
  const tell = (...parts: (string | false | undefined)[]) => [...parts, /laptop|mobile|max-q/i.test(name) && 'laptop', /or similar/i.test(name) && 'or similar'].filter(Boolean).join(' ');
  if (hit(/swiftshader|llvmpipe|software|basic render/i)) return 'No graphics card';
  const nvidia = hit(/\b(RTX|GTX|GTS|GT|MX) ?(\d{3,4})(?: ?(Ti))?(?: ?(Super))?\b/i);
  if (nvidia) return tell('NVIDIA', nvidia[1]!.toUpperCase(), nvidia[2], nvidia[3] && 'Ti', nvidia[4] && 'Super');
  const pro = hit(/\b(?:Quadro (?:RTX )?|RTX (?:PRO )?)[A-Z]?\d{3,4}\b/i);
  if (pro) return tell('NVIDIA', pro[0]);
  if (hit(/nvidia|geforce|quadro/i)) return 'NVIDIA other';
  const arc = hit(/\bArc(?: Pro)? ([AB]?\d{2,3}[A-Z]?)\b/i);
  if (arc) return tell('Intel Arc', arc[1]);
  if (hit(/\barc\b/i)) return 'Intel Arc';
  if (hit(/intel/i)) {
    const own = hit(/\b(Iris Xe|Iris Plus|Iris Pro|Iris|UHD|HD)\b(?: Graphics)?(?: ([A-Z]?\d{3,4})\b)?/i);
    return own ? tell('Intel', own[1], own[2]) : 'Intel built-in';
  }
  const rx = hit(/\bRX ?(\d{3,4})(?: ?(XTX|XT|GRE|M|S))?\b/i);
  if (rx) return tell('AMD RX', `${rx[1]}${/^[MS]$/i.test(rx[2] ?? '') ? rx[2] : ''}`, /^(XTX?|GRE)$/i.test(rx[2] ?? '') && rx[2]!.toUpperCase());
  const amd = hit(/\bRadeon (?:(Pro) )?((?:R[579]|HD|RX Vega|Vega|VII|W)? ?(?:M?\d{1,4}[MSX]?)?)\b/i), model = amd?.[2]?.trim();
  if (model) return tell('AMD Radeon', amd![1], model);
  if (hit(/radeon graphics/i)) return 'AMD built-in';
  if (hit(/radeon|\bamd\b/i)) return 'AMD other';
  const apple = hit(/apple (m\d+)(?: (pro|max|ultra))?\b/i);
  if (apple) return tell('Apple', apple[1], apple[2]);
  if (hit(/apple/i)) return 'Apple other';
  const phone = hit(/\b(Adreno|Mali|Immortalis|Xclipse)[ -]+((?:[A-Z]\d-|[A-Z])?\d{2,4})\b/i) ?? hit(/\b(PowerVR)(?: Rogue)? ([A-Z]{1,3}\d{4})\b/i);
  if (phone) return tell(phone[1], phone[2]);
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
