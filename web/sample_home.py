"""El apartamento del folleto de muestra (docs/img/brochure.jpg) revisado a mano: 72 px del folleto = 1 m.

New CAD lee el folleto solo; aquí se corrige esa lectura contra la imagen, para que la muestra enseñe el apartamento
tal como es: muros, puertas y balcón de sample-home.json (la misma casa del simulador de mudanza) y cada mueble en su sitio.
`checked(r)` recibe lo que devuelve pipeline.run y entrega el modelo y las capas listos para drawing.make_pdf.
"""
import json
import os

import numpy as np

from zmc import finish

HOME = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs', 'apps', 'new-cad', 'sample-home.json')
K = 100.0                                                   # px por metro del modelo revisado

# espacio, tipo, x, y (m, centro), ancho, fondo, giro del frente (0 = respaldo arriba)
LOOSE = [
    (1, 'bed', 1.80, 5.965, 1.60, 2.00, 0, dict(tone='cream')), (1, 'nightstand', 0.70, 6.79, 0.45, 0.38, 0, {}), (1, 'nightstand', 2.90, 6.79, 0.45, 0.38, 0, {}),
    (3, 'bed', 7.48, 5.965, 1.00, 2.00, 0, dict(tone='blue')), (3, 'nightstand', 8.28, 6.79, 0.42, 0.38, 0, {}),
    (3, 'desk', 5.93, 6.04, 1.20, 0.50, 90, {}), (3, 'chair', 6.42, 6.02, 0.46, 0.46, -90, {}),
    (4, 'sofa', 8.34, 2.01, 2.20, 0.88, -90, {}), (4, 'tv_unit', 7.60, 3.335, 1.70, 0.38, 0, {}), (4, 'coffee_table', 7.05, 2.00, 0.80, 0.80, 0, dict(round=True)),
    (4, 'armchair', 6.12, 0.74, 0.80, 0.78, 180, {}), (4, 'dining_table', 4.05, 2.00, 1.10, 1.10, 0, dict(round=True)),
    (4, 'chair', 3.50, 2.55, 0.46, 0.46, 45, {}), (4, 'chair', 4.60, 2.55, 0.46, 0.46, -45, {}), (4, 'chair', 3.50, 1.45, 0.46, 0.46, 135, {}), (4, 'chair', 4.60, 1.45, 0.46, 0.46, -135, {}),
    (4, 'stool', 1.70, 1.46, 0.36, 0.36, 0, {}), (4, 'stool', 2.15, 1.46, 0.36, 0.36, 0, {}), (4, 'stool', 2.60, 1.46, 0.36, 0.36, 0, {}),
    (4, 'plant', 5.26, 3.20, 0.46, 0.46, 0, {}), (4, 'plant', 8.48, 0.52, 0.46, 0.46, 0, {}), (2, 'plant', 5.32, 6.75, 0.30, 0.30, 0, {}),
    # aparatos
    (2, 'bathtub', 4.36, 6.615, 1.62, 0.74, 0, {}), (2, 'toilet', 5.19, 5.46, 0.40, 0.70, -90, {}), (2, 'lavatory', 3.73, 5.15, 0.98, 0.50, 90, {}),
    (4, 'cooktop', 1.15, 3.235, 0.60, 0.50, 0, {}), (4, 'sink', 0.50, 2.47, 0.62, 0.44, 90, {}),
    (4, 'fridge', 0.545, 1.67, 0.68, 0.70, 90, {}),
]
FRIDGE_WAS = (0.194, 0.944, 0.889, 1.625)                   # donde la pinta el folleto: dentro del giro de la puerta
CASE = [                                                    # espacio, clase, x0, y0, x1, y1
    (4, 'counter', 0.194, 2.93, 2.306, 3.542), (4, 'counter', 0.194, 2.02, 0.806, 2.93), (4, 'island / bar', 1.403, 1.722, 2.903, 2.375),
    (1, 'closet', 0.222, 3.653, 2.389, 4.25), (3, 'closet', 6.72, 3.653, 8.786, 4.25),
]
DECOR = [
    ('rug', 6.66, 2.00, 2.25, 2.00, 90), ('rug', 1.80, 4.95, 2.30, 1.30, 0), ('rug', 7.20, 4.95, 2.00, 1.20, 0), ('rug', 3.98, 4.17, 0.62, 0.62, 0),
    ('side_table', 6.90, -0.63, 0.56, 0.56, 0), ('stool', 6.33, -0.63, 0.42, 0.42, 0), ('stool', 7.47, -0.63, 0.42, 0.42, 0),
    ('plant', 5.36, -0.85, 0.46, 0.46, 0), ('plant', 8.62, -0.86, 0.46, 0.46, 0),
]


