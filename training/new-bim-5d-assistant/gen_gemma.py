"""Training data for the optional bigger model: FunctionGemma 270M fine-tuned to call New BIM 5D's actions.
python3 gen_gemma.py [n] -> data/gemma_train.jsonl, data/gemma_test.jsonl, tools.json

Same phrases as the small model (intents.py), but every action becomes a function call WITH its arguments (the date,
the level, the category, the report and format), and two requests in one sentence become two calls.
Off-topic requests get a short text answer and no call. The browser side is docs/apps/new-bim-5d/gemma.js."""
import json
import os
import random
import re
import sys

from intents import I, EXPORTS, E_VERB, FMT_WORDS, CATS, TYPES, LEVELS, DATES, WHEN, PRE, POST, INTENTS
import gen

R = random.Random(11)
gen.R = R

SYSTEM = 'You are the assistant of New BIM 5D, a construction app (3D model, 4D schedule, 5D budget). Call the functions that do what the user asks.'
NO = {'en': 'I can only help with New BIM 5D: the model, quantities, budget, schedule and reports.',
      'es': 'Solo puedo ayudar con New BIM 5D: el modelo, cantidades, presupuesto, programación e informes.'}

# The functions, in the JSON-schema form the chat template wants. Kept few and short: they are in every prompt.
def fn(name, desc, props, req):
    return {'type': 'function', 'function': {'name': name, 'description': desc,
            'parameters': {'type': 'object', 'properties': props, 'required': req}}}
E = lambda *v: {'type': 'string', 'enum': list(v)}
S = lambda d: {'type': 'string', 'description': d}
TOOLS = [
    fn('export', 'Download a report', {'report': E('full', 'budget', 'schedule', 'control', 'quantities', 'picture', 'list'), 'format': E('excel', 'pdf', 'word', 'png', 'default')}, ['report']),
    fn('tell', 'Answer with a figure of the open model', {'what': E('cost', 'duration', 'most_expensive', 'progress')}, ['what']),
    fn('view', 'Open a view of the app', {'name': E('model', 'budget', 'unit_prices', 'not_priced', 'schedule', 'control', 'dashboard', 'price_base', 'quantities', 'rfi', 'help')}, ['name']),
    fn('find', 'Show elements in 3D; count=true to count them', {'what': S('category or type, as the user said it'), 'count': {'type': 'boolean'}}, ['what']),
    fn('plan', 'Plan view of a level', {'level': S('level as the user said it')}, ['level']),
    fn('go_to', 'Show the 4D model at a moment', {'when': S('day, week, month, %, or date, as the user said it')}, ['when']),
    fn('set_date', 'Set the start date or the progress cut-off date', {'which': E('start', 'cutoff'), 'date': S('the date as the user said it')}, ['which', 'date']),
    fn('display', 'Change what the 3D shows', {'option': E('critical_path', 'all_activities', 'play', 'xray_on', 'xray_off', 'color_cost', 'color_chapter', 'color_priced', 'color_model', 'top', 'front', 'fit', 'iso', 'show_all')}, ['option']),
    fn('settings', 'Change prices, units or language', {'set': E('prices_colombia', 'prices_usa', 'units_imperial', 'units_metric', 'spanish', 'english')}, ['set']),
    fn('query', 'Answer a question about the elements of the open model', {'measure': E('count', 'cost', 'quantity', 'dates'), 'what': S('category, type or material, as the user said it'), 'level': S('level, if the user said one')}, ['measure', 'what']),
    fn('what_if', 'Try a schedule change: an activity takes days more (or fewer, negative)', {'activity': S('activity or work, as the user said it'), 'days': {'type': 'integer'}}, ['activity', 'days']),
    fn('set_value', 'Change a unit price, a quantity or a duration', {'field': E('price', 'quantity', 'duration'), 'item': S('budget line or activity as the user said it; all for every price'), 'value': {'type': 'number'}, 'mode': E('set', 'add', 'percent')}, ['field', 'item', 'value']),
    fn('app', 'Files and help', {'do': E('open_sample', 'open_file', 'add_model', 'upload_prices', 'price_template', 'example_progress', 'tour', 'help', 'contact')}, ['do']),
]

