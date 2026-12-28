"""Trains the wall reader (PyTorch, CPU is enough) and exports it to ONNX. The network is the one of ../new-cad-objects.

    python train.py --out runs --resume ../new-cad-objects/runs/net.pt --rounds 3 --images 12000 --epochs 2

Input of the exported model: 1 x H x W x 3, BGR 0-255 (sides multiple of 16, any scale from 24 to 72 px per metre).
Output: 1 x H x W x 5 logits (classes in gen_walls.NAMES)."""
import argparse, importlib.util, os, time
import multiprocessing as mp
import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
import gen_walls as gen

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('objects_train', os.path.join(HERE, '..', 'new-cad-objects', 'train.py'))
base = importlib.util.module_from_spec(spec); spec.loader.exec_module(base)
C = base.C = len(gen.NAMES)


class Net(base.Net):
    def forward(self, x): return F.interpolate(super().forward(x), scale_factor=2.0, mode='bilinear', align_corners=False)


def _one(seed):
    import cv2; cv2.setNumThreads(1)
    r = np.random.default_rng(seed)
    for _ in range(5):
        try: return gen.sample(r, 288)
        except Exception: continue
    raise RuntimeError(seed)


def make(path, n, seed):
    X = np.lib.format.open_memmap(path + '_x.npy', 'w+', np.uint8, (n, 288, 288, 3)); Y = np.lib.format.open_memmap(path + '_y.npy', 'w+', np.uint8, (n, 288, 288))
    with mp.get_context('fork').Pool(os.cpu_count()) as p:
        for i, (x, y) in enumerate(p.imap(_one, range(seed, seed + n), chunksize=32)): X[i], Y[i] = x, y
    return X, Y


def iou(net, X, Y):
    net.eval(); cm = np.zeros((C, C), np.int64)
    with torch.no_grad():
        for i in range(0, len(X), 32):
            p = net(torch.from_numpy(np.ascontiguousarray(X[i:i + 32])).permute(0, 3, 1, 2).float()).argmax(1).numpy(); y = Y[i:i + 32]; k = y != gen.SKIP
            cm += np.bincount(y[k].astype(int) * C + p[k], minlength=C * C).reshape(C, C)
    net.train(); d = np.diag(cm); return d / np.maximum(1, cm.sum(0) + cm.sum(1) - d)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out', default='runs'); ap.add_argument('--rounds', type=int, default=3); ap.add_argument('--images', type=int, default=12000)
    ap.add_argument('--epochs', type=int, default=2); ap.add_argument('--bs', type=int, default=16); ap.add_argument('--lr', type=float, default=3e-3); ap.add_argument('--resume')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True); torch.manual_seed(0); r = np.random.default_rng(0)
    net = Net().to(memory_format=torch.channels_last)
    if a.resume:                                       # also from the object reader: all but its last layer fits
        old = torch.load(a.resume); new = net.state_dict(); net.load_state_dict({k: old[k] if old[k].shape == v.shape else v for k, v in new.items()})
    opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=1e-3); steps = a.rounds * a.epochs * (a.images // a.bs)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, a.lr, total_steps=steps + 1, pct_start=.1)
    w = torch.tensor([1., .7, 1.6, 2., 1.8])
    VX, VY = make(os.path.join(a.out, 'val'), 256, 9_000_000); it = 0; t0 = time.time()
    for rd in range(a.rounds):
        X, Y = make(os.path.join(a.out, 'train'), a.images, 1_000_000 * (rd + 1)); print('data', round(time.time() - t0), flush=True)
        for ep in range(a.epochs):
            od = r.permutation(len(X))
            for i in range(0, len(od) - a.bs + 1, a.bs):
                x, y = base.batch(X, Y, np.sort(od[i:i + a.bs]), r); L = F.cross_entropy(net(x), y, w, ignore_index=gen.SKIP)
                opt.zero_grad(set_to_none=True); L.backward(); nn.utils.clip_grad_norm_(net.parameters(), 2.); opt.step(); sch.step(); it += 1
                if it % 100 == 0: print(it, steps, round(float(L), 3), round(time.time() - t0), 's', flush=True)
            torch.save(net.state_dict(), os.path.join(a.out, 'net.pt')); v = iou(net, VX, VY)
            print('IoU', {n: round(float(q), 3) for n, q in zip(gen.NAMES, v)}, flush=True); base.export(net, os.path.join(a.out, 'unet_walls.onnx'))
