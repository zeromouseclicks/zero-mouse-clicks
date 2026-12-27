"""Trains the object reader (PyTorch, CPU is enough: about an hour on 4 cores) and exports it to ONNX.

    python train.py --out runs --rounds 3 --images 12000 --epochs 3                                # from scratch; stopped after 5 epochs
    python train.py --out runs2 --resume runs/net.pt --rounds 1 --images 14000 --epochs 3 --lr 0.0015
    python train.py --mix runs/net.pt runs2/net.pt 0.7 --out runs3                                 # 30 % / 70 % of the weights

The published model is that mix: it was a little steadier than either of the two.

Input of the exported model: 1 x H x W x 3, BGR 0-255 (sides multiple of 16, 36 px per metre).
Output: 1 x H/2 x W/2 x 16 logits (classes in gen.NAMES)."""
import argparse, os, time
import multiprocessing as mp
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
import gen

C = len(gen.NAMES)


def cbr(i, o, k=3, s=1, g=1, act=True):
    m = [nn.Conv2d(i, o, k, s, k // 2, groups=g, bias=False), nn.BatchNorm2d(o)]
    return nn.Sequential(*m, nn.ReLU(True)) if act else nn.Sequential(*m)


class Res(nn.Module):
    def __init__(self, c, k=5):
        super().__init__(); self.f = nn.Sequential(cbr(c, c, k, 1, c), cbr(c, c, 1), cbr(c, c, k, 1, c), cbr(c, c, 1, act=False))
    def forward(self, x): return F.relu(x + self.f(x))


class Net(nn.Module):
    def __init__(self, w=(24, 56, 112, 176)):
        super().__init__(); a, b, c, d = w
        self.s = cbr(3, a, 3, 2); self.e1 = cbr(a, a); self.d2 = cbr(a, b, 3, 2); self.e2 = nn.Sequential(cbr(b, b), Res(b))
        self.d3 = cbr(b, c, 3, 2); self.e3 = nn.Sequential(Res(c), Res(c)); self.d4 = cbr(c, d, 3, 2); self.e4 = nn.Sequential(Res(d), Res(d), Res(d))
        self.u3 = cbr(d, c, 1); self.f3 = Res(c); self.u2 = cbr(c, b, 1); self.f2 = Res(b); self.u1 = cbr(b, a, 1); self.f1 = cbr(a, a); self.o = nn.Conv2d(a, C, 1)
    def forward(self, x):
        x = (x - 128) / 64
        a = self.e1(self.s(x)); b = self.e2(self.d2(a)); c = self.e3(self.d3(b)); d = self.e4(self.d4(c))
        up = lambda t: F.interpolate(t, scale_factor=2.0, mode='nearest')
        c = self.f3(c + up(self.u3(d))); b = self.f2(b + up(self.u2(c))); a = self.f1(a + up(self.u1(b)))
        return self.o(a)


class Wrap(nn.Module):
    def __init__(self, n): super().__init__(); self.n = n
    def forward(self, x): return self.n(x.permute(0, 3, 1, 2)).permute(0, 2, 3, 1)


def _one(seed):
    import cv2; cv2.setNumThreads(1)
    r = np.random.default_rng(seed)
    for _ in range(5):
        try: return gen.sample(r, 288, float(36 * np.exp(r.uniform(-.28, .28))))
        except Exception: continue
    raise RuntimeError(seed)


def make(path, n, seed):
    X = np.lib.format.open_memmap(path + '_x.npy', 'w+', np.uint8, (n, 288, 288, 3)); Y = np.lib.format.open_memmap(path + '_y.npy', 'w+', np.uint8, (n, 144, 144))
    with mp.get_context('fork').Pool() as p:
        for i, (x, y) in enumerate(p.imap_unordered(_one, range(seed, seed + n), 16)): X[i] = x; Y[i] = y[::2, ::2]
    return X, Y


def batch(X, Y, ix, r):
    x = X[ix]; y = Y[ix]; k = r.integers(4)
    x, y = np.rot90(x, k, (1, 2)), np.rot90(y, k, (1, 2))
    if r.random() < .5: x, y = x[:, :, ::-1], y[:, :, ::-1]
    x = torch.from_numpy(x.copy()).permute(0, 3, 1, 2).contiguous().float()
    g = torch.from_numpy(r.uniform(.88, 1.12, (len(ix), 3, 1, 1)).astype(np.float32)); o = torch.from_numpy(r.uniform(-14, 14, (len(ix), 1, 1, 1)).astype(np.float32))
    return (x * g + o).clamp(0, 255).to(memory_format=torch.channels_last), torch.from_numpy(y.copy()).long()


def iou(net, X, Y):
    net.eval(); cm = np.zeros((C, C), np.int64)
    with torch.no_grad():
        for i in range(0, len(X), 32):
            p = net(torch.from_numpy(np.ascontiguousarray(X[i:i + 32])).permute(0, 3, 1, 2).float()).argmax(1).numpy()
            cm += np.bincount(Y[i:i + 32].ravel().astype(int) * C + p.ravel(), minlength=C * C).reshape(C, C)
    net.train(); d = np.diag(cm); return d / np.maximum(1, cm.sum(0) + cm.sum(1) - d)


def export(net, path):
    net.eval(); w = Wrap(net).eval()
    torch.onnx.export(w, (torch.zeros(1, 288, 288, 3),), path, input_names=['x'], output_names=['y'], opset_version=17, dynamo=False,
                      dynamic_axes={'x': {1: 'h', 2: 'w'}, 'y': {1: 'h2', 2: 'w2'}}); net.train()


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='runs'); ap.add_argument('--rounds', type=int, default=4); ap.add_argument('--images', type=int, default=12000)
    ap.add_argument('--epochs', type=int, default=2); ap.add_argument('--bs', type=int, default=16); ap.add_argument('--lr', type=float, default=3e-3); ap.add_argument('--resume'); ap.add_argument('--mix', nargs=3)
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); torch.manual_seed(0); r = np.random.default_rng(0)
    net = Net().to(memory_format=torch.channels_last)
    if a.mix:
        p, q, t = torch.load(a.mix[0]), torch.load(a.mix[1]), float(a.mix[2])
        net.load_state_dict({k: p[k] * (1 - t) + q[k] * t if p[k].is_floating_point() else q[k] for k in p})
        torch.save(net.state_dict(), os.path.join(a.out, 'net.pt')); export(net, os.path.join(a.out, 'unet_objects.onnx')); raise SystemExit
    if a.resume: net.load_state_dict(torch.load(a.resume))
    print(sum(p.numel() for p in net.parameters()), 'parameters', flush=True)
    opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=1e-3); steps = a.rounds * a.epochs * (a.images // a.bs)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, a.lr, total_steps=steps + 1, pct_start=.1)
    w = torch.ones(C); w[0] = .5; w[[4, 5, 9, 10, 11, 12, 13, 14]] = 1.8
    VX, VY = make(os.path.join(a.out, 'val'), 256, 9_000_000); it = 0; t0 = time.time()
    for rd in range(a.rounds):
        X, Y = make(os.path.join(a.out, 'train'), a.images, 1_000_000 * (rd + 1) + (500_000 if a.resume else 0)); print('data', round(time.time() - t0), flush=True)
        for ep in range(a.epochs):
            od = r.permutation(len(X))
            for i in range(0, len(od) - a.bs + 1, a.bs):
                x, y = batch(X, Y, np.sort(od[i:i + a.bs]), r); L = F.cross_entropy(net(x), y, w)
                opt.zero_grad(set_to_none=True); L.backward(); nn.utils.clip_grad_norm_(net.parameters(), 2.); opt.step(); sch.step(); it += 1
                if it % 100 == 0: print(it, steps, round(float(L), 3), round(time.time() - t0), 's', flush=True)
            torch.save(net.state_dict(), os.path.join(a.out, 'net.pt')); v = iou(net, VX, VY)
            print('IoU', round(float(v[1:].mean()), 3), {n: round(float(q), 2) for n, q in zip(gen.NAMES, v)}, flush=True); export(net, os.path.join(a.out, 'unet_objects.onnx'))
