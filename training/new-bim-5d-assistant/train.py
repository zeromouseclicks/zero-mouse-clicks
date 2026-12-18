"""Trains the New BIM 5D assistant model from scratch and exports it for the browser.
python3 gen.py && python3 train.py  ->  out/brain.onnx (int8) + out/brain.json (labels)
Runs on a laptop CPU in a few minutes; on Kaggle it runs the same way (GPU is used if present)."""
import csv
import json
import math
import os
import random
import time

import torch
import torch.nn as nn
import torch.nn.functional as F

from intents import INTENTS, FORMATS
from tok import encode, L, K, B

torch.manual_seed(7)
random.seed(7)
DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
LANGS = ['en', 'es']
D, HEADS, LAYERS, FF = 96, 4, 2, 192


class Block(nn.Module):
    """One transformer layer, written out so the ONNX export stays plain."""

    def __init__(self):
        super().__init__()
        self.qkv = nn.Linear(D, 3 * D)
        self.o = nn.Linear(D, D)
        self.n1, self.n2 = nn.LayerNorm(D), nn.LayerNorm(D)
        self.f1, self.f2 = nn.Linear(D, FF), nn.Linear(FF, D)
        self.drop = nn.Dropout(0.1)

    def forward(self, x, bias):
        b, n, _ = x.shape
        q, k, v = self.qkv(self.n1(x)).view(b, n, 3, HEADS, D // HEADS).permute(2, 0, 3, 1, 4)
        a = torch.softmax(q @ k.transpose(-1, -2) / math.sqrt(D // HEADS) + bias, -1)
        x = x + self.drop(self.o((a @ v).transpose(1, 2).reshape(b, n, D)))
        return x + self.drop(self.f2(F.gelu(self.f1(self.n2(x)))))


class Brain(nn.Module):
    def __init__(self):
        super().__init__()
        self.emb = nn.Embedding(B, D, padding_idx=0)
        self.pos = nn.Parameter(torch.zeros(L, D))
        self.blocks = nn.ModuleList(Block() for _ in range(LAYERS))
        self.norm = nn.LayerNorm(D)
        self.intent = nn.Linear(D, len(INTENTS))
        self.fmt = nn.Linear(D, len(FORMATS))
        self.lang = nn.Linear(D, len(LANGS))

    def forward(self, ids):                                   # ids: [b, L, K] int64
        has = (ids > 0).float()                               # [b, L, K]
        cnt = has.sum(-1, keepdim=True)                       # [b, L, 1]
        word = (self.emb(ids) * has.unsqueeze(-1)).sum(2) / cnt.clamp(min=1)
        m = (cnt > 0).float()                                 # [b, L, 1] real words
        x = word + self.pos
        bias = (1 - m.transpose(1, 2)).unsqueeze(1) * -1e4    # [b, 1, 1, L]
        for blk in self.blocks:
            x = blk(x, bias)
        x = self.norm(x)
        pooled = (x * m).sum(1) / m.sum(1).clamp(min=1)
        return torch.softmax(self.intent(pooled), -1), torch.softmax(self.fmt(pooled), -1), torch.softmax(self.lang(pooled), -1)


def load(path):
    rows = [json.loads(l) for l in open(path)]
    X = torch.tensor([encode(r['text']) for r in rows])
    Y = torch.tensor([INTENTS.index(r['intent']) for r in rows])
    Fm = torch.tensor([FORMATS.index(r['fmt']) for r in rows])
    Lg = torch.tensor([LANGS.index(r['lang']) for r in rows])
    return rows, X, Y, Fm, Lg


def accuracy(model, X, Y, Fm=None):
    model.eval()
    with torch.no_grad():
        pi, pf, _ = model(X.to(DEV))
    a = (pi.argmax(-1).cpu() == Y).float().mean().item()
    f = (pf.argmax(-1).cpu() == Fm).float().mean().item() if Fm is not None else None
    return a, f, pi.cpu(), pf.cpu()


def main():
    t0 = time.time()
    _, X, Y, Fm, Lg = load('data/train.jsonl')
    _, Xv, Yv, Fv, _ = load('data/val.jsonl')
    held = list(csv.DictReader(open('heldout.tsv'), delimiter='\t'))
    Xh = torch.tensor([encode(r['text']) for r in held])
    Yh = torch.tensor([INTENTS.index(r['intent']) for r in held])
    Fh = torch.tensor([FORMATS.index(r['fmt']) for r in held])
    model = Brain().to(DEV)
    print('parameters', sum(p.numel() for p in model.parameters()), 'train', len(X), 'device', DEV)
    epochs, bs = int(os.environ.get('EPOCHS', 6)), 128
    opt = torch.optim.AdamW(model.parameters(), lr=2e-3, weight_decay=0.01)
    steps = epochs * (len(X) // bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=2e-3, total_steps=steps)
    for ep in range(epochs):
        model.train()
        perm = torch.randperm(len(X))
        for i in range(0, len(X) - bs + 1, bs):
            j = perm[i:i + bs]
            x = X[j].to(DEV)
            # word dropout: hide a random word now and then, so one missing keyword does not flip the answer
            drop = (torch.rand(x.shape[0], L, 1, device=DEV) < 0.08) & (x[:, :, :1] > 0)
            x = x.masked_fill(drop, 0)
            pi, pf, pl = model(x)
            loss = F.nll_loss(torch.log(pi + 1e-9), Y[j].to(DEV)) \
                + 0.5 * F.nll_loss(torch.log(pf + 1e-9), Fm[j].to(DEV)) + 0.2 * F.nll_loss(torch.log(pl + 1e-9), Lg[j].to(DEV))
            opt.zero_grad()
            loss.backward()
            opt.step()
            sched.step()
        va, vf, _, _ = accuracy(model, Xv, Yv, Fv)
        ha, hf, ph, pfh = accuracy(model, Xh, Yh, Fh)
        print(f'epoch {ep + 1}: loss {loss.item():.3f} · val intent {va:.3f} fmt {vf:.3f} · held-out intent {ha:.3f} fmt {hf:.3f} · {time.time() - t0:.0f}s')
    bad = [(r['text'], r['intent'], INTENTS[ph[i].argmax()], round(ph[i].max().item(), 2)) for i, r in enumerate(held) if ph[i].argmax() != Yh[i]]
    for b in bad:
        print('  miss:', b)
    os.makedirs('out', exist_ok=True)
    torch.save(model.state_dict(), 'out/brain.pt')
    model.eval().cpu()
    torch.onnx.export(model, (Xh[:1],), 'out/brain-fp32.onnx', input_names=['ids'], output_names=['intent', 'fmt', 'lang'],
                      dynamic_axes={'ids': {0: 'b'}}, opset_version=17, dynamo=False)
    from onnxruntime.quantization import quantize_dynamic, QuantType
    quantize_dynamic('out/brain-fp32.onnx', 'out/brain.onnx', weight_type=QuantType.QUInt8)
    json.dump({'version': 1, 'intents': INTENTS, 'formats': FORMATS, 'langs': LANGS, 'L': L, 'K': K, 'B': B,
               'heldout_intent_acc': round(ha, 3), 'val_intent_acc': round(va, 3)}, open('out/brain.json', 'w'), indent=1)
    import onnxruntime as ort
    s = ort.InferenceSession('out/brain.onnx')
    q = s.run(None, {'ids': Xh.numpy()})[0].argmax(-1)
    print('int8 held-out intent', (torch.tensor(q) == Yh).float().mean().item(), 'size', os.path.getsize('out/brain.onnx'))


if __name__ == '__main__':
    main()