# intent of the small model -> (function, fixed arguments)
MAP = {
    'help': ('app', {'do': 'help'}), 'contact': ('app', {'do': 'contact'}), 'tour': ('app', {'do': 'tour'}), 'template': ('app', {'do': 'price_template'}),
    'upload_prices': ('app', {'do': 'upload_prices'}), 'add_model': ('app', {'do': 'add_model'}), 'open_sample': ('app', {'do': 'open_sample'}),
    'open_file': ('app', {'do': 'open_file'}), 'sample_progress': ('app', {'do': 'example_progress'}),
    'lang_es': ('settings', {'set': 'spanish'}), 'lang_en': ('settings', {'set': 'english'}), 'region_co': ('settings', {'set': 'prices_colombia'}),
    'region_us': ('settings', {'set': 'prices_usa'}), 'units_imperial': ('settings', {'set': 'units_imperial'}), 'units_metric': ('settings', {'set': 'units_metric'}),
    'cost_total': ('tell', {'what': 'cost'}), 'duration': ('tell', {'what': 'duration'}), 'most_expensive': ('tell', {'what': 'most_expensive'}), 'evm_status': ('tell', {'what': 'progress'}),
    'critical_on': ('display', {'option': 'critical_path'}), 'critical_off': ('display', {'option': 'all_activities'}), 'play': ('display', {'option': 'play'}),
    'show_all': ('display', {'option': 'show_all'}), 'xray_on': ('display', {'option': 'xray_on'}), 'xray_off': ('display', {'option': 'xray_off'}),
    'color_cost': ('display', {'option': 'color_cost'}), 'color_chapter': ('display', {'option': 'color_chapter'}), 'color_priced': ('display', {'option': 'color_priced'}),
    'color_model': ('display', {'option': 'color_model'}), 'cam_top': ('display', {'option': 'top'}), 'cam_front': ('display', {'option': 'front'}),
    'cam_fit': ('display', {'option': 'fit'}), 'cam_iso': ('display', {'option': 'iso'}),
    'view_unpriced': ('view', {'name': 'not_priced'}), 'view_apu': ('view', {'name': 'unit_prices'}), 'view_dash': ('view', {'name': 'dashboard'}),
    'view_base': ('view', {'name': 'price_base'}), 'view_qty': ('view', {'name': 'quantities'}), 'view_control': ('view', {'name': 'control'}),
    'view_budget': ('view', {'name': 'budget'}), 'view_gantt': ('view', {'name': 'schedule'}), 'view_rfi': ('view', {'name': 'rfi'}),
    'view_model': ('view', {'name': 'model'}), 'view_help': ('view', {'name': 'help'}),
    'export_full': ('export', {'report': 'full'}), 'export_budget': ('export', {'report': 'budget'}), 'export_sched': ('export', {'report': 'schedule'}),
    'export_control': ('export', {'report': 'control'}), 'export_qty': ('export', {'report': 'quantities'}), 'export_pic': ('export', {'report': 'picture'}),
    'export_menu': ('export', {'report': 'list'}),
}
FMT = {'none': 'default', 'xlsx': 'excel', 'pdf': 'pdf', 'doc': 'word', 'png': 'png'}


def fill(t, lang):
    """Like gen.fill, but remembers the values it put in."""
    got = {}
    def put(key, pool):
        nonlocal t
        if '{' + key + '}' in t:
            v = R.choice(pool[lang]); got[key] = v; t = t.replace('{' + key + '}', v)
    for k, pool in (('cat', CATS), ('type', TYPES), ('lvl', LEVELS), ('date', DATES), ('when', WHEN)):
        put(k, pool)
    return gen.alt(t), got


def clean(v):
    return re.sub(r'^(the|el|la|los|las) ', '', v)


