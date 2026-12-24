# New BIM 5D assistant model

The AI model behind the assistant of [New BIM 5D](https://zeromouseclicks.com/apps/new-bim-5d/). It is our own: trained from
scratch here, on phrases written for this app, with no base model. It runs in the visitor's browser with onnxruntime-web,
so using it costs nothing to anyone and nothing typed leaves the device.

## What it does

It reads one request, in English or Spanish, typos included, and returns three answers:

- **intent**: which of 58 actions the person wants (`intents.py`, one per routine of `docs/apps/new-bim-5d/assist.js`, plus `none` for off-topic requests);
- **format**: the file asked for, if any (Excel, PDF, Word, picture);
- **language**: English or Spanish, so the answer comes in the same language.

The details inside the words (a date, a level, a category of elements) are then read by the routines in `assist.js`.
When the model is unsure (below 60 %) the key-word rules get their turn, and if those find nothing it offers its best
guesses as buttons.

## The model

- Words are hashed into 16,384 buckets together with their letter trigrams (`tok.py`, same code in `brain.js`), so
  misspelt words still look like the right word. No vocabulary file.
- A 2-layer transformer (96 wide, 4 heads) over up to 24 words, with three small output heads. 1.7 M parameters.
- Exported to ONNX and quantised to 8 bits: `docs/apps/new-bim-5d/model/brain.onnx`, 1.8 MB.

## Results (18 Dec 2026)

- Validation (generated phrases it did not train on): 99 % intent, 100 % format.
- Hand-written phrases (`heldout.tsv`, 108, none produced by the templates): 97 % intent, 98 % format. The misses of
  the first rounds guided which kinds of phrasing were added to the templates, so on real use expect somewhat lower.

## Retrain

```
pip install torch onnx onnxruntime onnxscript
python3 gen.py 1500      # ~100k phrases -> data/
python3 train.py         # 6 epochs, ~6 min on a 4-core CPU -> out/brain.onnx, out/brain.json
cp out/brain.onnx out/brain.json ../../docs/apps/new-bim-5d/model/
```

To teach it something new: add phrases to `intents.py` (or a new intent plus its routine in `assist.js` and its entry in
`CANON`/`LABEL` there), add a few hand-written checks to `heldout.tsv`, and retrain. A GPU is not needed; on Kaggle it
runs the same and uses the GPU when there is one.

## The optional bigger model (FunctionGemma 270M, fine-tuned)

`gen_gemma.py` turns the same phrases into function calls with their arguments (`tools.json`: export, tell, view, find,
plan, go_to, set_date, display, settings, app), including two requests in one sentence. `kaggle_gemma.ipynb` (written
by `make_notebook.py`) fine-tunes `google/functiongemma-270m-it` on a free Kaggle T4, checks it on `heldout.tsv`, and
publishes it to Hugging Face. `kaggle_gemma_onnx.ipynb` (written by `make_onnx_notebook.py`, CPU only) then converts it
to 4-bit ONNX for transformers.js with xenova's `build_gemma.py`, and publishes that.

**Plumb 1.1 (Dec 2026)**: `obra.py` adds how it is said on a Latin American job site: usted forms (*regáleme, súbale,
páseme*), site words (*placa, fundida, hierro, cubos, pañete, obra gris*) and courtesy openings. It makes about 15 % of
the training rows (30 % of the Spanish ones); the functions and `tools.json` do not change. `heldout_obra.tsv` (43
phrases written apart from those templates) is scored in the notebook, which publishes only with 34 or more right.

Results (18 Dec 2026, one epoch, 12,000 examples, about 2.5 hours on a T4):

| | right functions |
|---|---|
| base FunctionGemma, before training | 20 % |
| fine-tuned, 300 generated test requests | 98.3 % |
| fine-tuned, the 108 hand-written phrases | 105 / 108 |

Published: [Julianpaez/new-bim-5d-gemma](https://huggingface.co/Julianpaez/new-bim-5d-gemma) (full weights) and
[Julianpaez/new-bim-5d-gemma-ONNX](https://huggingface.co/Julianpaez/new-bim-5d-gemma-ONNX). The app uses `onnx/model_q4.onnx`
(about 340 MB): 4-bit weights (MatMulNBits, and GatherBlockQuantized for the embedding table) with 32-bit math, the output
layer untied from the embedding so it is 4-bit too, and logits computed for the last position only. Built that way because
the 16-bit build (`model_q4f16`, still in the repository) failed on two test graphics cards: one has no `shader-f16`, the
other rejected its LayerNorm shader. On an Intel 9th-gen laptop GPU the 4-bit/32-bit file loads in 11 s and answers in
6–9 s, with the right calls on 6 of 6 test requests (the first build, with a 32-bit output layer over the whole prompt,
took about 90 s a request). On the CPU a request takes minutes, so the app offers it only with WebGPU.

To run it: accept the FunctionGemma licence on Hugging Face, make a write token, add it in Kaggle as the secret
`HF_TOKEN`, import the notebook (Code → New Notebook ▾ → Import Notebook → Link, with the raw GitHub URL of
`kaggle_gemma.ipynb`), choose GPU T4 and Internet on, attach the secret (Add-ons → Secrets) and Save & Run All. Then do
the same with `kaggle_gemma_onnx.ipynb`, without a GPU.

Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
