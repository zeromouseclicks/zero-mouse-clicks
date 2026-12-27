"""Builds the training phrases from intents.py: python3 gen.py [n_per_intent] -> data/train.jsonl, data/val.jsonl (seed 7)."""
import json
import os
import random
import re
import sys

from intents import BL, I, INTENTS, P, POST, PRE, RM, S
from signals import FRAME, OPEN, SIG, SUBJ, SYN

R = random.Random(7)


def alt(t):
    """(a|b|c) -> one of them, inner groups first; [oó] -> either letter (people leave accents out)."""
    t = re.sub(r'\[(.)(.)\]', lambda m: m.group(R.choice([1, 2])), t)
    t = re.sub(r'([ ,])\?', lambda m: R.choice([m.group(1), '']), t)       # an optional space or comma
    while re.search(r'\(([^()]*\|[^()]*)\)', t):
        t = re.sub(r'\(([^()]*\|[^()]*)\)', lambda m: R.choice(m.group(1).split('|')), t)
    return re.sub(r'\s+', ' ', t).strip()


def typo(s):
    ws = s.split(' ')
    idx = [i for i, w in enumerate(ws) if len(w) > 3 and w.isalpha()]
    if not idx or R.random() > 0.2:
        return s
    i = R.choice(idx)
    w, j = ws[i], R.randrange(len(ws[i]))
    ws[i] = R.choice([w[:j] + w[j + 1:], w[:j] + w[j] + w[j:], w[:max(0, j - 1)] + w[j:j + 1] + w[max(0, j - 1):j] + w[j + 1:], w[:j] + R.choice('abcdeilmnorstu') + w[j + 1:]])
    return ' '.join(ws)


ART = {'en': ['the ', 'my ', 'a ', 'this ', 'our ', ''], 'es': ['el ', 'la ', 'mi ', 'un ', 'una ', 'ese ', 'esa ', 'este ', '']}


def swap(t, lang):
    """Now and then another word for the same thing, and a small word lost."""
    ws = t.split(' ')
    for i, w in enumerate(ws):
        for g in SYN[lang]:
            if w in g and R.random() < 0.35:
                ws[i] = R.choice(g)
                break
    if len(ws) > 4 and R.random() < 0.2:
        ws = [w for w in ws if len(w) > 3 or R.random() > 0.4 or w in ('no', 'not')]
    return ' '.join(ws)


def signal(intent, lang):
    if intent == 'none':
        t = R.choice(FRAME[lang]).replace('{x}', R.choice(SUBJ[lang]))
    else:
        t = R.choice(SIG[intent][lang])
    while '{p}' in t:
        t = t.replace('{p}', R.choice(ART[lang]) + R.choice(P[lang]), 1)
    return R.choice(OPEN[lang]) + t


def one(intent, lang):
    if intent == 'none' and R.random() < 0.1:
        t = ' '.join(''.join(R.choice('abcdefghijklmnopqrstuvwxyz') for _ in range(R.randint(2, 8))) for _ in range(R.randint(1, 3)))
        return {'text': t, 'intent': intent, 'fmt': 'none', 'lang': lang}
    t = R.choice(I[intent][lang]) if R.random() < 0.55 else signal(intent, lang)
    for k, words in (('{p}', P), ('{s}', S), ('{r}', RM), ('{b}', BL)):
        while k in t:
            t = t.replace(k, R.choice(words[lang]), 1)
    t = swap(alt(t), lang)
    t = t[1:] if t.startswith('!') else R.choice(PRE[lang]) + t + R.choice(POST[lang])
    if lang == 'es' and t.endswith('?') and R.random() < 0.5:
        t = '¿' + t
    t = typo(t)
    return {'text': t.capitalize() if R.random() < 0.3 else t, 'intent': intent, 'fmt': 'none', 'lang': lang}


def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 3000
    os.makedirs('data', exist_ok=True)
    rows = [one(i, R.choice(['en', 'es'])) for i in INTENTS for _ in range(n * 2 if i in ('fits', 'how_in', 'none') else n)]
    R.shuffle(rows)
    cut = len(rows) // 20
    for name, part in (('val', rows[:cut]), ('train', rows[cut:])):
        with open(f'data/{name}.jsonl', 'w') as f:
            f.writelines(json.dumps(r, ensure_ascii=False) + '\n' for r in part)
    print(len(rows), 'phrases,', len(INTENTS), 'intents')


if __name__ == '__main__':
    main()
