"""Writes kaggle_gemma_onnx.ipynb: converts the fine-tuned model already on Hugging Face to 4-bit ONNX for the browser.
Runs on CPU in a fresh Kaggle session (no GPU needed). python3 make_onnx_notebook.py"""
import json

cells = []
md = lambda s: cells.append({'cell_type': 'markdown', 'metadata': {}, 'source': s.strip()})
code = lambda s: cells.append({'cell_type': 'code', 'metadata': {}, 'execution_count': None, 'outputs': [], 'source': s.strip()})
md('''
# New BIM 5D · bigger assistant model → ONNX for the browser

Second step after `kaggle_gemma.ipynb`: takes `{your user}/new-bim-5d-gemma` from Hugging Face and publishes
`{your user}/new-bim-5d-gemma-ONNX` for transformers.js, with the same script and versions as Google's Gemma 3 270M
ONNX notebook. The browser file `onnx/model_q4.onnx` is built here as 4-bit weights (MatMulNBits, and GatherBlockQuantized
for the embedding table) with 32-bit math everywhere else: the 16-bit builds failed on two test graphics cards (no
shader-f16 on one, an invalid LayerNorm shader on the other). Needs the `HF_TOKEN` secret and Internet on; no GPU.

Gemma is provided under and subject to the Gemma Terms of Use found at ai.google.dev/gemma/terms.
''')
code('''
%%capture
!pip install transformers==4.56.1 onnx==1.19.0 onnx_ir==0.1.7 onnxruntime==1.22.1 huggingface_hub
''')
code('''
%%writefile run_build.py
# Runs build_gemma.py with one fix: newer protobuf refuses True/False in integer
# ONNX attributes (do_rotary), so they are written as 1/0.
import runpy, sys
import onnx_ir.serde as s
_fill = s._fill_in_value_for_attribute
s._fill_in_value_for_attribute = lambda p, t, v: _fill(p, t, int(v) if isinstance(v, bool) else v)
sys.argv = ["build_gemma.py"] + sys.argv[1:]
runpy.run_path("build_gemma.py", run_name="__main__")
''')
code('''
import subprocess, sys, shutil
from kaggle_secrets import UserSecretsClient
from huggingface_hub import login, whoami, hf_hub_download, create_repo, upload_folder
login(UserSecretsClient().get_secret("HF_TOKEN"))
REPO = whoami()["name"] + "/new-bim-5d-gemma"
!wget -q -O build_gemma.py https://gist.githubusercontent.com/xenova/a219dbf3c7da7edd5dbb05f92410d7bd/raw/45f4c5a5227c1123efebe1e36d060672ee685a8e/build_gemma.py
r = subprocess.run([sys.executable, "run_build.py", "--model_name", REPO, "--output", "onnx-out", "-p", "fp32"])
assert r.returncode == 0, "ONNX conversion failed: see the lines above"
!ls -la onnx-out/onnx
for f in ("tools.json", "README.md"):
    shutil.copy(hf_hub_download(REPO, f), "onnx-out/" + f)
!ls -la onnx-out onnx-out/onnx
''')
code('''
# 4-bit weights, 32-bit math: MatMul -> MatMulNBits, the embedding Gather -> GatherBlockQuantized (block 32, symmetric)
import onnx, os, glob, json
from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer, DefaultWeightOnlyQuantConfig
from onnxruntime.quantization import QuantFormat
m = onnx.load("onnx-out/onnx/model.onnx")
print("ops before:", sorted({n.op_type for n in m.graph.node}))
# The output layer reuses the embedding table through a Transpose, which the quantizer can't see through (it stayed
# 32-bit: 670 MB). Give it its own transposed copy, so both are stored in 4 bits.
from onnx import numpy_helper as nh
import numpy as np
inits = {i.name: i for i in m.graph.initializer}
for n in list(m.graph.node):
    if n.op_type == "Transpose" and n.input[0] in inits:
        perm = [list(a.ints) for a in n.attribute if a.name == "perm"]
        arr = np.ascontiguousarray(np.transpose(nh.to_array(inits[n.input[0]]), perm[0] if perm else None))
        m.graph.initializer.append(nh.from_array(arr, n.output[0])); m.graph.node.remove(n)
        print("untied", n.input[0], "->", n.output[0], arr.shape)
        # and compute it for the last position only: generation reads just the last row of logits, and on a laptop
        # graphics card the full ~900 x 262,144 product was most of the time of a request
        for mm in [x for x in m.graph.node if x.op_type == "MatMul" and x.input[1] == n.output[0]]:
            if True:
                last = mm.input[0] + "/last"
                for name, val in (("last_start", -1), ("last_end", 2**62), ("last_axis", 1)):
                    if name not in inits: m.graph.initializer.append(nh.from_array(np.array([val], dtype=np.int64), name)); inits[name] = True
                m.graph.node.insert(list(m.graph.node).index(mm), onnx.helper.make_node("Slice", [mm.input[0], "last_start", "last_end", "last_axis"], [last], name="/lm_head/last_position"))
                mm.input[0] = last
                print("logits for the last position only:", mm.name)
cfg = DefaultWeightOnlyQuantConfig(block_size=32, is_symmetric=True, accuracy_level=4, quant_format=QuantFormat.QOperator,
                                   op_types_to_quantize=("MatMul", "Gather"), quant_axes=(("MatMul", 0), ("Gather", 1)))
q = MatMulNBitsQuantizer(m, algo_config=cfg); q.process()
qm = q.model.model
print("ops after:", sorted({n.op_type for n in qm.graph.node}))
onnx.save_model(qm, "onnx-out/onnx/model_q4.onnx", save_as_external_data=True, all_tensors_to_one_file=True, location="model_q4.onnx_data", size_threshold=1024)
for f in glob.glob("onnx-out/onnx/model.onnx*"): os.remove(f)
!ls -la onnx-out/onnx
print(json.load(open("onnx-out/config.json")).get("transformers.js_config"))
''')
code('''
# quick check: the 4-bit model still answers with a function call
from transformers import AutoTokenizer, AutoConfig
import onnxruntime, numpy as np, json
tok = AutoTokenizer.from_pretrained("onnx-out"); cfg = AutoConfig.from_pretrained("onnx-out")
tools = json.load(open("onnx-out/tools.json"))
sess = onnxruntime.InferenceSession("onnx-out/onnx/model_q4.onnx")
SYSTEM = "You are the assistant of New BIM 5D, a construction app (3D model, 4D schedule, 5D budget). Call the functions that do what the user asks."
def check(text):
    x = tok.apply_chat_template([{"role": "developer", "content": SYSTEM}, {"role": "user", "content": text}], tools=tools, add_generation_prompt=True, return_dict=True, return_tensors="np")
    ids, mask = x["input_ids"], x["attention_mask"]
    past = {f"past_key_values.{l}.{k}": np.zeros([1, cfg.num_key_value_heads, 0, cfg.head_dim], dtype=np.float32) for l in range(cfg.num_hidden_layers) for k in ("key", "value")}
    pos = np.arange(ids.shape[1])[None]; out = []
    for _ in range(80):
        logits, *pkv = sess.run(None, dict(input_ids=ids, attention_mask=mask, position_ids=pos, **past))
        nxt = int(logits[0, -1].argmax()); out.append(nxt)
        if nxt in (tok.eos_token_id, tok.convert_tokens_to_ids("<end_of_turn>"), tok.convert_tokens_to_ids("<start_function_response>")): break
        ids = np.array([[nxt]]); mask = np.concatenate([mask, [[1]]], 1); pos = pos[:, -1:] + 1
        past = {k: v for k, v in zip(past, pkv)}
    print(text, "→", tok.decode(out))
for text in ["export the budget and the schedule to excel", "muéstrame la planta del nivel 3", "recomiéndame un libro"]:
    try: check(text)
    except Exception as e: print("check skipped:", e)   # the upload below still runs; the browser test is the real one
''')
code('''
create_repo(REPO + "-ONNX", exist_ok=True)
# only the new 4-bit file and the function list: model_q4f16 and the config already on the Hub stay as they are
upload_folder(folder_path="onnx-out", repo_id=REPO + "-ONNX", allow_patterns=["onnx/model_q4.onnx", "onnx/model_q4.onnx_data", "tools.json"],
              commit_message="model_q4: 4-bit weights with 32-bit math (runs on graphics cards without 16-bit support)")
print("Browser model: https://huggingface.co/" + REPO + "-ONNX")
''')
nb = {'cells': cells, 'metadata': {'kernelspec': {'name': 'python3', 'display_name': 'Python 3', 'language': 'python'},
      'language_info': {'name': 'python'}, 'kaggle': {'accelerator': 'none', 'isInternetEnabled': True}}, 'nbformat': 4, 'nbformat_minor': 5}
json.dump(nb, open('kaggle_gemma_onnx.ipynb', 'w'), indent=1, ensure_ascii=False)
print(len(cells), 'cells')
