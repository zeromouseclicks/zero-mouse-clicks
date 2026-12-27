"""Scores out/brain.onnx on a set of hand-written questions: python3 check.py heldout2.tsv"""
import csv
import json
import os
import sys

import numpy as np
import onnxruntime as ort

sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'new-bim-5d-assistant'))
from tok import encode  # noqa: E402

rows = list(csv.DictReader(open(sys.argv[1]), delimiter='\t'))
names = json.load(open('out/brain.json'))['intents']
P = ort.InferenceSession('out/brain.onnx').run(None, {'ids': np.array([encode(r['text']) for r in rows], dtype=np.int64)})[0]
ok = sure = 0
for r, p in zip(rows, P):
    g = names[p.argmax()]
    ok += g == r['intent']
    sure += g != r['intent'] and p.max() >= 0.6
    if g != r['intent']:
        print(f"  {r['text']}: {r['intent']} -> {g} {p.max():.2f}")
print(f'{ok}/{len(rows)} right; {sure} wrong and sure of it (0.6 or more, so it would answer something else)')
json.dump([[r['text'], r['intent'], names[p.argmax()], float(p.max())] for r, p in zip(rows, P)], open('out/' + os.path.basename(sys.argv[1]) + '.json', 'w'), ensure_ascii=False)
