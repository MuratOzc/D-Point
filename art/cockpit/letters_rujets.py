"""Lettering of the Su-27, Su-25SM and Tu-160. (name, width and height in millimetres, colour of the plate or None for the bare panel, colour of the letters, lines or a function, and if wanted pixels for one metre.)"""
from sheets import BLACK, RED, WHITE, YELLOW

BARE, TEAL, AMBER, GREEN, CREAM = (39, 41, 42), (62, 88, 91), (232, 150, 40), (92, 206, 128), (222, 218, 200)


def caps(rows, ink=WHITE, on=(), back=(34, 36, 37), lit=(196, 120, 30)):
    """A field of lettered keys or lamps."""
    def draw(p):
        n, m = len(rows), len(rows[0])
        for j, row in enumerate(rows):
            for i, t in enumerate(row):
                a = (i, j) in on
                p.rect((i + .06) / m, (j + .08) / n, (i + .94) / m, (j + .92) / n, lit if a else back, (74, 76, 76), 1)
                lines = t.split('|')
                for k, w in enumerate(lines):
                    p.text((i + .5) / m, (j + .5 + (k - (len(lines) - 1) / 2) * .36) / n, w, (.62 if len(lines) == 1 else .40) / n, BLACK if a else ink, .82 / m)
    return draw


def list_of(rows, size=.62):
    def draw(p):
        for i, t in enumerate(rows):
            p.text(.5, (i + .5) / len(rows), t, size / len(rows), width=.92)
    return draw


def power(p):
    for i, t in enumerate(('СТОП', 'МГ', 'МАКС', 'ФОРСАЖ')):
        q = (i + .5) / 4
        p.text(q, .66, t, .42, YELLOW if i == 3 else None, width=.23)
        p.line(q, .07, q, .36, YELLOW if i == 3 else None, 3)


def sweep(p):
    p.text(.5, .16, 'УГОЛ СТРЕЛОВИДНОСТИ', .17, width=.92)
    for q, t in ((.14, '20'), (.44, '35'), (.86, '65')):
        p.text(q, .70, t, .26)
        p.line(q, .34, q, .52, px=3)
    p.line(.08, .34, .92, .34)


def tape(title, unit, marks, share, tone=WHITE):
    """An upright tape instrument."""
    def draw(p):
        p.rect(.03, .01, .97, .99, (16, 17, 18), (70, 72, 72), 2)
        p.text(.5, .07, title, .062, width=.84)
        for i, t in enumerate(marks):
            y = .90 - .74 * i / (len(marks) - 1)
            p.line(.50, y, .66, y, px=2)
            p.text(.80, y, t, .06, width=.3)
        for i in range(4 * (len(marks) - 1)):
            y = .90 - .74 * i / (4 * (len(marks) - 1))
            p.line(.50, y, .58, y, px=1)
        p.rect(.26, .90 - .74 * share, .42, .90, tone)
        p.text(.5, .955, unit, .048, width=.8)
    return draw


def flaps(p):
    """Undercarriage and flaps lamps with the outline of the aircraft."""
    p.rect(.02, .02, .98, .98, (18, 19, 20), (70, 72, 72), 2)
    for a, b, c, d in ((.5, .16, .5, .84), (.5, .42, .14, .62), (.5, .42, .86, .62), (.14, .62, .5, .62), (.86, .62, .5, .62), (.5, .76, .34, .84), (.5, .76, .66, .84)):
        p.line(a, b, c, d, CREAM, 3)
    for x, y in ((.5, .30), (.36, .70), (.64, .70)):
        p.rect(x - .045, y - .045, x + .045, y + .045, GREEN)


def ekran(p):
    p.rect(.02, .03, .98, .97, (14, 15, 15), (70, 72, 72), 2)
    p.rect(.12, .20, .88, .66, (8, 20, 14), (40, 60, 48), 2)
    p.text(.5, .34, 'ЭКРАН', .15, GREEN, .6)
    p.text(.5, .53, 'ГОДЕН', .15, GREEN, .6)
    p.text(.32, .83, 'ОТКАЗ', .09, AMBER, .3)
    p.text(.70, .83, 'ПАМЯТЬ', .09, WHITE, .34)


