"""What is in each space: a small model reads every piece by type (bed, sofa, cooktop, fridge, toilet...) and rules
name the space by its contents, the way a person does: a cooktop, a sink and a fridge are a kitchen; a sofa or a
dining table, the living room; a toilet with a shower or a lavatory, a bathroom; a bed, a bedroom.
The model (models/unet_objects.onnx) is trained only with synthetic plans: training/new-cad-objects.
"""
import cv2
import numpy as np

NAMES = ['none', 'bed', 'sofa', 'dining', 'chair', 'table', 'desk', 'closet', 'counter', 'cooktop', 'sink', 'fridge',
         'laundry', 'toilet', 'lavatory', 'shower']
PPM = 36.0                # pixels per metre the model was trained at
CLS = {n: i for i, n in enumerate(NAMES)}
# m2 that a whole piece of each type covers: the evidence of a type is its area over this, capped at 1.5
FULL = dict(bed=1.6, sofa=1.2, dining=0.8, chair=0.5, table=0.4, desk=0.6, closet=0.9, counter=0.9, cooktop=0.22, sink=0.22,
            fridge=0.36, laundry=0.25, toilet=0.18, lavatory=0.14, shower=0.55)


def _views(im):
    yield im, (lambda z: z)
    yield im[:, ::-1], (lambda z: z[:, ::-1])
    yield im.transpose(1, 0, 2), (lambda z: z.transpose(1, 0, 2))


