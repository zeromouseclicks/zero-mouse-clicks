# New CAD move-in assistant model

The model behind the question box of the move-in simulator in [New CAD](https://zeromouseclicks.com/apps/new-cad/). It is our
own, trained from scratch on phrases written for this app, and runs in the visitor's browser: nothing typed leaves the device.

It only reads **what is being asked** (19 kinds of question, English and Spanish: how to get a piece in, whether it fits, the
largest that fits, why it does not, where it goes, what to measure...). It never works out an answer. Sizes and pieces are read
by `docs/apps/new-cad/movein-say.js`, and every figure and step comes from the simulator, `movein.js`.

Same network and text encoding as [`../new-bim-5d-assistant`](../new-bim-5d-assistant) (`tok.py`, `train.py` are shared):
1.7 M parameters, 1.8 MB in 8 bits. Runs on WebAssembly, so it needs no WebGPU.

## Retrain (about 4 minutes on a 4-core CPU)

```
pip install torch onnx onnxruntime onnxscript
python3 gen.py 4500      # 99,000 phrases from intents.py and signals.py -> data/
EPOCHS=6 python3 train.py
python3 check.py heldout4.tsv
cp out/brain.onnx out/brain.json ../../docs/apps/new-cad/model/    # and raise V in movein-ask.js
```

## Results (27 Dec 2026)

Each round was scored on hand-written questions it had never seen; the misses then guided the next round, so only the last
set is a fair measure of the published model.

| set | when it was new | published model |
|---|---|---|
| `heldout.tsv` (116) | 86 % | 98 % (development) |
| `heldout2.tsv` (71) | 65 % | development |
| `heldout3.tsv` (68) | 78 % | 99 % (development) |
| `heldout4.tsv` (60) | **90 %** | **90 %** |

In the app, when the model is unsure, or not very sure and the key words disagree, it asks "Did you mean...?" instead of
answering. On `heldout4.tsv` that gives 50 right answers, 8 questions back and 2 wrong answers. All four sets were written by
the same author as the training phrases, so expect somewhat less in real use.