def one(intent, lang):
    """-> (text, [calls]) ; calls = [] for off-topic."""
    if intent in EXPORTS:
        t, fmt = gen.export_phrase(intent, lang)
        name, args = MAP[intent]
        return gen.wrap(t, lang), [(name, dict(args, format=FMT[fmt]))]
    tpl = R.choice(I[intent][lang])
    t, got = fill(tpl, lang)
    t = gen.wrap(t, lang) if not tpl.startswith('!') else t[1:]
    if intent == 'none':
        return t, []
    if intent in MAP:
        return t, [MAP[intent]]
    if intent in ('find', 'how_many'):
        what = got.get('cat') or got.get('type')
        if not what:
            return None
        if intent == 'how_many':                           # counting is a question on the model's data
            return t, [('query', {'measure': 'count', 'what': clean(what)})]
        return t, [('find', {'what': clean(what), 'count': False})]
    if intent == 'plan_level':
        return t, [('plan', {'level': clean(got['lvl'])})]
    if intent == 'go_day':
        w = got.get('when') or got.get('date')
        return t, [('go_to', {'when': clean(w)})]
    if intent in ('cutoff', 'start_date'):
        return t, [('set_date', {'which': 'cutoff' if intent == 'cutoff' else 'start', 'date': got['date']})]
    return None


# ---- questions on the model's data and changes typed in the chat ----
Q = {
 'count': {'en': ['how many {cat} are there{lv}', 'count the {cat}{lv}', 'number of {cat}{lv}?', 'how many {cat} do we have{lv}', 'tell me how many {cat}{lv}'],
           'es': ['cuántos {cat} hay{lv}', 'cuenta los {cat}{lv}', 'número de {cat}{lv}?', 'cuantas {cat} tenemos{lv}', 'dime cuántos {cat} hay{lv}']},
 'cost': {'en': ['how much do the {cat} cost{lv}', 'cost of the {cat}{lv}', 'what is the cost of {cat}{lv}', 'how much money goes into {cat}{lv}', 'price of all the {cat}{lv}'],
          'es': ['cuánto cuestan los {cat}{lv}', 'costo de los {cat}{lv}', 'cuál es el costo de {cat}{lv}', 'cuánta plata se va en {cat}{lv}', 'valor de todos los {cat}{lv}']},
 'quantity': {'en': ['how much {mat} is there{lv}', 'quantity of {mat}{lv}', 'how many cubic yards of {mat}{lv}', 'how many square meters of {cat}{lv}', 'total {mat}{lv}', 'takeoff of {cat}{lv}'],
              'es': ['cuánto {mat} hay{lv}', 'cantidad de {mat}{lv}', 'cuántos metros cúbicos de {mat}{lv}', 'cuántos metros cuadrados de {cat}{lv}', 'total de {mat}{lv}', 'metrado de {cat}{lv}']},
 'dates': {'en': ['when are the {cat} built{lv}', 'when do we start the {cat}{lv}', 'how long do the {cat} take{lv}', 'dates of the {cat}{lv}', 'when will the {cat} be finished{lv}'],
           'es': ['cuándo se construyen los {cat}{lv}', 'cuándo empezamos {cat}{lv}', 'cuánto se demoran los {cat}{lv}', 'fechas de los {cat}{lv}', 'cuándo terminan los {cat}{lv}']},
}
MAT = {'en': ['concrete', 'rebar', 'steel', 'formwork', 'masonry', 'drywall', 'glass', 'paint', 'tiles'], 'es': ['concreto', 'acero', 'acero de refuerzo', 'formaleta', 'mampostería', 'drywall', 'vidrio', 'pintura', 'cerámica']}
ACT = {'en': ['excavation', 'foundations', 'the slabs', 'structure level 2', 'structure level 3', 'the roof', 'mobilisation', 'the columns', 'masonry', 'finishes', 'the walls', 'handover', 'level 4'],
       'es': ['la excavación', 'la cimentación', 'las losas', 'la estructura del nivel 2', 'estructura piso 3', 'la cubierta', 'la movilización', 'las columnas', 'la mampostería', 'acabados', 'los muros', 'la entrega', 'nivel 4']}
