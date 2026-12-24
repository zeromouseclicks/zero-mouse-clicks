"""Plumb 1.1: how people really talk on a Colombian / Latin American job site, for gen_gemma.py.

Plumb 1.0 learned textbook Spanish ("muestra la ruta crítica"). On site people say "regáleme el presupuesto en excel",
"súbale un 5 % al hierro", "cuántos cubos lleva la placa del piso 3", "y si la fundida se corre una semana".
This file adds that register: usted forms, site words (placa, fundida, hierro, cubos, pañete, obra gris),
and the courtesy openings used there. Every phrase maps to the same 13 functions (tools.json does not change).
The hand-written test of this register is heldout_obra.tsv (phrases written apart from these templates).
"""
import random

R = random.Random(23)

# courtesy openings and endings heard on site (usted / tú, Colombia and nearby)
OPEN = ['', '', '', 'ingeniero, ', 'ing, ', 'oiga, ', 'una pregunta, ', 'por fa ', 'porfa ', 'qué pena, ', 'buenas, ', 'jefe, ']
OPEN_N = OPEN + ['regáleme ', 'me regala ', 'colabóreme con ', 'necesito ', 'me ayuda con ']   # only before a thing (a view, a report)
CLOSE = ['', '', '', '', ' porfa', ' por favor', ' gracias', ' que me lo piden', ' para el comité', ' para la interventoría', ' ya mismo', '?']

# tú -> usted (imperatives that start a phrase); applied at random so both stay known
USTED = [('muéstrame ', 'muéstreme '), ('muestra ', 'muestre '), ('dame ', 'deme '), ('pon ', 'ponga '), ('cambia ', 'cambie '),
         ('sube ', 'súbale '), ('baja ', 'bájele '), ('abre ', 'abra '), ('exporta ', 'exporte '), ('descarga ', 'descargue '),
         ('súmale ', 'súmele '), ('quítale ', 'quítele '), ('actualiza ', 'actualice '), ('cuenta ', 'cuente '), ('ve a ', 'vaya a '),
         ('mándame ', 'mándeme '), ('bájame ', 'bájeme '), ('enséñame ', 'enséñeme '), ('llévame ', 'lléveme ')]

# site words: materials (query 'quantity'), work items (set_value) and activities (what_if / duration)
MAT = ['hierro', 'varilla', 'acero', 'concreto', 'hormigón', 'concreto de placa', 'concreto de columnas', 'bloque', 'ladrillo', 'mortero',
       'pañete', 'estuco', 'formaleta', 'malla electrosoldada', 'drywall', 'enchape', 'cerámica', 'pintura']
ITEM = ['el hierro', 'la varilla', 'el concreto', 'el concreto de 3000', 'el bloque', 'el ladrillo', 'el pañete', 'la formaleta',
        'la mano de obra', 'el acero de refuerzo', 'las ventanas', 'la carpintería', 'el enchape', 'el estuco', 'la malla']
ACT = ['la fundida de la placa del piso 3', 'la fundida', 'el vaciado de columnas', 'la obra gris', 'la obra negra', 'el pañete',
       'la mampostería del piso 2', 'la etapa de acabados', 'la cimentación', 'la excavación', 'la estructura', 'la cubierta', 'el descapote',
       'la placa del piso 2', 'la formaleta del piso 4', 'la carpintería', 'la entrega']
LV = ['', '', '', ' del piso 3', ' del piso 2', ' del sótano', ' de la torre', ' del nivel 5', ' de cubierta', ' en el piso 4', ' del primer piso']
UNIT = ['cubos', 'metros cúbicos', 'm3', 'metros', 'm2', 'metros cuadrados', 'kilos', 'toneladas']

