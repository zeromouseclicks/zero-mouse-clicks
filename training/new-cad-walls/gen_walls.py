"""Synthetic apartments with their walls, doors and windows labelled, to train the wall reader of New CAD.

Everything is drawn here with OpenCV, with the furniture of ../new-cad-objects: no real plan and no third-party dataset.
sample(rng, n) -> (BGR uint8 n x n, label uint8 n x n). Classes in NAMES; 255 = do not learn (terraces, ducts).
"""
import os, sys
import cv2
import numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'new-cad-objects'))
import gen as ob                      # noqa: E402

NAMES = ['outside', 'space', 'wall', 'door', 'window']
OUT, SPACE, WALL, DOOR, WINDOW = range(5)
SKIP = 255
Q, AA = ob.Q, cv2.LINE_AA


def cuts(lo, hi, taken):
    """Parts of [lo, hi] that the intervals in `taken` leave free."""
    out = []; x = lo
    for a, b in sorted(taken):
        if a > x + 1e-6: out.append((x, a))
        x = max(x, b)
    if hi > x + 1e-6: out.append((x, hi))
    return out


def edges(rs):
    """Walls of a set of rooms: (orient, fixed, from, to, exterior, side of the inside)."""
    E = []
    for i, r in enumerate(rs):
        for o, f, lo, hi, s in (('h', r[1], r[0], r[2], 1), ('h', r[3], r[0], r[2], -1), ('v', r[0], r[1], r[3], 1), ('v', r[2], r[1], r[3], -1)):
            tk = []
            for j, q in enumerate(rs):
                if i == j: continue
                g = (q[3] if s > 0 else q[1]) if o == 'h' else (q[2] if s > 0 else q[0])
                a, b = (q[0], q[2]) if o == 'h' else (q[1], q[3])
                if abs(g - f) < 1e-6 and min(b, hi) - max(a, lo) > 1e-6:
                    tk.append((max(a, lo), min(b, hi)))
                    if i < j: E.append((o, f, max(a, lo), min(b, hi), False, 0))
            E += [(o, f, a, b, True, s) for a, b in cuts(lo, hi, tk)]
    return E


def ground(g, N, M, kind):
    if g.style == 'line' or g.p(.45): return ob.floor(g, N, M, kind)
    f = np.empty((N, M, 3), np.float32); v = g.u(95, 225); f[:] = g.grey(v, v + 1)       # stone and concrete, also as grey as the walls
    f += ob.noise(g, N, M, g.i(10, 60), g.u(3, 12))[..., None] + ob.noise(g, N, M, 4, g.u(1, 5))[..., None]
    if g.p(.65):
        s = int(g.u(.35, .95) * Q); t = int(s * g.pick([1, 1, 2])); k = g.u(.78, 1.12); w = g.i(1, 3)
        for z in range(w): f[z::s] *= k; f[:, z::t] *= k
    return np.clip(f, 0, 255).astype(np.uint8)


