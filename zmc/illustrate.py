"""Planta ilustrada (A-106): pisos con su despiece, sombras suaves y muebles con materiales, vistos desde arriba.

Todo es vectorial, así que la lámina se amplía sin perder nitidez y pesa poco. Las piezas se dibujan en METROS con las
mismas coordenadas de blocks.py: x a lo ancho, y en profundidad, respaldo arriba (y = +d/2) y frente abajo.
La luz viene de arriba a la izquierda, por eso las sombras caen siempre hacia abajo a la derecha de la lámina.
"""
import math

OAK, OAK_D, WALNUT = (0.83, 0.68, 0.50), (0.73, 0.56, 0.38), (0.45, 0.33, 0.25)
LINEN, WHITE, STONE = (0.96, 0.94, 0.90), (0.995, 0.995, 0.99), (0.90, 0.885, 0.86)
INK, STEEL, BRASS = (0.22, 0.23, 0.25), (0.80, 0.82, 0.84), (0.72, 0.60, 0.40)
SAGE, SAND, CLAY = (0.61, 0.68, 0.64), (0.90, 0.83, 0.70), (0.76, 0.47, 0.35)
BLUE, LEAF = (0.68, 0.77, 0.85), (0.47, 0.62, 0.40)
LINE = (0.25, 0.23, 0.21)


def _rnd(i):
    x = math.sin(i * 12.9898 + 4.1) * 43758.5453
    return x - math.floor(x)


def _mix(a, b, t):
    return tuple(max(0.0, min(1.0, u + (v - u) * t)) for u, v in zip(a, b))


def _dk(a, t=0.12):
    return _mix(a, (0, 0, 0), t)


def _lt(a, t=0.25):
    return _mix(a, (1, 1, 1), t)


class Art:
    """Pincel en metros: formas con degradado suave, borde fino y sombra propia."""

    def __init__(self, c, k):
        self.c, self.k = c, k

    def path(self, x0, y0, x1, y1, r=0.0):
        p = self.c.beginPath()
        r = min(r, abs(x1 - x0) / 2, abs(y1 - y0) / 2)
        p.roundRect(x0, y0, x1 - x0, y1 - y0, r) if r > 0.002 else p.rect(x0, y0, x1 - x0, y1 - y0)
        return p

    def shape(self, p, box, col, lw=0.22, edge=0.55, shade=0.10):
        c = self.c
        c.saveState(); c.clipPath(p, stroke=0, fill=0)
        c.linearGradient(box[0], box[3], box[2], box[1], (_rgb(_lt(col, shade * 1.4)), _rgb(_dk(col, shade * 0.6))), extend=True)
        c.restoreState()
        if lw:
            c.setLineWidth(lw / self.k); c.setStrokeColorRGB(*_mix(col, LINE, edge)); c.drawPath(p, stroke=1, fill=0)

    def rect(self, x0, y0, x1, y1, col, r=0.0, **kw):
        self.shape(self.path(x0, y0, x1, y1, r), (x0, y0, x1, y1), col, **kw)

    def disc(self, x, y, r, col, ry=None, **kw):
        ry = ry or r
        p = self.c.beginPath(); p.ellipse(x - r, y - ry, 2 * r, 2 * ry)
        self.shape(p, (x - r, y - ry, x + r, y + ry), col, **kw)

    def soft(self, x0, y0, x1, y1, r=0.05, a=0.20, grow=0.05, n=5):
        """Sombra difusa de una pieza sobre otra (almohada sobre la cama, colchón sobre la base)."""
        c = self.c; c.saveState(); c.setFillColorRGB(0.10, 0.08, 0.06); c.setFillAlpha(a / n)
        for i in range(n):
            g = grow * (i + 1) / n
            c.drawPath(self.path(x0 - g, y0 - g, x1 + g, y1 + g, r + g), stroke=0, fill=1)
        c.restoreState()

    def line(self, x0, y0, x1, y1, col=LINE, lw=0.15, a=1.0):
        c = self.c; c.saveState(); c.setStrokeAlpha(a); c.setLineWidth(lw / self.k); c.setStrokeColorRGB(*col)
        c.line(x0, y0, x1, y1); c.restoreState()

    def grain(self, x0, y0, x1, y1, col, seed=0, along='x'):
        """Veta: pocas líneas largas, casi rectas, del mismo tono."""
        c = self.c; c.saveState(); c.clipPath(self.path(x0, y0, x1, y1), stroke=0, fill=0)
        c.setStrokeColorRGB(*_dk(col, 0.35)); c.setStrokeAlpha(0.28); c.setLineWidth(0.12 / self.k)
        L, D = (x1 - x0, y1 - y0) if along == 'x' else (y1 - y0, x1 - x0)
        n = max(2, int(D / 0.045))
        for i in range(n):
            u = (i + 0.2 + 0.6 * _rnd(seed + i)) / n * D
            w1, w2 = (_rnd(seed + i + 31) - 0.5) * 0.03, (_rnd(seed + i + 77) - 0.5) * 0.03
            p = c.beginPath()
            if along == 'x':
                p.moveTo(x0, y0 + u); p.curveTo(x0 + L * 0.33, y0 + u + w1, x0 + L * 0.66, y0 + u + w2, x1, y0 + u)
            else:
                p.moveTo(x0 + u, y0); p.curveTo(x0 + u + w1, y0 + L * 0.33, x0 + u + w2, y0 + L * 0.66, x0 + u, y1)
            c.drawPath(p, stroke=1, fill=0)
        c.restoreState()

    def wood(self, x0, y0, x1, y1, col=OAK, r=0.0, seed=0, along=None, **kw):
        self.rect(x0, y0, x1, y1, col, r, **kw)
        g = max(0.004, r * 0.3)
        self.grain(x0 + g, y0 + g, x1 - g, y1 - g, col, seed, along or ('x' if x1 - x0 >= y1 - y0 else 'y'))