def checked(r):
    h = json.load(open(HOME))
    W, H = h['W'], h['H']
    X, Y = (lambda x: x * K), (lambda y: (H - y) * K)
    mod = dict(r['mod'], m_per_px=1 / K, thickness_px=h['t'] * K, bbox=[0, 0, int(W * K), int(round(H * K))], checked=True)
    mod['walls'] = [('h' if c - a >= d - b else 'v', X(a), Y(d), X(c), Y(b)) for a, b, c, d in h['walls']]
    lab = np.zeros((int(round(H * K)) + 160, int(W * K) + 40), np.int32)
    kinds = {'bed': 'bed', 'bath': 'bath', 'living': 'living', 'balcony': 'patio'}
    old = {q['name']: q for q in r['fin']['rooms'].values()}
    rooms, mod['rooms'], mod['net_px'] = {}, [], {}
    for i, q in enumerate(h['rooms'], 1):
        xs, ys = [X(p[0]) for p in q['poly']], [Y(p[1]) for p in q['poly']]
        x0, y0, x1, y1 = (int(round(v)) for v in (min(xs), min(ys), max(xs), max(ys)))
        lab[y0:y1, x0:x1] = i
        name = 'BATHROOM' if q['name'] == 'BATH' else q['name']
        area = (x1 - x0) * (y1 - y0) / K ** 2
        rooms[i] = dict(id=i, label=i, name=name, type=kinds[q['type']], floor=q['floor'], floor_dir='h', area=area, bbox=(x0, y0, x1 - x0, y1 - y0),
                        cx=(x0 + x1) / 2, cy=(y0 + y1) / 2, zones=[], deck=q['type'] == 'balcony', open_kitchen=bool(old.get(name, {}).get('open_kitchen')))
        if q['type'] == 'living':
            rooms[i].update(open_kitchen=True, zones=[('LIVING / DINING', X(5.1), Y(0.7)), ('KITCHEN', X(1.5), Y(2.65))])
        mod['rooms'].append(dict(id=i, area_px=(x1 - x0) * (y1 - y0), cx=(x0 + x1) / 2, cy=(y0 + y1) / 2))
        mod['net_px'][i] = (x1 - x0) * (y1 - y0)
    mod['room_labels'] = lab

    def at(x, y):
        v = int(lab[min(lab.shape[0] - 1, max(0, int(Y(y)))), min(lab.shape[1] - 1, max(0, int(X(x))))]) if -0.02 < x < W and y < H else 0
        return v or None
    mod['openings'] = []
    for o in h['ops']:
        a, b, c, d = o['b']
        hz = o['o'] == 'h'
        mx, my = (a + c) / 2, (b + d) / 2
        sides = [at(mx, d + 0.2), at(mx, b - 0.2)] if hz else [at(a - 0.3, my), at(c + 0.3, my)]
        q = dict(kind=o['k'], orient=o['o'], x0=X(a), y0=Y(d), x1=X(c), y1=Y(b), rooms=sides, weak=False, marked=True)
        if o.get('s'):
            q['style'] = o['s']
        mod['openings'].append(q)
    finish.doors(mod, rooms)
    for o, q in zip(h['ops'], mod['openings']):
        if 'sd' in o:
            hz = o['o'] == 'h'
            q['side'] = -1 if o['sd'] == (1 if hz else -1) else 1
            q['hinge'] = int(o['hg'] != 0) if hz else int(o['hg'] == 0)
        if o.get('e'):
            q.update(entry=True, out=-1)

    def item(rid, typ, x, y, w, d, ang, extra):
        return dict(extra, type=typ, cx=X(x), cy=Y(y), w=w, d=d, ang=float(ang), room=rid, src='model')
    px = lambda b: (X(b[0]), Y(b[3]), X(b[2]), Y(b[1]))
    items = [item(*q) for q in LOOSE]
    fridge = next(q for q in items if q['type'] == 'fridge')
    fridge['moved'] = px(FRIDGE_WAS)
    ent = next(q for q in h['ops'] if q.get('e'))['b']
    wid = ent[3] - ent[1]
    living = next(i for i, q in rooms.items() if q['type'] == 'living')
    mod['move_in'] = dict(op=px(ent), width=wid, zone=px((ent[2], ent[1], ent[2] + wid, ent[3])), blocked=0.5, room=living,
                          ev_box=px(FRIDGE_WAS), moved=[dict(type='fridge', old=px(FRIDGE_WAS), placed=True, cut=True)])
    objs = [dict(kind='casework', casework=k, room=i, x0=X(a), y0=Y(d), x1=X(c), y1=Y(b), w_m=c - a, h_m=d - b) for i, k, a, b, c, d in CASE]
    decor = [item(5 if q[2] < 0 else 0, *q, {}) for q in DECOR]
    return mod, dict(objects=objs, rooms=rooms, electrical=finish.electrical(mod, objs, rooms), items=items, decor=decor)