ITEM = {'en': ['concrete beams', 'columns', 'excavation', 'drilled piers', 'slabs', 'concrete walls', 'doors', 'windows', 'rebar', 'footings', '2.4', '3.1', 'site preparation', 'steel deck'],
        'es': ['vigas de concreto', 'columnas', 'excavación', 'pilotes', 'losas', 'muros de concreto', 'puertas', 'ventanas', 'acero de refuerzo', 'zapatas', '2.4', '3.1', 'preliminares', 'steel deck']}
WIF = {'en': ['what if {act} takes {n} more days', 'what happens if {act} is delayed {n} days', 'if {act} takes {n} days longer, when do we finish', 'add {n} days to {act}', 'what if we finish {act} {n} days earlier'],
       'es': ['qué pasa si {act} se demora {n} días más', 'y si {act} se atrasa {n} días', 'si {act} tarda {n} días más, cuándo terminamos', 'súmale {n} días a {act}', 'qué pasa si terminamos {act} {n} días antes']}
SETV = {
 'price': {'en': ['set the price of {item} to {v}', 'change the unit price of {item} to {v}', '{item} cost {v} per unit', 'make {item} {v}', 'update {item} price: {v}'],
           'es': ['pon el precio de {item} en {v}', 'cambia el precio unitario de {item} a {v}', '{item} cuesta {v} por unidad', 'deja {item} en {v}', 'actualiza el precio de {item}: {v}']},
 'quantity': {'en': ['set the quantity of {item} to {v}', 'change {item} quantity to {v}', 'the quantity of {item} is {v}', '{item}: {v} units'],
              'es': ['pon la cantidad de {item} en {v}', 'cambia la cantidad de {item} a {v}', 'la cantidad de {item} es {v}', '{item}: {v} unidades']},
 'duration': {'en': ['{act} takes {v} days', 'set the duration of {act} to {v} days', 'change {act} to {v} working days', 'make {act} last {v} days'],
              'es': ['{act} dura {v} días', 'pon la duración de {act} en {v} días', 'cambia {act} a {v} días hábiles', 'que {act} dure {v} días']},
 'percent': {'en': ['raise all prices {v}%', 'lower the budget {v}%', 'increase the price of {item} by {v}%', 'cut {item} prices {v} percent', 'prices up {v}%'],
             'es': ['sube todos los precios {v}%', 'baja el presupuesto {v}%', 'aumenta el precio de {item} un {v}%', 'rebaja los precios de {item} {v} por ciento', 'precios arriba {v}%']},
 'add': {'en': ['add {v} to the price of {item}', 'increase {item} price by {v}', 'take {v} off the price of {item}'],
         'es': ['súmale {v} al precio de {item}', 'aumenta el precio de {item} en {v}', 'quítale {v} al precio de {item}']},
}


