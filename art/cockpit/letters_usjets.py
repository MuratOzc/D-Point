"""Lettering of the American jets, laid out like letters_german.py. Names that begin with `s_` are strips of legends that lie flush on a console board."""
BACK, WHITE, DARK, AMBER, GREENISH = (36, 38, 39), (222, 224, 218), (24, 25, 26), (212, 160, 40), (120, 190, 130)
RED, YELLOW, INK, LIT = (158, 28, 22), (214, 166, 34), (22, 22, 22), (206, 210, 204)


def cells(words, cols, rows, ink=None, back=None, size=.30, line=(70, 73, 74)):
    """A grid of legends; a word may hold a line break."""
    def draw(p):
        for i, t in enumerate(words):
            c, r = i % cols, i // cols
            x, y = (c + .5) / cols, (r + .5) / rows
            k = back[i] if isinstance(back, (list, tuple)) and isinstance(back[0], tuple) else back
            p.rect(c / cols, r / rows, (c + 1) / cols, (r + 1) / rows, k, line, 1)
            parts = t.split('\n')
            for j, q in enumerate(parts):
                p.text(x, y + (j - (len(parts) - 1) / 2) * size * 1.02 / rows, q, size / rows, ink, .88 / cols, True)
    return draw


def strip(*words):
    def draw(p):
        for i, t in enumerate(words):
            p.text((i + .5) / len(words), .5, t, .74, None, .96 / len(words))
    return draw


def head(word):
    def draw(p):
        p.line(.02, .5, .98, .5, px=2)
        half = min(.42, .021 * len(word) + .04)
        p.rect(.5 - half, 0, .5 + half, 1, BACK)
        p.text(.5, .5, word, .84, None, .8, True)
    return draw


def lines(*rows):
    """Rows of text without screws; a star makes one bold."""
    def draw(p):
        for i, t in enumerate(rows):
            big = t.startswith('*')
            p.text(.5, (i + .5 + .1 * (len(rows) > 1)) / (len(rows) + .2 * (len(rows) > 1)), t.lstrip('*'), (.86 if big else .7) / len(rows), None, .9, big)
    return draw


def hazard(*rows):
    def draw(p):
        n, k = 9, p.h / p.w * .5
        for i in range(-1, n + 1):
            for y0, y1 in ((0, .22), (.78, 1)):
                x = i / n
                q = [p.at(x, y1), p.at(x + .5 / n, y1), p.at(x + .5 / n + k * .4, y0), p.at(x + k * .4, y0)]
                p.d.polygon([(min(max(a, p.box[0]), p.box[2] - 1), b) for a, b in q], fill=INK)
        for i, t in enumerate(rows):
            p.text(.5, .5 + (i - (len(rows) - 1) / 2) * .27, t, .30 if len(rows) > 1 else .46, INK, .92, True)
    return draw


def reg(p):
    p.rect(.03, .04, .97, .96, None, WHITE, 2)
    p.text(.5, .14, 'OXYGEN REGULATOR', .13, bold=True)
    p.text(.20, .34, 'FLOW', .11)
    p.rect(.10, .42, .30, .60, (210, 206, 180))
    p.text(.70, .34, 'SUPPLY PSI', .11)
    for x, t in ((.18, 'EMER'), (.5, '100%'), (.82, 'ON')):
        p.text(x, .74, t, .12)
    for x, t in ((.18, 'TEST'), (.5, 'NORM'), (.82, 'OFF')):
        p.text(x, .88, t, .12)


F16_LIGHTS = 'FLCS\nFAULT|ENGINE\nFAULT|AVIONICS\nFAULT|SEAT NOT\nARMED|ELEC\nSYS|SEC|EQUIP\nHOT|NWS\nFAIL|PROBE\nHEAT|FUEL/OIL\nHOT|RADAR\nALT|ANTI\nSKID|CADC|INLET\nICING|IFF|HOOK|STORES\nCONFIG|OVER\nHEAT|OBOGS|CABIN\nPRESS'.split('|')
A10_LIGHTS = 'ENG START\nCYCLE|L-HYD\nPRESS|R-HYD\nPRESS|GUN\nUNSAFE|ANTI\nSKID|L-HYD\nRES|R-HYD\nRES|OXY\nLOW|ELEV\nDISENG|AIL\nDISENG|SEAT NOT\nARMED|BLEED\nAIR LEAK|L-ENG\nHOT|R-ENG\nHOT|WIND\nSHIELD|L-FUEL\nLOW|R-FUEL\nLOW|L-GEN|R-GEN|INST\nINV'.split('|')
B2_LIGHTS = 'ENG 1|ENG 2|ENG 3|ENG 4|HYD\nSYS 1|HYD\nSYS 2|HYD\nSYS 3|HYD\nSYS 4|GEN 1|GEN 2|GEN 3|GEN 4|FUEL\nXFER|BAY\nDOOR L|BAY\nDOOR R|FLT\nCONT'.split('|')

