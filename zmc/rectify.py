"""Enderezar fotos de celular de un folleto impreso (v0.6): perspectiva y giro, antes de leer nada. Sin tokens.

1. Hoja: el cuadrilátero claro más grande (la hoja sobre la mesa) o, si no se ve, el contorno exterior de la
   planta. Si no es ya un rectángulo derecho, se lleva a uno con una homografía.
2. Giro fino: el ángulo dominante de los muros (líneas largas y oscuras) se lleva a 0° / 90°.

Las capturas de pantalla y los folletos digitales no cambian (no hay cuadrilátero torcido ni giro).
El estiramiento X ≠ Y que deja la perspectiva lo corrigen después las cotas impresas (calib.fit_dims).
"""
import cv2
import numpy as np

MIN_DEV_DEG = 0.6      # por debajo, la hoja ya está derecha: no se toca la imagen
MAX_DEV_DEG = 25.0     # por encima, lo encontrado no es una hoja fotografiada (o es otra cosa)


def _order(q):
    """4 puntos -> sup-izq, sup-der, inf-der, inf-izq."""
    q = np.asarray(q, np.float32).reshape(4, 2)
    s = q.sum(1); d = np.diff(q, axis=1).ravel()
    return np.float32([q[np.argmin(s)], q[np.argmin(d)], q[np.argmax(s)], q[np.argmax(d)]])


def _dev(q):
    """Desviación máxima (grados) de los lados respecto a horizontal / vertical."""
    out = 0.0
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]
        ang = np.degrees(np.arctan2(b[1] - a[1], b[0] - a[0])) % 90
        out = max(out, min(ang, 90 - ang))
    return out