def _rgb(t):
    from reportlab.lib.colors import Color
    return Color(*t)


# ------------------------------------------------------------------------------------------- muebles
TONES = {'cream': (_lt(SAND, 0.45), CLAY), 'blue': (BLUE, _lt(BLUE, 0.45)), 'sage': (_lt(SAGE, 0.35), LINEN)}


def bed(a, w, d, it):
    hw, hd = w / 2, d / 2
    cover, throw = TONES.get(it.get('tone') or ('cream' if w >= 1.35 else 'blue'))
    a.wood(-hw - 0.02, -hd, hw + 0.02, hd, WALNUT if w >= 1.35 else OAK_D, 0.02)
    a.rect(-hw + 0.01, -hd + 0.03, hw - 0.01, hd - 0.07, LINEN, 0.05)
    n = 2 if w >= 1.35 else 1
    pw = min(0.70, (w - 0.14 - 0.05 * (n - 1)) / n)
    for i in range(n):
        cx = 0 if n == 1 else (i * 2 - 1) * (pw / 2 + 0.025)
        a.soft(cx - pw / 2, hd - 0.52, cx + pw / 2, hd - 0.12, 0.08, 0.16, 0.03)
        a.rect(cx - pw / 2, hd - 0.51, cx + pw / 2, hd - 0.11, WHITE, 0.09, edge=0.35)
        a.rect(cx - pw / 2 + 0.05, hd - 0.46, cx + pw / 2 - 0.05, hd - 0.16, _lt(WHITE, 0.5), 0.07, lw=0.1, edge=0.18)
    top = hd - 0.60
    a.soft(-hw, -hd + 0.02, hw, top, 0.05, 0.16, 0.03)
    a.rect(-hw - 0.015, -hd + 0.015, hw + 0.015, top, cover, 0.05, edge=0.4)
    a.rect(-hw - 0.015, top - 0.20, hw + 0.015, top + 0.01, _lt(cover, 0.55), 0.03, edge=0.35)
    for i in range(5):                                                       # pliegues de la tela
        x = -hw + w * (i + 0.6) / 5.2
        a.line(x, -hd + 0.05, x + (_rnd(i + 3) - 0.5) * 0.10, top - 0.26, _dk(cover, 0.3), 0.14, 0.35)
    if n == 2:
        a.rect(-hw - 0.02, -hd + 0.10, hw + 0.02, -hd + 0.58, throw, 0.02, edge=0.4)
        for i in range(3):
            a.line(-hw, -hd + 0.18 + 0.15 * i, hw, -hd + 0.18 + 0.15 * i, _dk(throw, 0.3), 0.12, 0.5)


