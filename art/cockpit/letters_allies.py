"""Lettering of the Soviet and American cockpits of the war: Il-2M3, La-7, P-51D, B-29. Same form as letters_german.py."""
from sheets import BLACK, RED, WHITE, YELLOW

GREY, ALU, CREAM = (98, 100, 98), (150, 152, 148), (206, 200, 178)


def fuses_ru(p):
    p.text(.5, .13, 'ПРЕДОХРАНИТЕЛИ', .20)
    for i, t in enumerate(('АНО', 'КАБИНА', 'ФАРА', 'ТРУБКА', 'ПРИЦЕЛ', 'РАЦИЯ')):
        q = (i + .5) / 6
        p.text(q, .82, t, .17, width=.155)
        p.line(q, .56, q, .68, px=2)


def switches_ru(p):
    for i, t in enumerate(('АККУМ.', 'ЗАЖИГ.', 'НАСОС', 'ОБОГРЕВ', 'АНО', 'ФАРА')):
        p.text((i + .5) / 6, .5, t, .62, width=.155)


def switches_us(p):
    for i, t in enumerate(('BATTERY', 'GEN', 'PITOT', 'GUNS', 'CAMERA', 'LIGHTS')):
        p.text((i + .5) / 6, .5, t, .62, width=.155)


def list_ru(p):
    p.text(.5, .07, 'ПЕРЕД ВЗЛЁТОМ', .085)
    for i, t in enumerate(('1. Открой пожарный кран', '2. Винт на малый шаг', '3. Щитки 15°', '4. Радиатор открыт', '5. Триммер нейтрально', '6. Стопор хвоста', 'ПОСЛЕ ВЗЛЁТА', '1. Убери шасси', '2. Убери щитки', '3. Закрой радиатор')):
        p.text(.5, .17 + .083 * i, t, .062, width=.88)


def list_us(p):
    p.text(.5, .07, 'TAKE-OFF CHECK', .085)
    for i, t in enumerate(('1. Controls free', '2. Fuel on fullest tank', '3. Booster pump NORMAL', '4. Mixture RUN', '5. Prop full forward', '6. Flaps 15°', '7. Coolant AUTOMATIC', '8. Oil AUTOMATIC', '9. Canopy locked', '10. Tail wheel locked')):
        p.text(.5, .17 + .083 * i, t, .062, width=.88)


def flaps_us(p):
    for i, t in enumerate(('UP', '10°', '20°', '30°', '40°', '50°')):
        q = (i + .5) / 6
        p.text(.62, q, t, .11)
        p.line(.12, q, .34, q, px=2)


def power_us(p):
    for i, t in enumerate(('CLOSED', 'THROTTLE', 'OPEN')):
        p.text((.14, .5, .86)[i], .5, t, .60, width=.3)


def comb_us(p):
    p.text(.5, .16, 'FUEL SHUT-OFF & SELECTOR', .20, width=.9)
    for i, t in enumerate(('LEFT WING', 'FUSELAGE', 'RIGHT WING')):
        p.text((i + .5) / 3, .72, t, .17, width=.3)