def read_steps(im, m_per_px, views=3, side_max=768):
    """Probabilities (h, w, 16) of each type for the image `im` (BGR), at the size of `im`."""
    h, w = im.shape[:2]
    k = min(m_per_px * PPM, side_max / max(h, w))
    a, b = max(16, int(round(w * k))), max(16, int(round(h * k)))
    sm = cv2.resize(im, (a, b), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    acc = None
    for i, (v, back) in enumerate(_views(sm)):
        if i >= views:
            break
        n = -(-max(v.shape[:2]) // 32) * 32
        x = np.full((n, n, 3), 255, np.uint8); x[:v.shape[0], :v.shape[1]] = v
        z = yield ('infer', 'objects', x)
        z = np.asarray(z, np.float32)
        z = np.exp(z - z.max(-1, keepdims=True)); z /= z.sum(-1, keepdims=True)
        z = cv2.resize(z[..., :], (n, n), interpolation=cv2.INTER_LINEAR) if z.shape[2] <= 4 else \
            np.dstack([cv2.resize(z[..., c:c + 4], (n, n), interpolation=cv2.INTER_LINEAR) for c in range(0, z.shape[2], 4)])
        z = back(z[:v.shape[0], :v.shape[1]])
        acc = z.copy() if acc is None else acc + z
    acc /= min(views, 3)
    return whole_beds(np.dstack([cv2.resize(acc[..., c:c + 4], (w, h), interpolation=cv2.INTER_LINEAR) for c in range(0, acc.shape[2], 4)]), m_per_px)


def whole_beds(prob, m_per_px):
    """One piece is one thing. A bed with a patterned cover can be read half as bed and half as counter with burners:
    a rectangle of the size of a bed where part was read as bed is a bed (no counter is that deep)."""
    lab = np.argmax(prob, -1)
    for kinds, least in ((('bed', 'counter', 'cooktop', 'sink'), 0.8), (('bed', 'sofa'), 1.2)):
        n, cc, st, _ = cv2.connectedComponentsWithStats(np.isin(lab, [CLS[k] for k in kinds]).astype(np.uint8), connectivity=4)
        for i in range(1, n):
            x, y, w, h, a = st[i]
            lo, hi = sorted((w * m_per_px, h * m_per_px))
            if not (least <= lo <= 2.2 and 1.6 <= hi <= 2.4 and a >= 0.8 * w * h):
                continue
            box = np.s_[y:y + h, x:x + w]
            on = cc[box] == i; bed = np.count_nonzero(lab[box][on] == CLS['bed']) / a
            if 0.06 <= bed < 0.999:
                q = prob[box]; q[on] = 0; q[..., CLS['bed']][on] = 1
    return prob


def evidence(prob, sel, m_per_px):
    """How much of each type there is in a space: 1 = one whole piece."""
    lab = np.argmax(prob, -1)
    n = np.bincount(lab[sel], minlength=len(NAMES)) * m_per_px ** 2
    return {k: float(min(1.5, n[CLS[k]] / FULL[k])) for k in FULL}


def scores(ev):
    """Score of each use of a space from its contents."""
    e = ev
    kit = 1.3 * min(1, e['cooktop']) + 0.9 * min(1, e['sink']) + 0.8 * min(1, e['fridge']) + 0.5 * min(1.5, e['counter'])
    bath = 1.4 * min(1, e['toilet']) + 0.8 * min(1, e['lavatory']) + 0.9 * min(1, e['shower'])
    return dict(kitchen=kit, bath=bath, bed=1.8 * min(1, e['bed']), living=1.1 * min(1, e['sofa']) + 1.0 * min(1, e['dining']) + 0.3 * min(1, e['chair']),
                laundry=1.2 * min(1, e['laundry']), closet=0.8 * min(1.3, e['closet']), study=1.0 * min(1, e['desk']))


def credible(texts, ev):
    """Labels read on the plan, without those the furniture denies. The text reader can take the burners of a cooktop
    for «BR», and a brochure can print «space for a future bathroom» inside a bedroom."""
    s = scores(ev)
    def ok(t):
        k = t.get('type')
        if k == 'closet' and ev['toilet'] >= 0.5:         # «Baño vestier»: with a toilet it is a bathroom
            return False
        if k not in s or s[k] >= 0.3:
            return True
        rest = max(v for q, v in s.items() if q != k)
        return rest < 1.1 or (k in ('living', 'study', 'closet') and len(t.get('word', '')) >= 4)
    return [t for t in texts if ok(t)]


MIN = 0.55                # weaker evidence than this names nothing


def name_spaces(rooms):
    """Names each space by its contents. rooms: {id: dict with area (m2), ev (evidence) and forced (the brochure's own
    label, which wins)}. Sets type, open_kitchen and why; what stays without type goes to the size rules."""
    todo = [r for r in rooms.values() if not r.get('forced')]
    for r in rooms.values():
        r['sc'] = scores(r['ev'])
        # one label of an open plan («Cocina», «Estudio») does not name all of it
        if r.get('forced') and r['type'] in ('kitchen', 'study') and r['area'] > 12 and r['sc']['living'] >= (MIN if r['type'] == 'kitchen' else 1.0):
            r['open_kitchen'] = r['type'] == 'kitchen' or r['sc']['kitchen'] >= 1.0
            r['type'] = 'living'
    for r in todo:
        s, e, area = r['sc'], r['ev'], r['area']
        social = s['living'] >= MIN
        if e['toilet'] < 0.35 and area > 7:             # a large space without a toilet is no bathroom
            s['bath'] = min(s['bath'], 0.5)
        kitchen = s['kitchen'] >= 1.0 and (e['cooktop'] >= 0.35 or e['sink'] >= 0.35 or (e['fridge'] >= 0.5 and e['counter'] >= 0.5))
        top = max(s, key=s.get)
        if s[top] < MIN:
            continue
        if kitchen and s['kitchen'] >= max(s['bath'], s['bed']) - (0.4 if social else 0):
            # a kitchen with a sofa or a dining table, or too big to be only a kitchen, is an open plan
            r['type'] = 'living' if social or area > 17 else 'kitchen'
            r['open_kitchen'] = r['type'] == 'living'
        elif s['bath'] >= 1.0 and s['bath'] >= s['bed'] and area < 14:
            r['type'] = 'bath'
        elif s['bed'] >= 0.8 and s['bed'] >= s['living'] - 0.3:
            r['type'] = 'bed'
        elif social and area >= 5:
            r['type'] = 'living'
        elif s['laundry'] >= MIN and area < 9 and s['laundry'] >= s['bath'] - 0.2:
            r['type'] = 'laundry'
        elif s['bath'] >= 0.7 and area < 9:
            r['type'] = 'bath'
        elif s['study'] >= MIN and s['study'] >= s['closet'] - 0.3:
            r['type'] = 'study'
        elif s['closet'] >= MIN and area < 9:
            r['type'] = 'closet'
        elif s['kitchen'] >= 1.0 and area < 17:
            r['type'] = 'kitchen'
        else:
            continue
        r['why'] = sorted((k for k, v in e.items() if v >= 0.4), key=lambda k: -e[k])
    # one living room: the one with the dining table or the open kitchen, else the largest; the others are studies (TV rooms)
    liv = [r for r in rooms.values() if r['type'] == 'living']
    if len(liv) > 1:
        main = max(liv, key=lambda r: (bool(r.get('forced')), bool(r.get('open_kitchen')) + min(1, r['ev']['dining']) + r['area'] / 30))
        for r in liv:
            if r is not main and not r.get('forced') and not r.get('open_kitchen') and r['ev']['dining'] < 0.5 and r['area'] < 0.7 * main['area']:
                r['type'] = 'study'


def zones(r, objs, m_per_px):
    """Labels of the parts of an open plan (kitchen, living, dining, laundry, study), each next to its own pieces."""
    def at(*names):
        ps = [((o['x0'] + o['x1']) / 2, (o['y0'] + o['y1']) / 2, o['w_m'] * o['h_m']) for o in objs if o.get('what') in names]
        if not ps:
            return None
        w = sum(p[2] for p in ps)
        x, y = sum(p[0] * p[2] for p in ps) / w, sum(p[1] * p[2] for p in ps) / w
        d = float(np.hypot(r['cx'] - x, r['cy'] - y)) * m_per_px          # a little towards the middle of the space
        f = min(0.5, 0.5 / d) if d > 0 else 0
        return x + (r['cx'] - x) * f, y + (r['cy'] - y) * f
    e = r['ev']
    k = at('cooktop', 'sink') or at('counter', 'fridge')
    s = at('sofa') if e['sofa'] >= 0.4 else None
    d = at('dining') if e['dining'] >= 0.4 else None
    out = [('KITCHEN', *k)] if k else []
    if s and d and float(np.hypot(s[0] - d[0], s[1] - d[1])) * m_per_px >= 2.2:
        out += [('LIVING', *s), ('DINING', *d)]
    elif s or d:
        q = (s, d) if s and d else (s or d,) * 2
        out.append(('LIVING / DINING', (q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2))
    else:
        out.append(('LIVING / DINING', r['cx'], r['cy']))
    if e['laundry'] >= 0.6 and at('laundry'):
        out.append(('LAUNDRY', *at('laundry')))
    if e['desk'] >= 0.7 and at('desk'):
        out.append(('STUDY', *at('desk')))
    return out if len(out) >= 2 else []


# ---------------------------------------------------------------- pieces for the furniture sheet
CASEWORK, FIXTURES = ('closet', 'counter'), ('cooktop', 'sink', 'fridge', 'laundry', 'toilet', 'lavatory', 'shower')
_MIN = dict(bed=0.9, sofa=0.3, dining=0.3, chair=0.06, table=0.08, desk=0.25, closet=0.25, counter=0.25, cooktop=0.09, sink=0.08,
            fridge=0.15, laundry=0.12, toilet=0.08, lavatory=0.06, shower=0.3)


def _kind(name):
    return 'casework' if name in CASEWORK else ('fixture' if name in FIXTURES else 'furniture')


def repaint(mask, what):
    """The object classes of the plan mask (5 counter/closet, 6 fixture, 7 furniture) as the object reader sees them."""
    m = mask.copy()
    top = np.argmax(what, -1)
    m[m >= 5] = 1
    code = np.array([1] + [{'casework': 5, 'fixture': 6, 'furniture': 7}[_kind(n)] for n in NAMES[1:]], np.uint8)
    in_ = m == 1
    m[in_] = code[top[in_]]
    return m


def pieces(mask, what, model, room_of):
    """Each connected piece of one type, with its box, size, type and space."""
    s = model['m_per_px']
    top = np.argmax(what, -1)
    top[mask < 5] = 0
    ext = {r['id'] for r in model['rooms'] if r.get('exterior')}
    objs = []
    for c, name in enumerate(NAMES):
        if not c:
            continue
        b = (top == c).astype(np.uint8)
        if name == 'counter':                      # the counter runs under its cooktop and its sink
            b |= np.isin(top, (CLS['cooktop'], CLS['sink'])).astype(np.uint8)
        b = cv2.morphologyEx(b, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        n, l, st, _ = cv2.connectedComponentsWithStats(b, 4)
        for i in range(1, n):
            x, y, w, h, a = [int(v) for v in st[i]]
            if a * s * s < _MIN[name]:
                continue
            if name == 'counter' and not ((top[y:y + h, x:x + w] == c) & (l[y:y + h, x:x + w] == i)).any():
                continue
            room = room_of(x, y, w, h)
            if room in ext:
                continue
            objs.append(dict(kind=_kind(name), what=name, x0=x, y0=y, x1=x + w, y1=y + h, w_m=w * s, h_m=h * s,
                             fill=a / float(w * h), room=room))
    return objs


def fixture_in(name, use, open_kitchen):
    """Fixture to draw for a piece of this type in a space of this use, or None if it does not belong there."""
    if name in ('toilet', 'lavatory', 'shower'):
        return name if use in ('bath', 'bed') else None
    if name in ('cooktop', 'sink', 'fridge'):
        return name if use == 'kitchen' or open_kitchen or (name == 'sink' and use == 'laundry') else None
    if name == 'laundry':
        return 'washer' if use in ('laundry', 'kitchen', 'bath') or open_kitchen else None
    return None


HOME = dict(bed=('bed', 'study'), toilet=('bath',), shower=('bath',), lavatory=('bath',), cooktop=('kitchen',), fridge=('kitchen',),
            sink=('kitchen', 'laundry'), sofa=('living', 'study'), dining=('living', 'kitchen'), laundry=('laundry', 'kitchen', 'bath'))


def sense(rooms, seen):
    """How well the spaces fit what is in them, from -1 to 1: a lost or misplaced wall leaves a toilet in the living room or
    a bed in the kitchen. Used to choose between two readings of the walls. seen: (type, space, m2) of each piece."""
    good = bad = 0.0; wc = {}
    for name, rid, area in seen:
        if name not in HOME:
            continue
        w = min(1.0, area / FULL[name]); r = rooms.get(rid)
        use = () if r is None else (r['type'], 'kitchen') if r.get('open_kitchen') else (r['type'],)
        if name == 'toilet' and r is not None:
            wc[rid] = wc.get(rid, 0) + w
        if any(u in HOME[name] for u in use):
            good += w
        else:
            bad += w
    bad += sum(max(0.0, v - 1.4) for v in wc.values())          # two toilets in one bathroom: a lost wall
    return (good - bad) / max(1.0, good + bad)