# (template, function, arguments). {mat} {lv} {act} {item} {n} {v} are filled below.
Q = [
    ('cuántos {unit} de {mat} lleva la obra{lv}', 'query', 'quantity'), ('cuánta cantidad de {mat} va{lv}', 'query', 'quantity'),
    ('qué cantidad de {mat} hay{lv}', 'query', 'quantity'), ('cuánto se necesita de {mat}{lv}', 'query', 'quantity'),
    ('cuántos {unit} de {mat} hay que pedir{lv}', 'query', 'quantity'), ('cuánto {mat} lleva la placa{lv}', 'query', 'quantity'),
    ('cuánta plata se va en {mat}{lv}', 'query', 'cost'), ('cuánto nos sale {mat}{lv}', 'query', 'cost'),
    ('en cuánto va {mat}{lv}', 'query', 'cost'), ('cuánto vale {mat}{lv}', 'query', 'cost'),
]
WIF = [  # (template, sign)
    ('y si {act} se corre {n} días', 1), ('qué pasa si nos atrasamos {n} días en {act}', 1), ('si llueve {n} días y se para {act}, cuándo entregamos', 1),
    ('si {act} se demora una semana más', 'w'), ('y si adelantamos {act} {n} días', -1), ('cuánto se corre la entrega si {act} se atrasa {n} días', 1),
    ('si nos ganamos {n} días en {act}', -1), ('qué pasa con la entrega si {act} se va {n} días', 1),
]
SET = [  # (template, field, mode, sign)
    ('el proveedor subió {item} un {v}%', 'price', 'percent', 1), ('súbale un {v}% a {item}', 'price', 'percent', 1),
    ('bájele {v}% a {item}', 'price', 'percent', -1), ('{item} subió {v} por ciento', 'price', 'percent', 1),
    ('súbale {v}% a todo', 'price', 'percent', 1), ('bájele un {v}% al presupuesto', 'price', 'percent', -1),
    ('cotizaron {item} a {p}', 'price', 'set', 1), ('{item} quedó a {p}', 'price', 'set', 1), ('póngale {p} a {item}', 'price', 'set', 1),
    ('{act} dura {d} días', 'duration', 'set', 1), ('a {act} póngale {d} días', 'duration', 'set', 1),
    ('{act} se hace en {d} días', 'duration', 'set', 1),
]
# single requests with no arguments: (phrase, function, arguments)
FIX = [
    ('cuánto vale la obra', 'tell', {'what': 'cost'}), ('en cuánto va a salir esto', 'tell', {'what': 'cost'}),
    ('cuánto es el presupuesto de la obra', 'tell', {'what': 'cost'}), ('cuánto cuesta el metro cuadrado', 'tell', {'what': 'cost'}),
    ('para cuándo entregamos', 'tell', {'what': 'duration'}), ('cuánto se demora la obra', 'tell', {'what': 'duration'}),
    ('cuándo es la entrega', 'tell', {'what': 'duration'}), ('en cuántos meses se hace la torre', 'tell', {'what': 'duration'}),
    ('cómo vamos de avance', 'tell', {'what': 'progress'}), ('qué tan atrasados vamos', 'tell', {'what': 'progress'}),
    ('cómo va la obra contra lo programado', 'tell', {'what': 'progress'}), ('cómo vamos en el corte', 'tell', {'what': 'progress'}),
    ('vamos bien de plata', 'tell', {'what': 'progress'}), ('estamos pasados del presupuesto', 'tell', {'what': 'progress'}),
    ('dónde se está yendo la plata', 'tell', {'what': 'most_expensive'}), ('qué es lo que más pesa en el presupuesto', 'tell', {'what': 'most_expensive'}),
    ('qué actividades no se pueden atrasar', 'display', {'option': 'critical_path'}), ('qué es lo crítico', 'display', {'option': 'critical_path'}),
    ('qué no se puede correr', 'display', {'option': 'critical_path'}),
    ('el cronograma', 'view', {'name': 'schedule'}), ('la programación de obra', 'view', {'name': 'schedule'}),
    ('el diagrama de gantt', 'view', {'name': 'schedule'}), ('el presupuesto', 'view', {'name': 'budget'}),
    ('los apu', 'view', {'name': 'unit_prices'}), ('los análisis unitarios', 'view', {'name': 'unit_prices'}),
    ('las cantidades de obra', 'view', {'name': 'quantities'}), ('el control de obra', 'view', {'name': 'control'}),
    ('el tablero', 'view', {'name': 'dashboard'}), ('lo que quedó sin precio', 'view', {'name': 'not_priced'}),
    ('las rfi', 'view', {'name': 'rfi'}), ('las consultas al diseñador', 'view', {'name': 'rfi'}),
    ('precios de bogotá', 'settings', {'set': 'prices_colombia'}), ('trabaje con precios de colombia', 'settings', {'set': 'prices_colombia'}),
    ('el modelo en rayos x', 'display', {'option': 'xray_on'}), ('quite los rayos x', 'display', {'option': 'xray_off'}),
    ('vista de planta', 'display', {'option': 'top'}), ('póngalo de frente', 'display', {'option': 'front'}),
    ('coloréelo por costo', 'display', {'option': 'color_cost'}), ('píntelo por capítulos', 'display', {'option': 'color_chapter'}),
    ('muéstreme el edificio completo', 'display', {'option': 'show_all'}), ('arranque la simulación 4d', 'display', {'option': 'play'}),
]
EXP = [  # (phrase with {fmt}, report)
    ('el presupuesto en {fmt}', 'budget'), ('el presupuesto de obra en {fmt}', 'budget'), ('el cronograma en {fmt}', 'schedule'),
    ('la programación en {fmt}', 'schedule'), ('el informe de avance en {fmt}', 'control'), ('el corte de obra en {fmt}', 'control'),
    ('las cantidades en {fmt}', 'quantities'), ('el informe completo en {fmt}', 'full'), ('el informe para el comité en {fmt}', 'full'),
    ('una foto del modelo en {fmt}', 'picture'),
]
FMT = {'excel': ['excel', 'un excel', 'xlsx', 'hoja de cálculo'], 'pdf': ['pdf', 'un pdf'], 'word': ['word', 'un word'], 'png': ['png', 'imagen', 'jpg']}
VIEW_VERB = ['muéstreme ', 'ábrame ', 'páseme a ', 'lléveme a ', 'quiero ver ', 'enséñeme ', '']
EXP_VERB = ['regáleme ', 'mándeme ', 'páseme ', 'bájeme ', 'necesito ', 'exporte ', 'sáqueme ', 'descargue ']


