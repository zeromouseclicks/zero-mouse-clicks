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

Results (18 Dec 2026, one epoch, 12,000 examples, about 2.5 hours on a T4):

| | right functions |
|---|---|
| base FunctionGemma, before training | 20 % |
| fine-tuned, 300 generated test requests | 98.3 % |
| fine-tuned, the 108 hand-written phrases | 105 / 108 |

Published: [Julianpaez/new-bim-5d-gemma](https://huggingface.co/Julianpaez/new-bim-5d-gemma) (full weights) and
[Julianpaez/new-bim-5d-gemma-ONNX](https://huggingface.co/Julianpaez/new-bim-5d-gemma-ONNX) (`model_q4f16`, about 430 MB,
used by the app; `model_q4`, about 800 MB). The 4-bit model gives the same calls as the full one on the checks in the notebook.

In the browser the app offers it only where WebGPU can compute in 16 bits (`shader-f16`): the file keeps its embedding
table in 16 bits, so older graphics cards (e.g. Intel 9th gen) can't run it, and on the CPU a request takes minutes
because the tool list makes the prompt about 950 tokens long. Elsewhere the small model works alone.

To run it: accept the FunctionGemma licence on Hugging Face, make a write token, add it in Kaggle as the secret
`HF_TOKEN`, import the notebook (Code → New Notebook ▾ → Import Notebook → Link, with the raw GitHub URL of
`kaggle_gemma.ipynb`), choose GPU T4 and Internet on, attach the secret (Add-ons → Secrets) and Save & Run All. Then do
the same with `kaggle_gemma_onnx.ipynb`, without a GPU.

Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