def paint_window(g, img, z, o, wc):
    x0, y0, x1, y1 = z; w = (y1 - y0) if o == 'h' else (x1 - x0)
    if w < 2 or min(x1 - x0, y1 - y0) < 1: return
    k = g.pick(['lines', 'lines', 'glass', 'grey', 'gap', 'slide', 'slide'])
    base = {'glass': np.array([g.u(200, 250), g.u(190, 235), g.u(150, 215)]), 'grey': g.grey(120, 215), 'gap': g.grey(235, 255)}.get(k, g.grey(170, 255) if g.p(.75) else np.clip(np.asarray(wc) * g.u(.8, 1.7) + 15, 0, 255))
    if g.style == 'line': base = np.array([255.] * 3)
    cv2.rectangle(img, (x0, y0), (x1 - 1, y1 - 1), tuple(base), -1)
    ink = tuple(g.grey(20, 160)); th = g.i(1, 4)
    def lane(f, a=0., b=1., t=th):
        if o == 'h': y = int(y0 + f * (w - 1)); L = x1 - x0; cv2.line(img, (int(x0 + a * L), y), (int(x0 + b * L), y), ink, t)
        else: x = int(x0 + f * (w - 1)); L = y1 - y0; cv2.line(img, (x, int(y0 + a * L)), (x, int(y0 + b * L)), ink, t)
    if k == 'slide':
        n = g.i(2, 5)
        for i in range(n): lane(.3 if i % 2 else .7, max(0, i / n - .03), min(1, (i + 1) / n + .03), max(2, w // 4))
        if g.p(.5): lane(0, t=1); lane(1, t=1)
    elif k != 'gap':
        lane(0); lane(1)
        if g.p(.7): lane(.5)
        if g.p(.3): lane(.25); lane(.75)
    if g.p(.3):                                        # mullions
        for a in np.linspace(0, 1, g.i(2, 6)):
            if o == 'h': x = int(x0 + a * (x1 - x0 - 1)); cv2.line(img, (x, y0), (x, y1), ink, th)
            else: y = int(y0 + a * (y1 - y0 - 1)); cv2.line(img, (x0, y), (x1, y), ink, th)


def paint_door(g, img, z, o):
    """Leaf and swing of a door in the gap z; the gap itself keeps the floor."""
    x0, y0, x1, y1 = z; L = (x1 - x0) if o == 'h' else (y1 - y0)
    if g.p(.12): return
    col = tuple(np.clip(g.wood if g.p(.35) else (g.grey(225, 255) if g.p(.5) else g.grey(20, 120)), 0, 255)); th = g.i(2, 7)
    if g.p(.08):                                       # sliding door along the wall
        if o == 'h': cv2.line(img, (x0 - L // 2, y0), (x1 - L // 2, y0), col, th, AA)
        else: cv2.line(img, (x0, y0 - L // 2), (x0, y1 - L // 2), col, th, AA)
        return
    s = 1 if g.p(.5) else -1; e = g.p(.5); a = g.u(.15, 1.0) * np.pi / 2 if g.p(.55) else np.pi / 2; d = -1 if e else 1
    if o == 'h': hx, hy = (x1 if e else x0), (y1 if s > 0 else y0); v = (d * np.cos(a), s * np.sin(a))
    else: hx, hy = (x1 if s > 0 else x0), (y1 if e else y0); v = (s * np.sin(a), d * np.cos(a))
    end = (int(hx + L * v[0]), int(hy + L * v[1]))
    cv2.line(img, (hx, hy), end, col, th, AA)
    if g.p(.5): cv2.line(img, (hx, hy), end, tuple(g.grey(30, 120)), 1, AA)
    if g.p(.5):
        c = tuple(g.grey(60, 235)); P = []
        for q in np.linspace(0, np.pi / 2, 14):
            u = (d * np.cos(q), s * np.sin(q)) if o == 'h' else (s * np.sin(q), d * np.cos(q)); P.append((int(hx + L * u[0]), int(hy + L * u[1])))
        P = np.array(P, np.int32)
        if g.p(.3): [cv2.line(img, tuple(int(t) for t in P[i]), tuple(int(t) for t in P[i + 1]), c, 1, AA) for i in range(0, 13, 2)]
        else: cv2.polylines(img, [P], False, c, 1, AA)


def backdrop(g, img):
    """What brochures print around the plan: patterns, waves, lawns, stairs."""
    N, M = img.shape[:2]; k = g.pick(['tiles', 'tiles', 'lines', 'curves', 'lawn', 'blocks']); base = img[0, 0].astype(float); c = tuple(np.clip(base * g.u(.82, 1.08) + g.u(-8, 8), 0, 255)); q = g.i(18, 110)
    if k == 'tiles':
        w = max(4, int(q * g.u(.3, .8))); f = g.pick([1, 2, -1]); r = g.p(.3)
        for y in range(-q, N, q):
            for x in range(-q, M, q):
                if r: cv2.circle(img, (x, y), w // 2, c, f, AA)
                else: cv2.rectangle(img, (x, y), (x + w, y + w), c, f)
    elif k == 'lines':
        t = g.i(1, 5); s = g.pick([0, 1, -1])
        for x in range(-N, M + N, q): cv2.line(img, (x, 0), (x + s * N, N), c, t, AA)
        if g.p(.5): [cv2.line(img, (0, y), (M, y), c, t) for y in range(0, N, q)]
    elif k == 'curves':
        o = (g.i(-N, 2 * N), g.i(-N, 2 * N))
        for r in range(q, 4 * N, q): cv2.circle(img, o, r, c, g.i(1, 6), AA)
    elif k == 'lawn':
        img[:] = np.clip(np.array([g.u(30, 90), g.u(80, 150), g.u(50, 120)]) + ob.noise(g, N, M, 5, g.u(8, 30))[..., None] + ob.noise(g, N, M, 40, 12)[..., None], 0, 255)
    else:
        for _ in range(g.i(3, 14)): x, y = g.i(-50, M), g.i(-50, N); cv2.rectangle(img, (x, y), (x + g.i(20, 260), y + g.i(20, 260)), tuple(np.clip(g.cloth(), 0, 255)), -1)


def wall_colour(g):
    k = g.r.random()
    if k < .32: return g.grey(0, 60)
    if k < .68: return g.grey(60, 165)                 # grey walls over grey floors
    if k < .82: v = g.u(35, 120); return np.array([v + g.u(-14, 18), v + g.u(-14, 8), v + g.u(-14, 18)])
    return g.grey(165, 252)


def sample(rng, n=288):
    g = ob.G(rng); ppm = float(np.exp(g.u(np.log(24), np.log(72)))); span = n / ppm; N = int(span * Q)
    W, H = g.u(5, 14), g.u(5, 12); rs = []; ob.split(g, 0., 0., W, H, rs)
    if len(rs) > 4:                                    # not every plan is a rectangle
        for _ in range(g.i(0, 3)):
            c = [r for r in rs if sum((r[0] < 1e-6, r[1] < 1e-6, r[2] > W - 1e-6, r[3] > H - 1e-6)) >= 2]
            if c and len(rs) > 4: rs.remove(g.pick(c))
    ox = -g.u(-.8, max(.1, W - span + .8)) if W > span - 1.6 else g.u(.2, span - W - .2)
    oy = -g.u(-.8, max(.1, H - span + .8)) if H > span - 1.6 else g.u(.2, span - H - .2)
    px = lambda v, o: int(round((v + o) * Q))
    bg = g.grey(222, 255) if g.p(.75) else (g.grey(60, 225) if g.p(.6) else g.cloth())
    img = np.empty((N, N, 3), np.uint8); img[:] = np.clip(bg, 0, 255)
    if g.p(.3): img[:] = np.clip(img + ob.noise(g, N, N, g.i(10, 80), g.u(2, 10))[..., None], 0, 255)
    if g.p(.12): img[:] = cv2.resize(ob.floor(g, N, N, 'wood'), (N, N))
    elif g.p(.45): backdrop(g, img)
    st = np.zeros((N, N), np.uint8); lab = np.zeros((N, N), np.uint8)
    te, ti = g.u(.10, .26), g.u(.07, .17)
    if g.p(.35): ti = te = g.u(.09, .2)
    fl = [ground(g, N, N, k) for k in (g.pick(['wood', 'plain', 'tile']), 'tile')]; deck = ob.floor(g, N, N, 'wood')
    wc = wall_colour(g)
    # terraces: outside, drawn against a wall; nothing is learnt there
    E = edges(rs); outs = [e for e in E if e[4] and e[3] - e[2] > 1.6]; terr = []
    for e in outs:
        if not g.p(.16): continue
        o, f, lo, hi, _, s = e; d = g.u(.7, 1.9); a, b = (lo, hi) if g.p(.5) else (lo + g.u(0, .4), hi - g.u(0, .4))
        z = (a, f - s * d, b, f) if o == 'h' else (f - s * d, a, f, b); z = (min(z[0], z[2]), min(z[1], z[3]), max(z[0], z[2]), max(z[1], z[3]))
        if any(min(z[2], r[2]) - max(z[0], r[0]) > .05 and min(z[3], r[3]) - max(z[1], r[1]) > .05 for r in rs): continue
        a, b, c, d = px(z[0], ox), px(z[1], oy), px(z[2], ox), px(z[3], oy); A, B, C, D = [int(np.clip(v, 0, N)) for v in (a, b, c, d)]
        if C - A < 4 or D - B < 4: continue
        img[B:D, A:C] = g.pick([deck, fl[1]])[B:D, A:C]; st[B:D, A:C] = SKIP; terr.append(e)
        if g.p(.5) and C - A > 60 and D - B > 60: ob.fill(g, img, lab, g.pick(['balcony', 'living']), A, B, C, D)
        r_ = tuple(np.clip(wc if g.p(.4) else g.grey(60, 220), 0, 255)); w = g.i(2, max(3, int(te * Q))); cv2.rectangle(img, (a, b), (c, d), r_, w)
        cv2.rectangle(st, (a, b), (c, d), SKIP, w)
    big = max(rs, key=lambda r: (r[2] - r[0]) * (r[3] - r[1])); bare = g.p(.12); e = int(ti * Q / 2)
    boxes = []
    for r in rs:
        a, b, c, d = px(r[0], ox), px(r[1], oy), px(r[2], ox), px(r[3], oy)
        A, B, C, D = [int(np.clip(v, 0, N)) for v in (a, b, c, d)]
        if C <= A or D <= B: continue
        ar = (r[2] - r[0]) * (r[3] - r[1]); ms = min(r[2] - r[0], r[3] - r[1])
        if r is big or ar > 17: k = g.pick(['open', 'open', 'living', 'bed'])
        elif ar > 7 and ms > 2: k = g.pick(['bed', 'bed', 'bed', 'kitchen', 'living', 'open', 'study', 'empty'])
        else: k = g.pick(['bath', 'bath', 'kitchen', 'laundry', 'wic', 'study', 'empty'])
        img[B:D, A:C] = fl[1 if k in ('bath', 'laundry', 'kitchen') and g.p(.6) else 0][B:D, A:C]; st[B:D, A:C] = SPACE
        boxes.append((k, max(0, a + e), max(0, b + e), min(N, c - e), min(N, d - e)))
    for k, A, B, C, D in boxes:
        if not bare and C - A >= 30 and D - B >= 30:
            try: ob.fill(g, img, lab, k, A, B, C, D)
            except Exception: pass
    # walls, then openings
    wall = np.zeros((N, N), np.uint8); gaps = []; ent = False
    def band(o, f, lo, hi, t, x=0.):
        a, b, c, d = (lo - x, f - t / 2, hi + x, f + t / 2) if o == 'h' else (f - t / 2, lo - x, f + t / 2, hi + x)
        return [int(np.clip(v, -9, N + 9)) for v in (px(a, ox), px(b, oy), px(c, ox), px(d, oy))]
    def put(z, v, m): m[max(0, z[1]):max(0, z[3]), max(0, z[0]):max(0, z[2])] = v
    late = []
    for ed in E:
        o, f, lo, hi, ext, s = ed; t = te if ext else ti; L = hi - lo
        if not ext and L > 1.6 and g.p(.14):           # open plan: only stubs are left
            a, b = lo + g.u(0, .5), hi - g.u(0, .5)
            for q in ((lo, a), (b, hi)):
                if q[1] - q[0] > .02: put(band(o, f, *q, t, t / 2 if q[0] == lo else 0), 255, wall)
            continue
        put(band(o, f, lo, hi, t, (te if ext else ti) / 2), 255, wall)
        if ext:
            if ed in terr or g.p(.62):
                m = min(g.u(.05, .5), L * .2); q = min(L - 2 * m - .01, g.u(.5, 2.8) if g.p(.8) else L)
                if q > .4: a = g.u(lo + m, hi - m - q); late.append(('w', o, band(o, f, a, a + q, t)))
            elif not ent and L > 1.3: ent = True; q = g.u(.8, 1.1); a = g.u(lo + .1, hi - q - .1); late.append(('d', o, band(o, f, a, a + q, t)))
        elif L > .95:
            for _ in range(1 + (L > 3 and g.p(.4))):
                if not g.p(.72): continue
                q = min(L - .2, g.u(.6, 1.0)); a = lo + .07 if g.p(.35) else g.u(lo + .05, hi - q - .05); late.append(('d', o, band(o, f, a, a + q, t)))
    for k, o, z in late:
        put(z, 0, wall); put(z, WINDOW if k == 'w' else DOOR, st)
    if g.style != 'line' and g.p(.75):                 # shadow of the walls on the floor
        q = int(g.u(5, 22)) | 1; m = cv2.blur(cv2.warpAffine(wall, np.float32([[1, 0, g.i(-9, 10)], [0, 1, g.i(-9, 10)]]), (N, N)), (q, q))
        img = (img * (1 - g.u(.1, .55) * m.astype(np.float32)[..., None] / 255)).astype(np.uint8)
    col = np.empty((N, N, 3), np.float32); col[:] = wc
    if g.style == 'photo' and g.p(.6): col += ob.noise(g, N, N, g.i(6, 40), g.u(1, 7))[..., None]
    hollow = g.style == 'line' and g.p(.4)
    if hollow: col[:] = 255
    on = wall > 0; img[on] = np.clip(col, 0, 255).astype(np.uint8)[on]; st[on] = WALL
    if hollow or sum(wc) > 480 or g.p(.35):
        cs, _ = cv2.findContours(wall, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE); cv2.drawContours(img, cs, -1, (g.ink,) * 3 if hollow or sum(wc) > 480 else tuple(np.clip(wc * g.u(.4, 1.5), 0, 255)), g.i(1, 3))
    for k, o, z in late:
        if k == 'w': paint_window(g, img, z, o, wc)
        else: paint_door(g, img, z, o)
    for k, A, B, C, D in boxes:                        # ducts: a small white box with a cross in a corner
        if g.p(.1) and C - A > 90 and D - B > 90:
            w, h = int(g.u(.25, .7) * Q), int(g.u(.25, .7) * Q); x, y = g.pick([A, C - w]), g.pick([B, D - h])
            cv2.rectangle(img, (x, y), (x + w, y + h), tuple(g.grey(225, 255)), -1); cv2.rectangle(img, (x, y), (x + w, y + h), tuple(np.clip(wc, 0, 255)), g.i(1, 6)); st[y:y + h, x:x + w] = SKIP
            if g.p(.7): cv2.line(img, (x, y), (x + w, y + h), (g.ink,) * 3, 1, AA)
            if g.p(.5): cv2.line(img, (x + w, y), (x, y + h), (g.ink,) * 3, 1, AA)
    if g.p(.55):
        for _ in range(g.i(1, 9)):
            s_ = g.u(.35, .9); p = (g.i(0, max(1, N - 60)), g.i(15, N)); c = (g.i(0, 80),) * 3 if g.p(.85) else (250,) * 3
            cv2.putText(img, g.pick(ob.WORDS), p, g.pick([0, 2, 3]), s_, c, g.i(1, 3), AA)
            if g.p(.4): cv2.putText(img, g.pick(ob.WORDS), (p[0], p[1] + int(24 * s_) + 4), 0, s_ * .85, c, 1, AA)
    im = cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA if N >= n else cv2.INTER_CUBIC); lb = cv2.resize(st, (n, n), interpolation=cv2.INTER_NEAREST)
    if g.p(.3): q = int(n * g.u(.5, .95)); im = cv2.resize(cv2.resize(im, (q, q), interpolation=cv2.INTER_AREA), (n, n), interpolation=cv2.INTER_CUBIC)
    f = im.astype(np.float32); f = (f - 128) * g.u(.75, 1.2) + 128 + g.u(-22, 22); f *= np.array([g.u(.94, 1.06) for _ in range(3)], np.float32)
    if g.p(.35): f += g.r.normal(0, g.u(1, 6), f.shape).astype(np.float32)
    im = np.clip(f, 0, 255).astype(np.uint8)
    if g.p(.45): im = cv2.imdecode(cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, g.i(35, 92)])[1], 1)
    return im, lb


PAL = np.array([(255, 255, 255), (200, 230, 255), (30, 30, 30), (0, 140, 255), (255, 80, 40)] + [(200, 200, 200)] * 251, np.uint8)

if __name__ == '__main__':
    import time
    t0 = time.time(); rows = []
    for r in range(3):
        ims = [sample(np.random.default_rng(100 * r + c)) for c in range(5)]
        rows += [np.hstack([i for i, _ in ims]), np.hstack([PAL[l] for _, l in ims])]
    print((time.time() - t0) / 15, 's each')
    cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else 'sample.jpg', np.vstack(rows))
