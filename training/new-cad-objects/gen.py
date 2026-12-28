"""Synthetic apartments with every piece of furniture labelled by type, to train the object reader of New CAD.

Everything is drawn here with OpenCV: no real plan and no third-party dataset is used.
sample(rng, n, ppm) -> (BGR uint8 n x n, label uint8 n x n). Classes in NAMES.
"""
import cv2
import numpy as np

NAMES = ['none', 'bed', 'sofa', 'dining', 'chair', 'table', 'desk', 'closet', 'counter', 'cooktop', 'sink', 'fridge',
         'laundry', 'toilet', 'lavatory', 'shower']
BED, SOFA, DINING, CHAIR, TABLE, DESK, CLOSET, COUNTER, COOKTOP, SINK, FRIDGE, LAUNDRY, TOILET, LAVATORY, SHOWER = range(1, 16)
Q = 72          # pixels per metre while drawing
AA = cv2.LINE_AA


class G:
    """Random choices and the drawing style of one sample."""
    def __init__(self, rng):
        self.r = rng
        self.style = rng.choice(['photo', 'flat', 'line'], p=[0.68, 0.17, 0.15])
        self.ink = int(rng.integers(20, 110))
        w = rng.random()
        self.wood = np.array([rng.uniform(70, 150), rng.uniform(120, 185), rng.uniform(165, 225)]) if w < 0.7 else \
            np.array([rng.uniform(35, 80), rng.uniform(55, 100), rng.uniform(75, 130)])

    def u(self, a, b): return float(self.r.uniform(a, b))
    def p(self, q): return self.r.random() < q
    def i(self, a, b): return int(self.r.integers(a, b))
    def pick(self, xs): return xs[self.i(0, len(xs))]

    def cloth(self):
        k = self.i(0, 9)
        g = self.u(195, 250)
        return np.array([(g - 6, g - 2, g), (g, g, g), (self.u(150, 200), self.u(180, 215), self.u(205, 235)),
                         (self.u(120, 160), self.u(130, 165), self.u(130, 160)), (self.u(130, 190), self.u(90, 140), self.u(60, 120)),
                         (self.u(120, 170), self.u(150, 190), self.u(130, 170)), (self.u(150, 190), self.u(150, 180), self.u(205, 235)),
                         (self.u(50, 90), self.u(55, 95), self.u(60, 100)), (self.u(60, 230), self.u(60, 230), self.u(60, 230))][k], float)

    def grey(self, a, b):
        v = self.u(a, b); return np.array([v + self.u(-4, 4), v, v + self.u(-4, 4)])