def _quads(small):
    """Candidatos a hoja: cuadriláteros convexos grandes (umbral de Otsu y bordes)."""
    g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    g = cv2.GaussianBlur(g, (5, 5), 0)
    A = g.shape[0] * g.shape[1]
    masks = []
    _, b = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    masks.append(b)
    e = cv2.Canny(g, 40, 120)
    masks.append(cv2.dilate(e, np.ones((3, 3), np.uint8)))
    out = []
    for mk in masks:
        cs, _ = cv2.findContours(mk, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        for c in cs:
            a = cv2.contourArea(c)
            if a < 0.2 * A:
                continue
            hull = cv2.convexHull(c)
            peri = cv2.arcLength(hull, True)
            for eps in (0.01, 0.02, 0.03, 0.05):
                ap = cv2.approxPolyDP(hull, eps * peri, True)
                if len(ap) == 4:
                    q = _order(ap)
                    aq = cv2.contourArea(q)
                    # una hoja es un cuadrilátero lleno: el contorno lo ocupa casi todo (una planta en L, no)
                    if aq >= 0.9 * cv2.contourArea(hull) and a >= 0.93 * aq and _table_ring(g, q) and _straight(e, q):
                        out.append((aq, q))
                    break
    return sorted(out, key=lambda t: -t[0])


def _straight(edges, q, tol=3, need=0.8):
    """¿Cada lado del cuadrilátero va sobre un borde recto de la imagen en casi todo su largo (hoja de papel)?"""
    d = cv2.dilate(edges, np.ones((2 * tol + 1, 2 * tol + 1), np.uint8)) > 0
    h, w = d.shape
    for i in range(4):
        a, b = q[i], q[(i + 1) % 4]
        t = np.linspace(0.05, 0.95, 60)
        p = a[None] + t[:, None] * (b - a)[None]
        x = np.clip(p[:, 0].round().astype(int), 0, w - 1); y = np.clip(p[:, 1].round().astype(int), 0, h - 1)
        if d[y, x].mean() < need:
            return False
    return True


def _table_ring(g, q):
    """¿Hay «mesa» alrededor de la hoja? Franja exterior pareja (poca variación) y distinta de la franja interior."""
    h, w = g.shape
    c = q.mean(0)
    def ring(f0, f1):
        m = np.zeros_like(g)
        cv2.fillConvexPoly(m, ((q - c) * f1 + c).astype(np.int32), 255)
        cv2.fillConvexPoly(m, ((q - c) * f0 + c).astype(np.int32), 0)
        return g[m > 0]
    out = ring(1.015, 1.06); inn = ring(0.94, 0.985)
    if out.size < 0.01 * h * w or inn.size == 0:
        return False
    return float(np.std(out)) < 22 and abs(float(np.median(out)) - float(np.median(inn))) > 25


def _page_h(im):
    """Homografía que endereza la hoja, o None."""
    h, w = im.shape[:2]
    k = 900.0 / max(h, w)
    small = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im
    k = min(1.0, k)
    for _, q in _quads(small):
        q = q / k
        dev = _dev(q)
        if not (MIN_DEV_DEG <= dev <= MAX_DEV_DEG):
            continue
        # la hoja toca el borde de la foto en casi todo su contorno: no es una hoja, es la foto
        border = sum(1 for p in q if p[0] < 3 or p[1] < 3 or p[0] > w - 4 or p[1] > h - 4)
        if border >= 3:
            continue
        wt = 0.5 * (np.linalg.norm(q[1] - q[0]) + np.linalg.norm(q[2] - q[3]))
        ht = 0.5 * (np.linalg.norm(q[3] - q[0]) + np.linalg.norm(q[2] - q[1]))
        x0, y0 = q[:, 0].mean() - wt / 2, q[:, 1].mean() - ht / 2
        dst = np.float32([[x0, y0], [x0 + wt, y0], [x0 + wt, y0 + ht], [x0, y0 + ht]])
        return cv2.getPerspectiveTransform(q, dst), dev, (x0, y0, wt, ht)
    return None, 0.0, None


def _skew(im):
    """Ángulo (grados) que lleva las líneas largas y oscuras (muros) a 0° / 90°, o 0."""
    h, w = im.shape[:2]
    k = min(1.0, 1200.0 / max(h, w))
    g = cv2.cvtColor(cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    e = cv2.Canny(g, 50, 150)
    L = cv2.HoughLinesP(e, 1, np.pi / 720, 80, minLineLength=int(0.12 * max(g.shape)), maxLineGap=6)
    if L is None or len(L) < 4:
        return 0.0
    ang, wt = [], []
    for x1, y1, x2, y2 in L.reshape(-1, 4):
        a = np.degrees(np.arctan2(y2 - y1, x2 - x1)) % 90
        a = a - 90 if a > 45 else a
        ang.append(a); wt.append(np.hypot(x2 - x1, y2 - y1))
    ang, wt = np.array(ang), np.array(wt)
    o = np.argsort(ang); c = np.cumsum(wt[o])
    med = float(ang[o][np.searchsorted(c, c[-1] / 2)])
    near = np.abs(ang - med) < 1.0
    if wt[near].sum() < 0.5 * wt.sum():          # sin un ángulo dominante claro
        return 0.0
    a = float(np.average(ang[near], weights=wt[near]))
    return a if 0.25 <= abs(a) <= 15 else 0.0


def _apply(im, H, max_grow=1.6):
    """Aplica H a toda la imagen (nada se recorta) en un lienzo que la contiene; fondo blanco.
    -> (imagen, H con la traslación del lienzo)."""
    h, w = im.shape[:2]
    c = cv2.perspectiveTransform(np.float32([[[0, 0]], [[w, 0]], [[w, h]], [[0, h]]]), H).reshape(4, 2)
    x0, y0 = np.floor(c.min(0)); x1, y1 = np.ceil(c.max(0))
    if (x1 - x0) * (y1 - y0) > max_grow * w * h:   # perspectiva fuerte: se recorta a la imagen original
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, w), min(y1, h)
    T = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], np.float64)
    H2 = T @ H
    out = cv2.warpPerspective(im, H2, (int(x1 - x0), int(y1 - y0)), flags=cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 255, 255))
    return out, H2


def rectify(im):
    """-> (imagen enderezada, H 3x3 de la original a la enderezada, info). Sin cambios: (im, I, {})."""
    info = {}
    H = np.eye(3)
    Hp, dev, rect = _page_h(im)
    if Hp is not None:
        # solo la hoja: la mesa alrededor no aporta nada
        x0, y0, wt, ht = rect
        Hp = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], np.float64) @ Hp
        im = cv2.warpPerspective(im, Hp, (int(round(wt)), int(round(ht))), flags=cv2.INTER_CUBIC,
                                 borderMode=cv2.BORDER_REPLICATE)
        H = Hp @ H
        info['perspective_deg'] = round(float(dev), 2)
    a = _skew(im)
    if a:
        h, w = im.shape[:2]
        R = np.vstack([cv2.getRotationMatrix2D((w / 2, h / 2), a, 1.0), [0, 0, 1]])
        im, R = _apply(im, R)
        H = R @ H
        info['rotation_deg'] = round(a, 2)
    return im, H, info