def usted(t):
    for a, b in USTED:
        if t.startswith(a) and R.random() < 0.6:
            return b + t[len(a):]
    return t


def wrap(t, noun=False):
    t = t.replace(' a el ', ' al ').replace(' de el ', ' del ')
    o = R.choice(OPEN_N if noun and not t.startswith(tuple(v.strip() for v in VIEW_VERB + EXP_VERB if v)) else OPEN)
    return (o + t + R.choice(CLOSE)).strip()


def strip_art(v):
    for a in ('el ', 'la ', 'los ', 'las '):
        if v.startswith(a):
            return v[len(a):]
    return v


def sample():
    """-> (text, [(function, arguments)]) in site Spanish."""
    k = R.random()
    if k < 0.22:
        t, f, m = R.choice(Q); mat = R.choice(MAT); lv = R.choice(LV)
        t = t.replace('{unit}', R.choice(UNIT)).replace('{mat}', mat).replace('{lv}', lv)
        args = {'measure': m, 'what': mat}
        lvl = lv.replace(' del ', '').replace(' de ', '').replace(' en el ', '').strip()
        if lvl and lvl not in ('la torre',):
            args['level'] = lvl
        return wrap(t), [(f, args)]
    if k < 0.36:
        t, s = R.choice(WIF); act = R.choice(ACT); n = R.choice([2, 3, 4, 5, 7, 8, 10, 15, 20])
        if s == 'w':
            n, s = 7, 1
        return wrap(t.replace('{act}', act).replace('{n}', str(n))), [('what_if', {'activity': strip_art(act), 'days': s * n})]
    if k < 0.52:
        t, field, mode, s = R.choice(SET)
        if field == 'duration':
            act = R.choice(ACT); d = R.choice([5, 8, 10, 12, 15, 20, 30, 45])
            t = t.replace('{act}', act).replace('{d}', str(d))
            return wrap(usted(t)), [('set_value', {'field': 'duration', 'item': strip_art(act), 'value': d, 'mode': 'set'})]
        item = 'all' if ('todo' in t or 'presupuesto' in t) else R.choice(ITEM)
        if mode == 'percent':
            v = R.choice([2, 3, 4, 5, 8, 10, 12, 15]); t = t.replace('{item}', item).replace('{v}', str(v))
            return wrap(t), [('set_value', {'field': 'price', 'item': strip_art(item), 'value': s * v, 'mode': 'percent'})]
        p = R.choice([3200, 4500, 18000, 25000, 38000, 450000, 520000, 1200000])
        ps = R.choice([f'{p:,}'.replace(',', '.'), str(p), f'${p:,}'.replace(',', '.')]) if p >= 1000 else str(p)
        if p % 1000 == 0 and R.random() < 0.3:
            ps = f'{p // 1000} mil' if p < 1000000 else ps
        t = t.replace('{item}', item).replace('{p}', ps)
        return wrap(t), [('set_value', {'field': 'price', 'item': strip_art(item), 'value': p, 'mode': 'set'})]
    if k < 0.84:
        t, f, a = R.choice(FIX)
        if f == 'view' or (f == 'display' and not t.startswith(('qué', 'muéstreme', 'arranque', 'quite', 'póngalo', 'coloréelo', 'píntelo'))):
            t = R.choice(VIEW_VERB) + t
            return wrap(t, noun=True), [(f, dict(a))]
        return wrap(t), [(f, dict(a))]
    t, rep = R.choice(EXP); fmt = R.choice(['pdf', 'png'] if rep == 'picture' else list(FMT))
    t = R.choice(EXP_VERB) + t
    if rep != 'picture' and fmt == 'png':
        fmt = 'pdf'
    t = t.replace('{fmt}', R.choice(FMT[fmt])) if '{fmt}' in t else t
    return wrap(t), [('export', {'report': rep, 'format': fmt})]


if __name__ == '__main__':
    for _ in range(25):
        print(sample())