def nightstand(a, w, d, it):
    a.wood(-w / 2, -d / 2, w / 2, d / 2, OAK_D, 0.015, 5)
    r = min(w, d) * 0.29
    a.disc(0, 0.01, r, (1.0, 0.97, 0.88), edge=0.4); a.disc(0, 0.01, r * 0.45, WHITE, edge=0.25, lw=0.12)


def desk(a, w, d, it):
    a.wood(-w / 2, -d / 2, w / 2, d / 2, OAK, 0.012, 9)
    a.rect(-0.18, -d / 2 + 0.14, 0.18, -d / 2 + 0.36, (0.62, 0.64, 0.67), 0.015)       # portátil: teclado y pantalla
    a.rect(-0.18, -d / 2 + 0.36, 0.18, -d / 2 + 0.385, INK, 0.005)
    a.rect(-0.14, -d / 2 + 0.23, 0.14, -d / 2 + 0.34, INK, 0.006, lw=0)
    if w >= 1.0:
        a.rect(w / 2 - 0.34, d / 2 - 0.30, w / 2 - 0.13, d / 2 - 0.08, CLAY, 0.004); a.rect(w / 2 - 0.32, d / 2 - 0.28, w / 2 - 0.16, d / 2 - 0.10, LINEN, 0.004, lw=0.1)
        a.disc(-w / 2 + 0.16, d / 2 - 0.13, 0.07, LINEN); a.disc(-w / 2 + 0.16, d / 2 - 0.13, 0.03, (1.0, 0.95, 0.80), lw=0.1)


def chair(a, w, d, it):
    col = INK
    a.rect(-w / 2 + 0.03, -d / 2, w / 2 - 0.03, d / 2 - 0.03, _lt(col, 0.12), min(w, d) * 0.30)
    a.rect(-w / 2 + 0.08, -d / 2 + 0.05, w / 2 - 0.08, d / 2 - 0.12, _lt(col, 0.24), min(w, d) * 0.22, lw=0.1)
    a.rect(-w / 2 + 0.02, d / 2 - 0.09, w / 2 - 0.02, d / 2, _dk(col, 0.15), 0.045)


def armchair(a, w, d, it):
    hw, hd, m = w / 2, d / 2, 0.15 * w
    col = SAND
    a.rect(-hw, -hd, hw, hd, _dk(col, 0.05), 0.10)
    a.soft(-hw + m, -hd + 0.03, hw - m, hd - 0.2, 0.06, 0.20, 0.03)
    a.rect(-hw + m, -hd + 0.015, hw - m, hd - 0.22, _lt(col, 0.25), 0.07)
    a.rect(-hw + m * 0.9, hd - 0.30, hw - m * 0.9, hd - 0.10, _lt(col, 0.12), 0.07)


def sofa(a, w, d, it):
    hw, hd = w / 2, d / 2
    arm = min(0.17, w * 0.11)
    a.rect(-hw, -hd, hw, hd, _dk(SAGE, 0.10), 0.07)
    n = max(2, int(round((w - 2 * arm) / 0.65)))
    s = (w - 2 * arm) / n
    for i in range(n):
        x0 = -hw + arm + i * s
        a.soft(x0 + 0.01, -hd + 0.03, x0 + s - 0.01, hd - 0.28, 0.05, 0.16, 0.02)
        a.rect(x0 + 0.008, -hd + 0.015, x0 + s - 0.008, hd - 0.27, _lt(SAGE, 0.16), 0.06)
        a.rect(x0 + 0.012, hd - 0.33, x0 + s - 0.012, hd - 0.10, SAGE, 0.07)
    for x, col, t in ((-hw + arm + 0.26, SAND, 8), (hw - arm - 0.26, CLAY, -10)):
        a.c.saveState(); a.c.translate(x, hd - 0.40); a.c.rotate(t)
        a.soft(-0.20, -0.09, 0.20, 0.11, 0.06, 0.22, 0.03); a.rect(-0.20, -0.09, 0.20, 0.11, col, 0.07); a.c.restoreState()