def extra(lang):
    k = R.random()
    if k < 0.45:
        m = R.choice(list(Q)); t = R.choice(Q[m][lang])
        lv = ''; lvl = None
        if R.random() < 0.4:
            lvl = clean(R.choice(LEVELS[lang])); lv = R.choice([' on ', ' in ', ' at '] if lang == 'en' else [' en ', ' del ', ' en el '] ) + R.choice(['level ', 'floor ', ''] if lang == 'en' else ['nivel ', 'piso ', '']) + lvl
        what = clean(R.choice(MAT[lang])) if '{mat}' in t else clean(R.choice(CATS[lang]))
        t = t.replace('{cat}', what).replace('{mat}', what).replace('{lv}', lv)
        args = {'measure': m, 'what': what}
        if lvl: args['level'] = lvl
        return t, [('query', args)]
    if k < 0.65:
        t = R.choice(WIF[lang]); n = R.choice([1, 2, 3, 4, 5, 7, 10, 12, 15, 20]); act = R.choice(ACT[lang])
        neg = 'earlier' in t or 'antes' in t
        return t.replace('{act}', act).replace('{n}', str(n)), [('what_if', {'activity': clean(act), 'days': -n if neg else n})]
    f = R.choice(['price', 'price', 'quantity', 'duration', 'percent', 'add']); t = R.choice(SETV[f][lang])
    if f in ('percent', 'add'):
        v = R.choice([2, 3, 5, 8, 10, 12, 15, 20]) if f == 'percent' else R.choice([5, 10, 20, 50, 100, 2500])
        down = any(w in t for w in ('lower', 'cut', 'baja', 'rebaja', 'take', 'quítale'))
        item = 'all' if ('all prices' in t or 'todos los precios' in t or 'budget' in t or 'presupuesto' in t or 'prices up' in t or 'precios arriba' in t) else clean(R.choice(ITEM[lang]))
        t = t.replace('{item}', item).replace('{v}', str(v))
        return t, [('set_value', {'field': 'price', 'item': item, 'value': -v if down else v, 'mode': 'percent' if f == 'percent' else 'add'})]
    if f == 'duration':
        v = R.choice([3, 5, 8, 10, 12, 15, 20, 25, 30]); act = R.choice(ACT[lang])
        return t.replace('{act}', act).replace('{v}', str(v)), [('set_value', {'field': 'duration', 'item': clean(act), 'value': v, 'mode': 'set'})]
    v = R.choice([12, 45, 80, 120, 250, 520, 1300, 85000, 350000]) if f == 'price' else R.choice([10, 24, 50, 75, 120, 300, 1500])
    item = clean(R.choice(ITEM[lang]))
    vs = f'{v:,}' if R.random() < 0.3 and v >= 1000 else str(v)
    return t.replace('{item}', item).replace('{v}', ('$' if f == 'price' and R.random() < 0.3 else '') + vs), [('set_value', {'field': f, 'item': item, 'value': v, 'mode': 'set'})]


JOIN = {'en': [' and ', ', then ', ' and also ', '. also '], 'es': [' y ', ', luego ', ' y también ', '. también ']}


def pick(lang, intents):
    if R.random() < 0.35:
        return extra(lang)
    r = None
    while not r:
        r = one(R.choice(intents), lang)
    return r


def sample():
    lang = R.choice(['en', 'es'])
    intents = [i for i in INTENTS if i != 'none']
    if R.random() < 0.18:                                  # two requests in one sentence
        a, b = pick(lang, intents), pick(lang, intents)
        if a[1][0][0] == 'app' or b[1][0][0] == 'app':
            return sample()
        return a[0] + R.choice(JOIN[lang]) + re.sub(r'^(please|por favor|can you|puedes) ', '', b[0]), a[1] + b[1], lang
    r = one('none', lang) if R.random() < 0.06 else pick(lang, intents)
    while not r:
        r = one('none', lang)
    return gen.typo(r[0], 0.2), r[1], lang


def row(text, calls, lang):
    msgs = [{'role': 'developer', 'content': SYSTEM}, {'role': 'user', 'content': text}]
    if calls:
        msgs.append({'role': 'assistant', 'tool_calls': [{'type': 'function', 'function': {'name': n, 'arguments': a}} for n, a in calls]})
    else:
        msgs.append({'role': 'assistant', 'content': NO[lang]})
    return {'messages': msgs}


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 24000
    os.makedirs('data', exist_ok=True)
    rows = [row(*sample()) for _ in range(n)]
    cut = max(200, n // 40)
    for name, part in (('gemma_test', rows[:cut]), ('gemma_train', rows[cut:])):
        with open(f'data/{name}.jsonl', 'w') as f:
            for r in part:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
    json.dump(TOOLS, open('tools.json', 'w'), ensure_ascii=False, indent=1)
    print(n, 'conversations;', sum(1 for r in rows if len(r['messages'][2].get('tool_calls', [])) > 1), 'with two calls')


if __name__ == '__main__':
    main()
