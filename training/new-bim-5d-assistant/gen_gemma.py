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
        return t, [('find', {'what': clean(what), 'count': intent == 'how_many'})]
    if intent == 'plan_level':
        return t, [('plan', {'level': clean(got['lvl'])})]
    if intent == 'go_day':
        w = got.get('when') or got.get('date')
        return t, [('go_to', {'when': clean(w)})]
    if intent in ('cutoff', 'start_date'):
        return t, [('set_date', {'which': 'cutoff' if intent == 'cutoff' else 'start', 'date': got['date']})]
    return None


JOIN = {'en': [' and ', ', then ', ' and also ', '. also '], 'es': [' y ', ', luego ', ' y también ', '. también ']}


def sample():
    lang = R.choice(['en', 'es'])
    intents = [i for i in INTENTS if i != 'none']
    if R.random() < 0.12:                                  # two requests in one sentence
        a = b = None
        while not a: a = one(R.choice(intents), lang)
        while not b: b = one(R.choice(intents), lang)
        if a[1][0][0] == 'app' or b[1][0][0] == 'app':
            return sample()
        return a[0] + R.choice(JOIN[lang]) + re.sub(r'^(please|por favor|can you|puedes) ', '', b[0]), a[1] + b[1], lang
    r = None
    while not r:
        r = one('none' if R.random() < 0.06 else R.choice(intents), lang)
    return gen.typo(r[0], 0.15), r[1], lang


def row(text, calls, lang):
    msgs = [{'role': 'developer', 'content': SYSTEM}, {'role': 'user', 'content': text}]
    if calls:
        msgs.append({'role': 'assistant', 'tool_calls': [{'type': 'function', 'function': {'name': n, 'arguments': a}} for n, a in calls]})
    else:
        msgs.append({'role': 'assistant', 'content': NO[lang]})
    return {'messages': msgs}


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 12000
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