def coffee_table(a, w, d, it):
    if it.get('round') or abs(w - d) < 0.02:
        a.disc(0, 0, w / 2, WALNUT); a.disc(0, 0, w / 2 - 0.035, _lt(WALNUT, 0.10), lw=0.1)
        a.c.saveState(); p = a.c.beginPath(); p.circle(0, 0, w / 2 - 0.04); a.c.clipPath(p, stroke=0, fill=0); a.grain(-w / 2, -w / 2, w / 2, w / 2, WALNUT, 3); a.c.restoreState()
    else:
        a.wood(-w / 2, -d / 2, w / 2, d / 2, WALNUT, 0.04)
    a.c.saveState(); a.c.rotate(12); a.rect(-0.16, -0.10, 0.12, 0.10, CLAY, 0.004); a.rect(-0.12, -0.08, 0.10, 0.09, LINEN, 0.004, lw=0.12); a.c.restoreState()
    a.disc(0.17, 0.17, 0.055, WHITE); a.disc(0.17, 0.17, 0.035, (0.45, 0.30, 0.20), lw=0.1)


def side_table(a, w, d, it):
    a.disc(0, 0, w / 2, OAK); a.disc(0, 0, w / 2 - 0.03, _lt(OAK, 0.1), lw=0.1)


def tv_unit(a, w, d, it):
    a.wood(-w / 2, -d / 2, w / 2, d / 2, WALNUT, 0.012, 14)
    n = 3 if w > 1.4 else 2
    for i in range(1, n):
        a.line(-w / 2 + w * i / n, -d / 2, -w / 2 + w * i / n, -d / 2 + 0.03, lw=0.2)
    t = min(1.35, w * 0.8)
    a.rect(-t / 2, d / 2 - 0.13, t / 2, d / 2 - 0.085, INK, 0.005); a.rect(-0.16, d / 2 - 0.19, 0.16, d / 2 - 0.05, INK, 0.02, lw=0.1)


def dining_table(a, w, d, it):
    if it.get('round') or abs(w - d) < 0.02:
        a.disc(0, 0, w / 2, OAK); a.disc(0, 0, w / 2 - 0.03, _lt(OAK, 0.12), lw=0.1)
        a.c.saveState(); p = a.c.beginPath(); p.circle(0, 0, w / 2 - 0.035); a.c.clipPath(p, stroke=0, fill=0); a.grain(-w / 2, -w / 2, w / 2, w / 2, OAK, 21); a.c.restoreState()
    else:
        a.wood(-w / 2, -d / 2, w / 2, d / 2, OAK, 0.02, 21)
    a.disc(0, 0, 0.12, WHITE); a.disc(0, 0, 0.09, LINEN, lw=0.1)
    for i in range(5):
        t = i * 1.257
        a.disc(0.045 * math.cos(t), 0.045 * math.sin(t), 0.045, _mix(LEAF, (0.3, 0.45, 0.25), _rnd(i)), lw=0.1)


def stool(a, w, d, it):
    a.disc(0, 0, w / 2, INK); a.disc(-0.012, 0.012, w / 2 - 0.035, _lt(INK, 0.22), lw=0.1)


def plant(a, w, d, it):
    r = w / 2
    a.disc(0, 0, r * 0.62, (0.90, 0.87, 0.82)); a.disc(0, 0, r * 0.52, (0.35, 0.27, 0.21), lw=0.1)
    c = a.c
    for ring, n, L, B in ((0, 9, 1.0, 0.24), (1, 8, 0.78, 0.22), (2, 6, 0.5, 0.19)):
        for i in range(n):
            t = 360.0 * i / n + ring * 23 + 14 * _rnd(i + ring * 9)
            l_ = r * L * (0.88 + 0.24 * _rnd(i * 3 + ring))
            col = _mix(_dk(LEAF, 0.32 - 0.15 * ring), _lt(LEAF, 0.18), 0.25 + 0.5 * _rnd(i + 5 * ring))
            c.saveState(); c.rotate(t); p = c.beginPath(); b = r * B
            p.moveTo(0, 0); p.curveTo(l_ * 0.35, b * 1.3, l_ * 0.75, b, l_, 0); p.curveTo(l_ * 0.75, -b, l_ * 0.35, -b * 1.3, 0, 0); p.close()
            c.setFillColorRGB(*col); c.setStrokeColorRGB(*_dk(col, 0.35)); c.setLineWidth(0.12 / a.k); c.drawPath(p, stroke=1, fill=1)
            c.line(0, 0, l_ * 0.85, 0); c.restoreState()