def weights(p):
    p.text(.5, .09, 'ПРЕДЕЛ Ny', .12, width=.86)
    for i, (a, b) in enumerate((('1,4', '1600 кг'), ('2,2', '4540 кг'), ('1,5', '4600 кг'), ('1,2', '900 кг'), ('0,6', '600 кг'))):
        y = .26 + i * .155
        p.line(.04, y - .075, .96, y - .075, px=1)
        p.text(.22, y, a, .10)
        p.text(.66, y, b, .10, width=.56)


def tuning(p):
    p.text(.5, .5, '12 8,500', .72, AMBER, .84, True)


FUSES = ('ГЕНЕР. ЛЕВ', 'ГЕНЕР. ПРАВ', 'АККУМ', 'ПВД ОБОГР', 'ТОПЛ. НАСОС', 'СВЯЗЬ', 'НАВИГ', 'ОРУЖИЕ')
KEYS = (92, 98, 98)
DIALS = {
    'kislorod': dict(size=38, words='0 50 100 150'.split(), n=16, unit='кг/см²', hand=1.5, red=(-2.3, -1.6)),
    'kabina': dict(size=38, words='0 2 4 6 8 10 12'.split(), n=25, every=4, unit='КАБИНА км', hand=-1.2, unit_at=1.5),
    'volt': dict(size=34, words='0 10 20 30'.split(), n=16, unit='V=', hand=1.95),
    'gidro2': dict(size=38, words='0 100 200 300'.split(), n=16, unit='ГИДРО', hand=.85),
    'trimmer': dict(size=34, lo=-1.4, hi=1.4, n=11, words=['ПИК', '0', 'КАБ'], hand=.15),
}
PLATES = [
    ('vkl', 14, 7, BLACK, WHITE, ['ВКЛ']), ('otkl', 16, 7, BLACK, WHITE, ['ОТКЛ']), ('lev', 13, 7, BLACK, WHITE, ['ЛЕВ']), ('prav', 15, 7, BLACK, WHITE, ['ПРАВ']),
    ('shassi', 28, 9, BLACK, WHITE, ['ШАССИ']), ('avshassi', 46, 11, RED, WHITE, ['АВ. ШАССИ']), ('vypusk', 24, 8, BLACK, WHITE, ['ВЫПУСК']), ('uborka', 24, 8, BLACK, WHITE, ['УБОРКА']),
    ('zakrylki', 32, 9, BLACK, WHITE, ['ЗАКРЫЛКИ']), ('tormoz', 28, 9, BLACK, WHITE, ['ТОРМОЗ']), ('parashut', 32, 9, BLACK, YELLOW, ['ПАРАШЮТ']), ('rud', 96, 13, BLACK, WHITE, power),
    ('zapusk', 50, 10, BLACK, WHITE, ['ЗАПУСК ДВИГАТЕЛЕЙ']), ('stopkran', 30, 9, RED, WHITE, ['СТОП-КРАН']), ('toplivo', 30, 9, BLACK, WHITE, ['ТОПЛИВО']), ('nasosy', 28, 9, BLACK, WHITE, ['НАСОСЫ']),
    ('svyaz', 40, 9, BLACK, WHITE, ['СВЯЗЬ  Р-800']), ('kanal', 22, 8, BLACK, WHITE, ['КАНАЛ']), ('gromk', 22, 8, BLACK, WHITE, ['ГРОМК']), ('chastota', 40, 12, (10, 10, 9), WHITE, tuning),
    ('sau', 20, 9, BLACK, WHITE, ['САУ']), ('podsvet', 34, 9, BLACK, WHITE, ['ПОДСВЕТ']), ('ano', 18, 8, BLACK, WHITE, ['АНО']), ('fary', 20, 8, BLACK, WHITE, ['ФАРЫ']), ('pvd', 40, 9, BLACK, WHITE, ['ОБОГРЕВ ПВД']),
    ('fonar', 30, 9, BLACK, WHITE, ['ФОНАРЬ']), ('sbros', 74, 13, RED, WHITE, ['*СБРОС ФОНАРЯ'], 2600), ('katapult', 78, 15, RED, WHITE, ['ТЯНУТЬ ТОЛЬКО ПРИ', 'КАТАПУЛЬТИРОВАНИИ'], 2800),
    ('oruzhie', 34, 9, BARE, WHITE, ['ОРУЖИЕ']), ('glav', 28, 8, BARE, WHITE, ['ГЛАВН. ВКЛ']), ('ostatok', 28, 8, BARE, WHITE, ['ОСТАТОК']), ('pusk', 26, 13, BARE, WHITE, ['НЕУПР', 'ПУСК']), ('avsbros', 26, 13, BARE, WHITE, ['АВАР', 'СБРОС']), ('ochered', 26, 8, BARE, WHITE, ['ОЧЕРЕДЬ']),
    ('ils', 20, 8, BARE, WHITE, ['ИЛС']), ('test', 18, 8, BARE, WHITE, ['ТЕСТ']), ('yarkost', 28, 8, BARE, WHITE, ['ЯРКОСТЬ']), ('den', 28, 8, BARE, WHITE, ['ДЕНЬ-НОЧЬ']), ('sektor', 30, 8, BARE, WHITE, ['ЦЕНТР ЗОНЫ']),
    ('kislorodn', 36, 9, BLACK, WHITE, ['КИСЛОРОД']), ('kondic', 36, 9, BLACK, WHITE, ['КОНДИЦИОН.']), ('ltc', 40, 9, BLACK, WHITE, ['ЛТЦ  СЕРИЯ']), ('radar', 44, 10, BLACK, WHITE, ['РЛС   ИЗЛУЧ.']), ('ognet', 44, 11, RED, WHITE, ['ОГНЕТУШИТЕЛЬ']),
    ('kurs', 32, 9, BLACK, WHITE, ['СОГЛАС. КУРСА']), ('dalni', 42, 8, BLACK, WHITE, ['БЛИЖН  АВТ  ДАЛЬН']), ('trim', 30, 9, BLACK, WHITE, ['ТРИММЕР РН']), ('peregruz', 44, 11, YELLOW, BLACK, ['ПРЕДЕЛ  α  Ny']), ('stremya', 32, 9, BLACK, WHITE, ['СТРЕМЯНКА']),
    ('azs', 118, 9, BLACK, WHITE, lambda p: [p.text((i + .5) / 8, .5, t, .62, width=.115) for i, t in enumerate(FUSES)]),
    ('azs2', 118, 9, BLACK, WHITE, lambda p: [p.text((i + .5) / 8, .5, t, .62, width=.115) for i, t in enumerate(('РЛС', 'ОЭПС', 'СПО', 'САУ', 'ЭДСУ', 'АНО', 'ФАРЫ', 'КОНДИЦ'))]),
    ('tablo', 62, 44, BLACK, AMBER, caps((('ПОЖАР|ЛЕВ', 'ПОЖАР|ПРАВ', 'ОСТАТ|ТОПЛ'), ('ГЕНЕР|ЛЕВ', 'ГЕНЕР|ПРАВ', 'ГИДРО|1'), ('ГИДРО|2', 'ЭДСУ', 'ФОНАРЬ'), ('МАСЛО|ЛЕВ', 'МАСЛО|ПРАВ', 'КИСЛ')))),
    ('tablo2', 60, 26, BLACK, WHITE, caps((('ПУСК|ГОТОВ', 'ЗАХВ', 'АТАКА'), ('НАВЕД', 'ОТВОРОТ', 'ВЫКЛ')))),
    ('cifry', 60, 92, (34, 74, 92), WHITE, caps((('5', '10', 'ГР'), ('4', '9', '4'), ('3', '8', '3'), ('2', '7', '2'), ('1', '6', '1')), back=KEYS), 2600),
    ('punkty', 58, 92, (34, 74, 92), WHITE, caps((('УВД', 'КУРС', 'ВВОД'), ('РЕЖ', 'МАРШ', 'ВОЗВР'), ('ШИР', '7', '8'), ('ДОЛГ', '4', '5'), ('АЭР', '1', '2')), back=KEYS), 2600),
    ('gear', 50, 50, BLACK, WHITE, flaps), ('ekran', 52, 46, BLACK, WHITE, ekran), ('predel', 56, 76, CREAM, BLACK, weights, 2200),
    ('toptape', 32, 112, BLACK, WHITE, tape('ТОПЛИВО', '×1000 кг', '0 2 4 6 8 10'.split(), .82), 2400), ('obor1', 30, 112, BLACK, WHITE, tape('ОБОРОТЫ', '%', '0 20 40 60 80 100'.split(), .78), 2400), ('temp1', 30, 112, BLACK, WHITE, tape('ТЕМПЕР', '×100 °C', '2 4 6 8 10'.split(), .60, (210, 178, 60)), 2400),
    ('bort27', 56, 12, BLACK, WHITE, ['Су-27   БОРТ 27']), ('bort25', 58, 12, BLACK, WHITE, ['Су-25СМ   БОРТ 09']), ('zavod', 62, 24, (98, 100, 98), BLACK, ['КРЕСЛО  К-36ДМ', 'Серия 2   № 30412', 'ОСТОРОЖНО: ПИРОПАТРОНЫ']),
    ('laser', 40, 9, BLACK, WHITE, ['ЛАЗЕР  КЛЁН-ПС']), ('bomby', 28, 8, BLACK, WHITE, ['БОМБЫ']), ('nrs', 34, 8, BLACK, WHITE, ['НРС  СЕРИЯ']), ('pushka', 28, 8, BLACK, WHITE, ['ПУШКА']), ('sprut', 34, 8, BLACK, WHITE, ['ПОДВЕСКИ']),
    ('krylo', 74, 26, BLACK, WHITE, sweep), ('komandir', 52, 10, BLACK, WHITE, ['КОМАНДИР КОРАБЛЯ']), ('pravy', 48, 10, BLACK, WHITE, ['ПОМОЩНИК']), ('nazhat', 28, 13, RED, WHITE, ['*НАЖАТЬ']), ('dv1', 15, 13, CREAM, BLACK, ['*Дв 1']), ('dv2', 15, 13, CREAM, BLACK, ['*Дв 2']), ('dv3', 15, 13, CREAM, BLACK, ['*Дв 3']), ('dv4', 15, 13, CREAM, BLACK, ['*Дв 4']),
    ('perekach', 96, 9, BLACK, WHITE, ['ПЕРЕКРЁСТНОЕ ПИТАНИЕ']), ('vozduh', 66, 9, BLACK, WHITE, ['ЗАПУСК ДВИГ. В ВОЗДУХЕ']), ('klin', 76, 9, BLACK, WHITE, ['АВТ. УПРАВЛ. КЛИНОМ И СТВОРКАМИ']), ('absu', 34, 9, BLACK, WHITE, ['АБСУ-200']), ('steklo', 36, 9, BLACK, WHITE, ['ОБОГРЕВ СТЁКОЛ']), ('luki', 34, 9, BLACK, WHITE, ['БОМБОЛЮКИ']), ('intercept', 40, 9, BLACK, WHITE, ['ИНТЕРЦЕПТОРЫ']),
    ('pole', 112, 48, BLACK, WHITE, caps((('КРЕН', 'ТАНГАЖ', 'КУРС', 'ВЫСОТА', 'СТАБ', 'АВТОМ'), ('ГЛИСС', 'ЗАХОД', 'ГОРИЗ', 'РАЗВОР', 'СБРОС', 'СОВМ'), ('БАК 1', 'БАК 2', 'БАК 3', 'БАК 4', 'БАК 5', 'БАК 6'))), 2600),
    ('zheltoe', 58, 100, (24, 26, 27), BLACK, caps((('АВТ', 'РУЧН'), ('БАК 1', 'БАК 1'), ('БАК 2', 'БАК 2'), ('БАК 3', 'БАК 3'), ('БАК 4', 'БАК 4'), ('ЦЕНТР', 'РАСХ'), ('ОТКР', 'ОТКР')), ink=BLACK, back=(204, 160, 36)), 2400),
    ('belye', 96, 24, TEAL, BLACK, caps((('П1', 'П2', 'П3', 'П4', 'П5', 'П6'), ('КУРС', 'ВЫС', 'СКОР', 'М', 'V', 'Н')), ink=BLACK, back=(206, 206, 196)), 2600),
    ('bort160', 66, 12, BLACK, WHITE, ['Ту-160   БОРТ 09']),
]
