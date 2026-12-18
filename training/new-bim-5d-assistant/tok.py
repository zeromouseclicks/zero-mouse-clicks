"""Text -> integer features, exactly as docs/apps/new-bim-5d/brain.js does it in the browser.
Each word becomes up to K hashed features (the word itself and its character trigrams), so spelling mistakes still
share most features with the right word. No vocabulary file: features are hashed into B buckets (FNV-1a, 32 bit)."""
import re
import unicodedata

L, K, B = 24, 12, 16384


def norm(s):
    s = unicodedata.normalize('NFD', str(s or '').lower())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = re.sub(r'[¿?¡!.,;:"()\[\]]+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def fnv(s):
    h = 0x811c9dc5
    for b in s.encode('utf-8'):
        h ^= b
        h = (h * 0x01000193) & 0xffffffff
    return h


def word_feats(w):
    if re.fullmatch(r'\d{4}-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}/\d{4}', w):
        f = ['#date']
    elif re.fullmatch(r'\d+%', w):
        f = ['#pct']
    elif re.fullmatch(r'\d+', w):
        f = ['#num', '#num' + str(min(len(w), 4))]
    else:
        f = ['w:' + w]
        p = '<' + w + '>'
        f += ['t:' + p[i:i + 3] for i in range(len(p) - 2)]
    return [1 + fnv(x) % (B - 1) for x in f[:K]]


def encode(text):
    ws = norm(text).split(' ')[:L] if norm(text) else []
    ids = [[0] * K for _ in range(L)]
    for i, w in enumerate(ws):
        f = word_feats(w)
        ids[i][:len(f)] = f
    return ids