def misc(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, STONE, 0.02)


def fridge(a, w, d, it):
    a.rect(-w / 2, -d / 2 + 0.05, w / 2, d / 2, STEEL, 0.015, shade=0.16)
    a.rect(-w / 2 + 0.005, -d / 2, w / 2 - 0.005, -d / 2 + 0.055, _lt(STEEL, 0.3), 0.02)
    a.rect(-w / 2 + 0.06, -d / 2 - 0.03, -w / 2 + 0.10, -d / 2 - 0.005, INK, 0.006, lw=0.1)


def cooktop(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, (0.13, 0.135, 0.15), 0.02, shade=0.06)
    sx, sy = w / 0.60, d / 0.52
    c = a.c; c.saveState(); c.setStrokeColorRGB(0.72, 0.73, 0.75); c.setLineWidth(0.2 / a.k)
    for x, y, r in ((-0.15, 0.11, 0.09), (0.15, 0.11, 0.07), (-0.15, -0.10, 0.07), (0.15, -0.10, 0.09)):
        r *= min(sx, sy)
        c.circle(x * sx, y * sy, r, stroke=1, fill=0); c.setStrokeAlpha(0.5); c.circle(x * sx, y * sy, r * 0.55, stroke=1, fill=0); c.setStrokeAlpha(1)
    c.restoreState()
    for i in range(4):
        a.disc((-0.09 + 0.06 * i) * sx, -d / 2 + 0.035, 0.011, STEEL, lw=0)


def sink(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, STEEL, 0.03, shade=0.18)
    n = 2 if w >= 0.75 else 1
    bw = (w - 0.10 - 0.04 * (n - 1)) / n
    for i in range(n):
        x0 = -w / 2 + 0.05 + i * (bw + 0.04)
        a.rect(x0, -d / 2 + 0.05, x0 + bw, d / 2 - 0.10, (0.60, 0.63, 0.66), 0.05, shade=0.2)
        a.disc(x0 + bw / 2, -d / 2 + 0.05 + (d - 0.15) / 2, 0.022, INK, lw=0.1)
    a.disc(0, d / 2 - 0.05, 0.022, _lt(STEEL, 0.4)); a.rect(-0.011, d / 2 - 0.20, 0.011, d / 2 - 0.05, _lt(STEEL, 0.5), 0.01, lw=0.14)


def washer(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, WHITE, 0.02); a.line(-w / 2, d / 2 - 0.10, w / 2, d / 2 - 0.10, lw=0.18)
    a.disc(0, -0.05, min(w, d) * 0.30, STEEL); a.disc(0, -0.05, min(w, d) * 0.21, (0.45, 0.48, 0.52), lw=0.12)


def toilet(a, w, d, it):
    hw, hd = w / 2, d / 2
    a.rect(-hw, hd - 0.19, hw, hd, WHITE, 0.03, edge=0.45); a.disc(0, hd - 0.095, 0.03, STEEL, lw=0.12)
    p = a.c.beginPath(); b = hw * 0.92; y1 = hd - 0.17; L_ = y1 + hd
    p.moveTo(-b * 0.8, y1); p.curveTo(-b * 1.25, y1 - L_ * 0.55, -b * 0.9, -hd, 0, -hd); p.curveTo(b * 0.9, -hd, b * 1.25, y1 - L_ * 0.55, b * 0.8, y1); p.close()
    a.shape(p, (-hw, -hd, hw, y1), WHITE, edge=0.45)
    a.disc(0, -hd + L_ * 0.44, b * 0.66, (0.80, 0.84, 0.87), L_ * 0.34, lw=0.14, shade=0.16)


