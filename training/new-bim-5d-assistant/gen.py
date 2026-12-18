"""Builds the training phrases from intents.py: python3 gen.py [n_per_intent] -> data/train.jsonl, data/val.jsonl.
Each line: {"text", "intent", "fmt", "lang"}. Deterministic (seed 7)."""
import json
import os
import random
import re
import sys

from intents import I, EXPORTS, E_VERB, FMT_WORDS, CATS, TYPES, LEVELS, DATES, WHEN, PRE, POST, FORMATS, INTENTS

R = random.Random(7)
OTHER = {'en': 'es', 'es': 'en'}


def alt(t):
    """(a|b|c) -> one of them."""
    return re.sub(r'\(([^()]*\|[^()]*)\)', lambda m: R.choice(m.group(1).split('|')), t)


def typo(s, p=0.25):
    if R.random() > p:
        return s
    ws = s.split(' ')
    idx = [i for i, w in enumerate(ws) if len(w) > 3 and w.isalpha()]
    for _ in range(R.choice([1, 1, 2])):
        if not idx:
            break
        i = R.choice(idx)
        w = ws[i]
        j = R.randrange(len(w))
        op = R.random()
        if op < 0.3:
            w = w[:j] + w[j + 1:]                              # drop a letter
        elif op < 0.55 and j < len(w) - 1:
            w = w[:j] + w[j + 1] + w[j] + w[j + 2:]            # swap two
        elif op < 0.75:
            w = w[:j] + w[j] + w[j:]                           # double a letter
        else:
            w = w[:j] + R.choice('abcdeilmnorstu') + w[j + 1:]  # wrong letter
        ws[i] = w
    return ' '.join(ws)


def fill(t, lang):
    t = t.replace('{cat}', R.choice(CATS[lang])).replace('{type}', R.choice(TYPES[lang]))
    t = t.replace('{lvl}', R.choice(LEVELS[lang])).replace('{date}', R.choice(DATES[lang])).replace('{when}', R.choice(WHEN[lang]))
    return alt(t)


def wrap(t, lang):
    if t.startswith('!'):
        return t[1:]
    return (R.choice(PRE[lang]) + t + R.choice(POST[lang])).strip()


def export_phrase(intent, lang):
    obj = R.choice(EXPORTS[intent][lang])
    fmt = R.choice(['none', 'xlsx', 'xlsx', 'pdf', 'pdf', 'doc']) if intent != 'export_pic' else R.choice(['none', 'png'])
    if intent == 'export_full' and fmt == 'none' and R.random() < 0.5:
        fmt = 'doc'
    verb = R.choice(E_VERB[lang])
    if fmt == 'none':
        pats = {'en': ['{v} {o}', '{o} download', '{v} {o} please', '{o} export', 'i need {o}', 'can i get {o}'],
                'es': ['{v} {o}', 'descargar {o}', '{v} {o} por favor', 'exportar {o}', 'necesito {o}', 'me das {o}']}[lang]
        f = ''
    else:
        f = R.choice(FMT_WORDS[fmt][lang])
        pats = {'en': ['{v} {o} to {f}', '{v} {o} as {f}', '{v} {o} in {f}', '{o} to {f}', '{o} in {f}', '{f} of {o}', '{v} a {f} with {o}',
                       '{o} {f}', 'i need {o} in {f}', '{v} {f}'],
                'es': ['{v} {o} a {f}', '{v} {o} en {f}', '{v} {o} como {f}', '{o} a {f}', '{o} en {f}', '{f} con {o}', '{v} un {f} con {o}',
                       '{o} {f}', 'necesito {o} en {f}', '{v} en {f} {o}']}[lang]
    p = R.choice(pats)
    if p == '{v} {f}' and intent != 'export_full':
        p = '{v} {o} {f}'
    return p.format(v=verb, o=obj, f=f), fmt


def one(intent, lang):
    if intent == 'none' and R.random() < 0.12:
        return {'text': ' '.join(''.join(R.choice('abcdefghijklmnopqrstuvwxyz') for _ in range(R.randint(2, 8))) for _ in range(R.randint(1, 3))),
                'intent': 'none', 'fmt': 'none', 'lang': lang}
    if intent in EXPORTS:
        t, fmt = export_phrase(intent, lang)
        t = wrap(t, lang)
    else:
        t = wrap(fill(R.choice(I[intent][lang]), lang), lang)
        fmt = 'none'
    if R.random() < 0.15:
        t = t.lower()
    t = typo(t)
    if R.random() < 0.1:
        t = t.upper() if R.random() < 0.3 else t.capitalize()
    return {'text': t, 'intent': intent, 'fmt': fmt, 'lang': lang}


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 1500
    os.makedirs('data', exist_ok=True)
    rows = []
    for intent in INTENTS:
        k = n * 2 if intent in EXPORTS or intent in ('find', 'none', 'go_day', 'plan_level', 'how_many') else n
        for _ in range(k):
            rows.append(one(intent, R.choice(['en', 'es'])))
    R.shuffle(rows)
    cut = len(rows) // 20
    for name, part in (('val', rows[:cut]), ('train', rows[cut:])):
        with open(f'data/{name}.jsonl', 'w') as f:
            for r in part:
                f.write(json.dumps(r, ensure_ascii=False) + '\n')
    print(len(rows), 'phrases,', len(INTENTS), 'intents, formats', FORMATS)


if __name__ == '__main__':
    main()
