"""Lectura de los textos del folleto (OCR local con Tesseract; en la web: tesseract.js). Sin tokens.
- nombres de espacios (español / inglés) -> tipo de espacio
- medidas «2.69 x 2.93» -> escala real del dibujo
"""
import csv, io, os, re, subprocess, tempfile, unicodedata
import cv2
import numpy as np

KEYS = [  # (prefijos normalizados, tipo, nombre en el plano)
    (('habitacion', 'habitaci', 'alcoba', 'dormitorio', 'recamara', 'bedroom', 'cuarto', 'bed'), 'bed', 'BEDROOM'),
    (('bano', 'bafo', 'bafio', 'baho', 'bath', 'toilet', 'wc', 'aseo'), 'bath', 'BATHROOM'),
    (('cocina', 'kitchen', 'cocineta'), 'kitchen', 'KITCHEN'),
    (('sala', 'living', 'salon', 'estar', 'comedor', 'dining', 'family', 'great'), 'living', 'LIVING / DINING'),
    (('patio',), 'patio', 'PATIO'), (('terraza', 'terrace', 'deck'), 'patio', 'TERRACE'),
    (('balcon', 'balcony'), 'patio', 'BALCONY'), (('jardin', 'garden', 'yard'), 'patio', 'GARDEN'),
    (('ropas', 'lavanderia', 'laundry', 'labores', 'lavadero'), 'laundry', 'LAUNDRY'),
    (('estudio', 'study', 'office', 'oficina', 'den'), 'study', 'STUDY'),
    (('closet', 'vestier', 'vestidor', 'walk', 'wic'), 'closet', 'CLOSET'),
    (('hall', 'pasillo', 'corredor', 'foyer'), 'hall', 'HALL'),
    (('deposito', 'storage', 'bodega'), 'closet', 'STORAGE'),
]
PRIMARY = ('principal', 'master', 'primary', 'ppal')
NUM = re.compile(r'(?<!\d)(\d{1,2}[.,]\d{2})(?!\d)')


def _norm(s):
    s = unicodedata.normalize('NFD', s.lower())
    return re.sub(r'[^a-z0-9.,]', '', ''.join(c for c in s if unicodedata.category(c) != 'Mn'))


_WARNED = []


def available():
    """¿Hay Tesseract instalado? Sin él no se leen rótulos ni medidas (el plano sale igual, con nombres por reglas)."""
    import shutil
    ok = shutil.which('tesseract') is not None
    if not ok and not _WARNED:
        import sys
        print('zmc: Tesseract OCR not found; room labels and printed dimensions will not be read '
              '(install it to improve results, see README).', file=sys.stderr)
        _WARNED.append(1)
    return ok


def _tess(img, psm=11, min_conf=40):
    if not available():
        return []
    fd, p = tempfile.mkstemp(suffix='.png'); os.close(fd)
    cv2.imwrite(p, img)
    try:
        out = subprocess.run(['tesseract', p, '-', '--psm', str(psm), 'tsv'], capture_output=True, text=True, timeout=120).stdout
    except Exception:
        out = ''
    os.remove(p)
    rows = []
    for r in csv.DictReader(io.StringIO(out), delimiter='\t', quoting=csv.QUOTE_NONE):
        try:
            t = (r.get('text') or '').strip(); c = float(r['conf'])
        except Exception:
            continue
        if t and c >= min_conf:
            rows.append((t, c, int(r['left']), int(r['top']), int(r['width']), int(r['height'])))
    return rows


def read_words(image, target=2400):
    """Palabras con caja, en coordenadas de `image`. Une varias pasadas (gris, invertido, trazos oscuros,
    trazos claros, umbral adaptativo): el texto de folleto va sobre pisos con textura."""
    from .pipeline import drive
    return drive(read_words_steps(image, target))