def lavatory(a, w, d, it):
    a.wood(-w / 2, -d / 2, w / 2, d / 2, OAK, 0.012)
    a.rect(-w / 2, -d / 2 + 0.012, w / 2, d / 2, WHITE, 0.01, edge=0.4)
    for cx in ((0,) if w < 1.15 else (-w / 4, w / 4)):
        bw = min(0.50, w - 0.12)
        a.rect(cx - bw / 2, -d / 2 + 0.05, cx + bw / 2, d / 2 - 0.12, (0.86, 0.89, 0.91), 0.08, shade=0.18)
        a.disc(cx, -d / 2 + 0.05 + (d - 0.17) / 2, 0.018, STEEL, lw=0.12); a.disc(cx, d / 2 - 0.06, 0.02, BRASS, lw=0.12); a.rect(cx - 0.009, d / 2 - 0.19, cx + 0.009, d / 2 - 0.06, _lt(BRASS, 0.2), 0.008, lw=0.1)


def shower(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, (0.92, 0.94, 0.95), 0.01)
    n = int(w / 0.10)
    for i in range(1, n):
        a.line(-w / 2 + w * i / n, -d / 2 + 0.01, -w / 2 + w * i / n, d / 2 - 0.01, (0.6, 0.66, 0.7), 0.1, 0.6)
    a.disc(0, 0, 0.05, STEEL); a.disc(0, d / 2 - 0.16, 0.10, _lt(STEEL, 0.3))
    a.line(-w / 2, -d / 2, w / 2, -d / 2, (0.45, 0.62, 0.72), 0.7)


def bathtub(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, WHITE, 0.03, edge=0.45)
    a.soft(-w / 2 + 0.09, -d / 2 + 0.09, w / 2 - 0.09, d / 2 - 0.09, 0.2, 0.10, 0.02)
    a.rect(-w / 2 + 0.08, -d / 2 + 0.08, w / 2 - 0.08, d / 2 - 0.08, (0.88, 0.915, 0.935), 0.24, shade=0.2)
    a.rect(-w / 2 + 0.14, -d / 2 + 0.14, w / 2 - 0.16, d / 2 - 0.14, (0.93, 0.95, 0.96), 0.20, lw=0.08, edge=0.2)
    a.disc(-w / 2 + 0.24, 0, 0.026, STEEL); a.rect(-w / 2 + 0.02, -0.012, -w / 2 + 0.15, 0.012, _lt(STEEL, 0.3), 0.01, lw=0.14)


def wardrobe(a, w, d, it):
    """Clóset visto desde arriba: cuerpo, puertas y juntas."""
    a.wood(-w / 2, -d / 2, w / 2, d / 2, OAK, 0.008, 40)
    a.rect(-w / 2, -d / 2, w / 2, -d / 2 + 0.03, _lt(OAK, 0.25), 0)
    n = max(2, int(round(w / 0.55)))
    for i in range(1, n):
        a.line(-w / 2 + w * i / n, -d / 2, -w / 2 + w * i / n, d / 2, _dk(OAK_D, 0.35), 0.2)


def counter(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, _lt(STONE, 0.35), 0.005)


def island(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, (0.31, 0.32, 0.34), 0.01)
    a.disc(0.03, 0.03, 0.12, WHITE); a.disc(0.03, 0.03, 0.095, LINEN, lw=0.1)
    for x, y in ((0, 0.05), (0.07, 0.045), (0.035, -0.02)):
        a.disc(x, y, 0.036, (0.86, 0.52, 0.28), lw=0.12)


def rug(a, w, d, it):
    a.rect(-w / 2, -d / 2, w / 2, d / 2, (0.93, 0.905, 0.86), 0.01, edge=0.25)
    c = a.c; c.saveState(); c.clipPath(a.path(-w / 2, -d / 2, w / 2, d / 2), stroke=0, fill=0)
    c.setFillColorRGB(0.70, 0.64, 0.55); c.setFillAlpha(0.16)
    for i in range(int(w * d * 90)):                                          # tejido
        x, y = (_rnd(i) - 0.5) * w, (_rnd(i + 5000) - 0.5) * d
        c.rect(x, y, 0.05, 0.008, stroke=0, fill=1)
    c.restoreState()
    for g in (0.10, 0.16):
        c.saveState(); c.setStrokeColorRGB(0.50, 0.44, 0.38); c.setStrokeAlpha(0.6); c.setLineWidth(0.3 / a.k)
        c.rect(-w / 2 + g, -d / 2 + g, w - 2 * g, d - 2 * g, stroke=1, fill=0); c.restoreState()


