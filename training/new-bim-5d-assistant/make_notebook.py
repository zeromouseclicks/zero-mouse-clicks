"""Writes kaggle_gemma.ipynb: the Kaggle notebook that fine-tunes FunctionGemma 270M for New BIM 5D and publishes it.
python3 make_notebook.py"""
import json

cells = []
md = lambda s: cells.append({'cell_type': 'markdown', 'metadata': {}, 'source': s.strip()})
code = lambda s: cells.append({'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': s.strip()})

md('''
# New BIM 5D · bigger assistant model (FunctionGemma 270M, fine-tuned)

Optional second model for the assistant of [New BIM 5D](https://zeromouseclicks.com/apps/new-bim-5d/). The app already has
its own small model (trained from scratch). This one is a fine-tune of Google's FunctionGemma 270M: it reads longer or
double requests and pulls out their details (dates, levels, categories) as function calls.

**Before running**

1. Hugging Face: accept the licence of `google/functiongemma-270m-it` with your account, and create a token with *write* access.
2. Kaggle: *Add-ons → Secrets*, add `HF_TOKEN` with that token, and tick it for this notebook.
3. *Settings*: Accelerator **GPU T4 x2** (one is used), Internet **on**. Then **Save Version → Save & Run All (Commit)**.

It takes about two and a half hours. At the end the model is on your Hugging Face account as `new-bim-5d-gemma`;
then `kaggle_gemma_onnx.ipynb` makes the browser version `new-bim-5d-gemma-ONNX`.

Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
''')
code('''
%%capture
!pip install -U "transformers>=4.57" "trl>=0.24" datasets accelerate sentencepiece protobuf
''')
code('''
import os, json, subprocess
os.environ["CUDA_VISIBLE_DEVICES"] = "0"   # one T4: the trainer refuses to split this model over two
import torch
from kaggle_secrets import UserSecretsClient
from huggingface_hub import login, whoami
login(UserSecretsClient().get_secret("HF_TOKEN"))
USER = whoami()["name"]
REPO = f"{USER}/new-bim-5d-gemma"
print("Hugging Face user:", USER, "· GPU:", torch.cuda.get_device_name(0) if torch.cuda.is_available() else "none")
''')
md('## 1 · Training data (same phrases as the small model, as function calls)')
code('''
!rm -rf zmc && git clone -q --depth 1 https://github.com/zeromouseclicks/zero-mouse-clicks zmc
os.chdir("zmc/training/new-bim-5d-assistant")
!python gen_gemma.py 16000
TOOLS = json.load(open("tools.json"))
# kept as plain Python: each call has different arguments, and a datasets table would fill the missing ones with None
train = [json.loads(l) for l in open("data/gemma_train.jsonl")]
test = [json.loads(l) for l in open("data/gemma_test.jsonl")]
print(len(train), "train ·", len(test), "test")
''')
code('''
from transformers import AutoTokenizer, AutoModelForCausalLM
BASE = "google/functiongemma-270m-it"
tok = AutoTokenizer.from_pretrained(BASE)
print(tok.apply_chat_template(train[0]["messages"], tools=TOOLS, tokenize=False))
from datasets import Dataset
# the tokenizer adds <bos> itself when training, so it is taken off the rendered text
as_text = lambda rows: Dataset.from_list([{"text": tok.apply_chat_template(r["messages"], tools=TOOLS, tokenize=False).removeprefix(tok.bos_token)} for r in rows])
ds_train, ds_test = as_text(train), as_text(test[:150])
lens = [len(tok(t)["input_ids"]) for t in ds_train["text"][:1000]]
print("tokens per example: max", max(lens), "mean", sum(lens) // len(lens))
# an example longer than max_length loses its answer, and the model learns to write the function list instead
assert max(lens) < 1500, "examples longer than max_length: shorten tools.json or raise max_length"
''')
md('## 2 · How the model does before training')
code('''
import re, csv
def calls(text):
    return re.findall(r"<start_function_call>call:(\\w+)\\{(.*?)\\}<end_function_call>", text)

def run(model, msgs, max_new=96):
    x = tok.apply_chat_template(msgs[:2], tools=TOOLS, add_generation_prompt=True, return_dict=True, return_tensors="pt").to(model.device)
    out = model.generate(**x, max_new_tokens=max_new, do_sample=False, pad_token_id=tok.eos_token_id)
    return tok.decode(out[0][x["input_ids"].shape[1]:], skip_special_tokens=False)

def score(model, n=200):
    ok = 0
    for r in test[:n]:
        want = [c["function"]["name"] for c in r["messages"][2].get("tool_calls", [])]
        got = [c[0] for c in calls(run(model, r["messages"]))]
        ok += got == want
    return ok / n

model = AutoModelForCausalLM.from_pretrained(BASE, torch_dtype=torch.float32, attn_implementation="eager").to("cuda")
print("right functions before training:", score(model, 100))
''')
md('## 3 · Fine-tune (full, fp32: the T4 has no bf16)')
code('''
from trl import SFTConfig, SFTTrainer
args = SFTConfig(
    output_dir="out", max_length=1536, packing=False, num_train_epochs=1,
    per_device_train_batch_size=8, gradient_accumulation_steps=2, learning_rate=5e-5, lr_scheduler_type="cosine",
    warmup_steps=30, logging_steps=25, eval_strategy="steps", eval_steps=300, save_strategy="no",
    optim="adamw_torch", fp16=False, bf16=False, report_to="none", dataset_text_field="text",
)
trainer = SFTTrainer(model=model, args=args, train_dataset=ds_train, eval_dataset=ds_test, processing_class=tok)
trainer.train()
''')
md('## 4 · Check it')
code('''
model = trainer.model.eval()
print("right functions after training (generated test):", score(model, 300))
held = list(csv.DictReader(open("heldout.tsv"), delimiter="\\t"))
import gen_gemma
fn_of = lambda i: None if i == "none" else ("query" if i == "how_many" else "find" if i == "find" else "plan" if i == "plan_level" else "go_to" if i == "go_day"
                                           else "set_date" if i in ("cutoff", "start_date") else gen_gemma.MAP[i][0])
ok = 0
for h in held:
    out = run(model, [{"role": "developer", "content": gen_gemma.SYSTEM}, {"role": "user", "content": h["text"]}])
    got = [c[0] for c in calls(out)]
    want = [fn_of(h["intent"])] if fn_of(h["intent"]) else []
    ok += got == want
    if got != want: print("miss:", h["text"], "→", out[:120].replace("\\n", " "))
print(f"hand-written phrases: {ok}/{len(held)}")
# Plumb 1.1: site Spanish written apart from obra.py's templates (only the functions called are checked)
obra = list(csv.DictReader(open("heldout_obra.tsv"), delimiter="\\t"))
ok_obra = 0
for h in obra:
    out = run(model, [{"role": "developer", "content": gen_gemma.SYSTEM}, {"role": "user", "content": h["text"]}])
    got = [c[0] for c in calls(out)]
    want = [] if h["calls"] == "none" else h["calls"].split()
    ok_obra += got == want
    if got != want: print("miss (obra):", h["text"], "→", out[:120].replace("\\n", " "))
print(f"site Spanish phrases: {ok_obra}/{len(obra)}")
for t in ["export the budget and the schedule to excel", "muéstrame las columnas del nivel 3 y luego la ruta crítica", "corte al 30 de abril de 2027"]:
    print(t, "→", run(model, [{"role": "developer", "content": gen_gemma.SYSTEM}, {"role": "user", "content": t}]))
''')
md('## 5 · Publish the model')
code('''
model.save_pretrained("new-bim-5d-gemma", safe_serialization=True); tok.save_pretrained("new-bim-5d-gemma")
json.dump(TOOLS, open("new-bim-5d-gemma/tools.json", "w"), indent=1)
open("new-bim-5d-gemma/README.md", "w").write(f"""---
license: gemma
base_model: google/functiongemma-270m-it
---
# New BIM 5D assistant (FunctionGemma 270M fine-tune)

Calls the actions of [New BIM 5D](https://zeromouseclicks.com/apps/new-bim-5d/) from requests in English or Spanish.
Training code: https://github.com/zeromouseclicks/zero-mouse-clicks/tree/main/training/new-bim-5d-assistant

Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
""")
from huggingface_hub import create_repo, upload_folder
assert ok >= 95, f"only {ok}/{len(held)} hand-written phrases right: not published"
assert ok_obra >= 34, f"only {ok_obra}/{len(obra)} site Spanish phrases right: not published"
create_repo(REPO, exist_ok=True)
upload_folder(folder_path="new-bim-5d-gemma", repo_id=REPO, commit_message="New BIM 5D fine-tune")
print("https://huggingface.co/" + REPO)
''')
md('''
Done. Now run `kaggle_gemma_onnx.ipynb` (same secret, no GPU needed) to publish the browser version `new-bim-5d-gemma-ONNX`.
''')

nb = {'cells': cells, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'},
      'language_info': {'name': 'python'}, 'kaggle': {'accelerator': 'gpu', 'isInternetEnabled': True}}, 'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open('kaggle_gemma.ipynb', 'w'), indent=1, ensure_ascii=False)
print(len(cells), 'cells')