DIALS = {
    'atm': dict(size=40, words='0 50 100 150 200'.split(), unit='АТМ', hand=.9, red=(-2.43, -1.7)),
    'bar': dict(size=34, words='0 20 40 60'.split(), unit='кг/см²', hand=.5),
    'psi': dict(size=40, words='0 500 1000 1500 2000'.split(), unit='PSI', hand=.6),
    'oxy': dict(size=40, words='0 1 2 3 4 5'.split(), unit='OXYGEN', hand=1.2, red=(-2.43, -1.6)),
    'trimus': dict(size=34, lo=-1.4, hi=1.4, n=11, words=['L', '0', 'R'], hand=.12),
    'amps': dict(size=34, lo=-1.8, hi=1.8, n=16, words=['0', '50', '100', '150'], unit='AMP', hand=-.4),
}
PLATES = [
    ('shassi', 46, 11, BLACK, WHITE, ['ШАССИ']), ('shitki', 46, 11, BLACK, WHITE, ['ЩИТКИ']), ('ubrano', 24, 8, BLACK, WHITE, ['УБРАНО']), ('vypusch', 24, 8, BLACK, WHITE, ['ВЫПУЩ.']), ('gaz', 26, 10, RED, WHITE, ['ГАЗ']), ('vint', 26, 10, BLACK, WHITE, ['ВИНТ']),
    ('vysotn', 34, 9, BLACK, WHITE, ['ВЫСОТНЫЙ']), ('mshag', 30, 8, BLACK, WHITE, ['МАЛЫЙ ШАГ']), ('bshag', 30, 8, BLACK, WHITE, ['БОЛЬШ. ШАГ']), ('pozhar', 48, 18, RED, WHITE, ['ПОЖАРНЫЙ', 'КРАН']), ('otkr', 18, 8, BLACK, WHITE, ['ОТКР.']), ('zakr', 18, 8, BLACK, WHITE, ['ЗАКР.']),
    ('predohr', 92, 26, BLACK, WHITE, fuses_ru, 2600), ('tumblery', 120, 8, BLACK, WHITE, switches_ru, 2800), ('kislorod', 38, 9, (40, 78, 116), WHITE, ['КИСЛОРОД']), ('avar', 60, 17, RED, WHITE, ['АВАРИЙНЫЙ', 'ВЫПУСК ШАССИ']), ('radio', 40, 10, BLACK, WHITE, ['РСИ-4']),
    ('bomby', 30, 9, BLACK, WHITE, ['БОМБЫ']), ('rs', 20, 9, BLACK, WHITE, ['РС']), ('pushki', 30, 9, BLACK, WHITE, ['ПУШКИ']), ('ogon', 26, 9, RED, WHITE, ['ОГОНЬ']), ('trimmer', 34, 9, BLACK, WHITE, ['ТРИММЕР']), ('radiator', 36, 9, BLACK, WHITE, ['РАДИАТОР']), ('maslorad', 40, 9, BLACK, WHITE, ['МАСЛОРАД.']),
    ('zapusk', 28, 9, BLACK, YELLOW, ['ЗАПУСК']), ('magneto', 26, 9, BLACK, WHITE, ['МАГНЕТО']), ('fonar', 56, 17, RED, WHITE, ['СБРОС ФОНАРЯ', 'ТЯНУТЬ']), ('vozduh', 28, 9, BLACK, WHITE, ['ВОЗДУХ']), ('benzin', 28, 9, YELLOW, BLACK, ['БЕНЗИН']), ('spisok', 62, 92, CREAM, BLACK, list_ru, 2200),
    ('tabil', 60, 30, GREY, BLACK, ['*Самолёт Ил-2', 'Завод № 18', 'Серия 14   № 0428', '1944 г.'], 2800), ('tabla', 60, 30, GREY, BLACK, ['*Самолёт Ла-7', 'Завод № 21', 'Серия 45   № 2127', '1944 г.'], 2800), ('zhaluzi', 30, 9, BLACK, WHITE, ['ЖАЛЮЗИ']), ('nagnet', 48, 9, BLACK, WHITE, ['НАГНЕТАТЕЛЬ']), ('stopor', 46, 9, BLACK, YELLOW, ['СТОПОР ХВОСТА']),
    ('landgear', 48, 11, BLACK, WHITE, ['LANDING GEAR']), ('up', 13, 8, BLACK, WHITE, ['UP']), ('down', 18, 8, BLACK, WHITE, ['DOWN']), ('flapsus', 30, 72, BLACK, WHITE, flaps_us, 2800), ('throttleus', 96, 9, BLACK, WHITE, power_us, 2800), ('mixture', 32, 9, RED, WHITE, ['MIXTURE']), ('propus', 38, 9, BLACK, WHITE, ['PROPELLER']),
    ('elevtrim', 48, 9, BLACK, WHITE, ['ELEVATOR TRIM']), ('ruddertrim', 44, 9, BLACK, WHITE, ['RUDDER TRIM']), ('ailtrim', 44, 9, BLACK, WHITE, ['AILERON TRIM']), ('canopy', 58, 24, RED, WHITE, ['CANOPY', 'EMERGENCY RELEASE', '*PULL'], 2800), ('fuelsel', 100, 34, BLACK, WHITE, comb_us, 2400), ('switchus', 120, 8, BLACK, WHITE, switches_us, 2800),
    ('ignition', 30, 9, BLACK, WHITE, ['IGNITION']), ('starter', 28, 9, BLACK, YELLOW, ['STARTER']), ('primer', 26, 9, BLACK, WHITE, ['PRIMER']), ('coolantus', 32, 9, BLACK, WHITE, ['COOLANT']), ('oilus', 16, 9, BLACK, WHITE, ['OIL']), ('autous', 34, 9, BLACK, WHITE, ['AUTOMATIC']), ('oxygen', 28, 9, BLACK, WHITE, ['OXYGEN']), ('radious', 28, 9, BLACK, WHITE, ['VHF']),
    ('recog', 52, 9, BLACK, WHITE, ['RECOGNITION LIGHTS']), ('bombus', 40, 9, BLACK, WHITE, ['BOMB SALVO']), ('armus', 22, 9, RED, WHITE, ['ARM']), ('listus', 62, 92, CREAM, BLACK, list_us, 2200), ('datap51', 62, 30, ALU, BLACK, ['*NORTH AMERICAN AVIATION', 'MODEL P-51D-20-NA', 'ORDER NO. AC-30479', 'LOS ANGELES, CALIF.'], 2800),
    ('maneuver', 88, 40, BLACK, WHITE, ['*CAUTION', 'WITH FUSELAGE TANK FULL', 'NO MANEUVERS EXCEPT', 'NORMAL CLIMB AND TURN'], 2400), ('datab29', 62, 30, ALU, BLACK, ['*BOEING AIRPLANE COMPANY', 'MODEL B-29-55-BA', 'WICHITA, KANSAS'], 2800), ('autopilot', 62, 11, BLACK, WHITE, ['AUTOMATIC PILOT']), ('turbo', 52, 11, BLACK, WHITE, ['TURBO BOOST']), ('feather', 58, 11, RED, WHITE, ['PROP FEATHERING']),
    ('interph', 40, 9, BLACK, WHITE, ['INTERPHONE']), ('command', 36, 9, BLACK, WHITE, ['COMMAND']), ('liaison', 32, 9, BLACK, WHITE, ['LIAISON']), ('alarmus', 34, 9, RED, WHITE, ['ALARM']), ('emerbrake', 56, 11, RED, WHITE, ['EMERGENCY BRAKE']), ('num1', 9, 9, BLACK, WHITE, ['1']), ('num2', 9, 9, BLACK, WHITE, ['2']), ('num3', 9, 9, BLACK, WHITE, ['3']), ('num4', 9, 9, BLACK, WHITE, ['4']), ('boeing', 30, 30, None, WHITE, ['B-29']),
]
