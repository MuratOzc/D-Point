"""Lettering of the German cockpits. (name, width and height in millimetres, colour of the plate or None for the bare panel, colour of the letters, lines or a function, and if wanted pixels for one metre.)"""
from sheets import BLACK, RED, WHITE, YELLOW


def pumps(p):
    p.text(.5, .16, 'Kraftstoffpumpen', .24)
    for i, t in enumerate((('Kenn-', 'lichter'), ('vorderer', 'Behälter'), ('hinterer', 'Behälter'), ('Abwurf-', 'behälter'), ('Pumpen', 'Rumpf'))):
        q = (i + .5) / 5
        p.text(q, .74, t[0], .145, width=.185)
        p.text(q, .89, t[1], .145, width=.185)
        if i:
            p.line(i / 5, .66, i / 5, .95, px=1)


def fuses(p):
    for i, t in enumerate(('Landeklappen', 'Betätigung', '', 'Höhen-', 'Trimmung', '', 'Staurohr-', 'heizung', '', 'Geräte-', 'beleuchtung', '', 'Horizont', 'Kreisel', '', 'Sammler')):
        p.text(.5, (i + .8) / 16.6, t, .037, width=.92)


def power(p):
    for i, t in enumerate(('Aus', 'Leerlauf', 'Reise', 'Steig', 'Start')):
        q = (i + .5) / 5
        p.text(q, .66, t, .36, width=.185)
        p.line(q, .07, q, .34, YELLOW if i == 4 else None, 3)


def column(words):
    """Words one under the other, each beside its switch."""
    def draw(p):
        for i, t in enumerate(words):
            for k, w in enumerate(t.split('|')):
                p.text(.5, (i + .5 + (k - (len(t.split('|')) - 1) / 2) * .42) / len(words), w, (.40 if '|' in t else .50) / len(words), width=.92)
            if i:
                p.line(.06, i / len(words), .94, i / len(words), px=1)
    return draw


def scale(words, last=YELLOW):
    def draw(p):
        for i, t in enumerate(words):
            q = (i + .5) / len(words)
            p.text(q, .66, t, .36, width=.92 / len(words))
            p.line(q, .07, q, .34, last if i == len(words) - 1 else None, 3)
    return draw