def read_words_steps(image, target=2400):
    """`read_words` como generador: pide ('ocr', [imágenes]) y recibe una lista de filas por imagen
    (texto, confianza, x, y, ancho, alto)."""
    g = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    F = max(1.0, min(4.0, target / max(g.shape)))
    up = cv2.resize(g, None, fx=F, fy=F, interpolation=cv2.INTER_CUBIC)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(4.5 * F) | 1, int(4.5 * F) | 1))
    bh = cv2.normalize(cv2.morphologyEx(up, cv2.MORPH_BLACKHAT, k), None, 0, 255, cv2.NORM_MINMAX)
    th = cv2.normalize(cv2.morphologyEx(up, cv2.MORPH_TOPHAT, k), None, 0, 255, cv2.NORM_MINMAX)
    ad = cv2.adaptiveThreshold(up, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 51, 12)
    words = []
    for rows in (yield ('ocr', [up, 255 - up, 255 - bh, 255 - th, ad])):
        for t, c, x, y, w, h in rows:
            words.append(dict(text=t, conf=c, x=x / F, y=y / F, w=w / F, h=h / F))
    return words


LINES = True        # v0.6: relectura de los renglones de texto, binarizados, aislados y leídos como bloque
KEEP_CONF = 92       # v0.6: confianza de OCR desde la cual la medida de la primera pasada no se reemplaza
LETTER_PX = 0        # alto de letra al que agrandar los renglones chicos antes de releerlos (0 = no; el banco no mejoró con 36)
ROTATED = True      # v0.6: también los renglones girados 90° (rótulos y medidas verticales en espacios angostos)


