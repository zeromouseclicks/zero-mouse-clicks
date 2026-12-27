"""Does New CAD name each space right? Runs the pipeline on every labelled plan and compares the use of each space.

    python bench/spaces.py --images path/to/plans [--quick]

spaces.json has a point inside each space and its use ("study|living" = either is right; a kitchen inside an open
living room counts as kitchen, and a laundry or study nook counts when the sheet labels it). Each plan runs with the
right area, with the area 12 % low and 15 % high (people type the wrong one often) and at the phone size. The
developers' images are not in the repository: bench/README.md."""
import argparse, io, json, os, sys, time
from multiprocessing import get_context
os.environ.setdefault('OMP_THREAD_LIMIT', '1')            # Tesseract is much faster with one thread per process
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
CASES = ((1.0, False), (0.88, False), (1.15, False), (1.0, True))


def one(job):
    path, name, lab, f, phone = job
    import cv2, numpy as np
    from zmc import pipeline
    cv2.setNumThreads(1)
    try:
        r = pipeline.drive(pipeline.steps(cv2.imread(path), lab['area'] * f, '', '', io.BytesIO(), side_max=512 if phone else None))
    except Exception as e:
        return [(name, f, phone, t, 'error ' + repr(e)[:60], False) for t, _, _ in lab['spaces']]
    mod, i = r['mod'], r['info']; by = {q['label']: r['fin']['rooms'][q['id']] for q in mod['rooms']}; out = []
    for want, x, y in lab['spaces']:
        X, Y = (x - i['crop'][0]) * i['kx'], (y - i['crop'][1]) * i['ky'] * i.get('stretch_corrected', 1)
        if mod.get('warp'):
            w = mod['warp']; X, Y = np.interp(X, w['x_old'], w['x_new']), np.interp(Y, w['y_old'], w['y_new'])
        X, Y = int(X), int(Y); s = [int(v) for v in mod['room_labels'][max(0, Y - 6):Y + 7, max(0, X - 6):X + 7].ravel() if int(v) in by]
        q = by[max(set(s), key=s.count)] if s else None
        ok = bool(q) and (q['type'] in want.split('|') or want == 'kitchen' and bool(q.get('open_kitchen')))
        if q and not ok:                                       # a nook of an open plan with its own label on the sheet
            ok = any(z[0].lower() in want.split('|') and np.hypot(z[1] - X, z[2] - Y) * mod['m_per_px'] < 2 for z in q.get('zones', []))
        out.append((name, f, phone, want, q['name'] if q else 'no space there', ok))
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--images', default=os.path.join(HERE, 'images')); ap.add_argument('--quick', action='store_true')
    a = ap.parse_args(); L = json.load(open(os.path.join(HERE, 'spaces.json'))); jobs = []
    for f, phone in CASES[:1] if a.quick else CASES:
        for name, lab in L.items():
            p = next((p for p in (os.path.join(a.images, name), os.path.join(HERE, '../docs/img', name)) if os.path.exists(p)), None)
            if p: jobs.append((p, name, lab, f, phone))
    t = time.time()
    with get_context('spawn').Pool(min(4, os.cpu_count() or 1)) as p: R = p.map(one, jobs, chunksize=1)
    use = {}
    for j, r in zip(jobs, R):
        print(f"{j[1]} area x{j[3]}{' phone' if j[4] else ''}: {sum(q[5] for q in r)}/{len(r)}  " + '; '.join(f'{q[3]} -> {q[4]}' for q in r if not q[5]))
        for q in r: use.setdefault(q[3], []).append(q[5])
    for k, v in sorted(use.items()): print(f'  {k}: {sum(v)}/{len(v)}')
    v = sum(use.values(), []); print(f'{sum(v)}/{len(v)} spaces right = {sum(v) / len(v):.1%}  ({time.time() - t:.0f} s)')
