import type { ShellType } from '../../core/types/weapons.ts';
import { TIP_COLOUR } from '../../view/scenes/rackColours.ts';

const BODY: Partial<Record<ShellType, string>> = {
  APHE: 'M66 7H88C99 7.300 107 9.300 112 12C107 14.700 99 16.700 88 17H66Z',
  AP: 'M66 7H84C97 7.300 106 9.300 111 12C106 14.700 97 16.700 84 17H66Z',
  APCR: 'M66 7H78L82 8.600H88L108 11.400V12.600L88 15.400H82L78 17H66Z',
  APDS: 'M66 7H84L88 9L107 11.300V12.700L88 15L84 17H66Z',
  APFSDS: 'M66 10.900H70L73 7H79L82 10.700H110L117 12L110 13.300H82L79 17H73L70 13.100H66Z',
  HEAT: 'M66 7H86L93 9.800H110L113 11V13L110 14.200H93L86 17H66Z',
  HE: 'M66 7H86C98 7.400 106 9.200 110 10.800H114V13.200H110C106 14.800 98 16.600 86 17H66Z',
  HESH: 'M66 7H92C101 7.200 106 9.300 106 12C106 14.700 101 16.800 92 17H66Z',
};
const shapeOf = (t: ShellType): string => BODY[t] ?? BODY[t === 'HEVT' ? 'HE' : 'APHE']!;
const METAL: Partial<Record<ShellType, string>> = { HE: 'M104 8.900L110 10.800H114V13.200H110L104 15.100Z', HEVT: 'M99 8L110 10.800H114V13.200H110L99 16Z', APFSDS: 'M73 7H79L82 10.700V13.300L79 17H73L70 13.100V10.900Z' };

export function Round({ type, slim }: { type: ShellType; slim?: boolean }) {
  const body = shapeOf(type), metal = METAL[type];
  return (
    <svg className="round" viewBox={slim ? '14 2 106 20' : '0 1 120 22'} aria-hidden="true">
      <path d="M2 3.500H5V4.600H48L60 7H67V17H60L48 19.400H5V20.500H2Z" fill="#b98f3e" />
      <path d="M5 6.600H48L60 8.600H67V10.200H60L48 9H5Z" fill="#e7c981" />
      <path d="M5 16.200H48L60 14.900H67V17H60L48 19.400H5Z" fill="#7c5c26" />
      <path d={body} fill={TIP_COLOUR[type] ?? '#93a4ae'} />
      {metal && <path d={metal} fill={type === 'APFSDS' ? '#7f8c86' : '#c8c2b0'} />}
      <path d="M66 14.600H86C97 14.500 105 13.600 111 12C106 14.700 97 16.700 86 17H66Z" fill="#000" opacity={type === 'APFSDS' ? 0 : 0.26} />
      <rect x="69" y="6.500" width="2.600" height="11" fill="#b5653a" opacity={type === 'APFSDS' ? 0 : 1} />
    </svg>
  );
}