def _letter_mask(up, th):
    """Letras oscuras (o claras, si no hay oscuras) del tamaño `th` (px): máscara binaria, 255 = letra."""
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(max(7, 1.1 * th)) | 1,) * 2)
    best = None
    for op in (cv2.MORPH_BLACKHAT, cv2.MORPH_TOPHAT):
        src = cv2.morphologyEx(up, op, k)
        _, b = cv2.threshold(src, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        if float(np.percentile(src, 99.5)) < 30:
            continue
        n, lab, sts, _ = cv2.connectedComponentsWithStats(b, 8)
        hh, ww, aa = sts[:, 3], sts[:, 2], sts[:, 4]
        keep = (hh <= 1.5 * th) & (hh >= 0.25 * th) & (ww <= 2.2 * th) & (aa >= 0.03 * th * th)
        keep |= (hh < 0.25 * th) & (ww < 0.3 * th) & (aa >= 0.006 * th * th)     # puntos decimales y comillas
        keep[0] = False
        mk = np.where(keep[lab], 255, 0).astype(np.uint8)
        if best is None or keep.sum() > best[0]:
            best = (int(keep.sum()), mk)
        if op == cv2.MORPH_BLACKHAT and keep.sum() >= 20:
            break                               # hay texto oscuro: el top-hat solo vería su halo
    return None if best is None else best[1]


def _line_regions(words, up, F, mk=None, f=0):
    """Renglones de texto encontrados por forma (letras del tamaño de las de los rótulos, una al lado de otra),
    vean o no algo en la primera pasada. -> (máscara de letras, [(x0, y0, x1, y1)] en px de `up`)."""
    hs = [w['h'] for w in words if len(w['text']) >= 3 and w['conf'] >= 60 and re.search(r'[A-Za-z]', w['text'])]
    th = float(np.median(hs)) * F if hs else 0.012 * max(up.shape)
    th = float(np.clip(th, 10, 0.05 * max(up.shape)))
    mk = _letter_mask(up, th) if mk is None else mk
    if mk is None:
        return None, []
    line = cv2.dilate(mk, cv2.getStructuringElement(cv2.MORPH_RECT, (int(1.6 * th) | 1, 1)))
    n, lab, sts, _ = cv2.connectedComponentsWithStats(line, 8)
    out = []
    H, W = up.shape
    for i in range(1, n):
        x, y, w, h, a = sts[i]
        if 0.45 * th <= h <= 2.0 * th and w >= 2.5 * th and (mk[y:y + h, x:x + w] > 0).sum() >= 0.15 * w * h:
            p, q = int(0.35 * th), int(0.6 * th)
            out.append((max(0, x - q), max(0, y - p), min(W, x + w + q), min(H, y + h + p), f))
    out.sort(key=lambda b: (b[1], b[0]))
    return mk, out[:120]


def _otsu_line(g):
    """Renglón en gris -> negro sobre blanco con Otsu sobre el black-hat del propio renglón (no pierde las letras
    que tocan un muro o un mueble, como la máscara de letras)."""
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(max(7, 0.9 * g.shape[0])) | 1,) * 2)
    bh = cv2.morphologyEx(g, cv2.MORPH_BLACKHAT, k)
    _, b = cv2.threshold(bh, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return 255 - b


def _stack(frames, regions, letter=None):
    """Renglones binarizados (máscara de letras y Otsu del renglón), agrandados para que la letra mida ~`letter` px,
    uno debajo de otro con aire, en una sola imagen (un solo pedido de OCR). frames[f] = (máscara, gris);
    región = (x0, y0, x1, y1, f). -> (imagen, [(y0 en la pila, alto, región, factor)])."""
    letter = LETTER_PX if letter is None else letter
    parts = []
    for a in regions:
        mk, up = frames[a[4]]
        th = (a[3] - a[1]) / 1.7
        k = float(np.clip(letter / max(1.0, th), 1.0, 3.0))
        g = up[a[1]:a[3], a[0]:a[2]]
        if k > 1.05:                          # letra chica: se agranda el gris (no la máscara) y se binariza de nuevo
            g = cv2.resize(g, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
            m1 = _letter_mask(g, th * k)
            m1 = 255 - (m1 if m1 is not None else np.zeros_like(g))
        else:
            m1 = 255 - mk[a[1]:a[3], a[0]:a[2]]
        for b in (m1, _otsu_line(g)):
            parts.append((b, a, k))
    if not parts:
        return None, []
    pad = 24
    rows = []
    Wm = max(b.shape[1] for b, _, _ in parts) + 2 * pad
    Hm = sum(b.shape[0] + 2 * pad for b, _, _ in parts)
    st = np.full((Hm, Wm), 255, np.uint8)
    y = 0
    for b, a, k in parts:
        st[y + pad:y + pad + b.shape[0], pad:pad + b.shape[1]] = b
        rows.append((y + pad, b.shape[0], a, k))
        y += b.shape[0] + 2 * pad
    return st, rows


def _unstack(rs, rows, F, pad=24):
    """Palabras de la pila -> (palabras por marco {f: [...]}, renglones [(texto, x, y, alto, región)]), en px de la
    imagen del marco de la región (0 = derecha, 1 = girada). Cada renglón de la pila se lee como un solo texto,
    en orden de x: la geometría de cada palabra en una pila mixta es poco fiable, el orden no."""
    words, byrow = {0: [], 1: []}, {}
    for t, c, x, y, w, h in rs:
        cy = y + h / 2
        for i, (y0, hh, a, k) in enumerate(rows):
            if y0 - pad <= cy < y0 + hh + pad:
                X = a[0] + (x - pad) / k; Y = a[1] + (y - y0) / k
                words[a[4]].append(dict(text=t, conf=c, x=X / F, y=Y / F, w=w / k / F, h=min(h, hh) / k / F))
                byrow.setdefault(i, []).append((x, t, X, w / k)); break
    lines = []
    for i in sorted(byrow):
        y0, hh, a, k = rows[i]
        ws = sorted(byrow[i])
        lines.append((' '.join(t for _, t, _, _ in ws), (min(q[2] for q in ws) + max(q[2] + q[3] for q in ws)) / 2 / F,
                      (a[1] + a[3]) / 2 / F, (a[3] - a[1]) / 1.6 / F, tuple(v / F for v in a[:4]) + (a[4],)))
    return words, lines


def _ft_token(q):
    """Arregla una cota en pies-pulgadas mal leída: «12°0"» -> 12'0"; «130"» (se perdió el ') -> 13'0";
    «1211"» -> 12'11". Pies ≤ 40 y pulgadas ≤ 11; si no hay una sola forma válida, se deja igual."""
    q = re.sub(r"[°º’`´′]", "'", q).replace('”', '"').replace('″', '"').replace("''", '"')
    m = re.fullmatch(r'(\d{3,4})"', q)
    if m:
        d = m.group(1)
        opts = [(d[:i], d[i:]) for i in (len(d) - 2, len(d) - 1) if i >= 1]
        opts = [(f, i) for f, i in opts if 1 <= int(f) <= 40 and int(i) <= 11 and not (len(i) == 2 and i[0] == '0')]
        if len(opts) == 1:
            return f"{opts[0][0]}'{opts[0][1]}\""
    return q


DIM_3 = re.compile(r"(?<![\d.,'])(\d)(\d{2})\s*[xX×*]\s*(\d)(\d{2})(?![\d'\"])")


def _row_dims(lines):
    """Medidas «a x b» en renglones releídos (metros o pies-pulgadas; dos números sueltos d.dd también)."""
    out = []
    for txt, x, y, h, reg in lines:
        t = txt.replace('°', "'").replace('º', "'")
        t = ' '.join(_ft_token(q) for q in re.sub(r'(?<=\S)([xX×])(?=\d)|(?<=["”])([xX×])', r' \1\2 ', t).split()
                     if re.fullmatch(r"[\d'\"’”′″`´.,/\-xX×*m]+", q) and q != 'm')
        found = None
        m = DIM_FT.search(t)
        if m:
            found = (_ft(m.group(1), m.group(2)), _ft(m.group(3), m.group(4)), 'ft')
        else:
            m = DIM_M.search(t)
            if m:
                found = (float(m.group(1).replace(',', '.')), float(m.group(2).replace(',', '.')), 'm')
            elif DIM_3.search(t):              # «548x616»: se perdieron los puntos (2 decimales, metros)
                m = DIM_3.search(t)
                found = (float(f'{m.group(1)}.{m.group(2)}'), float(f'{m.group(3)}.{m.group(4)}'), 'm')
            else:
                ns = NUM.findall(_norm(t)) if not re.search(r'[a-z]{3}', _norm(t)) else []
                if len(ns) == 2:
                    found = (float(ns[0].replace(',', '.')), float(ns[1].replace(',', '.')), 'm')
        if found and 0.5 <= found[0] <= 15 and 0.5 <= found[1] <= 15:      # un espacio de vivienda no pasa de 15 m
            out.append(dict(a=round(found[0], 3), b=round(found[1], 3), x=x, y=y, h=min(30, h), unit=found[2], reg=reg))
    return out


def read_texts_steps(image, target=2800):
    """Textos de la planta: primera pasada (`read_words_steps`) y una segunda con todos los renglones de texto
    encontrados por forma (letras del tamaño de los rótulos), derechos y girados 90° (rótulos y medidas
    verticales en espacios angostos), binarizados, aislados y apilados en una sola imagen que se lee como bloque.
    Esa relectura completa o corrige las medidas de la primera pasada (también pies-pulgadas mal leídas).
    Devuelve (palabras de la primera pasada, rótulos, medidas) con coordenadas de `image`."""
    words = yield from read_words_steps(image, target)
    labs, dims = parse(words)
    if not LINES:
        return words, labs, dims
    g = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    F = max(1.0, min(4.0, target / max(g.shape)))
    up = cv2.resize(g, None, fx=F, fy=F, interpolation=cv2.INTER_CUBIC)
    mk, regs = _line_regions(words, up, F)
    if mk is None:
        return words, labs, dims
    frames = {0: (mk, up)}
    if ROTATED:
        upr, mkr = cv2.rotate(up, cv2.ROTATE_90_CLOCKWISE), cv2.rotate(mk, cv2.ROTATE_90_CLOCKWISE)
        frames[1] = (mkr, upr)
        regs = regs + _line_regions(words, upr, F, mkr, 1)[1]
    st, rows = _stack(frames, regs)
    if st is None:
        return words, labs, dims
    rs = (yield ('ocr', [st], 6))[0]           # la pila se lee como bloque (psm 6)
    fw, rlines = _unstack(rs, rows, F)
    Hr = g.shape[0]                            # girada a la derecha: (x, y) original = (y_r, H - x_r)

    def back(q):
        o = dict(q, x=q['y'], y=Hr - q['x'], vertical=True)
        if 'x0' in q:
            o['x0'], o['x1'] = o['x'] - q['h'], o['x'] + q['h']
        return o
    for d in _row_dims(rlines):
        r = d.pop('reg')
        if r[4] == 1:
            d = back(d); r = (r[1], Hr - r[2], r[3], Hr - r[0])
        # en el mismo renglón: la primera pasada se queda con su medida si la leyó con confianza alta (en los
        # folletos de prueba la relectura a veces cambia un dígito bien leído: «3.34» -> «3.30»); si no, manda la
        # relectura (el renglón aislado y binarizado se lee mejor que entre muebles y pisos)
        hit = [i for i, o in enumerate(dims) if r[0] - o['h'] <= o['x'] <= r[2] + o['h'] and r[1] - 0.5 * o['h'] <= o['y'] <= r[3] + 0.5 * o['h']]
        if hit and min(dims[i].get('conf', 0) for i in hit) >= KEEP_CONF:
            continue
        at = hit[0] if hit else len(dims)
        dims = [o for i, o in enumerate(dims) if i not in hit]
        if not any(abs(d['x'] - o['x']) < 2.5 * max(d['h'], o['h']) and abs(d['y'] - o['y']) < 0.8 * max(d['h'], o['h']) for o in dims):
            dims.insert(min(at, len(dims)), d)
    if fw[1]:                                  # rótulos verticales
        for l in parse(fw[1])[0]:
            l = back(l)
            if not any(o['type'] == l['type'] and abs(l['x'] - o['x']) < 3 * l['h'] and abs(l['y'] - o['y']) < 4 * l['h'] for o in labs):
                labs.append(l)
    return words, labs, dims


def _key(n):
    for keys, typ, name in KEYS:
        for k in keys:
            if n == k or (len(k) >= 4 and n.startswith(k)) or (len(k) >= 7 and k[1:] in n):
                return typ, name
    return None


_Q1 = "'’′`´"
_Q2 = '"”″'
FT = r"(\d{1,2})\s*[" + _Q1 + r"]\s*-?\s*(\d{1,2}(?:\s+\d/\d)?)?\s*(?:[" + _Q2 + r"]|[" + _Q1 + r"]{2})?"
DIM_FT = re.compile(FT + r"\s*[x×X\*]\s*" + FT)
DIM_M = re.compile(r"(?<![\d.,])(\d{1,2}[.,]\d{1,2})\s*(?:m(?![a-z0-9]))?\s*[x×X\*]\s*(\d{1,2}[.,]\d{1,2})(?![\d])")


def _ft(f, i):
    v = float(f) * 0.3048
    if i:
        i = i.strip()
        if ' ' in i:
            a, fr = i.split(None, 1); p, q = fr.split('/')
            v += (float(a) + float(p) / max(1.0, float(q))) * 0.0254
        else:
            v += float(i) * 0.0254
    return v


def _lines(words):
    """Agrupa palabras en renglones (misma altura, contiguas) -> [(texto, [(ini, fin, palabra)])]."""
    ws = sorted(words, key=lambda w: (w['y'] + w['h'] / 2, w['x']))
    rows = []
    for w in ws:
        cy = w['y'] + w['h'] / 2
        for r in rows:
            if abs(r['cy'] - cy) < 0.5 * max(r['h'], w['h']):
                r['w'].append(w); break
        else:
            rows.append(dict(cy=cy, h=w['h'], w=[w]))
    out = []
    for r in rows:
        seq = sorted(r['w'], key=lambda w: w['x'])
        # partir donde hay un salto grande (dos rótulos en el mismo renglón)
        grp = [[seq[0]]]
        for w in seq[1:]:
            p = grp[-1][-1]
            if w['x'] - (p['x'] + p['w']) > 2.5 * max(p['h'], w['h']):
                grp.append([w])
            elif not (abs(w['x'] - p['x']) < 0.3 * p['h'] and w['text'] == p['text']):     # repetida (otra pasada)
                grp[-1].append(w)
        for g in grp:
            txt, spans = '', []
            for w in g:
                if txt:
                    txt += ' '
                spans.append((len(txt), len(txt) + len(w['text']), w)); txt += w['text']
            out.append((txt, spans))
    return out


def line_dims(words):
    """Medidas «a x b» en metros (2.69 x 2.20, 3,5 x 2,8) o pies-pulgadas (12'4" x 11'0") leídas por renglón."""
    out = []
    for txt, spans in _lines(words):
        for rx, kind in ((DIM_FT, 'ft'), (DIM_M, 'm')):
            for mm_ in rx.finditer(txt):
                ws = [w for a, b, w in spans if a < mm_.end() and b > mm_.start()]
                if not ws:
                    continue
                if kind == 'ft':
                    a = _ft(mm_.group(1), mm_.group(2)); b = _ft(mm_.group(3), mm_.group(4))
                else:
                    a = float(mm_.group(1).replace(',', '.')); b = float(mm_.group(2).replace(',', '.'))
                if not (0.5 <= a <= 25 and 0.5 <= b <= 25):
                    continue
                x0 = min(w['x'] for w in ws); x1 = max(w['x'] + w['w'] for w in ws)
                y0 = min(w['y'] for w in ws); y1 = max(w['y'] + w['h'] for w in ws)
                out.append(dict(a=round(a, 3), b=round(b, 3), x=(x0 + x1) / 2, y=(y0 + y1) / 2, h=min(30, y1 - y0), unit=kind,
                                conf=min(w['conf'] for w in ws)))
    return out


def parse(words):
    """-> (labels, dims). label: dict(type, name, x, y, h, primary); dim: dict(a, b, x, y)."""
    nums, labs, prim = [], [], []
    for w in words:
        n = _norm(w['text'])
        cy = w['y'] + w['h'] / 2
        found = NUM.findall(n)
        if found:
            cw = min(w['w'] / len(found), 2.7 * w['h'])       # cajas que se tragan el «x 2.20» vecino
            for i, f in enumerate(found):
                nums.append(dict(v=float(f.replace(',', '.')), conf=w['conf'], x=w['x'] + cw * (i + 0.5), y=cy, h=min(w['h'], 30)))
            continue
        if any(n.startswith(p) for p in PRIMARY):
            prim.append(dict(x0=w['x'], x1=w['x'] + w['w'], y=cy, h=min(w['h'], 30)))
            continue
        if len(n) < 2:
            continue
        kt = _key(n)
        if kt:
            num = None                     # «Habitación 1», «Bedroom 2»: el número impreso
            m_ = re.search(r'(\d)$', n)
            if m_ and len(n) > 3:
                num = int(m_.group(1))
            for o in words:
                if num is None and abs((o['y'] + o['h'] / 2) - cy) < 0.6 * w['h'] and 0 <= o['x'] - (w['x'] + w['w']) < 1.6 * w['h'] \
                        and re.fullmatch(r'[1-9]', _norm(o['text'])):
                    num = int(_norm(o['text']))
            labs.append(dict(type=kt[0], name=kt[1], word=n, x=w['x'] + w['w'] / 2, x0=w['x'], x1=w['x'] + w['w'], y=cy,
                             h=min(w['h'], 30), conf=w['conf'], primary=False, num=num))
    out = []
    for it in sorted(labs, key=lambda q: -q['conf']):
        if not any(o['type'] == it['type'] and abs(it['y'] - o['y']) < 1.2 * max(it['h'], o['h'])
                   and min(it['x1'], o['x1']) - max(it['x0'], o['x0']) > -1.0 * it['h'] for o in out):
            out.append(it)
    labs = out
    for p in prim:
        near = [l for l in labs if l['type'] == 'bed' and abs(p['y'] - l['y']) < 1.6 * p['h']
                and -1.5 * p['h'] < p['x0'] - l['x1'] < 2.5 * p['h']]
        if near:
            min(near, key=lambda l: abs(p['x0'] - l['x1']))['primary'] = True
        elif not any(l['primary'] and abs(l['y'] - p['y']) < 2 * p['h'] and abs(l['x'] - (p['x0'] + p['x1']) / 2) < 4 * p['h'] for l in labs):
            labs.append(dict(type='bed', name='BEDROOM', x=(p['x0'] + p['x1']) / 2, x0=p['x0'], x1=p['x1'], y=p['y'],
                             h=p['h'], conf=50, primary=True))
    out = []
    for it in sorted(nums, key=lambda q: -q['conf']):
        dup = False
        for o in out:
            dx, dy, hh = abs(it['x'] - o['x']), abs(it['y'] - o['y']), max(it['h'], o['h'])
            if dy < 0.7 * hh and (dx < 1.0 * hh or (it['v'] == o['v'] and dx < 2.2 * hh)):
                dup = True; break
        if not dup:
            out.append(it)
    nums = sorted(out, key=lambda q: (q['y'], q['x']))
    dims, used = [], set()
    for i, a in enumerate(nums):
        if i in used:
            continue
        best = None
        for j, b in enumerate(nums):
            if j == i or j in used:
                continue
            hh = max(a['h'], b['h'])
            if abs(a['y'] - b['y']) < 0.6 * hh and 1.5 * hh < b['x'] - a['x'] < 5.0 * hh:
                if best is None or b['x'] < nums[best]['x']:
                    best = j
        if best is not None:
            b = nums[best]; used |= {i, best}
            dims.append(dict(a=a['v'], b=b['v'], x=(a['x'] + b['x']) / 2, y=(a['y'] + b['y']) / 2, h=max(a['h'], b['h']),
                             conf=min(a['conf'], b['conf'])))
    # medidas con «x» explícita por renglón (también pies-pulgadas); sin duplicar las ya emparejadas
    for d in line_dims(words):
        if not any(abs(d['x'] - o['x']) < 2.5 * max(d['h'], o['h']) and abs(d['y'] - o['y']) < 0.8 * max(d['h'], o['h'])
                   for o in dims):
            dims.append(d)
    return labs, dims


AREA_PRIV = ('priv', 'interior', 'net', 'util', 'living')
AREA_GROSS = ('constru', 'total', 'built', 'gross', 'bruta', 'cubierta')
SQFT = 0.09290304


def find_areas(words):
    """Áreas declaradas en el folleto, como (rango, m², tipo): tipo 'private' («Área privada: 47 m²»),
    'gross' («Área construida total: 55 m²», «1,250 sq ft») o None; las privadas primero."""
    c = []
    ws = sorted(words, key=lambda w: (w['y'], w['x']))
    for i, w in enumerate(ws):
        n = _norm(w['text'])
        if not n:
            continue
        right = [_norm(o['text']) for o in ws if abs(o['y'] - w['y']) < w['h'] and 0 < o['x'] - w['x'] < 6 * w['h'] + w['w']]
        m = re.fullmatch(r'(\d{2,3}(?:[.,]\d{1,2})?)(m2|m\?|m)?', n)
        ft = re.fullmatch(r'(\d{1,2}[.,]\d{3}|\d{3,4})(sqft|sf|ft2|ft)?', n)
        v = None; kind = None
        if ft and (ft.group(2) or any(r.startswith(('sq', 'sf', 'ft', 'pie')) for r in right[:3])):
            v = float(re.sub(r'[.,]', '', ft.group(1))) * SQFT
            kind = 'gross'                      # EE. UU.: pies² brutos (ANSI Z765, a caras exteriores)
            if not 14 <= v <= 600:
                continue
        elif m:
            unit = m.group(2) or any(r.startswith('m') and len(r) <= 2 for r in right[:2])
            if not unit:
                continue
            v = float(m.group(1).replace(',', '.'))
            if not 15 <= v <= 600:
                continue
        else:
            continue
        # rótulo más cercano: misma línea a la izquierda o líneas de arriba
        best = None
        for o in ws:
            on = _norm(o['text'])
            if not on.startswith(AREA_PRIV + AREA_GROSS):
                continue
            same = abs(o['y'] - w['y']) < 0.8 * w['h'] and 0 < w['x'] - o['x'] < 25 * w['h']
            above = 0 < w['y'] - o['y'] < 4.5 * w['h'] and abs(o['x'] - w['x']) < 14 * w['h']
            if not (same or above):
                continue
            dy = 0 if same else w['y'] - o['y']
            k = 'private' if on.startswith(AREA_PRIV) else 'gross'
            if best is None or dy < best[0] - 0.5 * w['h'] or (abs(dy - best[0]) <= 0.5 * w['h'] and k == 'private'):
                best = (dy, k)
        if best and (kind is None or best[1] == 'private'):
            kind = best[1]
        c.append(({'private': 0, None: 1, 'gross': 2}[kind], round(v, 2), kind))
    out = []
    for q in sorted(set(c)):
        if not any(abs(q[1] - o[1]) < 0.01 for o in out):
            out.append(q)
    return out


def _room_at(lab, x, y, rad):
    h, w = lab.shape
    x, y = int(round(x)), int(round(y))
    if 0 <= x < w and 0 <= y < h and lab[y, x] > 0:
        return int(lab[y, x])
    sub = lab[max(0, y - rad):y + rad + 1, max(0, x - rad):x + rad + 1].ravel()
    sub = sub[sub > 0]
    return int(np.bincount(sub).argmax()) if sub.size else None


def apply(model, labels, dims, k):
    """Asigna rótulos y medidas a los espacios del modelo (k = px del modelo por px de la imagen leída)
    y, si las medidas son coherentes, fija la escala con ellas."""
    lab = model['room_labels']
    by_label = {r['label']: r for r in model['rooms']}
    rad = int(2.5 * model['thickness_px'])
    for l in labels:
        r = by_label.get(_room_at(lab, l['x'] * k, l['y'] * k, rad))
        if r is not None:
            r.setdefault('texts', []).append(dict(l, mx=l['x'] * k, my=l['y'] * k))
    vals = []
    for d in dims:
        r = by_label.get(_room_at(lab, d['x'] * k, d['y'] * k, rad))
        if r is None:
            continue
        r.setdefault('dims', []).append((d['a'], d['b']))
        w, h = r['bbox'][2], r['bbox'][3]
        opts = [(d['a'] / w, d['b'] / h), (d['b'] / w, d['a'] / h)]
        sw, sh = min(opts, key=lambda o: abs(np.log(o[0] / o[1])))
        r['dim_scale'] = (sw, sh)
        rect = r['area_px'] / float(max(1, w * h))          # solo espacios rectangulares con una sola medida
        if abs(np.log(sw / sh)) < 0.16 and not r.get('exterior') and rect >= 0.85 and len(r['dims']) == 1:
            vals += [sw, sh]
    model['scale_declared'] = model['m_per_px']
    model['scale_dims'] = float(np.median(vals)) if len(vals) >= 2 else None
    if model['scale_dims'] and not model.get('area_m2'):
        # sin área declarada: la escala sale de las medidas impresas
        model['m_per_px'] = model['scale_dims']
        model['scale_from'] = f'{len(vals) // 2} room dimension(s) printed on the plan'
    return model