DIALS = {
    'druck': dict(size=40, words='0 50 100 150 200 250'.split(), unit='kg/cm²', hand=1.1, red=(-2.43, -1.48)),
    'trimm': dict(size=34, lo=-1.4, hi=1.4, n=11, words=['-', '0', '+'], hand=.1),
    'scale': dict(size=44, lo=-2.6, hi=2.6, n=27, words='1234'),
    'volt': dict(size=40, lo=-1.1, hi=1.1, n=16, words=['0', '10', '20', '30'], unit='V', hand=.65),
    'temp': dict(size=40, lo=-2.3, hi=2.3, n=16, words=['0', '40', '80', '120'], unit='°C', hand=.4, red=(1.75, 2.3)),
    'klappe': dict(size=40, lo=-1.5, hi=1.5, n=9, every=2, words=['0', '20', '40', '60'], unit='Klappen°', hand=-1.5, unit_at=1.5),
}
PLATES = [
    ('frequenz', 44, 10, BLACK, WHITE, ['Frequenzschalter']), ('fernbedienung', 40, 9, BLACK, WHITE, ['Fernbedienung']), ('kopflastig', 24, 11, BLACK, WHITE, ['Kopf-', 'lastig']), ('schwanzlastig', 24, 11, BLACK, YELLOW, ['Schwanz-', 'lastig']),
    ('fahrwerk', 34, 9, BLACK, WHITE, ['Fahrwerk']), ('landeklappen', 38, 9, BLACK, WHITE, ['Landeklappen']), ('nieamboden', 34, 17, BLACK, WHITE, ['Nie am Boden', 'schalten!']), ('brandhahn', 34, 10, RED, WHITE, ['Brandhahn']),
    ('auf', 15, 8, RED, WHITE, ['Auf']), ('zu', 15, 8, BLACK, WHITE, ['Zu']), ('ein', 15, 8, BLACK, WHITE, ['Ein']), ('aus', 15, 8, BLACK, WHITE, ['Aus']), ('haube', 60, 46, RED, WHITE, ['Haube bei Anschlag', 'entriegeln.', 'Hebel bei', '*Not-Abwurf', 'über Anschlag', 'durchdrücken.']),
    ('pumpen', 104, 34, BLACK, WHITE, pumps), ('sicherungen', 30, 120, BLACK, WHITE, fuses), ('warnung', 34, 14, BLACK, WHITE, ['Umschalt.', 'Warnung']), ('hinten', 20, 8, BLACK, WHITE, ['hinten']), ('vorn', 20, 8, BLACK, WHITE, ['vorn']),
    ('atemluft', 40, 9, BLACK, WHITE, ['Sauerstoff']), ('sparleistung', 46, 14, BLACK, WHITE, ['Noch 20 Minuten', 'bei Sparleistung']), ('notleistung', 40, 40, RED, WHITE, ['Erhöhte', 'Notleistung', '*Ziehen', 'max. 10 min']), ('zuendung', 34, 9, BLACK, WHITE, ['Zündung']),
    ('wagerecht', 40, 10, None, WHITE, ['Wagerecht']), ('sturz', 24, 10, None, WHITE, ['Sturz']), ('mv', 14, 10, None, WHITE, ['mV']), ('ov', 14, 10, None, WHITE, ['oV']), ('rumpflast', 52, 11, RED, WHITE, ['Rumpflast']), ('ft', 14, 9, None, WHITE, ['Ft']), ('abst', 18, 9, None, WHITE, ['Abst.']),
    ('fern', 14, 8, None, WHITE, ['Fern']), ('nah', 12, 8, None, WHITE, ['Nah']), ('drehzahl', 30, 8, BLACK, WHITE, ['Drehzahl']), ('gas', 78, 13, BLACK, WHITE, power), ('typ', 62, 34, (98, 100, 98), BLACK, ['*FOCKE-WULF', 'Flugzeugbau G.m.b.H. Bremen', 'Baumuster  Fw 190 A-8', 'Werk-Nr.  682 0__   Bauj. 1944']),
    ('verdunkler', 30, 9, BLACK, WHITE, ['Verdunkler']), ('starter', 28, 9, BLACK, YELLOW, ['Anlasser']), ('gurt', 46, 12, (120, 112, 86), BLACK, ['Fl. 30 210  Bauchgurt']), ('leucht', 46, 10, BLACK, WHITE, ['Leuchtpatronen']), ('kreisel', 36, 12, YELLOW, BLACK, ['Kurskreisel', 'fest / los']),
    ('typ129', 62, 34, (98, 100, 98), BLACK, ['*HENSCHEL', 'Flugzeug-Werke A.G. Schönefeld', 'Baumuster  Hs 129 B-2', 'Werk-Nr.  141 2__   Bauj. 1943']), ('netz129', 26, 112, BLACK, WHITE, column(['Haupt-|schalter', 'Anlasser|links', 'Anlasser|rechts', 'Staurohr-|heizung', 'Revi', 'Bomben']), 2700),
    ('kanone', 46, 14, RED, WHITE, ['MK 103', 'Scharf / Sicher']), ('bombenwahl', 56, 12, BLACK, WHITE, scale(['Aus', 'Einzel', 'Reihe', 'Not'], RED)), ('links', 15, 8, BLACK, WHITE, ['L']), ('rechts', 15, 8, BLACK, WHITE, ['R']), ('luftschraube', 40, 9, BLACK, WHITE, ['Luftschraube']),
    ('notabwurf', 42, 16, RED, WHITE, ['Dach-', 'Notabwurf']), ('hoehentrimm', 36, 9, BLACK, WHITE, ['Höhentrimm.']), ('seitentrimm', 36, 9, BLACK, WHITE, ['Seitentrimm.']), ('kuehler', 38, 9, BLACK, WHITE, ['Kühlerklappen']),
    ('typ109', 62, 34, (98, 100, 98), BLACK, ['*MESSERSCHMITT', 'Regensburg G.m.b.H.', 'Baumuster  Bf 109 K-4', 'Werk-Nr.  332 ___   Bauj. 1944']), ('mw50', 50, 22, BLACK, YELLOW, ['*MW 50', 'Sondernotleistung', 'höchstens 10 Minuten']), ('tank109', 50, 30, YELLOW, BLACK, ['*Kraftstoff', 'nur C 3', 'Behälter 400 Liter']),
    ('hahn109', 60, 12, BLACK, WHITE, scale(['Zu', 'P 1', 'P 2', 'P1+P2'], WHITE)), ('fernbeding', 34, 9, BLACK, WHITE, ['FuG 16 ZY']), ('fug25', 30, 9, BLACK, WHITE, ['FuG 25a']), ('kabine', 44, 16, RED, WHITE, ['Kabinen-', 'Notabwurf']), ('schalter109', 28, 100, BLACK, WHITE, column(['Generator', 'Sammler', 'Kennlicht', 'Staurohr', 'Pumpe', 'MW 50']), 2700),
    ('typ177', 62, 34, (98, 100, 98), BLACK, ['*HEINKEL', 'Flugzeugwerke Oranienburg', 'Baumuster  He 177 A-5', 'Werk-Nr.  550 ___   Bauj. 1943']), ('motoren', 74, 13, BLACK, WHITE, scale(['Motor 1', 'Motor 2', 'Motor 3', 'Motor 4'], WHITE)), ('brand177', 74, 14, RED, WHITE, scale(['1', '2', '3', '4', 'Brand'], WHITE)),
    ('kurs', 50, 12, BLACK, WHITE, scale(['Links', 'Kurs', 'Rechts'], WHITE)), ('enteisung', 34, 9, BLACK, WHITE, ['Enteisung']), ('gemisch', 28, 9, BLACK, WHITE, ['Gemisch']), ('bombenklappe', 44, 14, BLACK, YELLOW, ['Bombenklappen', 'Auf / Zu']), ('bola', 32, 9, BLACK, WHITE, ['Bola-Licht']), ('eigenv', 44, 9, BLACK, WHITE, ['Eigenverständigung']),
    ('schalter177', 30, 120, BLACK, WHITE, column(['Sammler', 'Generator 1', 'Generator 2', 'Staurohr', 'Kennlichter', 'Scheinwerfer', 'Geräte-|licht', 'Kurs-|steuerung']), 2700), ('pedale', 40, 9, BLACK, WHITE, ['Fußhebel']),
]