DIALS = {
    'psi': dict(size=30, words='0 1 2 3 4 5'.split(), unit='PSI', hand=.5),
    'cabin': dict(size=36, words='0 1 2 3 4 5'.split(), unit='CABIN', hand=-.9),
    'epu': dict(size=30, words='0 20 40 60 80 100'.split(), unit='EPU %', hand=2.2),
    'quant': dict(size=36, lo=-2, hi=2, n=21, words='0 1 2 3 4 5'.split(), unit='LOX', hand=1.1, red=(-2, -1.5)),
}
P = lambda name, w, h, lines, back=BACK, ink=WHITE, *px: (name, w, h, back, ink, lines, *px)
S = lambda name, w, *words: P('s_' + name, w, 4.6, strip(*words))
H = lambda name, w, word: P('h_' + name, w, 5, head(word))
KEYS = '1\nILS|2\nALOW|3|RCL|4\nSTPT|5\nCRUS|6\nTIME|ENTR|7\nMARK|8\nFIX|9\nA-CAL|0\nM-SEL'.split('|')
PLATES = [
    P('icpkeys', 50, 38, cells(KEYS, 4, 3, INK, LIT, .34), DARK), P('icptop', 62, 11, cells('COM\n1|COM\n2|IFF|LIST|A-A|A-G'.split('|'), 6, 1, WHITE, (52, 54, 55), .36), DARK),
    P('ufckeys', 48, 48, cells('1|2|3|FUNC|4|5|6|SPC|7|8|9|LTR|BCK|0|/|ENTR'.split('|'), 4, 4, WHITE, (46, 48, 49), .42), DARK), P('fmskeys', 74, 40, cells('A B C D E F G H I J K L M N O P Q R S T U V W X Y Z . /'.split(), 7, 4, WHITE, (46, 48, 49), .5), DARK),
    P('f16lights', 60, 44, cells(F16_LIGHTS, 4, 5, AMBER, (30, 28, 24), .33), DARK), P('a10lights', 64, 46, cells(A10_LIGHTS, 4, 5, AMBER, (30, 28, 24), .33), DARK), P('b2lights', 56, 34, cells(B2_LIGHTS, 4, 4, AMBER, (30, 28, 24), .33), DARK),
    P('brow_l', 22, 11, cells(['MASTER\nCAUTION'], 1, 1, AMBER, (34, 30, 22), .36), DARK), P('brow_f', 18, 10, cells(['ENG\nFIRE'], 1, 1, (226, 84, 62), (40, 22, 20), .38), DARK), P('brow_e', 18, 10, cells(['HYD/OIL\nPRESS'], 1, 1, (226, 84, 62), (40, 22, 20), .38), DARK),
    P('brow_c', 18, 10, cells(['CANOPY'], 1, 1, (226, 84, 62), (40, 22, 20), .42), DARK), P('brow_t', 18, 10, cells(['TF\nFAIL'], 1, 1, AMBER, (34, 30, 22), .38), DARK), P('aoa_l', 12, 30, cells(['V', 'O', 'A'], 1, 3, GREENISH, (26, 32, 27), .7), DARK), P('ready_l', 18, 26, cells(['READY', 'LATCHED', 'DISC'], 1, 3, GREENISH, (26, 32, 27), .42), DARK),
    P('jett', 30, 24, hazard('EMER STORES', 'JETTISON'), YELLOW, INK), P('eject', 34, 13, hazard('PULL TO EJECT'), YELLOW, INK), P('chute', 46, 13, hazard('EMERGENCY MANUAL CHUTE'), YELLOW, INK), P('stripes', 40, 10, hazard(), YELLOW, INK),
    P('regul', 58, 46, reg), P('canopy', 34, 16, lines('CANOPY JETTISON', '*PULL')), P('lift', 13, 17, lines('LIFT', 'TO', 'ROTATE'), (190, 192, 188), INK), P('compass', 40, 30, lines('COMPASS CORRECTION', 'N 000  E 091  S 181', 'STEER 359  090  180'), (222, 222, 212), INK),
    P('acesdata', 52, 30, lines('*ACES II', 'ADVANCED CONCEPT EJECTION SEAT', 'P/N J114900-507', 'DANGER  EXPLOSIVE DEVICES'), (186, 190, 188), INK), P('armed', 24, 9, lines('*ARMED'), RED), P('safe', 24, 9, lines('*SAFE'), (198, 202, 198), INK), P('danger', 36, 18, lines('*DANGER', 'EJECTION SEAT'), RED),
    P('tail_f', 34, 11, lines('91-0366   F-16C')), P('tail_a', 34, 11, lines('80-0184   A-10C')), P('tail_b', 40, 11, lines('88-0329   SPIRIT')), P('limits', 44, 34, lines('*GEAR 300 KTS', 'LDG LTS 250 KTS', 'SPD BRK  43 DEG MAX', 'CANOPY OPEN 70 KTS')), P('fuselims', 20, 5, lines('CB PANEL')),
    P('pilot', 40, 9, lines('*PILOT')), P('copilot', 60, 9, lines('*MISSION CMDR')), P('gearplate', 26, 9, lines('LANDING GEAR')), P('up', 10, 6, lines('UP')), P('dn', 10, 6, lines('DN')), P('wheels', 24, 8, lines('WHEELS DOWN')), P('smoke', 28, 7, lines('FUEL FLOW')),
    H('fuel', 46, 'FUEL'), H('elec', 46, 'ELEC'), H('epu', 46, 'EPU'), H('start', 46, 'ENG & JET START'), H('audio', 46, 'AUDIO'), H('uhf', 46, 'UHF'), H('flt', 46, 'FLT CONTROL'), H('trim', 46, 'MANUAL TRIM'), H('ext', 46, 'EXT LIGHTING'),
    H('iff', 46, 'IFF'), H('test', 46, 'TEST'), H('ecm', 46, 'ECM'), H('sensor', 46, 'SNSR PWR'), H('hud', 46, 'HUD'), H('int', 46, 'INT LIGHTING'), H('air', 46, 'AIR COND'), H('avionics', 46, 'AVIONICS POWER'), H('ice', 46, 'ANTI ICE'), H('voice', 46, 'VOICE MESSAGE'),
    H('sas', 46, 'SAS'), H('emer', 46, 'EMER FLT CONTROL'), H('throttle', 46, 'THROTTLE'), H('env', 46, 'ENVIRONMENT'), H('ils', 46, 'ILS'), H('tacan', 46, 'TACAN'), H('nav', 46, 'NAV MODE'), H('cmsp', 46, 'CMSP'), H('ahcp', 46, 'ARMAMENT HUD CONTROL'), H('cdu', 46, 'CDU'),
    H('bay', 46, 'WEAPON BAY'), H('mission', 46, 'MISSION DATA'), H('engine', 46, 'ENGINE'), H('comm', 46, 'COMM'), H('hyd', 46, 'HYDRAULICS'), H('sweep', 46, 'SPLIT RUDDER'), H('press', 46, 'CABIN PRESS'),
    S('onoff3', 95, 'ON', 'NORM', 'OFF'), S('onoff5', 95, 'ON', 'AUTO', 'OFF', 'TEST', 'ON'), S('fuel', 95, 'MASTER', 'TANK INERTING', 'ENG FEED', 'AIR REFUEL'), S('elec', 95, 'MAIN PWR', 'BATT', 'FLCS PMG', 'CAUTION RESET'), S('start', 95, 'JFS START 1', 'OFF', 'START 2', 'AB RESET'),
    S('audio', 95, 'COMM 1', 'COMM 2', 'SECURE', 'MSL', 'THREAT', 'TF'), S('uhf', 95, '2', '4', '3', '0', '0', '0'), S('uhf2', 95, 'MANUAL', 'PRESET', 'GRD', 'BOTH'), S('flt', 95, 'DIGITAL', 'ALT FLAPS', 'LE FLAPS', 'FLCS RESET'), S('trim', 95, 'ROLL', 'YAW', 'PITCH'), S('ext', 95, 'ANTI-COLL', 'POSITION', 'FORM', 'AERIAL REFUEL'),
    S('iff', 95, 'M-1', 'M-3', 'M-4', 'C&I', 'MASTER'), S('test', 95, 'FIRE & OHEAT', 'OXY QTY', 'MAL & IND LTS', 'PROBE HEAT'), S('ecm', 95, '1', '2', '3', '4', '5', 'OPR'), S('sensor', 95, 'LEFT HDPT', 'RIGHT HDPT', 'FCR', 'RDR ALT'), S('hud', 95, 'SCALES', 'FPM', 'DED/PFLD', 'DEPR RET', 'SPEED', 'ALT'), S('int', 95, 'PRIMARY', 'FLOOD', 'DATA', 'BRT'), S('int2', 95, 'CONSOLES', 'INST PNL', 'DISPLAY', 'DIM'),
    S('air', 95, 'TEMP', 'AIR SOURCE', 'DEFOG'), S('avionics', 95, 'MMC', 'ST STA', 'MFD', 'UFC', 'GPS', 'DL'), S('ins', 95, 'OFF', 'STOR HDG', 'NORM', 'NAV', 'ATT'), S('arm', 34, 'ARM'), S('master', 34, 'MASTER ARM'), S('laser', 34, 'LASER ARM'), S('alt', 34, 'ALT REL'), S('hook', 34, 'HOOK'),
    S('sas', 95, 'YAW L', 'YAW R', 'PITCH L', 'PITCH R', 'T/O TRIM'), S('emer', 95, 'SPD BK', 'FLAP', 'AILERON', 'ELEVATOR'), S('env', 95, 'TEMP LEVEL', 'FLOW', 'WINDSHIELD', 'PITOT HEAT'), S('tacan', 95, 'CHANNEL', 'VOL', 'T/R', 'X/Y'), S('nav', 95, 'HARS', 'EGI', 'TISL', 'STR PT', 'ANCHR', 'ILS'), S('cmsp', 95, 'MWS', 'JMR', 'RWR', 'DISP', 'MODE'), S('ahcp', 95, 'MASTER', 'GUN/PAC', 'LASER', 'TGP', 'ALT SCE', 'HUD'),
    S('throt', 95, 'OFF', 'IDLE', 'MIL', 'MAX'), S('bay', 95, 'LEFT', 'RIGHT', 'OPEN', 'CLOSE', 'JETT'), S('mission', 95, 'LOAD', 'NAV', 'TGT', 'COMM', 'SAR', 'ZEROIZE'), S('engine', 95, '1', '2', '3', '4'), S('lights4', 95, 'LDG', 'TAXI', 'NAV', 'ANTI-COLL'), S('anti', 95, 'ANTI-SKID', 'PARK BRAKE', 'LANDING', 'DN LOCK REL'), S('brake', 34, 'PARK BRAKE'),
    P('fire64', 62, 26, cells('FIRE\n1|FIRE\nAPU|FIRE\n2|PRI\nDISCH|RES\nDISCH|TEST'.split('|'), 3, 2, AMBER, (40, 26, 22), .30), DARK, WHITE, 2300), P('ku64', 72, 48, cells(list('ABCDEF123GHIJKL456MNOPQR789STUVWX.0-') + ['YZ', '/', 'BKS', 'SPC', '<', '>', '+', '*', 'ENT'], 9, 5, WHITE, (46, 48, 49), .40), DARK, WHITE, 1900),
    P('brow_w', 22, 11, cells(['MASTER\nWARN'], 1, 1, (226, 84, 62), (40, 22, 20), .36), DARK), P('tail_64', 34, 11, lines('97-5027   AH-64D')),
    H('power', 46, 'POWER LEVERS'), H('emerg', 46, 'EMERGENCY'), H('nvs', 46, 'NVS MODE'), H('video', 46, 'VIDEO'), H('rtr', 46, 'RTR BRK'),
    S('power', 95, 'OFF', 'IDLE', 'FLY', 'LOCKOUT'), S('emerg', 95, 'GUARD', 'XPNDR', 'ZEROIZE', 'HYD'), S('nvs', 95, 'NORM', 'FIXED', 'OFF'), S('video', 95, 'ENH', 'BRT', 'CTR'), S('rtr', 95, 'OFF', 'BRK', 'LOCK'),
]