class S:
    """A sprite: colour, alpha and label; its back is the top edge."""
    def __init__(self, g, w, d):
        self.g, self.w, self.d = g, w, d
        self.W, self.H = max(3, int(w * Q)), max(3, int(d * Q))
        self.im = np.zeros((self.H, self.W, 3), np.uint8)
        self.a = np.zeros((self.H, self.W), np.uint8)
        self.l = np.zeros((self.H, self.W), np.uint8)

    def _edge(self, col):
        g = self.g
        return (g.ink,) * 3 if g.style == 'line' else tuple(float(v) * (0.72 if g.style == 'photo' else 0.5) for v in col)

    def _shape(self, x0, y0, x1, y1, rad):
        m = np.zeros((self.H, self.W), np.uint8)
        a, b, c, d = [int(round(v * Q)) for v in (x0, y0, x1, y1)]
        c, d = min(c, self.W) - 1, min(d, self.H) - 1
        a, b = max(a, 0), max(b, 0)
        if c <= a or d <= b:
            return None, None
        r = int(min(rad * Q, (c - a) / 2, (d - b) / 2))
        if r <= 1:
            m[b:d + 1, a:c + 1] = 255
        else:
            m[b + r:d + 1 - r, a:c + 1] = 255; m[b:d + 1, a + r:c + 1 - r] = 255
            for X, Y in ((a + r, b + r), (c - r, b + r), (a + r, d - r), (c - r, d - r)):
                cv2.circle(m, (X, Y), r, 255, -1)
        return m, (a, b, c + 1, d + 1)

    def paint(self, m, box, col, cls=None, tex=None, edge=True, vol=0.0):
        g = self.g
        if m is None:
            return
        a, b, c, d = box
        sub = m[b:d, a:c]
        h, w = sub.shape
        if g.style == 'line':
            f = np.full((h, w, 3), 255, np.float32)
        else:
            f = np.empty((h, w, 3), np.float32); f[:] = np.asarray(col, np.float32)
            if g.style == 'photo':
                if vol:                                     # soft volume: darker towards the rim
                    e = cv2.GaussianBlur(cv2.copyMakeBorder(sub, 2, 2, 2, 2, cv2.BORDER_CONSTANT), (0, 0), max(1.0, 0.07 * Q))[2:-2, 2:-2]
                    f *= (1 - vol + vol * (e.astype(np.float32) / 255))[..., None]
                if tex:
                    f = texture(g, f, tex)
                gx = g.u(-0.07, 0.07)
                f *= (1 + np.linspace(-gx, gx, w, dtype=np.float32))[None, :, None]
        t = self.im[b:d, a:c]; k = sub > 0
        t[k] = np.clip(f, 0, 255).astype(np.uint8)[k]
        self.a[b:d, a:c][k] = 255
        if cls is not None:
            self.l[b:d, a:c][k] = cls
        if edge and (g.style != 'photo' or g.p(0.6)):
            cs, _ = cv2.findContours(sub, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(t, cs, -1, self._edge(col), 1 if g.style == 'photo' else 2)

    def box(self, x0, y0, x1, y1, col, cls=None, rad=0.0, **k):
        m, b = self._shape(x0, y0, x1, y1, rad)
        if m is not None:
            self.paint(m, b, col, cls, **k)

    def oval(self, cx, cy, rx, ry, col, cls=None, ang=0, **k):
        m = np.zeros((self.H, self.W), np.uint8)
        cv2.ellipse(m, (int(cx * Q), int(cy * Q)), (max(1, int(rx * Q)), max(1, int(ry * Q))), ang, 0, 360, 255, -1)
        ys, xs = np.nonzero(m)
        if len(ys):
            self.paint(m, (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1), col, cls, **k)

    def line(self, x0, y0, x1, y1, col, t=1):
        c = (self.g.ink,) * 3 if self.g.style == 'line' else tuple(float(v) for v in col)
        cv2.line(self.im, (int(x0 * Q), int(y0 * Q)), (int(x1 * Q), int(y1 * Q)), c, t, AA)

    def ring(self, cx, cy, r, col, t=2):
        c = (self.g.ink,) * 3 if self.g.style == 'line' else tuple(float(v) for v in col)
        cv2.circle(self.im, (int(cx * Q), int(cy * Q)), max(1, int(r * Q)), c, t, AA)


def noise(g, h, w, cell, amp):
    n = g.r.standard_normal((max(2, h // cell + 2), max(2, w // cell + 2))).astype(np.float32)
    return cv2.resize(n, (w, h), interpolation=cv2.INTER_CUBIC) * amp


def texture(g, f, kind):
    h, w = f.shape[:2]
    if kind == 'cloth':
        f = f + noise(g, h, w, 14, 5)[..., None]
        k = g.i(0, 8)
        s = g.i(3, 12)
        if k == 0: f[::s] *= 0.88
        elif k == 1: f[:, ::s] *= 0.88
        elif k == 2: f[::s] *= 0.92; f[:, ::s] *= 0.92
        elif k == 3:
            s = g.i(8, 16); yy, xx = np.mgrid[:h, :w]
            f[((yy % s - s / 2) ** 2 + (xx % s - s / 2) ** 2) < (s * 0.25) ** 2] *= 0.8
        elif k == 4:
            for _ in range(g.i(1, 4)):
                y = g.i(0, h); f[y:y + g.i(3, 14)] *= g.u(0.75, 1.1)
    elif kind == 'wood':
        f = f * (1 + (noise(g, h, w, 5, 0.05) if g.p(0.5) else np.repeat(g.r.normal(0, 0.05, (h, 1)).astype(np.float32), w, 1)))[..., None]
    elif kind == 'stone':
        f = f + noise(g, h, w, 4, 6)[..., None]
    return f


# ------------------------------------------------------------------ pieces (back = top)
def drape(s, x0, y0, x1, y1, col, cls, wav=0.06, folds=0.3):
    """Loose cloth: a rectangle with a wandering edge, soft folds and light and shadow."""
    g = s.g; P = []
    per = [(x0, y0, x1, y0), (x1, y0, x1, y1), (x1, y1, x0, y1), (x0, y1, x0, y0)]
    for a, b, c, d in per:
        n = max(3, int(np.hypot(c - a, d - b) / 0.12))
        for k in range(n):
            P.append((a + (c - a) * k / n + g.u(-wav, wav), b + (d - b) * k / n + g.u(-wav, wav)))
    P = np.array(P); P = (np.roll(P, 1, 0) + 2 * P + np.roll(P, -1, 0)) / 4
    m = np.zeros((s.H, s.W), np.uint8); cv2.fillPoly(m, [np.round(P * Q).astype(np.int32)], 255)
    ys, xs = np.nonzero(m)
    if len(ys) < 9: return
    a, b, c, d = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    s.paint(m, (a, b, c, d), col, cls, tex='cloth', edge=g.p(0.6), vol=g.u(0.1, 0.3))
    if g.style == 'line': return
    h, w = d - b, c - a
    f = np.random.default_rng(int(g.u(0, 1e9))).normal(0, 1, (h + 8, w + 8)).astype(np.float32)
    t = g.u(-1.2, 1.2)
    f = cv2.warpAffine(cv2.GaussianBlur(f, (0, 0), g.u(1.2, 2.6), sigmaY=g.u(3, 9)), cv2.getRotationMatrix2D((w / 2, h / 2), np.degrees(t), 1.6), (w, h), borderMode=cv2.BORDER_REFLECT)
    f = 1 + folds * np.clip(f / (f.std() + 1e-6), -2, 2) * 0.35
    q = s.im[b:d, a:c]; on = m[b:d, a:c] > 0
    q[on] = np.clip(q.astype(np.float32) * f[..., None], 0, 255).astype(np.uint8)[on]


def unmade(g):
    """A bed as in photo-like renders: loose quilts, a throw across, several pillows."""
    w = g.pick([1.0, 1.2, 1.4, 1.6, 1.8, 2.0]); d = g.u(1.9, 2.15); ov = g.u(0.02, 0.14)
    s = S(g, w + 2 * ov, d); x0, x1 = ov, ov + w
    c0 = g.wood if g.p(0.4) else g.cloth()
    s.box(x0, 0, x1, d - 0.05, c0, BED, rad=0.04, tex='wood')
    sheet = g.grey(205, 252); hb = g.u(0.04, 0.14)
    s.box(x0 + 0.02, hb, x1 - 0.02, d - 0.07, sheet, BED, rad=0.05, vol=0.15)
    y = hb + g.u(0.4, 0.8)
    quilt = g.grey(150, 250) if g.p(0.6) else g.cloth()
    drape(s, x0 - ov * 0.7, y, x1 + ov * 0.7, d - g.u(0.03, 0.2), quilt, BED, g.u(0.03, 0.09), g.u(0.1, 0.4))
    if g.p(0.4): drape(s, x0 - ov * 0.5, y - 0.05, x1 + ov * 0.5, y + g.u(0.15, 0.4), g.grey(215, 252), BED, 0.05, 0.25)
    for _ in range(g.i(0, 3)):
        a = g.u(y, d - 0.5); lo, hi = (0, w + 2 * ov) if g.p(0.7) else (g.u(0, w * 0.5), w + 2 * ov)
        drape(s, lo + 0.03, a, hi - 0.03, min(d - 0.03, a + g.u(0.3, 0.8)), g.cloth() if g.p(0.6) else g.grey(90, 240), BED, g.u(0.03, 0.1), g.u(0.15, 0.45))
    n = 1 if w < 1.25 else 2
    for row in range(g.i(1, 4)):
        pc = g.grey(195, 252) if g.p(0.6) else g.cloth(); pw = w / n * g.u(0.6, 0.92) * 0.88 ** row; ph = g.u(0.28, 0.45)
        for k in range(n):
            cx = x0 + w * (k + 0.5) / n + g.u(-0.06, 0.06); yy = hb + row * g.u(0.08, 0.2) + g.u(0, 0.06)
            drape(s, cx - pw / 2, yy, cx + pw / 2, yy + ph, pc, BED, g.u(0.01, 0.05), g.u(0.05, 0.25))
    return s


def bed(g):
    if g.p(0.45): return unmade(g)
    w = g.pick([0.9, 1.0, 1.0, 1.2, 1.4, 1.4, 1.6, 1.8, 2.0]); d = g.u(1.85, 2.1) + (0.08 if g.p(0.5) else 0)
    s = S(g, w, d)
    base = g.wood if g.p(0.4) else g.cloth()
    s.box(0, 0, w, d, base, BED, rad=g.u(0, 0.06), tex='wood')
    m = g.u(0.01, 0.06); hb = g.u(0.02, 0.14)
    sheet = g.grey(222, 252)
    s.box(m, hb, w - m, d - m, sheet, BED, rad=0.05, vol=0.1)
    y = hb + g.u(0.42, 0.75)
    cover = g.cloth() if g.p(0.75) else sheet
    s.box(m if g.p(0.7) else 0, y, w - (m if g.p(0.7) else 0), d - m * g.i(0, 2), cover, BED, rad=0.04, tex='cloth', vol=0.16)
    if g.p(0.45): s.box(m, y, w - m, y + g.u(0.1, 0.3), g.grey(225, 250), BED, vol=0.1)
    if g.p(0.6):
        a = g.u(y + 0.1, d - 0.6); s.box(g.pick([0, m]), a, w - g.pick([0, m]), min(d, a + g.u(0.25, 0.75)), g.cloth(), BED, rad=0.03, tex='cloth', vol=0.12)
    n = 1 if w < 1.25 else 2
    pc = g.grey(225, 252) if g.p(0.6) else g.cloth()
    for row in range(g.i(1, 4)):
        yy = hb + 0.03 + row * g.u(0.1, 0.2); ph = g.u(0.28, 0.42)
        pw = (w - 2 * m) / n * g.u(0.72, 0.94) * (0.85 ** row)
        for k in range(n):
            cx = m + (w - 2 * m) * (k + 0.5) / n + g.u(-0.03, 0.03)
            s.box(cx - pw / 2, yy, cx + pw / 2, yy + ph, pc, BED, rad=g.u(0.04, 0.12), vol=0.28, tex='cloth' if row else None)
        pc = g.cloth()
    if g.p(0.15): s.line(m, y + 0.05, w - m, y + g.u(0.2, 0.7), cover * 0.7)
    return s


def sofa(g):
    w, d = g.u(1.5, 2.8), g.u(0.8, 1.05)
    lsh = g.p(0.42)
    D = d + g.u(0.5, 1.6) if lsh else d
    s = S(g, w, D)
    c = g.cloth(); arm, back = g.u(0.1, 0.24), g.u(0.14, 0.26)
    r = g.pick([0.03, 0.08, 0.15, 0.3])
    s.box(0, 0, w, d, c, SOFA, rad=r, tex='cloth', vol=0.2)
    left = g.p(0.5)
    ch = g.u(0.75, 1.0)
    if lsh: s.box(0 if left else w - ch, 0, ch if left else w, D, c, SOFA, rad=min(r, 0.12), tex='cloth', vol=0.2)
    n = max(2, round((w - 2 * arm) / g.u(0.6, 0.95)))
    x0, x1 = arm, w - arm
    sc = np.clip(c * g.u(0.96, 1.1), 0, 255)
    for k in range(n):
        a, b = x0 + (x1 - x0) * k / n, x0 + (x1 - x0) * (k + 1) / n
        s.box(a, back, b, d - 0.03, sc, SOFA, rad=0.05, tex='cloth', vol=0.26)
        if g.p(0.6): s.box(a + 0.02, 0.03, b - 0.02, back + 0.06, sc * 0.95, SOFA, rad=0.05, vol=0.26)
    if lsh:
        s.box((0 if left else w - ch) + 0.06, d * 0.7, (ch if left else w) - 0.06, D - 0.06, sc, SOFA, rad=0.05, tex='cloth', vol=0.2)
    for _ in range(g.i(0, 5)):
        q = g.u(0.28, 0.42); a = g.u(0.05, max(0.06, w - q - 0.05)); b = g.u(0.05, 0.25)
        s.box(a, b, a + q, b + q * g.u(0.6, 1), g.cloth(), SOFA, rad=0.07, vol=0.3, tex='cloth')
    return s


def armchair(g):
    w = g.u(0.62, 0.95); s = S(g, w, w * g.u(0.9, 1.1)); d = s.d; c = g.cloth()
    if g.p(0.4):
        s.oval(w / 2, d / 2, w / 2 - 0.02, d / 2 - 0.02, c, SOFA, tex='cloth', vol=0.3); s.oval(w / 2, d * 0.58, w * 0.32, d * 0.32, c * 0.93, SOFA, vol=0.3)
    else:
        s.box(0, 0, w, d, c, SOFA, rad=g.u(0.03, 0.25), tex='cloth', vol=0.2); s.box(w * 0.18, d * 0.25, w * 0.82, d * 0.97, np.clip(c * 1.06, 0, 255), SOFA, rad=0.06, vol=0.25)
    return s


def chair(g, col=None, big=False):
    w = g.u(0.42, 0.56); s = S(g, w, w * g.u(0.95, 1.12)); d = s.d
    c = col if col is not None else (g.wood if g.p(0.4) else g.cloth())
    k = g.i(0, 4)
    if k == 0: s.oval(w / 2, d / 2, w / 2 - 0.01, d / 2 - 0.01, c, CHAIR, vol=0.25)
    elif k == 1:
        s.box(0.02, 0.05, w - 0.02, d, c, CHAIR, rad=0.1, vol=0.2); s.box(0, 0, w, 0.09, c * 0.75, CHAIR, rad=0.04)
    elif k == 2:
        s.oval(w / 2, d * 0.45, w / 2 - 0.01, d * 0.44, c * 0.8, CHAIR, vol=0.2); s.box(w * 0.14, d * 0.2, w * 0.86, d, c, CHAIR, rad=0.08, vol=0.2)
    else: s.box(0, 0, w, d, c, CHAIR, rad=0.04, vol=0.2)
    return s


def deco(g, s, cls, x0, y0, x1, y1):
    """Things on a table: fruit bowl, plant, books, laptop."""
    if g.p(0.25) or x1 - x0 < 0.3 or y1 - y0 < 0.25: return
    cx, cy = g.u(x0 + 0.12, x1 - 0.12), g.u(y0 + 0.1, y1 - 0.1); k = g.i(0, 3)
    if k == 0:
        s.oval(cx, cy, 0.13, 0.13, g.cloth(), cls)
        for _ in range(6): s.oval(cx + g.u(-.07, .07), cy + g.u(-.07, .07), 0.04, 0.04, np.array([g.u(20, 80), g.u(20, 200), g.u(120, 240)]), cls, edge=False)
    elif k == 1:
        for _ in range(12): s.oval(cx + g.u(-.1, .1), cy + g.u(-.1, .1), g.u(.02, .06), g.u(.02, .06), np.array([g.u(20, 80), g.u(90, 170), g.u(40, 110)]), cls, ang=g.u(0, 180), edge=False)
    else: s.box(cx - .11, cy - .08, cx + .11, cy + .08, g.cloth(), cls)


def dining(g):
    """Table with its chairs in one sprite."""
    n = g.pick([2, 2, 3, 3, 1]); t = g.u(0.75, 1.0); rnd_ = g.p(0.2)
    if rnd_: L = t = g.u(0.9, 1.3)
    else: L = max(t, n * g.u(0.52, 0.68) + 0.1)
    tuck = g.u(0.12, 0.32); ends = g.p(0.35) and not rnd_
    m = 0.55 - tuck
    s = S(g, L + 2 * m * (1 if (ends or rnd_) else 0.02), t + 2 * m)
    ox = m if (ends or rnd_) else m * 0.02
    cc = g.wood if g.p(0.4) else g.cloth()
    def put(sp, cx, cy, k):
        im, a, l = [np.rot90(v, k) for v in (sp.im, sp.a, sp.l)]
        h, w = a.shape; x, y = int(cx * Q - w / 2), int(cy * Q - h / 2)
        x, y = max(0, min(x, s.W - w)), max(0, min(y, s.H - h))
        if x < 0 or y < 0 or h > s.H or w > s.W: return
        q = a > 0; s.im[y:y + h, x:x + w][q] = im[q]; s.a[y:y + h, x:x + w][q] = 255; s.l[y:y + h, x:x + w][q] = l[q]
    r0 = g.r
    if rnd_:
        ks = [(ox + L / 2, 0.24, 0), (ox + L / 2, s.d - 0.24, 2), (0.24, s.d / 2, 1), (s.w - 0.24, s.d / 2, 3)]
        for cx, cy, k in ks: put(chair(g, cc), cx, cy, k)
    else:
        for k in range(n):
            x = ox + L * (k + 0.5) / n
            if g.p(0.96): put(chair(g, cc), x, 0.26, 0)
            if g.p(0.93): put(chair(g, cc), x, s.d - 0.26, 2)
        if ends: put(chair(g, cc), 0.25, s.d / 2, 1); put(chair(g, cc), s.w - 0.25, s.d / 2, 3)
    top = g.wood if g.p(0.65) else g.cloth()
    if rnd_: s.oval(ox + L / 2, s.d / 2, L / 2, L / 2, top, DINING, tex='wood')
    else: s.box(ox, m, ox + L, m + t, top, DINING, rad=g.pick([0, 0.03, 0.12]), tex='wood')
    deco(g, s, DINING, ox + L * .3, m + t * .25, ox + L * .7, m + t * .75)
    return s


def small_table(g, kind='coffee'):
    a = g.u(0.35, 0.5) if kind == 'night' else g.u(0.45, 1.1); b = a * g.u(0.9, 1.1) if kind == 'night' else g.u(0.45, 0.75)
    s = S(g, a, b); c = g.wood if g.p(0.6) else g.cloth()
    if g.p(0.4): s.oval(a / 2, b / 2, a / 2 - .01, b / 2 - .01, c, TABLE, tex='wood')
    else: s.box(0, 0, a, b, c, TABLE, rad=g.pick([0, .02, .1]), tex='wood')
    if kind == 'night' and g.p(0.85):
        r = g.u(.08, .16); s.oval(a / 2, b / 2, r, r, g.grey(200, 250), TABLE); s.oval(a / 2, b / 2, r * .3, r * .3, g.grey(80, 250), TABLE)
    elif kind != 'night': deco(g, s, TABLE, 0, 0, a, b)
    return s


def tv_unit(g):
    s = S(g, g.u(1.1, 2.6), g.u(0.28, 0.45)); s.box(0, 0, s.w, s.d, g.wood if g.p(.7) else g.cloth(), TABLE, tex='wood')
    if g.p(.6): s.box(s.w * .2, s.d * .3, s.w * .8, s.d * .45, g.grey(15, 50), TABLE)
    return s


def desk(g):
    w, d = g.u(0.9, 2.2), g.u(0.45, 0.65); L = g.p(0.3); D = g.u(1.3, 2.2) if L else d + 0.4
    s = S(g, w, D); c = g.wood
    k = chair(g)
    x = g.u(.1, max(.11, w - .7)) + (0 if not L else .15)
    im, a, l = [np.rot90(v, 2) for v in (k.im, k.a, k.l)]; h, ww = a.shape; X, Y = int(x * Q), int((d - .12) * Q)
    h = min(h, s.H - Y); ww = min(ww, s.W - X)
    if h > 5 and ww > 5: s.im[Y:Y + h, X:X + ww] = im[:h, :ww]; s.a[Y:Y + h, X:X + ww] = a[:h, :ww]; s.l[Y:Y + h, X:X + ww] = l[:h, :ww]
    if L: s.box(0, 0, d, D, c, DESK, tex='wood')
    s.box(0, 0, w, d, c, DESK, tex='wood')
    a = g.u(.05, max(.06, w - .5)); s.box(a, d * .3, a + .34, d * .75, g.grey(30, 200), DESK)
    if g.p(.6): s.box(a + .03, d * .55, a + .31, d * .72, g.grey(20, 90), DESK)
    deco(g, s, DESK, 0, 0, w, d)
    return s


def closet(g, w=None):
    w = w or g.u(1.0, 2.8); s = S(g, w, g.u(0.45, 0.65)); d = s.d
    c = g.wood if g.p(.8) else (g.grey(190, 245) if g.p(.6) else g.grey(30, 90))
    s.box(0, 0, w, d, c, CLOSET, tex='wood'); n = max(2, int(w / g.u(.35, .7)))
    k = g.i(0, 4)
    if k == 0:
        for j in range(1, n): s.line(w * j / n, 0, w * j / n, d, c * .6)
    elif k == 1:                                      # hanging rail and hangers
        s.box(.03, .04, w - .03, d - .03, c * g.u(.45, .85), CLOSET); s.line(0, d / 2, w, d / 2, g.grey(120, 230), 2)
        for j in range(int(w / .08)):
            if g.p(.5): s.line(.05 + j * .08, d * .15, .05 + j * .08, d * .85, g.cloth())
        if g.p(.6): a = g.u(0, w * .6); s.box(a, .05, a + g.u(.35, .55), d - .02, g.cloth() if g.p(.5) else c * 1.05, CLOSET)
    elif k == 2:
        for j in range(1, n):
            s.line(w * j / n, 0, w * j / n, d, c * .5, 2)
        s.line(0, d * .8, w, d * .8, c * .7)
    else: s.line(0, 0, w, d, c * .6); s.line(0, d, w, 0, c * .6)
    return s


def cook_art(g, s, x, y, w, d):
    k = g.i(0, 5); steel = k < 2; dark = k in (2, 3)
    s.box(x, y, x + w, y + d, g.grey(185, 240) if steel else (g.grey(10, 55) if dark else g.grey(225, 250)), COOKTOP, rad=.02)
    r = min(w, d) * g.u(.13, .2); col = g.grey(120, 200) if dark else g.grey(20, 90)
    for fx, fy in ((.28, .29), (.72, .29), (.28, .71), (.72, .71)):
        cx, cy = x + w * fx, y + d * fy
        s.ring(cx, cy, r, col, g.i(1, 4))
        if g.p(.6): s.ring(cx, cy, r * .4, col, -1)
        if k in (0, 2, 4) or g.p(.3): s.line(cx - r * 1.2, cy, cx + r * 1.2, cy, col, 2); s.line(cx, cy - r * 1.2, cx, cy + r * 1.2, col, 2)


def sink_art(g, s, x, y, w, d, cls=SINK):
    c = g.grey(170, 252); s.box(x, y, x + w, y + d, c, cls, rad=.03)
    bw = w * g.u(.42, .95) if w > .5 else w * .9; bx = x + (w - bw if g.p(.5) else 0); m = .035
    s.box(bx + m, y + m, bx + bw - m, y + d - m, c * g.u(.6, .97), cls, rad=.06, vol=.3)
    s.ring(bx + bw / 2, y + d / 2, .025, g.grey(40, 130), -1)
    if g.p(.8): s.line(bx + bw / 2, y + .02, bx + bw / 2, y + d * .45, g.grey(40, 180), g.i(2, 4))
    if bw < w * .7:
        for j in range(4): xx = (x if bx > x else bx + bw) + (w - bw) * (j + .7) / 5; s.line(xx, y + .06, xx, y + d - .06, c * .75)


def fridge(g):
    s = S(g, g.u(.6, .9), g.u(.6, .78)); w, d = s.w, s.d; k = g.r.random()
    c = g.grey(200, 250) if k < .45 else (g.grey(120, 195) if k < .85 else g.grey(35, 80))
    s.box(0, 0, w, d, c, FRIDGE, rad=.02); e = c * .7
    if g.p(.6): s.box(0, d - .07, w, d, np.clip(c * g.u(.7, 1.1), 0, 255), FRIDGE)
    if g.p(.4): s.line(w * .5, d - .12, w * .5, d, e, 2)
    if g.p(.12): s.line(0, 0, w, d, e); s.line(w, 0, 0, d, e)
    if g.p(.12): cv2.putText(s.im, g.pick(['REF', 'NEV', 'FR', 'R', 'N']), (int(w * .2 * Q), int(d * .6 * Q)), 0, .5, (g.ink,) * 3, 1, AA)
    return s


def washer(g):
    if g.p(.25):                                      # laundry sink
        s = S(g, g.u(.45, .65), g.u(.45, .62)); s.box(0, 0, s.w, s.d, g.grey(215, 250), LAUNDRY)
        s.box(.05, s.d * g.u(.1, .5), s.w - .05, s.d - .05, g.grey(190, 245), LAUNDRY, rad=.04, vol=.25); s.line(.08, .05, .2, .1, g.grey(40, 120), 3)
        for j in range(g.i(0, 5)): s.line(.08, s.d * .55 + j * .05, s.w - .08, s.d * .55 + j * .05, g.grey(170, 210))
        return s
    s = S(g, g.u(.55, .7), g.u(.55, .72)); w, d = s.w, s.d; c = g.grey(195, 250) if g.p(.6) else g.grey(60, 170)
    s.box(0, 0, w, d, c, LAUNDRY, rad=.04)
    if g.p(.8): s.box(.02, .01, w - .02, .11, c * g.u(.4, .95), LAUNDRY)
    if g.p(.8):
        s.box(.06, .14, w - .06, d - .05, c * g.u(.4, .98), LAUNDRY, rad=.08)
        r = w * g.u(.26, .36); s.oval(w / 2, d * .57, r, r, g.grey(60, 215), LAUNDRY, vol=.3); s.oval(w / 2, d * .57, r * .75, r * .75, g.grey(60, 215), LAUNDRY, vol=.3)
        if g.p(.5): s.ring(w / 2, d * .57, r * .3, g.grey(60, 200), 2)
    return s


def toilet(g):
    w, d = g.u(.36, .46), g.u(.6, .76); s = S(g, w, d); c = g.grey(222, 253); t = g.u(.15, .22)
    s.oval(w / 2, t + (d - t) * .48, w * g.u(.42, .49), (d - t) * .52, c, TOILET, vol=.18)
    s.box(0, 0, w, t, c, TOILET, rad=.04, vol=.12)
    s.ring(w / 2, t / 2, .02, c * .6, 1)
    if g.p(.6): s.oval(w / 2, t + (d - t) * .48, w * .32, (d - t) * .38, c * g.u(.5, .97), TOILET, vol=.2)
    return s


def lavatory(g):
    van = g.p(.6); w = g.u(.5, 1.5) if van else g.u(.38, .6); d = g.u(.42, .56) if van else g.u(.34, .48); s = S(g, w, d)
    if van:
        c = g.pick([g.grey(215, 250), g.wood, g.grey(30, 90)]); s.box(0, 0, w, d, c, LAVATORY, tex='stone')
        n = 2 if w > 1.15 else 1
        for k in range(n):
            cx = w * (k + .5) / n; r = g.u(.17, .23)
            (s.oval(cx, d * .52, r, d * .33, g.grey(225, 252), LAVATORY, vol=.25) if g.p(.5) else s.box(cx - r, d * .15, cx + r, d * .9, g.grey(225, 252), LAVATORY, rad=.04, vol=.25))
            s.line(cx, 0.02, cx, d * .4, g.grey(60, 180), 3); s.ring(cx, d * .52, .02, g.grey(50, 150), -1)
    else:
        c = g.grey(215, 252)
        if g.p(.6): s.oval(w / 2, d * .42, w / 2 - .01, d * .55, c, LAVATORY, vol=.2)
        else: s.box(0, 0, w, d, c, LAVATORY, rad=.08, vol=.2)
        s.oval(w / 2, d * .5, w * .34, d * .32, c * g.u(.75, .97), LAVATORY, vol=.25); s.line(w / 2, .02, w / 2, d * .4, g.grey(70, 190), 2)
    return s


def tub(g):
    s = S(g, g.u(1.4, 1.8), g.u(.68, .82)); w, d = s.w, s.d; s.box(0, 0, w, d, g.grey(225, 252), SHOWER)
    s.box(.06, .06, w - .06, d - .06, g.grey(195, 245), SHOWER, rad=.2, vol=.25); s.ring(.2, d / 2, .025, g.grey(60, 140), -1)
    return s


def plant(g):
    r = g.u(.18, .4); s = S(g, 2 * r, 2 * r); c = np.array([g.u(20, 80), g.u(90, 160), g.u(40, 110)])
    for _ in range(26):
        a = g.u(0, 6.28); q = g.u(0, r * .7)
        s.oval(r + q * np.cos(a), r + q * np.sin(a), g.u(.03, .13), g.u(.02, .06), np.clip(c * g.u(.6, 1.5), 0, 255), 0, ang=np.degrees(a), edge=g.style == 'line')
    return s


# ------------------------------------------------------------------ a room
class Room:
    def __init__(self, g, img, lab, x0, y0, x1, y1):
        self.g, self.img, self.lab = g, img, lab
        self.x0, self.y0, self.x1, self.y1 = x0, y0, x1, y1
        self.occ = np.zeros((max(1, y1 - y0), max(1, x1 - x0)), bool); self.q = []
        self.w, self.h = (x1 - x0) / Q, (y1 - y0) / Q

    def rot(self, s, side):
        k = {'N': 0, 'W': 1, 'S': 2, 'E': 3}[side]
        return [np.rot90(v, k) for v in (s.im, s.a, s.l)]

    def put(self, s, side=None, at=None, wall=True, pad=.04, tries=14, gap=None, free=False):
        """Back of the piece to a wall (or loose). at: 0..1 along the wall."""
        g = self.g; H, W = self.occ.shape
        for _ in range(tries):
            sd = side or g.pick('NSEW'); im, a, l = self.rot(s, sd); h, w = a.shape
            if h >= H or w >= W: continue
            f = g.u(0, 1) if at is None else at
            off = int(Q * (g.u(0, .05) if gap is None else gap))
            if wall:
                x = int((W - w) * f) if sd in 'NS' else (off if sd == 'W' else W - w - off)
                y = int((H - h) * f) if sd in 'EW' else (off if sd == 'N' else H - h - off)
            else: x, y = g.i(0, W - w), g.i(0, H - h)
            x, y = max(0, min(x, W - w)), max(0, min(y, H - h))
            p = int(pad * Q)
            if not free and self.occ[max(0, y - p):y + h + p, max(0, x - p):x + w + p].any():
                if at is not None and side: return None
                continue
            return self.fix(im, a, l, x, y, sd)
        return None

    def fix(self, im, a, l, x, y, sd='N'):
        h, w = a.shape
        self.occ[y:y + h, x:x + w] = True; self.q.append((im, a, l, x, y)); return (x, y, x + w, y + h, sd)

    def rug(self, box, m=.4):
        g = self.g
        if g.style == 'line': return
        a, b, c, d = box; k = int(m * Q); a, b, c, d = max(0, a - k), max(0, b - k), min(self.occ.shape[1], c + k), min(self.occ.shape[0], d + k)
        if c - a < 9 or d - b < 9: return
        col = g.cloth(); sub = self.img[self.y0 + b:self.y0 + d, self.x0 + a:self.x0 + c]
        f = np.empty(sub.shape, np.float32); f[:] = col; f = texture(g, f, 'cloth')
        if g.p(.5): cv2.rectangle(f, (5, 5), (f.shape[1] - 6, f.shape[0] - 6), tuple(col * .8), 2)
        if g.p(.15):
            m = np.zeros(sub.shape[:2], np.uint8); cv2.ellipse(m, (m.shape[1] // 2, m.shape[0] // 2), (m.shape[1] // 2, m.shape[0] // 2), 0, 0, 360, 1, -1); sub[m > 0] = np.clip(f, 0, 255).astype(np.uint8)[m > 0]
        else: sub[:] = np.clip(f, 0, 255).astype(np.uint8)

    def flush(self):
        g = self.g; H, W = self.occ.shape
        if not self.q: return
        t = self.img[self.y0:self.y1, self.x0:self.x1]; L = self.lab[self.y0:self.y1, self.x0:self.x1]
        if g.style != 'line' and g.p(.9):
            m = np.zeros((H, W), np.uint8)
            for _, a, _, x, y in self.q: np.maximum(m[y:y + a.shape[0], x:x + a.shape[1]], a, out=m[y:y + a.shape[0], x:x + a.shape[1]])
            dx, dy = g.i(-6, 7), g.i(-6, 7); m = cv2.warpAffine(m, np.float32([[1, 0, dx], [0, 1, dy]]), (W, H)); m = cv2.blur(m, (9, 9))
            t[:] = (t * (1 - g.u(.15, .5) * m.astype(np.float32)[..., None] / 255)).astype(np.uint8)
        for im, a, l, x, y in self.q:
            h, w = a.shape; k = a > 0; t[y:y + h, x:x + w][k] = im[k]; k &= l > 0; L[y:y + h, x:x + w][k] = l[k]   # a plant hides nothing

    # -------- furnishing by use
    def kitchen(self):
        g = self.g; W, H = self.w, self.h; D = g.u(.55, .65)
        cc = g.pick([g.grey(205, 250), g.grey(205, 250), g.grey(30, 85), g.grey(110, 190), g.wood])
        side = g.pick('NSEW'); along = W if side in 'NS' else H
        L = min(along - .02, g.u(1.5, 3.6)); ghost = g.style != 'line' and g.p(.12)
        if L < 1.1: return
        fr = fridge(g) if g.p(.88) and L > 1.9 else None
        s = S(g, L, max(D, fr.d if fr else D)); fw = 0
        items = ['c', 's'] if g.p(.5) else ['s', 'c']; left = g.p(.5)
        if fr:
            fw = fr.w; X = 0 if left else s.W - fr.W; s.im[:fr.H, X:X + fr.W] = fr.im; s.a[:fr.H, X:X + fr.W] = fr.a; s.l[:fr.H, X:X + fr.W] = fr.l
        c0, c1 = (fw, L) if left else (0, L - fw)
        s.box(c0, 0, c1, D, cc, COUNTER, tex='stone')
        room = c1 - c0; cw, sw = g.u(.5, .65), g.u(.45, .95); m = .05
        if room < cw + sw + .05: sw = max(.4, room - cw - .05)
        t1 = g.u(0, max(.01, room - cw - sw - .05)); w1 = cw if items[0] == 'c' else sw; t2 = g.u(t1 + w1 + .02, max(t1 + w1 + .03, room - (cw + sw - w1)))
        for it, t in zip(items, (t1, t2)):
            if g.p(.04): continue
            (cook_art if it == 'c' else sink_art)(g, s, c0 + t, m, cw if it == 'c' else sw, D - 2 * m)
        at = g.pick([0., 0., 1., 1., g.u(0, 1)])
        r = self.put(s, side, at, gap=0, pad=0)
        if r is None: return
        if ghost: self.q[-1] = self._ghost(self.q[-1])
        if g.p(.35):                                                # second arm of the L
            sd2 = g.pick('EW' if side in 'NS' else 'NS'); al = (H if side in 'NS' else W) - D
            if al > 1.2:
                s2 = S(g, min(al, g.u(1.0, 2.6)), D); s2.box(0, 0, s2.w, D, cc, COUNTER, tex='stone')
                near = 0. if side in 'NW' else 1.
                n = int(self.occ.shape[0 if side in 'NS' else 1]); f = near
                im, a, l = self.rot(s2, sd2); h, w = a.shape; HH, WW = self.occ.shape
                if side == 'N': y = int(D * Q)
                elif side == 'S': y = HH - int(D * Q) - h
                else: y = 0 if sd2 == 'N' else HH - h
                if side == 'W': x = int(D * Q)
                elif side == 'E': x = WW - int(D * Q) - w
                else: x = 0 if sd2 == 'W' else WW - w
                if x >= 0 and y >= 0 and y + h <= HH and x + w <= WW and not self.occ[y:y + h, x:x + w].any(): self.fix(im, a, l, x, y)
        if g.p(.45):                                                # island or bar with stools
            lw = g.u(1.0, 2.4); st = g.p(.75); s3 = S(g, lw, g.u(.4, .9) + (.42 if st else 0)); d3 = s3.d - (.42 if st else 0)
            if st:
                n = max(2, int(lw / .6)); col = g.cloth()
                for k in range(n): cx = lw * (k + .5) / n; s3.oval(cx, d3 + .16, .2, .22, col, CHAIR, vol=.25)
            s3.box(0, 0, lw, d3, cc if g.p(.7) else g.wood, COUNTER, tex='stone'); deco(g, s3, COUNTER, 0, 0, lw, d3)
            self.put(s3, {'N': 'N', 'S': 'S', 'E': 'E', 'W': 'W'}[side], None, gap=g.u(1.5, 2.1), tries=5)
        if g.p(.2): self.put(washer(g))

    def _ghost(self, q):
        """Kitchen drawn only with dashed white lines, except the fridge."""
        im, a, l, x, y = q; g = self.g; im, a, l = im.copy(), a.copy(), l.copy()
        k = l != FRIDGE; e = np.zeros(a.shape, np.uint8)
        for c in (COUNTER, COOKTOP, SINK):
            m = np.isin(l, [COUNTER, COOKTOP, SINK]).astype(np.uint8) if c == COUNTER else (l == c).astype(np.uint8)
            m = cv2.copyMakeBorder(m, 1, 1, 1, 1, cv2.BORDER_CONSTANT); e |= (m - cv2.erode(m, np.ones((3, 3), np.uint8)))[1:-1, 1:-1]
            if c == COOKTOP and m.any():
                ys, xs = np.nonzero(m[1:-1, 1:-1]); a0, b0, a1, b1 = xs.min(), ys.min(), xs.max(), ys.max()
                for fx in (.28, .72):
                    for fy in (.29, .71): cv2.circle(e, (int(a0 + (a1 - a0) * fx), int(b0 + (b1 - b0) * fy)), int(min(a1 - a0, b1 - b0) * .16), 1, 1)
        yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]; e[((yy + xx) // 5) % 2 == 0] = 0
        a[k] = e[k] * 255; im[k & (e > 0)] = 245
        t = self.lab[self.y0 + y:self.y0 + y + a.shape[0], self.x0 + x:self.x0 + x + a.shape[1]]; t[k] = l[k]
        return im, a, l, x, y

    def living(self, dine=True):
        g = self.g
        b = self.put(sofa(g), tries=8, gap=g.pick([0, .02, .05, g.u(0, .8)]))
        if b:
            x0, y0, x1, y1, sd = b; r = int(g.u(.7, 1.5) * Q)
            z = {'N': (x0, y0, x1, y1 + r), 'S': (x0, y0 - r, x1, y1), 'W': (x0, y0, x1 + r, y1), 'E': (x0 - r, y0, x1, y1)}[sd]
            if g.p(.7): self.rug(z, g.u(-.2, .3))
            for _ in range(2 if g.p(.3) else 1):
                t = small_table(g); im, a, l = self.rot(t, g.pick('NW')); h, w = a.shape
                cx, cy = (z[0] + z[2]) // 2, (z[1] + z[3]) // 2; o = int(.45 * Q)
                cx += {'W': o, 'E': -o}.get(sd, g.i(-9, 10)); cy += {'N': o, 'S': -o}.get(sd, g.i(-9, 10)); X, Y = cx - w // 2, cy - h // 2
                if g.p(.88) and X >= 0 and Y >= 0 and X + w <= self.occ.shape[1] and Y + h <= self.occ.shape[0]: self.fix(im, a, l, X, Y)
        for _ in range(g.i(0, 3)): self.put(armchair(g), wall=g.p(.4), tries=5)
        if dine and g.p(.85): self.put(dining(g), wall=g.p(.5), tries=20, pad=.1)
        if g.p(.4): self.put(tv_unit(g))
        if g.p(.12): self.put(desk(g))

    def beds(self):
        g = self.g; one = None
        two = g.p(.35); sd = g.pick('NSEW')
        for k in range(2 if two else 1):
            if two:
                g2 = g; b = bed(g)
                if b.w > 1.25: b = bed(g)
                r = self.put(b, sd, g.pick([0., 1.]) if k == 0 else (1. if one and (one[0] < 9 and one[1] < 9) else 0.), gap=g.u(0, .06))
            else: r = self.put(bed(g), sd if g.p(.8) else None, g.pick([0., 1., .5, .5, g.u(.2, .8)]), gap=g.u(0, .06)) or self.put(bed(g))
            if r is None: continue
            one = one or r
            if g.p(.45): self.rug(r[:4], g.u(.2, .6))
            x0, y0, x1, y1, s_ = r
            for e in (0, 1):
                if not g.p(.7): continue
                n = small_table(g, 'night'); im, a, l = self.rot(n, s_); h, w = a.shape; p = int(g.u(.02, .1) * Q)
                if s_ in 'NS': X = x0 - w - p if e else x1 + p; Y = y0 if s_ == 'N' else y1 - h
                else: Y = y0 - h - p if e else y1 + p; X = x0 if s_ == 'W' else x1 - w
                if X >= 0 and Y >= 0 and X + w <= self.occ.shape[1] and Y + h <= self.occ.shape[0] and not self.occ[Y:Y + h, X:X + w].any(): self.fix(im, a, l, X, Y)
        if g.p(.65): self.put(closet(g), gap=0)
        if g.p(.25): self.put(desk(g))
        if g.p(.15): self.put(armchair(g))
        if g.p(.15): self.put(tv_unit(g))

    def bath(self):
        g = self.g; W, H = self.w, self.h; HH, WW = self.occ.shape
        if g.p(.8):
            side = g.pick('EW') if W >= H else g.pick('NS')
            if g.p(.25) and min(W, H) >= 1.42 and max(W, H) > 2: self.put(tub(g), side, 0., gap=0)
            else:
                d = int(g.u(.75, 1.15) * Q); z = {'E': (WW - d, 0, WW, HH), 'W': (0, 0, d, HH), 'N': (0, 0, WW, d), 'S': (0, HH - d, WW, HH)}[side]
                a, b, c, e = z; a, b = max(0, a), max(0, b)
                sub = self.img[self.y0 + b:self.y0 + e, self.x0 + a:self.x0 + c]; ink = tuple(float(v) for v in g.grey(60, 240))
                if g.style != 'line' and g.p(.4): sub[:] = np.clip(sub.astype(np.float32) * g.u(.85, 1.08), 0, 255)
                if g.p(.75): 
                    p = {'E': ((0, 0), (0, sub.shape[0])), 'W': ((sub.shape[1] - 1, 0), (sub.shape[1] - 1, sub.shape[0])), 'N': ((0, sub.shape[0] - 1), (sub.shape[1], sub.shape[0] - 1)), 'S': ((0, 0), (sub.shape[1], 0))}[side]
                    cc = np.ascontiguousarray(sub); cv2.line(cc, *p, ink, g.i(1, 4)); sub[:] = cc
                cc = np.ascontiguousarray(sub); h, w = cc.shape[:2]
                if g.p(.2): cv2.line(cc, (0, 0), (w, h), ink, 1, AA); cv2.line(cc, (w, 0), (0, h), ink, 1, AA)
                if g.p(.8): cv2.circle(cc, (int(w * g.u(.3, .7)), int(h * g.u(.2, .8))), int(g.u(.03, .13) * Q), tuple(float(v) for v in g.grey(90, 252)), -1, AA)
                if g.p(.5): X, Y = int(g.u(.1, .9) * w), g.pick([4, h - 5]); cv2.circle(cc, (X, Y), 5, (90, 90, 90), -1, AA); cv2.line(cc, (X, Y), (X + g.i(-12, 13), Y + g.i(-3, 4)), (110, 110, 110), 3, AA)
                sub[:] = cc; self.lab[self.y0 + b:self.y0 + e, self.x0 + a:self.x0 + c] = SHOWER; self.occ[b:e, a:c] = True
        sd = g.pick('NSEW')
        self.put(toilet(g), sd, pad=.03) or self.put(toilet(g), pad=.02)
        self.put(lavatory(g), sd, pad=.03) or self.put(lavatory(g), pad=.02, tries=20)

    def laundry(self):
        g = self.g; sd = g.pick('NSEW')
        for _ in range(g.i(1, 4)): self.put(washer(g), sd if g.p(.7) else None, g.pick([0., 1., .5]), pad=.0) or self.put(washer(g), pad=.0)
        if g.p(.2): self.put(closet(g))

    def ghosts(self):
        """Dashed outlines of things that are not there yet (future bathroom, future closet): not objects."""
        g = self.g; t = self.img[self.y0:self.y1, self.x0:self.x1].copy(); H, W = self.occ.shape; c = (245,) * 3 if g.p(.8) else (90,) * 3
        def dash(p, q):
            n = max(2, int(np.hypot(q[0] - p[0], q[1] - p[1]) / 5))
            for k in range(0, n, 2): cv2.line(t, tuple(int(p[j] + (q[j] - p[j]) * k / n) for j in (0, 1)), tuple(int(p[j] + (q[j] - p[j]) * min(1, (k + 1) / n)) for j in (0, 1)), c, 1, AA)
        for _ in range(g.i(1, 4)):
            w, h = int(g.u(.4, 2) * Q), int(g.u(.4, 1.6) * Q)
            if w >= W or h >= H: continue
            x, y = g.i(0, W - w), g.i(0, H - h)
            if g.p(.35):
                for s in range(0, 360, 24): cv2.ellipse(t, (x + w // 2, y + h // 2), (int(.18 * Q), int(.24 * Q)), 0, s, s + 14, c, 1, AA); 
                if g.p(.6): dash((x + w // 2 - 14, y + h // 2 - 20), (x + w // 2 + 14, y + h // 2 - 20))
            else:
                for p, q in (((x, y), (x + w, y)), ((x + w, y), (x + w, y + h)), ((x + w, y + h), (x, y + h)), ((x, y + h), (x, y))): dash(p, q)
        self.img[self.y0:self.y1, self.x0:self.x1] = t


def floor(g, h, w, kind):
    if g.style == 'line': return np.full((h, w, 3), 255 if g.p(.8) else g.i(232, 255), np.uint8)
    if kind == 'tile':
        c = g.grey(175, 245); f = np.empty((h, w, 3), np.float32); f[:] = c; s = int(g.u(.28, .62) * Q); k = g.u(.86, 1.06)
        f[::s] *= k; f[:, ::s] *= k; f[1::s] *= k; f[:, 1::s] *= k
        f += noise(g, h, w, 30, 4)[..., None]
    elif kind == 'wood':
        b = g.wood * g.u(.7, 1.15); s = max(4, int(g.u(.09, .2) * Q)); f = np.empty((h, w, 3), np.float32)
        tr = g.p(.5); H, W = (w, h) if tr else (h, w); r = np.empty((H, W, 3), np.float32); r[:] = b
        ln = int(g.u(.8, 1.6) * Q)
        for y in range(0, H, s):
            o = g.i(0, ln)
            for x in range(-o, W, ln): r[y:y + s, max(0, x):max(0, x + ln)] *= g.u(.88, 1.1); r[y:y + s, max(0, min(W - 1, x))] *= .85
            r[y] *= .88
        r *= (1 + np.repeat(g.r.normal(0, .02, (H, 1)).astype(np.float32), W, 1))[..., None]; f = r.transpose(1, 0, 2) if tr else r
    else:
        f = np.empty((h, w, 3), np.float32); f[:] = g.grey(135, 240); f += noise(g, h, w, 24, 5)[..., None] + noise(g, h, w, 5, 2)[..., None]
    return np.clip(f, 0, 255).astype(np.uint8)


def split(g, x0, y0, x1, y1, out, dep=0):
    w, h = x1 - x0, y1 - y0; m = 1.4
    if (w < 2 * m and h < 2 * m) or w * h < 4.5 or (w * h < 22 and max(w, h) / min(w, h) < 2.2 and g.p(.3 + .12 * dep)): out.append((x0, y0, x1, y1)); return
    if w >= h if min(w, h) < 2 * m or g.p(.8) else g.p(.5): c = g.u(x0 + m, x1 - m); split(g, x0, y0, c, y1, out, dep + 1); split(g, c, y0, x1, y1, out, dep + 1)
    else: c = g.u(y0 + m, y1 - m); split(g, x0, y0, x1, c, out, dep + 1); split(g, x0, c, x1, y1, out, dep + 1)


WORDS = ['BEDROOM', 'ALCOBA', 'SALA', 'COMEDOR', 'KITCHEN', 'COCINA', 'BATH', 'BAÑO', '3.20 x 2.80', '2.10 x 1.50', "12'4\" x 10'2\"", 'ESPACIO', 'CLOSET', 'LIVING', 'W.I.C.', 'ROPAS', '10.5 m2', 'HALL', 'ESTUDIO']


def fill(g, img, lab, k, A, B, C, D):
    """Furnishes the space of use k that spans A, B, C, D (pixels)."""
    R = Room(g, img, lab, A, B, C, D)
    if g.style != 'line' and g.p(.2) and k != 'bath': R.ghosts()
    if k == 'open':
        R.kitchen(); 
        if g.p(.25): R.laundry()
        R.living()
    elif k == 'kitchen': R.kitchen()
    elif k == 'living': R.living()
    elif k == 'bed': R.beds()
    elif k == 'bath': R.bath()
    elif k == 'laundry': R.laundry()
    elif k == 'study': [R.put(desk(g)) for _ in range(g.i(1, 3))]; g.p(.4) and R.put(sofa(g)); g.p(.4) and R.put(closet(g))
    elif k == 'wic': [R.put(closet(g), gap=0) for _ in range(3)]
    elif k == 'balcony': g.p(.5) and R.put(armchair(g))
    if g.p(.25 if k != 'balcony' else .9): R.put(plant(g), free=True)
    R.flush()


def sample(rng, n=288, ppm=36.0):
    g = G(rng); span = n / ppm; N = int(span * Q)
    bg = g.grey(225, 255) if g.p(.75) else g.grey(60, 225)
    img = np.empty((N, N, 3), np.uint8); img[:] = np.clip(bg, 0, 255); lab = np.zeros((N, N), np.uint8)
    if g.p(.15): img[::g.i(20, 60)] = np.clip(bg * .9, 0, 255); img[:, ::g.i(20, 60)] = np.clip(bg * .9, 0, 255)
    ax, ay = g.u(-1.6, 1.0), g.u(-1.6, 1.0); bx, by = span + g.u(-1.0, 1.6), span + g.u(-1.0, 1.6)
    rs = []; split(g, ax, ay, bx, by, rs)
    main = g.pick(['wood', 'plain', 'plain', 'wood', 'tile']); mainf = floor(g, N, N, main); tilef = floor(g, N, N, 'tile'); deck = floor(g, N, N, 'wood')
    t = g.u(.04, .14); wall = np.zeros((N, N), np.uint8); open_ = np.zeros((N, N), np.uint8); rooms = []
    big = max(rs, key=lambda r: (r[2] - r[0]) * (r[3] - r[1]))
    for r in rs:
        a, b, c, d = [int(np.clip(v * Q, -300, N + 300)) for v in r]; e = int(t * Q)
        A, B, C, D = max(0, a + e), max(0, b + e), min(N, c - e), min(N, d - e)
        if C - A < 30 or D - B < 30: continue
        ar = (r[2] - r[0]) * (r[3] - r[1]); ms = min(r[2] - r[0], r[3] - r[1])
        if r is big or ar > 17: k = g.pick(['open', 'open', 'open', 'living', 'bed'])
        elif ar > 7 and ms > 2: k = g.pick(['bed', 'bed', 'bed', 'kitchen', 'kitchen', 'living', 'open', 'study', 'bath', 'empty'])
        elif ar > 3.4: k = g.pick(['bath', 'bath', 'bath', 'kitchen', 'laundry', 'wic', 'study', 'kitchen', 'empty', 'balcony'])
        else: k = g.pick(['bath', 'bath', 'laundry', 'wic', 'empty'])
        wet = k in ('bath', 'laundry') or (k == 'kitchen' and g.p(.6))
        src = deck if k == 'balcony' else (tilef if wet and g.p(.8) else mainf); img[max(0, b):max(0, d), max(0, a):max(0, c)] = src[max(0, b):max(0, d), max(0, a):max(0, c)]
        cv2.rectangle(wall, (a, b), (c, d), 255, max(2, 2 * e))
        rooms.append((k, A, B, C, D, a, b, c, d))
    for k, A, B, C, D, *_ in rooms:
        fill(g, img, lab, k, A, B, C, D)
    # openings, then walls
    for k, A, B, C, D, a, b, c, d in rooms:
        for _ in range(g.i(1, 4)):
            L = int(g.u(.65, 2.2) * Q); e = int(t * Q) + 1
            if g.p(.5) and c - a > L + 20: x = g.i(a + 8, c - L); y = g.pick([b, d]); z = (x, y - e, x + L, y + e)
            elif d - b > L + 20: y = g.i(b + 8, d - L); x = g.pick([a, c]); z = (x - e, y, x + e, y + L)
            else: continue
            x0, y0, x1, y1 = [max(0, v) for v in z]; wall[y0:y1, x0:x1] = 0
            if g.p(.35): cv2.rectangle(img, (x0, y0), (x1, y1), tuple(float(v) for v in g.grey(170, 245)), -1); cv2.rectangle(img, (x0, y0), (x1, y1), (g.ink,) * 3, 1)
            elif g.p(.6) and L < 1.1 * Q:                       # door leaf and swing
                col = tuple(float(v) for v in (g.wood if g.p(.4) else g.grey(60, 250))); hx, hy = (x0, y1) if x1 - x0 > y1 - y0 else (x1, y0); th = g.u(.6, 1.57)
                cv2.line(img, (hx, hy), (int(hx + L * np.cos(th)), int(hy + L * np.sin(th))), col, g.i(2, 6), AA)
                if g.p(.5): cv2.ellipse(img, (hx, hy), (L, L), 0, 0, 90, col, 1, AA)
    if g.style != 'line' and g.p(.6):                        # shadow of the walls
        m = cv2.blur(cv2.warpAffine(wall, np.float32([[1, 0, g.i(-9, 10)], [0, 1, g.i(-9, 10)]]), (N, N)), (17, 17))
        img = (img * (1 - g.u(.15, .5) * m.astype(np.float32)[..., None] / 255)).astype(np.uint8)
    wc = g.grey(0, 60) if g.p(.75) else g.grey(120, 250)
    img[wall > 0] = np.clip(wc, 0, 255); lab[wall > 0] = 0
    if g.style == 'line' or sum(wc) > 350:
        cs, _ = cv2.findContours(wall, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE); cv2.drawContours(img, cs, -1, (g.ink,) * 3, 1)
    if g.p(.35):
        for _ in range(g.i(1, 6)):
            cv2.putText(img, g.pick(WORDS), (g.i(0, N - 60), g.i(20, N)), g.pick([0, 2, 3]), g.u(.4, .8), (g.i(0, 90),) * 3 if g.p(.8) else (250,) * 3, g.i(1, 3), AA)
    # to the working size, with the wear of a brochure image
    k = g.r.random()
    im = cv2.resize(img, (n, n), interpolation=cv2.INTER_AREA); lb = cv2.resize(lab, (n, n), interpolation=cv2.INTER_NEAREST)
    if k < .3: q = int(n * g.u(.5, .95)); im = cv2.resize(cv2.resize(im, (q, q), interpolation=cv2.INTER_AREA), (n, n), interpolation=cv2.INTER_CUBIC)
    if g.p(.15): im = cv2.GaussianBlur(im, (0, 0), g.u(.4, .9))
    f = im.astype(np.float32); f = (f - 128) * g.u(.75, 1.2) + 128 + g.u(-22, 22)
    f *= np.array([g.u(.94, 1.06) for _ in range(3)], np.float32)
    if g.p(.12): f[:] = f.mean(-1, keepdims=True)
    if g.p(.4): f += g.r.normal(0, g.u(1, 6), f.shape).astype(np.float32)
    im = np.clip(f, 0, 255).astype(np.uint8)
    if g.p(.45): im = cv2.imdecode(cv2.imencode('.jpg', im, [cv2.IMWRITE_JPEG_QUALITY, g.i(35, 92)])[1], 1)
    return im, lb


PAL = np.array([(255, 255, 255), (60, 60, 230), (230, 120, 40), (20, 140, 220), (90, 200, 250), (160, 160, 200), (120, 40, 160), (40, 90, 140), (60, 200, 60),
                (0, 0, 0), (200, 200, 0), (130, 130, 0), (255, 0, 255), (0, 100, 0), (160, 255, 60), (255, 200, 140)], np.uint8)

if __name__ == '__main__':
    import sys, time
    t0 = time.time(); rows = []
    for r in range(3):
        ims = [sample(np.random.default_rng(100 * r + c)) for c in range(5)]
        rows += [np.hstack([i for i, _ in ims]), np.hstack([PAL[l] for _, l in ims])]
    print((time.time() - t0) / 15, 's each')
    cv2.imwrite(sys.argv[1] if len(sys.argv) > 1 else 'sample.jpg', np.vstack(rows))