ART = dict(bed=bed, nightstand=nightstand, desk=desk, chair=chair, armchair=armchair, sofa=sofa, coffee_table=coffee_table,
           side_table=side_table, tv_unit=tv_unit, dining_table=dining_table, stool=stool, plant=plant, misc=misc, fridge=fridge,
           cooktop=cooktop, sink=sink, washer=washer, toilet=toilet, lavatory=lavatory, shower=shower, bathtub=bathtub,
           wardrobe=wardrobe, counter=counter, island=island, rug=rug)
# altura con la que cada pieza arroja sombra (m); lo que va sobre el mesón o a ras de piso no arroja
CAST = dict(bed=0.5, nightstand=0.5, desk=0.7, chair=0.5, armchair=0.7, sofa=0.75, coffee_table=0.4, side_table=0.5, tv_unit=0.45,
            dining_table=0.7, stool=0.6, plant=0.7, fridge=1.5, washer=0.85, toilet=0.5, lavatory=0.8, bathtub=0.5, wardrobe=1.6,
            counter=0.85, island=0.85, rug=0.03, misc=0.4)
ROUND = ('stool', 'plant', 'side_table')


def _is_round(it):
    return it['type'] in ROUND or (it['type'] in ('coffee_table', 'dining_table') and (it.get('round') or abs(it['w'] - it['d']) < 0.02))


def cast(c, X, Y, k, it, h=None, n=6):
    """Sombra arrojada sobre el piso: suave en el borde y siempre hacia abajo a la derecha de la lámina."""
    h = CAST.get(it['type'], 0) if h is None else h
    if not h:
        return
    a = Art(c, k); w, d = it['w'] / 2, it['d'] / 2
    for i in range(n):
        f = (i + 1) / n
        off = h * 0.16 * f; g = 0.035 * f * min(1, h * 2)
        c.saveState(); c.translate(X + off * k, Y - off * k); c.rotate(it['ang']); c.scale(k, k)
        c.setFillColorRGB(0.13, 0.10, 0.08); c.setFillAlpha(0.075)
        if _is_round(it):
            c.circle(0, 0, w * (0.8 if it['type'] == 'plant' else 1) + g, stroke=0, fill=1)
        else:
            c.drawPath(a.path(-w - g, -d - g, w + g, d + g, 0.05 + g), stroke=0, fill=1)
        c.restoreState()


def draw(c, it, X, Y, k, shadow=True):
    """Dibuja la pieza con centro en (X, Y) puntos de la lámina; k = puntos por metro."""
    if shadow:
        cast(c, X, Y, k, it)
    c.saveState(); c.translate(X, Y); c.rotate(it['ang']); c.scale(k, k); c.setLineJoin(1); c.setLineCap(1)
    ART.get(it['type'], misc)(Art(c, k), it['w'], it['d'], it)
    c.restoreState()


# ------------------------------------------------------------------------------------------- pisos y muros
def _poly(c, T, poly):
    p = c.beginPath(); x, y = T(*poly[0]); p.moveTo(x, y)
    for q in poly[1:]:
        x, y = T(*q); p.lineTo(x, y)
    p.close()
    return p


def clip_rooms(c, P, T):
    p = c.beginPath()
    for poly in P.contours.values():
        x, y = T(*poly[0]); p.moveTo(x, y)
        for q in poly[1:]:
            x, y = T(*q); p.lineTo(x, y)
        p.close()
    c.clipPath(p, stroke=0, fill=0, fillMode=1)


def _planks(c, x0, y0, x1, y1, base, wid, ln, joint):
    c.setFillColorRGB(*joint); c.rect(x0, y0, x1 - x0, y1 - y0, stroke=0, fill=1)
    g = 0.0035
    y, row = y0, 0
    while y < y1:
        x, i = x0 - ln * _rnd(row * 3 + 1), 0
        while x < x1:
            col = _mix(_dk(base, 0.10), _lt(base, 0.20), _rnd(row * 17 + i * 5))
            a, b = max(x, x0), min(x + ln, x1)
            if b > a:
                c.setFillColorRGB(*col); c.rect(a + g, y + g, b - a - 2 * g, min(wid, y1 - y) - 2 * g, stroke=0, fill=1)
                c.setFillColorRGB(*_dk(col, 0.09))
                for j in range(2):                                             # veta de la tabla
                    u = a + (b - a) * _rnd(row * 31 + i * 7 + j); l_ = min(0.45, b - u)
                    if l_ > 0.05:
                        c.rect(u, y + wid * (0.25 + 0.4 * j + 0.1 * _rnd(i + j)), l_, 0.0045, stroke=0, fill=1)
            x += ln; i += 1
        y += wid; row += 1


def _tiles(c, x0, y0, x1, y1, base, sz, joint, vary):
    c.setFillColorRGB(*joint); c.rect(x0, y0, x1 - x0, y1 - y0, stroke=0, fill=1)
    g = 0.004; nx, ny = int(math.ceil((x1 - x0) / sz)), int(math.ceil((y1 - y0) / sz))
    for j in range(ny):
        for i in range(nx):
            c.setFillColorRGB(*_mix(_dk(base, vary), _lt(base, vary * 2.2), _rnd(i * 13 + j * 29)))
            a, b = x0 + i * sz, y0 + j * sz
            c.rect(a + g, b + g, min(sz, x1 - a) - 2 * g, min(sz, y1 - b) - 2 * g, stroke=0, fill=1)


def floors(c, P, T, k):
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly:
            continue
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
        c.saveState(); c.clipPath(_poly(c, T, poly), stroke=0, fill=0)
        ox, oy = T(0, 0); c.translate(ox, oy); c.scale(k, k)
        fl = r.get('floor')
        if fl == 'wood' and r.get('floor_dir', 'h') == 'v':
            c.saveState(); c.translate(x0, y1); c.rotate(-90); _planks(c, 0, 0, y1 - y0, x1 - x0, (0.86, 0.74, 0.58), 0.14, 1.2, (0.66, 0.52, 0.37)); c.restoreState()
        elif fl == 'wood':
            _planks(c, x0, y0, x1, y1, (0.86, 0.74, 0.58), 0.14, 1.2, (0.66, 0.52, 0.37))
        elif fl == 'tile':
            _tiles(c, x0, y0, x1, y1, (0.86, 0.875, 0.885), 0.30, (0.74, 0.76, 0.775), 0.022)
        elif r.get('deck'):
            _planks(c, x0, y0, x1, y1, (0.60, 0.44, 0.33), 0.12, 2.2, (0.32, 0.22, 0.16))
        elif fl == 'exterior':
            _tiles(c, x0, y0, x1, y1, (0.82, 0.84, 0.80), 0.40, (0.70, 0.72, 0.68), 0.03)
        else:
            _tiles(c, x0, y0, x1, y1, (0.945, 0.93, 0.905), 0.60, (0.85, 0.83, 0.80), 0.014)
        c.restoreState()


def wall_shadows(c, P, T, k, n=6):
    """La sombra de los muros sobre el piso de cada espacio."""
    solid = [(a, b, cc, d) for _, a, b, cc, d in P.walls] + [(o['X0'], o['Y0'], o['X1'], o['Y1']) for o in P.ops if o['kind'] == 'window']
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly or r.get('exterior'):
            continue
        c.saveState(); c.clipPath(_poly(c, T, poly), stroke=0, fill=0); c.setFillColorRGB(0.13, 0.10, 0.08)
        for i in range(n):
            f = (i + 1) / n; off = 0.27 * f
            c.setFillAlpha(0.055); p = c.beginPath()
            for a, b, cc, d in solid:
                x, y = T(a + off, b - off); p.rect(x, y, (cc - a) * k, (d - b) * k)
            c.drawPath(p, stroke=0, fill=1, fillMode=1)
        c.restoreState()
