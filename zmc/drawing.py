"""Modelo vectorial -> juego de planos PDF (A3 horizontal), solo reglas.

v0.5 (beta simplificada): siete láminas pensadas para cotizar.
G-001 portada e índice · A-101 planta (función y área aproximada de cada espacio en letra grande) ·
A-102 cantidades: piso, cielo, muros netos de vanos, guardaescobas, cuadro de puertas y ventanas ·
A-103 acabados de piso · A-104 muros y cielos · A-105 eléctrico esquemático.
Muebles, aparatos, mesones y clósets no se dibujan (SHOW_OBJECTS = False) hasta que su lectura sea fiable.
"""
import datetime
import math
import numpy as np
from reportlab.lib.pagesizes import A3, landscape
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

from . import layout as L
from . import illustrate
from .layout import F, FB, PAGE_W, PAGE_H, FRAME, TB_W, NOTE, ACC

SCALES = [20, 25, 50, 75, 100, 125, 150, 200]

# v0.5: muebles, aparatos, mesones y clósets se leían con demasiados errores (ropas confundida con baño,
# aparatos de cocina mal ubicados). Se apagan en todas las láminas hasta que la detección mejore.
SHOW_OBJECTS = False
# alturas supuestas para las cantidades de muros y cielos (m)
CLEAR_H, DOOR_H, WIN_H = 2.45, 2.10, 1.20


def _cluster(vals, tol):
    vals = sorted(vals)
    out, cur = [], [vals[0]] if vals else []
    for v in vals[1:]:
        if v - cur[-1] <= tol:
            cur.append(v)
        else:
            out.append(float(np.mean(cur))); cur = [v]
    if cur:
        out.append(float(np.mean(cur)))
    return out


class Plan:
    """Convierte el modelo en metros (origen abajo-izquierda de la huella)."""

    def __init__(self, model, fin=None):
        self.m = model
        self.fin = fin
        s = model['m_per_px']
        x0, y0, x1, y1 = model['bbox']
        self.s, self.x0, self.y1 = s, x0, y1
        self.W, self.H = (x1 - x0) * s, (y1 - y0) * s
        self.walls = [(o, self.X(a), self.Y(d), self.X(c), self.Y(b)) for o, a, b, c, d in model['walls']]
        self.ops = []
        for k, op in enumerate(sorted(model['openings'], key=lambda o: (o['kind'], o['y0'], o['x0']))):
            r = dict(op)
            r.update(X0=self.X(op['x0']), Y0=self.Y(op['y1']), X1=self.X(op['x1']), Y1=self.Y(op['y0']))
            r['width'] = (r['X1'] - r['X0']) if op['orient'] == 'h' else (r['Y1'] - r['Y0'])
            self.ops.append(r)
        # vanos imposibles a escala real: se descartan
        self.ops = [o for o in self.ops if o['width'] >= (0.55 if o['kind'] == 'door' else 0.45)
                    and o['width'] <= ((4.5 if o.get('style') == 'sliding' else 2.8) if o['kind'] == 'door' else 8.5)]
        d = [o for o in self.ops if o['kind'] == 'door']
        w = [o for o in self.ops if o['kind'] == 'window']
        for i, o in enumerate(d):
            o['tag'] = f'D-{i + 1:02d}'
        for i, o in enumerate(w):
            o['tag'] = f'W-{i + 1:02d}'
        net = model.get('net_px') or {}
        self.rooms = [dict(id=r['id'], area=net.get(r['id'], r['area_px']) * s * s, X=self.X(r['cx']), Y=self.Y(r['cy']))
                      for r in model['rooms']]
        self.t = model['thickness_px'] * s
        self.objs, self.elec, self.contours, self.items = [], [], {}, []
        self.decor = [dict(it, X=self.X(it['cx']), Y=self.Y(it['cy'])) for it in (fin or {}).get('decor', [])]   # tapetes y lo del balcón: se ven, pero no se mudan ni se cuentan
        if fin:
            import cv2
            for o in fin['objects']:
                q = dict(o); q.update(X0=self.X(o['x0']), Y0=self.Y(o['y1']), X1=self.X(o['x1']), Y1=self.Y(o['y0']))
                self.objs.append(q)
            self.elec = [dict(p, X=self.X(p['x']), Y=self.Y(p['y'])) for p in fin['electrical']]
            self.items = [dict(it, X=self.X(it['cx']), Y=self.Y(it['cy'])) for it in fin.get('items', [])]
            lab = model['room_labels']
            for r in self.rooms:
                info = fin['rooms'].get(r['id'], {})
                r['zones'] = [(n, self.X(zx), self.Y(zy)) for n, zx, zy in info.get('zones', [])]
                r['exterior'] = info.get('type') == 'patio'
                r['deck'] = info.get('deck', False)
                r.update(name=info.get('name', f"S-{r['id']:02d}"), type=info.get('type', ''),
                         floor=info.get('floor', ''), floor_dir=info.get('floor_dir', 'h'), open_kitchen=info.get('open_kitchen', False))
                cs, _ = cv2.findContours((lab == info.get('label', -1)).astype('uint8'), cv2.RETR_EXTERNAL,
                                         cv2.CHAIN_APPROX_SIMPLE)
                if cs:
                    cnt = cv2.approxPolyDP(max(cs, key=cv2.contourArea), 1.5, True)[:, 0, :]
                    self.contours[r['id']] = [(self.X(px), self.Y(py)) for px, py in cnt]
        mi = model.get('move_in')
        self.move_in = None
        if fin and mi:
            def bx(b):
                return (self.X(b[0]), self.Y(b[3]), self.X(b[2]), self.Y(b[1]))
            self.move_in = dict(mi, zone=bx(mi['zone']), op=bx(mi['op']), ev_box=bx(mi['ev_box']) if mi.get('ev_box') else None,
                                moved=[dict(m, old=bx(m['old'])) for m in mi.get('moved', [])])
            for it in self.items:
                if it.get('moved') is not None:
                    it['moved_m'] = bx(it['moved'])
        # ejes: líneas centrales de muros largos
        vx = [(a + c) / 2 for o, a, b, c, d in self.walls if (d - b) > 1.8 and (c - a) < 3 * self.t]
        hy = [(b + d) / 2 for o, a, b, c, d in self.walls if (c - a) > 1.8 and (d - b) < 3 * self.t]
        self.ax_x = _cluster(vx, 0.6) if vx else [0, self.W]
        self.ax_y = _cluster(hy, 0.6) if hy else [0, self.H]

    def X(self, px):
        return (px - self.x0) * self.s

    def Y(self, py):
        return (self.y1 - py) * self.s


def _frame(c, title, number, meta, scale_txt):
    """Marco ISO 5457 con zonas y columna de rótulo (layout.py). Devuelve la x de la columna."""
    return L.frame(c, title, number, meta, scale_txt)


def quantities(P):
    """Cantidades para cotizar, por espacio (v0.5).
    Piso = área neta; cielo = piso (cielo plano supuesto); perímetro = contorno del espacio a cara interior de muro;
    muros = perímetro × altura libre, menos los vanos de ese espacio (puertas × 2,10 m, ventanas × 1,20 m);
    cada cara de un muro divisorio se cuenta en el espacio al que mira. Guardaescoba = perímetro − anchos de puertas."""
    if getattr(P, '_q', None) is not None:
        return P._q
    rooms = {}
    for r in P.rooms:
        per = _perimeter(P.contours.get(r['id']))
        rooms[r['id']] = dict(id=r['id'], name=r.get('name', f"S-{r['id']:02d}"), exterior=bool(r.get('exterior')),
                              floor=r['area'], ceiling=0.0 if r.get('exterior') else r['area'], perim=per,
                              gross=0.0 if r.get('exterior') else per * CLEAR_H, open=0.0, doors_w=0.0, ops=[])
    for o in P.ops:
        h = DOOR_H if o['kind'] == 'door' else WIN_H
        o['height'] = h
        o['area'] = o['width'] * h
        sides = [rid for rid in (o.get('rooms') or []) if rid in rooms]
        o['between'] = sides
        for rid in set(sides):
            q = rooms[rid]
            q['ops'].append(o['tag'])
            if not q['exterior']:
                q['open'] += o['area']
            if o['kind'] == 'door':
                q['doors_w'] += o['width']
    for q in rooms.values():
        q['net'] = max(0.0, q['gross'] - q['open']) if not q['exterior'] else 0.0
        q['skirting'] = max(0.0, q['perim'] - q['doors_w']) if not q['exterior'] else 0.0
    inter = [q for q in rooms.values() if not q['exterior']]
    tot = dict(floor=sum(q['floor'] for q in inter), ceiling=sum(q['ceiling'] for q in inter),
               perim=sum(q['perim'] for q in inter), gross=sum(q['gross'] for q in inter),
               open=sum(q['open'] for q in inter), net=sum(q['net'] for q in inter),
               skirting=sum(q['skirting'] for q in inter),
               ext=sum(q['floor'] for q in rooms.values() if q['exterior']),
               doors=[o for o in P.ops if o['kind'] == 'door'], windows=[o for o in P.ops if o['kind'] == 'window'])
    tot['door_area'] = sum(o['area'] for o in tot['doors'])
    tot['window_area'] = sum(o['area'] for o in tot['windows'])
    P._q = dict(rooms=rooms, tot=tot)
    return P._q


def quantities_json(P):
    """Cantidades del juego de planos en forma simple (para comparar con una cotización): totales y por espacio,
    en metros. Mismos supuestos que la A-102 (altura libre, puertas, ventanas)."""
    q = quantities(P)
    t = q['tot']
    r2 = lambda v: round(float(v), 2)
    rooms = [dict(name=str(x['name']), type=str(next((r.get('type') for r in P.rooms if r['id'] == x['id']), '') or ''),
                  exterior=x['exterior'], floor=r2(x['floor']), ceiling=r2(x['ceiling']), perim=r2(x['perim']),
                  walls=r2(x['net']), skirting=r2(x['skirting']),
                  doors=sum(1 for o in P.ops if o['kind'] == 'door' and o['tag'] in x['ops']),
                  windows=sum(1 for o in P.ops if o['kind'] == 'window' and o['tag'] in x['ops'])) for x in q['rooms'].values()]
    return dict(height=CLEAR_H, door_h=DOOR_H, win_h=WIN_H, floor=r2(t['floor']), ceiling=r2(t['ceiling']),
                walls=r2(t['net']), walls_gross=r2(t['gross']), skirting=r2(t['skirting']), exterior=r2(t['ext']),
                doors=len(t['doors']), doors_w=[r2(o['width']) for o in t['doors']], door_area=r2(t['door_area']),
                windows=len(t['windows']), windows_w=[r2(o['width']) for o in t['windows']], window_area=r2(t['window_area']),
                rooms=rooms)


def _casework_item(P, o):
    """Un mesón, isla o clóset como pieza: ancho a lo largo, respaldo contra el muro más cercano y frente hacia el espacio."""
    w, d = o['X1'] - o['X0'], o['Y1'] - o['Y0']
    X, Y = (o['X0'] + o['X1']) / 2, (o['Y0'] + o['Y1']) / 2
    poly = P.contours.get(o.get('room'))
    mx, my = X, Y
    if poly:
        xs, ys = [p[0] for p in poly], [p[1] for p in poly]
        mx, my = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    ang = (0.0 if Y >= my else 180.0) if w >= d else (-90.0 if X >= mx else 90.0)
    typ = {'closet': 'wardrobe', 'counter': 'counter', 'vanity': 'counter'}.get(o.get('casework'), 'island')
    return dict(type=typ, X=X, Y=Y, w=max(w, d), d=min(w, d), ang=ang)


def scene_json(P):
    """Escena 3D del plano (v0.8), en metros, origen abajo-izquierda: muros (rectángulos), vanos (puertas,
    ventanas y huecos chicos que se rellenan), espacios con su contorno, tipo y piso leído del folleto.
    Mismas alturas supuestas que las láminas. La usa el recorrido 3D del sitio (web/view3d.js)."""
    r3 = lambda v: round(float(v), 3)
    m = P.m
    ops = []
    for op in m['openings']:
        X0, Y0, X1, Y1 = P.X(op['x0']), P.Y(op['y1']), P.X(op['x1']), P.Y(op['y0'])
        w = (X1 - X0) if op['orient'] == 'h' else (Y1 - Y0)
        mine = next((o for o in P.ops if o.get('x0') == op['x0'] and o.get('y0') == op['y0'] and o['kind'] == op['kind']), None)
        kind = op['kind'] if mine else 'gap'
        if kind == 'door' and w > 2.8 and (mine or {}).get('style') != 'sliding':
            kind = 'window'
        d = dict(k=kind, o=op['orient'], b=[r3(X0), r3(Y0), r3(X1), r3(Y1)])
        if kind == 'door' and mine:           # for «will my furniture fit?»: the front door and doors that are not swing leaves
            if mine.get('entry'):
                d['e'] = 1
            if mine.get('style'):
                d['s'] = str(mine['style'])
            if 'side' in mine:                   # for the move-in simulator, in plan axes (Y up): sd side of the open leaf, hg end of its hinge
                h = op['orient'] == 'h'
                d['sd'] = (1 if mine['side'] < 0 else -1) * (1 if h else -1)
                d['hg'] = int(mine.get('hinge', 0) == 0) if not h else int(mine.get('hinge', 0) != 0)
        ops.append(d)
    rooms = []
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly:
            continue
        rooms.append(dict(name=str(r.get('name', '')), type=str(r.get('type', '')), floor=str(r.get('floor', '') or ''),
                          ext=bool(r.get('exterior')), area=r3(r['area']), c=[r3(r['X']), r3(r['Y'])],
                          poly=[[r3(x), r3(y)] for x, y in poly]))
    furn = [dict(k=str(it['type']), x=r3(it['X']), y=r3(it['Y']), w=r3(it.get('w') or 0.5), d=r3(it.get('d') or 0.5),
                 a=r3(it.get('ang') or 0), h=TALL.get(it['type'])) for it in (P.items or []) if it.get('type')]
    for it in P.decor:
        furn.append(dict(k=str(it['type']), x=r3(it['X']), y=r3(it['Y']), w=r3(it['w']), d=r3(it['d']), a=r3(it.get('ang') or 0), h=None, deco=1))
    for o in P.objs:                          # clósets: con su frente hacia el espacio
        if o['kind'] == 'casework' and o.get('casework') == 'closet':
            q = _casework_item(P, o)
            furn.append(dict(k='wardrobe', x=r3(q['X']), y=r3(q['Y']), w=r3(q['w']), d=r3(q['d']), a=r3(q['ang']), h=2.2))
    for o in P.objs:                          # mesones e isla: son parte de la casa, no de la mudanza
        if o['kind'] == 'casework' and o.get('casework') in ('counter', 'island / bar'):
            w, d = o['X1'] - o['X0'], o['Y1'] - o['Y0']
            furn.append(dict(k='counter', x=r3((o['X0'] + o['X1']) / 2), y=r3((o['Y0'] + o['Y1']) / 2), w=r3(max(w, d)), d=r3(min(w, d)),
                             a=r3(_casework_item(P, o)['ang']), h=0.9, **({'isle': 1} if o['casework'] != 'counter' else {})))
    return dict(v=1, W=r3(P.W), H=r3(P.H), t=r3(P.t), h=CLEAR_H, door_h=DOOR_H, win_h=WIN_H, sill=0.9,
                walls=[[r3(a), r3(b), r3(c), r3(e)] for o, a, b, c, e in P.walls], ops=ops, rooms=rooms, furn=furn)


def plan_layout(P, comp=True):
    """Escala normalizada más grande que cabe y sitio para un panel de datos al lado o debajo."""
    dx0, dy0, dx1, dy1 = L.drawing_area()
    DW, DH = dx1 - dx0, dy1 - dy0
    left, right, top, bottom, pad = 1.75, 1.0, 1.75, 1.0, 8 * mm
    for sc in SCALES:
        k = 1000 / sc * mm
        wpt = (P.W + left + right) * k + 2 * pad
        hpt = (P.H + top + bottom) * k + 2 * pad
        if wpt <= DW and hpt <= DH:
            break
    lw, lh = DW - wpt, DH - hpt
    out = dict(scale=sc, k=k, comp=None)
    if comp and lw >= 58 * mm:
        cw = min(lw - 6 * mm, 96 * mm)
        out['comp'] = (dx1 - cw, dy0 + 2 * mm, cw, DH - 4 * mm)
        out['ox'] = dx0 + pad + left * k + max(0, (lw - cw - 6 * mm) / 2)
        out['oy'] = dy0 + pad + bottom * k + lh / 2
    else:
        out['ox'] = dx0 + pad + left * k + lw / 2
        out['oy'] = dy0 + pad + bottom * k + lh / 2
    return out


def _dim(c, p0, p1, off, txt, horizontal, k):
    """Cota con líneas de referencia y marcas oblicuas. p en puntos de página."""
    c.setLineWidth(0.25)
    if horizontal:
        y = off
        c.line(p0[0], p0[1], p0[0], y - 1.5 * mm * np.sign(y - p0[1]))
        c.line(p1[0], p1[1], p1[0], y - 1.5 * mm * np.sign(y - p1[1]))
        c.line(p0[0] - 1.5 * mm, y, p1[0] + 1.5 * mm, y)
        for x in (p0[0], p1[0]):
            c.setLineWidth(0.5); c.line(x - 1 * mm, y - 1 * mm, x + 1 * mm, y + 1 * mm); c.setLineWidth(0.25)
        if p1[0] - p0[0] > 7 * mm:
            c.setFont(F, 6.5); c.drawCentredString((p0[0] + p1[0]) / 2, y + 1 * mm, txt)
    else:
        x = off
        c.line(p0[0], p0[1], x + 1.5 * mm * np.sign(p0[0] - x) * -1, p0[1])
        c.line(p1[0], p1[1], x + 1.5 * mm * np.sign(p1[0] - x) * -1, p1[1])
        c.line(x, p0[1] - 1.5 * mm, x, p1[1] + 1.5 * mm)
        for y in (p0[1], p1[1]):
            c.setLineWidth(0.5); c.line(x - 1 * mm, y - 1 * mm, x + 1 * mm, y + 1 * mm); c.setLineWidth(0.25)
        if p1[1] - p0[1] > 7 * mm:
            c.saveState(); c.translate(x - 1 * mm, (p0[1] + p1[1]) / 2); c.rotate(90)
            c.setFont(F, 6.5); c.drawCentredString(0, 0, txt); c.restoreState()


def _plan_body(c, P, T, k, mode='plan', cuts=None, tags=True, only=None):
    """Muros, vanos, capas de la versión acabada y rótulos de espacio (sin ejes ni cotas)."""
    if mode in ('furniture', 'movein') and P.fin:
        illustrate.floors(c, P, T, k)
        illustrate.wall_shadows(c, P, T, k)
    if mode == 'walls' and P.fin:
        _ceiling_tints(c, P, T)
    art = mode in ('furniture', 'movein') and P.fin
    # muros (poché)
    c.setFillGray(0.2); c.setStrokeGray(0); c.setLineWidth(0.5)
    for o, a, b, cc, d in P.walls:
        p, q = T(a, b), T(cc, d)
        c.rect(p[0], p[1], q[0] - p[0], q[1] - p[1], stroke=0, fill=1)
    c.setFillGray(0)
    for r in P.rooms if P.fin else ():      # baranda del balcón o patio
        if r.get('exterior') and P.contours.get(r['id']):
            c.setStrokeGray(0.35); c.setLineWidth(0.8); c.drawPath(_poly_path(c, T, P.contours[r['id']]), stroke=1, fill=0); c.setStrokeGray(0)
    # vanos
    for op in P.ops:
        p, q = T(op['X0'], op['Y0']), T(op['X1'], op['Y1'])
        c.setFillGray(1)
        if art:                          # vidrio claro en las ventanas y umbral en las puertas
            c.setFillColorRGB(*((0.80, 0.89, 0.95) if op['kind'] == 'window' or op.get('style') == 'sliding' else (0.80, 0.72, 0.62)))
        c.rect(p[0], p[1], q[0] - p[0], q[1] - p[1], stroke=0, fill=1); c.setFillGray(0)
        c.setLineWidth(0.18)
        if op['kind'] == 'window':
            if op['orient'] == 'h':
                for f in (0, 0.5, 1):
                    yy = p[1] + f * (q[1] - p[1]); c.line(p[0], yy, q[0], yy)
                c.line(p[0], p[1], p[0], q[1]); c.line(q[0], p[1], q[0], q[1])
            else:
                for f in (0, 0.5, 1):
                    xx = p[0] + f * (q[0] - p[0]); c.line(xx, p[1], xx, q[1])
                c.line(p[0], p[1], q[0], p[1]); c.line(p[0], q[1], q[0], q[1])
        elif op.get('style') == 'opening':  # paso sin puerta: solo las jambas
            c.setLineWidth(0.18)
            if op['orient'] == 'h':
                c.line(p[0], p[1], p[0], q[1]); c.line(q[0], p[1], q[0], q[1])
            else:
                c.line(p[0], p[1], q[0], p[1]); c.line(p[0], q[1], q[0], q[1])
        elif op.get('style') == 'sliding':  # corrediza: dos hojas traslapadas
            c.setLineWidth(0.35)
            if op['orient'] == 'h':
                th = q[1] - p[1]; mid = (p[0] + q[0]) / 2; ov = 0.06 * (q[0] - p[0])
                c.line(p[0], p[1] + 0.3 * th, mid + ov, p[1] + 0.3 * th); c.line(mid - ov, p[1] + 0.7 * th, q[0], p[1] + 0.7 * th)
                c.setLineWidth(0.18); c.line(p[0], p[1], p[0], q[1]); c.line(q[0], p[1], q[0], q[1])
            else:
                th = q[0] - p[0]; mid = (p[1] + q[1]) / 2; ov = 0.06 * (q[1] - p[1])
                c.line(p[0] + 0.3 * th, p[1], p[0] + 0.3 * th, mid + ov); c.line(p[0] + 0.7 * th, mid - ov, p[0] + 0.7 * th, q[1])
                c.setLineWidth(0.18); c.line(p[0], p[1], q[0], p[1]); c.line(p[0], q[1], q[0], q[1])
        elif 'side' in op:  # v5: hoja hacia el lado y con la bisagra que se leyeron de la imagen
            up = op['side'] < 0                     # en la imagen «arriba/izquierda» = -1
            if op['orient'] == 'h':
                r = q[0] - p[0]; left = op.get('hinge', 0) == 0
                hx = p[0] if left else q[0]; hy = q[1] if up else p[1]
                c.setLineWidth(0.35); c.line(hx, hy, hx, hy + (r if up else -r))
                a0 = (0 if left else 90) if up else (270 if left else 180)
            else:
                r = q[1] - p[1]; top = op.get('hinge', 0) == 0; lf = up
                hy = q[1] if top else p[1]; hx = p[0] if lf else q[0]
                c.setLineWidth(0.35); c.line(hx, hy, hx + (-r if lf else r), hy)
                a0 = (180 if lf else 270) if top else (90 if lf else 0)
            c.setLineWidth(0.13); c.setDash(2, 1); c.arc(hx - r, hy - r, hx + r, hy + r, a0, 90); c.setDash()
            if op.get('entry'):
                c.setFont(FB, 5.5)
                ex = (p[0] + q[0]) / 2; ey = (p[1] + q[1]) / 2
                out = op.get('out', 1)
                if op['orient'] == 'h':
                    c.drawCentredString(ex, ey + (-6.5 * mm if out > 0 else 5 * mm), 'ENTRY')
                else:
                    c.drawString(ex + 2.5 * mm, ey - 0.8 * mm, 'ENTRY') if out > 0 else c.drawRightString(ex - 2.5 * mm, ey - 0.8 * mm, 'ENTRY')
        else:  # hoja + arco a 90°
            if op['orient'] == 'h':
                r = q[0] - p[0]; hx, hy = p[0], q[1]
                c.setLineWidth(0.35); c.line(hx, hy, hx, hy + r)
                c.setLineWidth(0.13); c.setDash(2, 1); c.arc(hx - r, hy - r, hx + r, hy + r, 0, 90); c.setDash()
            else:
                r = q[1] - p[1]; hx, hy = q[0], p[1]
                c.setLineWidth(0.35); c.line(hx, hy, hx + r, hy)
                c.setLineWidth(0.13); c.setDash(2, 1); c.arc(hx - r, hy - r, hx + r, hy + r, 0, 90); c.setDash()
        c.setFont(F, 5)
        mx, my = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        c.drawCentredString(mx, my + (3 * mm if op['orient'] == 'h' else 0) - 1 * mm, op['tag'])
    # capas de la versión acabada
    if P.fin:
        if mode == 'finishes':
            _floors(c, P, T, k)
        if mode == 'walls':
            _wall_faces(c, P, T)
        checked = mode == 'plan' and P.m.get('checked')      # lectura revisada a mano: la planta también lleva aparatos y mesones
        if SHOW_OBJECTS or mode == 'movein' or checked:
            _objects(c, P, T, k, light=(mode not in ('plan', 'furniture', 'movein')) or checked, furniture=False,
                     style='color' if mode in ('furniture', 'movein') else 'line')
        if mode == 'movein':
            _move_in_marks(c, P, T, k)
        if mode == 'electrical':
            _electrical(c, P, T, k)
    if cuts and mode == 'plan' and SHOW_OBJECTS:
        from . import sections
        sections.draw_cut_marks(c, P, T, cuts, F, FB)
    if tags:
        _art_tags(c, P, T, k) if art or (mode == 'plan' and P.m.get('checked') and only is None) else _room_tags(c, P, T, k, mode, only)


def _approx(a):
    return f"≈ {a:.1f} m²"


def _tag_lines(P, r, mode, main=True):
    """Renglones del rótulo de un espacio: función en grande y, debajo, el área aproximada (y lo de cada lámina)."""
    q = quantities(P)['rooms'].get(r['id'], {})
    if not main:
        return []
    if mode == 'finishes' and r.get('floor'):
        return [(FLOOR_CODE.get(r['floor'], '') + '   ' + _approx(r['area']), F, 0.7, 0.2)]
    if mode == 'walls' and not r.get('exterior'):
        return [('CEILING ' + _approx(q.get('ceiling', 0)), F, 0.62, 0.2),
                ('WALLS ' + _approx(q.get('net', 0)), FB, 0.62, 0.05)]
    return [(_approx(r['area']), F, 0.72, 0.2)]


def _free_spot(c, P, T, k, r, lines, at, reach, taken):
    """Sitio del rótulo sobre la planta ilustrada: el más despejado de muebles cerca del centro del espacio."""
    poly = P.contours.get(r['id'])
    if not poly:
        return at
    bw = max(c.stringWidth(t, f, z) for t, f, z, _ in lines) / k + 0.12
    bh = sum(z * 1.2 for _, _, z, _ in lines) / k + 0.06
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    boxes = []
    for it in P.items + [_casework_item(P, o) for o in P.objs if o['kind'] == 'casework'] + [q for q in P.decor if q['type'] != 'rug']:
        a = math.radians(it['ang']); w = abs(it['w'] * math.cos(a)) + abs(it['d'] * math.sin(a)); d = abs(it['w'] * math.sin(a)) + abs(it['d'] * math.cos(a))
        boxes.append((it['X'] - w / 2, it['Y'] - d / 2, it['X'] + w / 2, it['Y'] + d / 2, 1.0))
    for op in P.ops:                          # el giro de las puertas también se deja ver
        if op['kind'] == 'door' and op.get('style') != 'sliding':
            w = op['width']; boxes.append((op['X0'] - (0 if op['orient'] == 'h' else w), op['Y0'] - (w if op['orient'] == 'h' else 0),
                                           op['X1'] + (0 if op['orient'] == 'h' else w), op['Y1'] + (w if op['orient'] == 'h' else 0), 0.7))
    boxes += [q + (3.0,) for q in taken]
    best, bv = at, 1e9
    nx, ny = 40, 40
    for i in range(nx + 1):
        for j in range(ny + 1):
            x = min(xs) + bw / 2 + (max(xs) - min(xs) - bw) * i / nx; y = min(ys) + bh / 2 + (max(ys) - min(ys) - bh) * j / ny
            far = math.hypot(x - at[0], y - at[1])
            if far > reach:
                continue
            q = (x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2)
            v = sum(m * max(0, min(q[2], b[2]) - max(q[0], b[0])) * max(0, min(q[3], b[3]) - max(q[1], b[1])) for *b, m in boxes) / (bw * bh) + 0.05 * far
            if v < bv:
                best, bv = (x, y), v
    taken.append((best[0] - bw / 2, best[1] - bh / 2, best[0] + bw / 2, best[1] + bh / 2))
    return best


def _art_tags(c, P, T, k):
    """Rótulos de la planta ilustrada: sin caja, con un halo claro, donde no tapan muebles."""
    taken = []
    for r in P.rooms:
        nm = r.get('name', f"S-{r['id']:02d}")
        zones = r.get('zones') or []
        main = max(zones, key=lambda z: 'LIVING' in z[0]) if zones else None
        for z in zones or [None]:
            lines = [(z[0] if z else nm, FB, 7.6, 0.10)]
            if z is main:
                lines.append((_approx(r['area']), F, 6.2, 0.22))
            at = (z[1], z[2]) if z else (r['X'], r['Y'])
            x, y = T(*_free_spot(c, P, T, k, r, lines, at, 1.5 if z else 9, taken))
            yy = y + sum(q[2] * 1.2 for q in lines) / 2
            for t, f, size, g in lines:
                yy -= size * 1.2
                for halo in (True, False):
                    o = c.beginText(x - c.stringWidth(t, f, size) / 2, yy + 0.24 * size); o.setFont(f, size)
                    o.setTextRenderMode(1 if halo else 0)
                    c.saveState(); c.setLineJoin(1); c.setLineWidth(2.4); c.setStrokeColorRGB(1, 1, 1); c.setStrokeAlpha(0.82); c.setFillGray(g)
                    o.textOut(t); o.setTextRenderMode(0); c.drawText(o); c.restoreState()


def _room_tags(c, P, T, k, mode, only=None):
    """v0.5: la función de cada espacio en letra grande (hasta 13 pt, ajustada al espacio) y su área aproximada."""
    def box_of(r):
        poly = P.contours.get(r['id'])
        if poly:
            xs = [p_[0] for p_ in poly]; ys = [p_[1] for p_ in poly]
            return (max(xs) - min(xs)) * k, (max(ys) - min(ys)) * k
        return 3.0 * k, 3.0 * k

    def fit(lines, w, h, smax=13.0):
        tw = max(c.stringWidth(t, f, 1.0) * rel for t, f, rel, _ in lines)
        th = sum(rel for _, _, rel, _ in lines) * 1.22
        return min(smax, 0.86 * w / max(tw, 1e-6), 0.82 * h / max(th, 1e-6))

    def draw(px, py, lines, w, h):
        s_ = fit(lines, w, h)
        rot = False
        if s_ < 8 and h > 1.4 * w:            # espacio largo y angosto: rótulo vertical si así cabe más grande
            s2 = fit(lines, h, w)
            if s2 > s_ + 0.5:
                s_, rot = s2, True
        s_ = max(s_, 5.5)
        sizes = [max(5.2, s_ * rel) for _, _, rel, _ in lines]
        hts = [z * 1.22 for z in sizes]
        tot_h = sum(hts)
        bw = max(c.stringWidth(t, f, z) for (t, f, _, _), z in zip(lines, sizes)) + 2.4 * mm
        c.saveState(); c.translate(px, py)
        if rot:
            c.rotate(90)
        c.setFillGray(1); c.rect(-bw / 2, -tot_h / 2 - 0.6 * mm, bw, tot_h + 1.2 * mm, stroke=0, fill=1)
        yy = tot_h / 2
        for (t, f, _, g), z, hh in zip(lines, sizes, hts):
            yy -= hh
            c.setFillGray(g); c.setFont(f, z); c.drawCentredString(0, yy + 0.24 * z, t)
        c.restoreState()

    for r in P.rooms:
        if only is not None and r['id'] not in only:
            continue
        nm = r.get('name', f"S-{r['id']:02d}")
        w, h = box_of(r)
        zones = r.get('zones') or []
        if zones:                       # espacio abierto: un rótulo por zona y el área total en la zona principal
            main = max(zones, key=lambda z: 'LIVING' in z[0])
            for z in zones:
                others = [o for o in zones if o is not z]
                zw, zh = w, h
                for o in others:
                    dx, dy = abs(o[1] - z[1]) * k, abs(o[2] - z[2]) * k
                    if dx >= dy:
                        zw = min(zw, 1.0 * dx)
                    else:
                        zh = min(zh, 1.0 * dy)
                lines = [(z[0], FB, 1.0, 0.0)] + _tag_lines(P, r, mode, main=z is main)
                if z is main and mode not in ('walls',):
                    lines[-1] = (lines[-1][0] + ' (open plan)',) + lines[-1][1:]
                px, py = T(z[1], z[2])
                draw(px, py, lines, zw, zh)
        else:
            px, py = T(r['X'], r['Y'])
            draw(px, py, [(nm, FB, 1.0, 0.0)] + _tag_lines(P, r, mode), w, h)


def sheet_plan(c, P, meta, mode='plan', title='FLOOR PLAN', number='A-101', cuts=None):
    x0, y0, x1, y1 = FRAME
    lay = meta.get('plan_layout') or plan_layout(P)
    scale, k, ox, oy = lay['scale'], lay['k'], lay['ox'], lay['oy']
    pan, comp = PANELS.get(mode), COMP.get(mode)
    if lay.get('comp') is None and pan and comp:
        def both(c_, x_, y_, w_, h_):
            y2 = pan(c_, x_, y_, w_, h_) or y_
            rest = h_ - (y_ - y2) - 7 * mm
            if rest > 28 * mm:
                comp(c_, P, x_, y2 - 7 * mm, w_, rest)
        meta['panel'] = both
    else:
        meta['panel'] = pan
    meta['keyplan'] = None
    tb = _frame(c, title, number, meta, f'1:{scale}')

    def T(x, y):
        return ox + x * k, oy + y * k

    # ejes
    c.setDash([6, 2, 1, 2], 0); c.setLineWidth(0.18); c.setStrokeGray(0.45)
    labels_x = [str(i + 1) for i in range(len(P.ax_x))]
    labels_y = [chr(65 + i) for i in range(len(P.ax_y))]
    for x, lb in zip(P.ax_x, labels_x):
        a = T(x, -0.6); b = T(x, P.H + 1.6)
        c.line(a[0], a[1], b[0], b[1])
    for y, lb in zip(P.ax_y, labels_y):
        a = T(-1.6, y); b = T(P.W + 0.6, y)
        c.line(a[0], a[1], b[0], b[1])
    c.setDash(); c.setStrokeGray(0)
    for x, lb in zip(P.ax_x, labels_x):
        px, py = T(x, P.H + 1.6)
        c.circle(px, py + 3.5 * mm, 3.5 * mm); c.setFont(F, 8); c.drawCentredString(px, py + 2.6 * mm, lb)
    for y, lb in zip(P.ax_y, labels_y):
        px, py = T(-1.6, y)
        c.circle(px - 3.5 * mm, py, 3.5 * mm); c.setFont(F, 8); c.drawCentredString(px - 3.5 * mm, py - 1 * mm, lb)

    _plan_body(c, P, T, k, mode, cuts)
    # cotas: cadena entre ejes y total, arriba y a la izquierda
    xs = sorted(set([0.0] + P.ax_x + [P.W]))
    ys = sorted(set([0.0] + P.ax_y + [P.H]))
    top1, top2 = T(0, P.H + 0.7)[1], T(0, P.H + 1.15)[1]
    for a, b in zip(xs[:-1], xs[1:]):
        if b - a > 0.05:
            _dim(c, T(a, P.H), T(b, P.H), top1, f'{b - a:.2f}', True, k)
    _dim(c, T(0, P.H), T(P.W, P.H), top2, f'{P.W:.2f}', True, k)
    l1, l2 = T(-0.7, 0)[0], T(-1.15, 0)[0]
    for a, b in zip(ys[:-1], ys[1:]):
        if b - a > 0.05:
            _dim(c, T(0, a), T(0, b), l1, f'{b - a:.2f}', False, k)
    _dim(c, T(0, 0), T(0, P.H), l2, f'{P.H:.2f}', False, k)
    # título de vista, escala gráfica y panel de datos
    sub = {'plan': 'Each space with its function and approximate net area. ' + ('Furniture on A-106.' if _CUR.get('movein') else 'Furniture and fixtures are not drawn in this beta.'),
           'furniture': 'Furniture read from the marketing image, redrawn at catalogue sizes. Indicative.',
           'movein': 'Furniture at catalogue sizes, the entry kept clear and what fits through the doors. Indicative: measure on site.',
           'finishes': 'Finishes read from the image texture; confirm against the developer specification.',
           'walls': f'Ceilings flat at {CLEAR_H:.2f} m; walls net of doors and windows. Quantities on A-102.',
           'electrical': 'Schematic proposal by rules, not in the source plan. Verify with a licensed electrician.'}[mode]
    L.view_title(c, x0 + 7 * mm, y0 + 12 * mm, 1, title, f'SCALE 1:{scale}   ·   dimensions in metres', sub)
    L.scale_bar(c, tb - 7 * mm - 5 * k - 6 * mm, y0 + 12 * mm, k)
    if lay.get('comp') and COMP.get(mode):
        cx_, cy_, cw_, ch_ = lay['comp']
        COMP[mode](c, P, cx_, cy_ + ch_, cw_, ch_)
    c.showPage()
    return scale


FLOOR_CODE = {'wood': 'F1', 'tile': 'F2', 'porcelain': 'F3', 'exterior': 'F4'}
FLOOR_LABEL = {'wood': 'F1  Wood-look laminate / plank', 'tile': 'F2  Ceramic tile 60 x 60',
               'porcelain': 'F3  Porcelain / smooth finish', 'exterior': 'F4  Exterior — lawn / paving'}


def _box(c, p, q, fill=None, lw=0.35, dash=None, gray=0):
    c.saveState(); c.setLineWidth(lw); c.setStrokeGray(gray)
    if dash:
        c.setDash(*dash)
    if fill is not None:
        c.setFillGray(fill)
    c.rect(min(p[0], q[0]), min(p[1], q[1]), abs(q[0] - p[0]), abs(q[1] - p[1]), stroke=1, fill=0 if fill is None else 1)
    c.restoreState()


def _objects(c, P, T, k, light=False, furniture=True, style='line'):
    """Mesones/closets, aparatos y (en la lámina de mobiliario) muebles, con bloques paramétricos."""
    from . import blocks
    from .furnish import FIXTURES
    g = 0.55 if light else 0
    have_items = bool(P.items)
    if style == 'color':                  # lámina ilustrada: tapetes, luego lo que va contra el muro y al final las piezas
        case = [_casework_item(P, o) for o in P.objs if o['kind'] == 'casework']
        c.saveState(); illustrate.clip_rooms(c, P, T)          # nada arroja sombra sobre un muro
        for it in [q for q in P.decor if q['type'] == 'rug'] + case:
            illustrate.cast(c, *T(it['X'], it['Y']), k, it)
        c.restoreState()
        flat = ('cooktop', 'sink')
        for it in [q for q in P.decor if q['type'] == 'rug'] + case + [q for q in P.items if q['type'] in flat]:
            illustrate.draw(c, it, *T(it['X'], it['Y']), k, shadow=False)
        rest = sorted([q for q in P.decor if q['type'] != 'rug'] + [q for q in P.items if q['type'] not in flat],
                      key=lambda q: illustrate.CAST.get(q['type'], 0.5))
        c.saveState(); illustrate.clip_rooms(c, P, T)
        for it in rest:                   # primero todas las sombras, para que ninguna caiga sobre la pieza de al lado
            illustrate.cast(c, *T(it['X'], it['Y']), k, it)
        c.restoreState()
        for it in rest:
            illustrate.draw(c, it, *T(it['X'], it['Y']), k, shadow=False)
        return
    for o in P.objs:
        if have_items and o['kind'] == 'fixture':
            continue                      # los aparatos se dibujan como piezas (bloques) más abajo
        p, q = T(o['X0'], o['Y0']), T(o['X1'], o['Y1'])
        w, h = q[0] - p[0], q[1] - p[1]
        cx, cy = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
        if o['kind'] == 'furniture':
            if furniture:
                _box(c, p, q, lw=0.15, dash=([1.2, 1.2],), gray=0.55)
            continue
        if o['kind'] == 'casework':
            _box(c, p, q, fill=None if light else 0.93, lw=0.35, gray=g)
            c.saveState(); c.setStrokeGray(g); c.setLineWidth(0.15)
            if o.get('casework') == 'closet':  # barra de colgar
                c.setDash(2, 1)
                if w >= h:
                    c.line(p[0] + 1, cy, q[0] - 1, cy)
                else:
                    c.line(cx, p[1] + 1, cx, q[1] - 1)
            elif o.get('casework') == 'counter':  # gabinete alto (línea a trazos)
                c.setDash(3, 1.5)
                inset = 0.3 * k
                if w >= h:
                    c.line(p[0], cy, q[0], cy)
                else:
                    c.line(cx, p[1], cx, q[1])
            c.restoreState()
            continue
        # aparatos
        f = o.get('fixture', 'fixture')
        c.saveState(); c.setStrokeGray(g); c.setLineWidth(0.3); c.setFillGray(1)
        if f == 'toilet':
            horiz = w >= h
            if horiz:
                tw = 0.22 * k
                c.rect(p[0], p[1] + 0.1 * h, tw, 0.8 * h, fill=1)
                c.ellipse(p[0] + tw, p[1] + 0.12 * h, q[0], q[1] - 0.12 * h, fill=1)
            else:
                th = 0.22 * k
                c.rect(p[0] + 0.1 * w, q[1] - th, 0.8 * w, th, fill=1)
                c.ellipse(p[0] + 0.12 * w, p[1], q[0] - 0.12 * w, q[1] - th, fill=1)
        elif f == 'lavatory':
            c.rect(p[0], p[1], w, h, fill=1)
            c.ellipse(p[0] + 0.18 * w, p[1] + 0.18 * h, q[0] - 0.18 * w, q[1] - 0.18 * h)
        elif f == 'shower':
            c.rect(p[0], p[1], w, h, fill=1)
            c.setLineWidth(0.13); c.line(p[0], p[1], q[0], q[1]); c.line(p[0], q[1], q[0], p[1])
            c.circle(cx, cy, 0.04 * k, fill=1)
        elif f == 'bathtub':
            c.rect(p[0], p[1], w, h, fill=1)
            c.roundRect(p[0] + 0.08 * k, p[1] + 0.08 * k, w - 0.16 * k, h - 0.16 * k, 0.15 * k)
        elif f == 'cooktop':
            c.rect(p[0], p[1], w, h, fill=1)
            for dx in (0.28, 0.72):
                for dy in (0.28, 0.72):
                    c.circle(p[0] + dx * w, p[1] + dy * h, min(w, h) * 0.16)
        elif f == 'sink':
            c.rect(p[0], p[1], w, h, fill=1); c.roundRect(p[0] + 0.15 * w, p[1] + 0.15 * h, 0.7 * w, 0.7 * h, 1.5)
        else:  # fridge / washer
            c.rect(p[0], p[1], w, h, fill=1)
            c.setFillGray(g); c.setFont(F, 4.5)
            c.drawCentredString(cx, cy - 1.5, {'fridge': 'REF', 'washer': 'W'}.get(f, 'EQ'))
            if f == 'washer':
                c.circle(cx, cy, min(w, h) * 0.32)
        c.restoreState()
    for it in P.items:
        if it['type'] not in FIXTURES and not P.m.get('checked'):
            continue                      # muebles sueltos solo en la lámina de mobiliario
        X, Y = T(it['X'], it['Y'])
        blocks.draw(c, it, X, Y, k, style=style, gray=g)


# ------------------------------------------------------------------------------------------ A-106 mudanza
LEAF = 0.07          # m que la hoja y los topes le quitan al vano: paso libre = vano − 0,07
TALL = {'sofa': 0.85, 'armchair': 0.85, 'bed': 0.30, 'dining_table': 0.76, 'desk': 0.76, 'fridge': 1.80,
        'washer': 0.85, 'tv_unit': 0.50, 'coffee_table': 0.45}
MOVE_ORDER = ('sofa', 'bed', 'fridge', 'dining_table', 'armchair', 'desk', 'washer', 'tv_unit')


def move_in_check(P):
    """Lo que entra por las puertas: cada pieza grande contra el paso libre más angosto de su recorrido (la entrada y
    la puerta de su espacio). Entra si su lado menor cabe en el paso y el siguiente en la altura de la puerta."""
    mi = P.move_in
    if not mi:
        return []
    clear_e = mi['width'] - LEAF
    room_door = {}
    for op in P.ops:
        if op['kind'] != 'door' or op.get('entry') or op.get('style') in ('sliding', 'opening'):
            continue
        for rid in op.get('rooms', []):
            if rid is not None and rid != mi['room']:
                room_door[rid] = min(room_door.get(rid, 9), op['width'] - LEAF)
    rows, seen = [], set()
    for t in MOVE_ORDER:
        its = [it for it in P.items if it['type'] == t]
        if not its or t in seen:
            continue
        seen.add(t)
        it = max(its, key=lambda i: i['w'] * i['d'])
        clear = min(clear_e, room_door.get(it['room'], 9))
        a, b, _ = sorted((it['w'], it['d'], TALL.get(t, 0.8)))
        if a <= clear - 0.05 and b <= DOOR_H - 0.05:
            st = 'fits'
        elif a <= clear and b <= DOOR_H:
            st = 'tight'
        else:
            st = 'no'
        tall = TALL.get(t, 0.8)
        how = 'upright' if a != tall else 'on its side' if t == 'bed' else 'tipped back'
        rows.append(dict(type=t, size=f"{it['w']:.2f} × {it['d']:.2f} × {TALL.get(t, 0.8):.2f}", clear=clear, min=a, status=st, how=how))
    return rows


def _move_in_marks(c, P, T, k):
    """Zona libre de la entrada (verde), lo que el folleto ponía ahí (rojo, tachado) y a dónde fue."""
    mi = P.move_in
    if not mi:
        return
    c.saveState()
    z = mi['zone']; p, q = T(z[0], z[1]), T(z[2], z[3])
    c.setFillColorRGB(0.55, 0.88, 0.66); c.setFillAlpha(0.35); c.setStrokeColorRGB(0.10, 0.55, 0.30); c.setLineWidth(0.5)
    c.rect(p[0], p[1], q[0] - p[0], q[1] - p[1], stroke=1, fill=1)
    c.setFillAlpha(1); c.setStrokeAlpha(0.5); c.setLineWidth(0.2)
    step = 1.6 * mm
    pth = c.beginPath(); pth.rect(p[0], p[1], q[0] - p[0], q[1] - p[1]); c.clipPath(pth, stroke=0, fill=0)
    x = p[0] - (q[1] - p[1])
    while x < q[0]:
        c.line(x, p[1], x + (q[1] - p[1]), q[1]); x += step
    c.restoreState(); c.saveState()
    c.setFillColorRGB(0.05, 0.42, 0.22); c.setFont(FB, 5.2)
    cx_, cy_ = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2
    c.drawCentredString(cx_, cy_ + 0.6 * mm, 'KEEP CLEAR'); c.setFont(F, 4.4)
    c.drawCentredString(cx_, cy_ - 1.6 * mm, f"entry {mi['width']:.2f} m")
    for m in mi['moved']:
        o = m['old']; a, b = T(o[0], o[1]), T(o[2], o[3])
        c.setStrokeColorRGB(0.80, 0.12, 0.12); c.setLineWidth(0.6); c.setDash(1.6, 1)
        c.rect(a[0], a[1], b[0] - a[0], b[1] - a[1], stroke=1, fill=0); c.setDash()
        c.line(a[0], a[1], b[0], b[1]); c.line(a[0], b[1], b[0], a[1])
    for it in P.items:
        if it.get('moved_m') is None:
            continue
        o = it['moved_m']; a = T((o[0] + o[2]) / 2, (o[1] + o[3]) / 2); b = T(it['X'], it['Y'])
        c.setStrokeColorRGB(0.10, 0.55, 0.30); c.setFillColorRGB(0.10, 0.55, 0.30); c.setLineWidth(0.6)
        import math as _m
        ang = _m.atan2(b[1] - a[1], b[0] - a[0]); L_ = _m.hypot(b[0] - a[0], b[1] - a[1])
        sh = min(L_ * 0.25, 0.35 * k)
        bx_, by_ = b[0] - sh * _m.cos(ang), b[1] - sh * _m.sin(ang)
        c.line(a[0], a[1], bx_, by_)
        hl = 1.6 * mm
        pth = c.beginPath(); pth.moveTo(bx_, by_)
        pth.lineTo(bx_ - hl * _m.cos(ang - 0.45), by_ - hl * _m.sin(ang - 0.45))
        pth.lineTo(bx_ - hl * _m.cos(ang + 0.45), by_ - hl * _m.sin(ang + 0.45)); pth.close()
        c.drawPath(pth, stroke=0, fill=1)
    c.restoreState()


def _panel_movein(c, x, y, w, h):
    P = _CUR.get('P')
    y = L.header(c, x, y, w, 'Move-in check')
    mi = P.move_in if P else None
    if not mi:
        return L.wrap(c, 'No entry door was found on the plan.', x, y, w, size=6.2)
    c.saveState(); c.setFillColorRGB(0.82, 0.95, 0.86); c.setStrokeColorRGB(0.10, 0.55, 0.30); c.setLineWidth(0.5)
    c.rect(x, y - 5 * mm, 11 * mm, 5 * mm, stroke=1, fill=1); c.restoreState()
    L.wrap(c, f"Entry kept clear: {mi['width']:.2f} m door, about {mi['width'] - LEAF:.2f} m clear once open, and "
              f"{max(mi['width'], 0.90):.2f} m free behind it for the swing.", x + 14 * mm, y - 1.4 * mm, w - 14 * mm, size=6.0)
    y -= 9 * mm
    if mi['moved']:
        c.saveState(); c.setStrokeColorRGB(0.80, 0.12, 0.12); c.setLineWidth(0.6); c.setDash(1.6, 1)
        c.rect(x, y - 5 * mm, 11 * mm, 5 * mm); c.setDash(); c.line(x, y - 5 * mm, x + 11 * mm, y); c.line(x, y, x + 11 * mm, y - 5 * mm)
        c.restoreState()
        what = ', '.join(sorted({m['type'].replace('_', ' ') for m in mi['moved']}))
        L.wrap(c, f"The brochure puts the {what} in the door swing: the door would not open. " +
               ('Moved along its wall (arrow); the counter is cut to make room.' if any(m.get('cut') for m in mi['moved']) else 'Moved against a wall (arrow).'),
               x + 14 * mm, y - 1.4 * mm, w - 14 * mm, size=6.0)
        y -= 9 * mm
    rows = move_in_check(P)
    if rows:
        lab = {'fits': 'Fits', 'tight': 'Tight: measure', 'no': 'Will not fit'}
        y = L.table(c, x, y - 1 * mm, ['Piece', 'Size m', 'How', 'Door'],
                    [(t['type'].replace('_', ' ').capitalize(), t['size'], t['how'], lab[t['status']]) for t in rows],
                    _fit_widths([0.22, 0.34, 0.2, 0.24], w), align=['l', 'l', 'l', 'l'], max_h=h - 40 * mm)
        y = L.wrap(c, 'Each piece against the narrowest clear door on its way in (the entry, then its room). Heights '
                      'are typical. Measure the real piece and the real door before moving day.', x, y - 1 * mm, w, size=5.6, gray=0.4)
    return y


FLOOR_TINT = {'wood': (0.94, 0.89, 0.81), 'tile': (0.91, 0.92, 0.93), 'porcelain': (0.96, 0.95, 0.93),
              'exterior': (0.88, 0.93, 0.86)}


CEIL_TINT = (0.90, 0.94, 0.98)


def _poly_path(c, T, poly):
    path = c.beginPath()
    x, y = T(*poly[0]); path.moveTo(x, y)
    for pt in poly[1:]:
        x, y = T(*pt); path.lineTo(x, y)
    path.close()
    return path


def _ceiling_tints(c, P, T):
    """A-104: el cielo de cada espacio interior, en un tinte azul muy claro."""
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly or r.get('exterior'):
            continue
        c.saveState(); c.setFillColorRGB(*CEIL_TINT)
        c.drawPath(_poly_path(c, T, poly), stroke=0, fill=1)
        c.restoreState()


def _wall_faces(c, P, T):
    """A-104: la cara de muro que se mide en cada espacio (su contorno a cara interior)."""
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly or r.get('exterior'):
            continue
        c.saveState(); c.setStrokeColorRGB(*ACC); c.setLineWidth(1.1); c.setLineJoin(1)
        c.drawPath(_poly_path(c, T, poly), stroke=1, fill=0)
        c.restoreState()


def _floors(c, P, T, k):
    for r in P.rooms:
        poly = P.contours.get(r['id'])
        if not poly or not r.get('floor'):
            continue
        c.saveState()
        path = c.beginPath()
        x, y = T(*poly[0]); path.moveTo(x, y)
        for pt in poly[1:]:
            x, y = T(*pt); path.lineTo(x, y)
        path.close()
        c.clipPath(path, stroke=0, fill=0)
        xs = [T(*pt)[0] for pt in poly]; ys = [T(*pt)[1] for pt in poly]
        a, b, cc, d = min(xs), min(ys), max(xs), max(ys)
        c.setLineWidth(0.12); c.setStrokeGray(0.55)
        fl = r['floor']
        if fl == 'wood':
            stp = 0.18 * k
            if r.get('floor_dir', 'h') == 'h':
                yy = b
                while yy < d:
                    c.line(a, yy, cc, yy); yy += stp
            else:
                xx = a
                while xx < cc:
                    c.line(xx, b, xx, d); xx += stp
        elif fl == 'tile':
            stp = 0.6 * k
            xx = a
            while xx < cc:
                c.line(xx, b, xx, d); xx += stp
            yy = b
            while yy < d:
                c.line(a, yy, cc, yy); yy += stp
        elif fl == 'exterior':  # césped / exterior: trazos cortos alternados
            stp = 0.35 * k
            yy, row = b, 0
            while yy < d:
                xx = a + (stp / 2 if row % 2 else 0)
                while xx < cc:
                    c.line(xx, yy, xx + 0.07 * k, yy + 0.1 * k); c.line(xx + 0.07 * k, yy, xx + 0.1 * k, yy + 0.08 * k); xx += stp
                yy += stp; row += 1
        else:  # porcelana: punteado ligero
            stp = 0.4 * k
            yy = b
            while yy < d:
                xx = a
                while xx < cc:
                    c.circle(xx, yy, 0.25, stroke=1, fill=0); xx += stp
                yy += stp
        c.restoreState()


def _sym(c, t, x, y):
    c.saveState(); c.setLineWidth(0.35); c.setFillGray(1)
    if t == 'light':
        c.circle(x, y, 2.0 * mm, fill=1); c.line(x - 1.4 * mm, y - 1.4 * mm, x + 1.4 * mm, y + 1.4 * mm)
        c.line(x - 1.4 * mm, y + 1.4 * mm, x + 1.4 * mm, y - 1.4 * mm)
    elif t in ('outlet', 'gfci'):
        c.circle(x, y, 1.3 * mm, fill=1); c.line(x - 0.5 * mm, y - 0.8 * mm, x - 0.5 * mm, y + 0.8 * mm)
        c.line(x + 0.5 * mm, y - 0.8 * mm, x + 0.5 * mm, y + 0.8 * mm)
        if t == 'gfci':
            c.setFillGray(0); c.setFont(FB, 3.5); c.drawString(x + 1.5 * mm, y - 0.6 * mm, 'GFCI')
    elif t == 'switch':
        c.setFillGray(0); c.setFont(FB, 6); c.drawCentredString(x, y - 1 * mm, 'S')
    c.restoreState()


def _electrical(c, P, T, k):
    for p in P.elec:
        x, y = T(p['X'], p['Y'])
        _sym(c, p['t'], x, y)


def _legend(c, mode, tb, P=None):
    x0, y0, x1, y1 = FRAME
    lx, ly = tb + 5 * mm, y1 - 30 * mm
    c.setFont(FB, 8.5); c.drawString(lx, ly, 'LEGEND' if mode != 'furniture' else 'FURNITURE & FIXTURES')
    c.setFont(F, 7)
    if mode == 'furniture':
        from collections import Counter
        from .furnish import NAMES, FURNITURE, FIXTURES
        cnt = Counter(it['type'] for it in (P.items if P else []))
        rows = [t for t in FURNITURE + FIXTURES if cnt.get(t)]
        for i, t in enumerate(rows[:16]):
            c.drawString(lx, ly - (6 + 4.4 * i) * mm, NAMES.get(t, t))
            c.drawRightString(lx + 52 * mm, ly - (6 + 4.4 * i) * mm, str(cnt[t]))
        return
    if mode == 'finishes':
        items = list(FLOOR_LABEL.values())
        for i, it in enumerate(items):
            c.drawString(lx, ly - (6 + 5 * i) * mm, it)
    else:
        for i, (t, txt) in enumerate((('light', 'Ceiling light point'), ('outlet', 'Duplex outlet (perimeter, ~3 m)'),
                                      ('gfci', 'GFCI outlet (counter ~1.2 m / lavatory)'), ('switch', 'Switch at door'))):
            yy = ly - (7 + 6 * i) * mm
            _sym(c, t, lx + 2 * mm, yy + 1 * mm)
            c.setFillGray(0); c.setFont(F, 7); c.drawString(lx + 8 * mm, yy, txt)


# ------------------------------------------------------------------------------------------ paneles
def _swatch(c, x, y, w, h, fl):
    """Muestra de acabado de piso (la misma trama de la lámina A-103)."""
    c.saveState()
    c.setStrokeGray(0.25); c.setLineWidth(0.4); c.setFillColorRGB(*FLOOR_TINT.get(fl, (0.96, 0.96, 0.95)))
    c.rect(x, y, w, h, stroke=1, fill=1)
    p = c.beginPath(); p.rect(x, y, w, h); c.clipPath(p, stroke=0, fill=0)
    c.setLineWidth(0.15); c.setStrokeGray(0.45)
    if fl == 'wood':
        yy = y
        while yy < y + h:
            c.line(x, yy, x + w, yy); yy += 1.1 * mm
    elif fl == 'tile':
        for i in range(1, 4):
            c.line(x + i * w / 4, y, x + i * w / 4, y + h)
        for j in range(1, 3):
            c.line(x, y + j * h / 3, x + w, y + j * h / 3)
    elif fl == 'exterior':
        for i in range(6):
            for j in range(3):
                xx, yy = x + (i + 0.3 + 0.5 * (j % 2)) * w / 6, y + (j + 0.4) * h / 3
                c.line(xx, yy, xx + 0.5 * mm, yy + 0.8 * mm)
    else:
        for i in range(6):
            for j in range(3):
                c.circle(x + (i + 0.5) * w / 6, y + (j + 0.5) * h / 3, 0.18, stroke=1, fill=0)
    c.restoreState()


def _panel_plan(c, x, y, w, h):
    """Leyenda de la planta: cada símbolo dibujado como en la lámina."""
    from . import blocks
    y = L.header(c, x, y, w, 'Legend')
    rh = 6.6 * mm
    sx, sw, tx = x, 15 * mm, x + 19 * mm

    def row(txt, fn):
        nonlocal y
        if y - rh < (y - h):
            return
        c.saveState(); fn(sx, y - 4.4 * mm); c.restoreState()
        c.setFont(F, 6.4); c.setFillGray(0.1); c.drawString(tx, y - 3.6 * mm, txt)
        y -= rh

    def wall(px, py):
        c.setFillGray(0.2); c.rect(px, py, sw, 2.2 * mm, stroke=0, fill=1)

    def door(px, py):
        c.setFillGray(0.2); c.rect(px, py, 2.5 * mm, 1.6 * mm, stroke=0, fill=1); c.rect(px + sw - 2.5 * mm, py, 2.5 * mm, 1.6 * mm, stroke=0, fill=1)
        r = sw - 5 * mm
        c.setLineWidth(0.35); c.line(px + 2.5 * mm, py + 1.6 * mm, px + 2.5 * mm, py + 1.6 * mm + r * 0.45)
        c.setLineWidth(0.13); c.setDash(2, 1); c.arc(px + 2.5 * mm - r, py + 1.6 * mm - r, px + 2.5 * mm + r, py + 1.6 * mm + r, 0, 25); c.setDash()

    def sliding(px, py):
        c.setFillGray(0.2); c.rect(px, py, 2.5 * mm, 1.6 * mm, stroke=0, fill=1); c.rect(px + sw - 2.5 * mm, py, 2.5 * mm, 1.6 * mm, stroke=0, fill=1)
        c.setLineWidth(0.4); c.line(px + 2.5 * mm, py + 0.5 * mm, px + sw * 0.6, py + 0.5 * mm); c.line(px + sw * 0.4, py + 1.1 * mm, px + sw - 2.5 * mm, py + 1.1 * mm)

    def window(px, py):
        c.setFillGray(0.2); c.rect(px, py, 2.5 * mm, 1.8 * mm, stroke=0, fill=1); c.rect(px + sw - 2.5 * mm, py, 2.5 * mm, 1.8 * mm, stroke=0, fill=1)
        c.setLineWidth(0.18)
        for f in (0, 0.5, 1):
            c.line(px + 2.5 * mm, py + f * 1.8 * mm, px + sw - 2.5 * mm, py + f * 1.8 * mm)

    def axis(px, py):
        c.setLineWidth(0.18); c.setStrokeGray(0.45); c.setDash([6, 2, 1, 2], 0); c.line(px + 4 * mm, py + 1 * mm, px + sw, py + 1 * mm); c.setDash()
        c.setStrokeGray(0); c.circle(px + 2 * mm, py + 1 * mm, 2 * mm); c.setFont(F, 5.5); c.drawCentredString(px + 2 * mm, py - 0.2 * mm, '1')

    def dim(px, py):
        c.setLineWidth(0.25); c.line(px, py + 0.6 * mm, px + sw, py + 0.6 * mm)
        for xx in (px + 1 * mm, px + sw - 1 * mm):
            c.setLineWidth(0.5); c.line(xx - 0.8 * mm, py - 0.2 * mm, xx + 0.8 * mm, py + 1.4 * mm)
        c.setFont(F, 5); c.drawCentredString(px + sw / 2, py + 1.2 * mm, '2.40')

    def tag(px, py):
        c.setFont(FB, 6.6); c.drawCentredString(px + sw / 2, py + 1.3 * mm, 'BEDROOM')
        c.setFillGray(0.2); c.setFont(F, 5.2); c.drawCentredString(px + sw / 2, py - 1.0 * mm, '≈ 10.6 m²')

    def cut(px, py):
        c.setLineWidth(0.5); c.setDash([5, 1.5, 1, 1.5], 0); c.line(px + 3 * mm, py + 1 * mm, px + sw, py + 1 * mm); c.setDash()
        c.circle(px + 1.8 * mm, py + 1 * mm, 1.8 * mm); c.setFont(FB, 5.5); c.drawCentredString(px + 1.8 * mm, py - 0.1 * mm, 'A')
        c.line(px + sw - 1 * mm, py + 1 * mm, px + sw - 1 * mm, py + 3.2 * mm)

    def fixture(px, py):
        blocks.draw(c, dict(type='toilet', w=0.4, d=0.7, ang=90.0), px + 4 * mm, py + 1 * mm, 9 * mm)
        blocks.draw(c, dict(type='lavatory', w=0.5, d=0.45, ang=0.0), px + 11.5 * mm, py + 1 * mm, 9 * mm)

    row('Wall, cut', wall)
    row('Door with swing', door)
    row('Sliding door', sliding)
    row('Window', window)
    row('Axis with reference bubble', axis)
    row('Dimension (m, to wall axes)', dim)
    row('Space function and approx. net area', tag)
    if SHOW_OBJECTS:
        row('Section cut, view direction', cut)
        row('Fixture / casework (block)', fixture)
    y -= 2 * mm
    y = L.wrap(c, 'Openings tagged D-xx (doors) and W-xx (windows) as in the schedule on A-102.', x, y, w, size=6.0)
    if not SHOW_OBJECTS:
        y -= 1.5 * mm
        y = L.wrap(c, ('Furniture is drawn in full on A-106 with the move-in check.' + ('' if _CUR['P'].m.get('checked') else
                       ' This drawing keeps what a quote needs: spaces, walls and openings.')) if _CUR.get('movein') else
                   ('Beta: furniture, appliances, fixtures and casework are left out on purpose until the models '
                    'read them reliably. The drawing keeps what a quote needs: spaces, walls and openings.'), x, y, w, size=6.0)
    return y

def _panel_finishes(c, x, y, w, h):
    y = L.header(c, x, y, w, 'Floor finishes')
    for code, txt in FLOOR_LABEL.items():
        _swatch(c, x, y - 5.4 * mm, 11 * mm, 6 * mm, code)
        c.setFont(FB, 6.6); c.setFillGray(0.1); c.drawString(x + 14 * mm, y - 2.6 * mm, txt.split('  ')[0])
        c.setFont(F, 6.2); c.drawString(x + 14 * mm, y - 5.4 * mm, txt.split('  ', 1)[1])
        y -= 9 * mm
    y -= 2 * mm
    y = L.wrap(c, 'Read from the texture of the image: wood grain, tile joints or a plain surface. '
                  'Confirm codes, formats and skirting against the developer specification.', x, y, w, size=6.0)
    return y

def _panel_electrical(c, x, y, w, h):
    y = L.header(c, x, y, w, 'Legend')
    for t, txt in (('light', 'Ceiling light point'), ('outlet', 'Duplex outlet, perimeter ~3 m'),
                   ('gfci', 'GFCI outlet (counter ~1.2 m / lavatory)'), ('switch', 'Switch at door')):
        _sym(c, t, x + 3 * mm, y - 2.4 * mm)
        c.setFillGray(0.1); c.setFont(F, 6.6); c.drawString(x + 10 * mm, y - 3.4 * mm, txt)
        y -= 7 * mm
    y -= 2 * mm
    y = L.wrap(c, 'A rule-based proposal for quoting and discussion: points per room, outlets every ~3 m of wall, '
                  'GFCI near water, a switch at each door. It is NOT taken from the source plan; '
                  'circuits, loads and code compliance must be designed by a licensed electrician.', x, y, w, size=6.0)
    return y

def _panel_furniture(c, x, y, w, h):
    from . import blocks
    y = L.header(c, x, y, w, 'Reading this sheet')
    for st, txt in (('solid', 'Solid: piece read from the marketing image'),
                    ('dash', 'Dashed: assumed (every bathroom gets a toilet and a lavatory) or unidentified')):
        c.saveState(); c.setLineWidth(0.5); c.setStrokeGray(0.2); c.setFillColorRGB(0.80, 0.83, 0.86)
        if st == 'dash':
            c.setDash(1.4, 1); c.setFillGray(1)
        c.roundRect(x, y - 5 * mm, 11 * mm, 5 * mm, 1.2, stroke=1, fill=1); c.restoreState()
        L.wrap(c, txt, x + 14 * mm, y - 1.8 * mm, w - 14 * mm, size=6.2)
        y -= 9 * mm
    y -= 1 * mm
    y = L.wrap(c, 'Each piece is redrawn as a standard block at a catalogue size (beds 0.90–2.00 m wide, chairs 0.46 m, '
                  'toilets 0.40 × 0.70 m) and turned to face the way it faces in the image: headboards and toilet '
                  'tanks against the wall, chairs towards the table. Furniture is indicative, not part of the delivery.',
               x, y, w, size=6.0)
    return y

def _panel_schedules(c, x, y, w, h):
    P = _CUR.get('P')
    y = L.header(c, x, y, w, 'Totals for quoting')
    if not P:
        return
    t = quantities(P)['tot']
    big = [('Floor, net interior', f"{t['floor']:.2f} m²"), ('Ceilings (flat)', f"{t['ceiling']:.2f} m²"),
           ('Walls, net of openings', f"{t['net']:.2f} m²"), ('Skirting', f"{t['skirting']:.2f} m"),
           ('Doors / windows', f"{len(t['doors'])} / {len(t['windows'])}  ·  {t['door_area'] + t['window_area']:.2f} m²")]
    if t['ext']:
        big.append(('Exterior floor (patio / balcony)', f"{t['ext']:.2f} m²"))
    for lb, v in big:
        L.label(c, x, y - 2 * mm, lb)
        c.setFont(FB, 11.5); c.setFillGray(0.05); c.drawString(x, y - 7.4 * mm, v)
        y -= 10.6 * mm
    meta = _CUR.get('meta') or {}
    y -= 4 * mm
    y = L.header(c, x, y, w, 'Scale evidence')
    y = L.wrap(c, (meta.get('assume1') or ('1. ' + meta.get('scaled_from', ''))).split('. ', 1)[-1], x, y, w, size=6.1, leading=7.4)
    return y

def _panel_cover(c, x, y, w, h):
    y = L.header(c, x, y, w, 'About this set')
    y = L.wrap(c, 'Generated automatically from one marketing floor-plan image by Zero Mouse Clicks: three small '
              'segmentation models read walls, openings and what is inside each space (used only to name it); explicit '
              'drafting rules square the geometry, set the scale, draw every sheet and compute the quantities for '
              'quoting floors, walls, ceilings and openings. Nothing was measured on site.\n'
              + ('Furniture is redrawn at catalogue sizes on A-106, with a move-in check of the entry and the doors.\n'
                 if _CUR.get('movein') else 'Beta: furniture and fixtures are not drawn yet.\n') +
              'Open source (Apache-2.0). Every rule can be read and changed.', x, y, w, size=6.3, leading=8.2)
    meta = _CUR.get('meta') or {}
    y -= 3 * mm
    y = L.header(c, x, y, w, 'Scale evidence')
    y = L.wrap(c, (meta.get('assume1') or ('1. ' + meta.get('scaled_from', ''))).split('. ', 1)[-1], x, y, w, size=6.1, leading=7.4)
    return y


def _panel_walls(c, x, y, w, h):
    y = L.header(c, x, y, w, 'Legend')
    c.saveState(); c.setFillColorRGB(*CEIL_TINT); c.setStrokeGray(0.6); c.setLineWidth(0.3)
    c.rect(x, y - 5.4 * mm, 11 * mm, 5 * mm, stroke=1, fill=1); c.restoreState()
    c.setFillGray(0.1); c.setFont(F, 6.6); c.drawString(x + 14 * mm, y - 3.6 * mm, f'Ceiling, flat at {CLEAR_H:.2f} m (assumed)')
    y -= 8 * mm
    c.saveState(); c.setStrokeColorRGB(*ACC); c.setLineWidth(1.1); c.line(x, y - 2.6 * mm, x + 11 * mm, y - 2.6 * mm); c.restoreState()
    c.setFillGray(0.1); c.setFont(F, 6.6); c.drawString(x + 14 * mm, y - 3.4 * mm, 'Wall face measured in that space')
    y -= 8 * mm
    y = L.wrap(c, f'Walls = perimeter of the space × {CLEAR_H:.2f} m, minus its doors ({DOOR_H:.2f} m high) and windows '
                  f'({WIN_H:.2f} m high). Each face of a partition is counted in the space it faces, '
                  'so paint and wall finishes can be quoted space by space.', x, y, w, size=6.0)
    return y


PANELS = {'plan': _panel_plan, 'finishes': _panel_finishes, 'electrical': _panel_electrical, 'furniture': _panel_furniture,
          'movein': _panel_movein,
          'walls': _panel_walls}
_CUR = {}


# ------------------------------------------------------------------------------------------ paneles de datos (junto a la planta)

def _short(t, n):
    t = str(t)
    return t if len(t) <= n else t[:n - 1] + '…'


def _fit_widths(fracs, w):
    s_ = sum(fracs)
    return [w * f / s_ for f in fracs]


def _comp_plan(c, P, x, y, w, h):
    bottom = y - h
    y = L.header(c, x, y, w, 'Room schedule')
    rows = [(f"S-{r['id']:02d}", _short(r.get('name', '—'), 26), f"{r['area']:.2f}") for r in P.rooms if not r.get('exterior')]
    tot = sum(r['area'] for r in P.rooms if not r.get('exterior'))
    y = L.table(c, x, y, ['Code', 'Space', 'm²'], rows, _fit_widths([0.17, 0.6, 0.23], w), align=['l', 'l', 'r'],
                total=('', 'Net interior', f'{tot:.2f}'), max_h=y - bottom - 21 * mm)
    ext = [r for r in P.rooms if r.get('exterior')]
    if ext and y - bottom > 40 * mm:
        y = L.table(c, x, y - 2 * mm, ['Code', 'Exterior', 'm²'], [(f"S-{r['id']:02d}", r.get('name', '—'), f"{r['area']:.2f}") for r in ext],
                    _fit_widths([0.17, 0.6, 0.23], w), align=['l', 'l', 'r'], max_h=y - bottom - 28 * mm)
    y -= 3 * mm
    if y - bottom < 18 * mm:
        return y
    y = L.header(c, x, y, w, 'Openings')
    d = [o for o in P.ops if o['kind'] == 'door']; wn = [o for o in P.ops if o['kind'] == 'window']
    widths = ', '.join(sorted({f"{o['width']:.2f}" for o in d})[:5])
    for lb, v in (('Doors', f"{len(d)}  ·  widths {widths} m" if d else '—'),
                  ('Windows', f"{len(wn)}  ·  total width {sum(o['width'] for o in wn):.2f} m" if wn else '—')):
        L.label(c, x, y, lb); c.setFont(F, 6.4); c.setFillGray(0.1); c.drawString(x + 15 * mm, y, v); y -= 4.6 * mm
    L.wrap(c, 'Full door and window schedule with types on A-102.', x, y - 1 * mm, w, size=6.0, gray=0.4)


def _perimeter(poly):
    return sum(math.dist(poly[i], poly[(i + 1) % len(poly)]) for i in range(len(poly))) if poly else 0.0


def _comp_finishes(c, P, x, y, w, h):
    bottom = y - h
    y = L.header(c, x, y, w, 'Finish quantities')
    agg = {}
    for r in P.rooms:
        fl = r.get('floor') or '—'
        a = agg.setdefault(fl, dict(n=0, area=0.0, per=0.0))
        a['n'] += 1; a['area'] += r['area']; a['per'] += _perimeter(P.contours.get(r['id']))
    rows = [(FLOOR_CODE.get(fl, '—'), _short(FLOOR_LABEL.get(fl, fl).split('  ', 1)[-1], 20), v['n'], f"{v['area']:.2f}", f"{v['per']:.1f}")
            for fl, v in sorted(agg.items(), key=lambda kv: FLOOR_CODE.get(kv[0], 'Z'))]
    y = L.table(c, x, y, ['Code', 'Finish', 'Sp.', 'm²', 'Perim. m'], rows, _fit_widths([0.13, 0.42, 0.1, 0.17, 0.18], w),
                align=['l', 'l', 'r', 'r', 'r'], total=('', 'Total', sum(v['n'] for v in agg.values()),
                                                         f"{sum(v['area'] for v in agg.values()):.2f}", f"{sum(v['per'] for v in agg.values()):.1f}"))
    y -= 3 * mm
    if y - bottom < 30 * mm:
        return y
    y = L.header(c, x, y, w, 'By space')
    rows = [(f"S-{r['id']:02d}", _short(r.get('name', '—'), 22), FLOOR_CODE.get(r.get('floor', ''), '—'), f"{r['area']:.2f}") for r in P.rooms]
    y = L.table(c, x, y, ['Code', 'Space', 'Floor', 'm²'], rows, _fit_widths([0.17, 0.5, 0.15, 0.18], w), align=['l', 'l', 'l', 'r'],
                max_h=y - bottom - 8 * mm)
    L.wrap(c, 'Perimeter = room outline at the inner face of walls. Skirting (perimeter minus doors) on A-102.', x, y - 1 * mm, w, size=5.8, gray=0.4)


def _comp_electrical(c, P, x, y, w, h):
    y = L.header(c, x, y, w, 'Electrical quantities')
    names = {r['id']: r.get('name', '—') for r in P.rooms}
    cnt = {}
    for p_ in P.elec:
        cnt.setdefault(p_.get('room'), dict(light=0, outlet=0, gfci=0, switch=0))[p_['t']] += 1
    rows = [(_short(names.get(rid, '—'), 20), v['light'], v['outlet'], v['gfci'], v['switch']) for rid, v in cnt.items()]
    tot = [sum(v[t] for v in cnt.values()) for t in ('light', 'outlet', 'gfci', 'switch')]
    L.table(c, x, y, ['Space', 'Light', 'Outl.', 'GFCI', 'Sw.'], rows, _fit_widths([0.44, 0.14, 0.14, 0.14, 0.14], w),
            align=['l', 'r', 'r', 'r', 'r'], total=['Total'] + tot, max_h=h - 6 * mm, more='')


def _comp_furniture(c, P, x, y, w, h):
    from . import blocks
    from .furnish import NAMES, FURNITURE, FIXTURES
    y = L.header(c, x, y, w, 'Furniture & fixtures')
    groups = {}
    for it in P.items:
        g = groups.setdefault(it['type'], [])
        g.append(it)
    order = [t for t in FURNITURE + FIXTURES if t in groups]
    rh = 8.6 * mm
    bottom = y - h + 3 * mm
    c.setFont(FB, 5.6); c.setFillGray(MUTE_G)
    c.drawString(x + 13 * mm, y, 'ITEM'); c.drawRightString(x + w - 22 * mm, y, 'QTY'); c.drawRightString(x + w, y, 'TYPICAL SIZE')
    y -= 2 * mm
    for t in order:
        if y - rh < bottom:
            break
        its = groups[t]
        sz = max(its, key=lambda i: i['w'] * i['d'])
        icon_k = min(9 * mm / max(sz['w'], sz['d']), 14 * mm)
        illustrate.draw(c, dict(sz, ang=0.0, src='model'), x + 5 * mm, y - rh / 2, icon_k, shadow=False)
        c.setFillGray(0.1); c.setFont(F, 6.6); c.drawString(x + 13 * mm, y - rh / 2 - 2, NAMES.get(t, t))
        c.setFont(FB, 6.8); c.drawRightString(x + w - 22 * mm, y - rh / 2 - 2, str(len(its)))
        c.setFont(F, 6.2); c.drawRightString(x + w, y - rh / 2 - 2, f"{sz['w']:.2f} × {sz['d']:.2f}")
        c.setStrokeGray(0.85); c.setLineWidth(0.25); c.line(x, y - rh, x + w, y - rh)
        y -= rh
    n_as = sum(1 for it in P.items if it.get('src') == 'assumed')
    if n_as:
        L.wrap(c, f'{n_as} piece(s) assumed (dashed).', x, y - 3 * mm, w, size=5.8, gray=0.4)


def _comp_walls(c, P, x, y, w, h):
    bottom = y - h
    q = quantities(P)
    y = L.header(c, x, y, w, 'Walls & ceilings by space')
    rows = [(_short(v['name'], 18), f"{v['ceiling']:.2f}", f"{v['perim']:.2f}", f"{v['net']:.2f}")
            for v in q['rooms'].values() if not v['exterior']]
    t = q['tot']
    y = L.table(c, x, y, ['Space', 'Ceiling m²', 'Perim. m', 'Walls m²'], rows, _fit_widths([0.4, 0.2, 0.2, 0.2], w),
                align=['l', 'r', 'r', 'r'], total=('Total', f"{t['ceiling']:.2f}", f"{t['perim']:.2f}", f"{t['net']:.2f}"),
                max_h=y - bottom - 16 * mm)
    L.wrap(c, 'Walls net of openings. Gross walls, openings and skirting on A-102.', x, y - 1 * mm, w, size=5.8, gray=0.4)


MUTE_G = 0.42
COMP = {'plan': _comp_plan, 'finishes': _comp_finishes, 'electrical': _comp_electrical, 'furniture': _comp_furniture,
        'movein': _comp_furniture,
        'walls': _comp_walls}


# ------------------------------------------------------------------------------------------ A-102 cuadros
def _types(P):
    """Tipos de puerta y ventana: mismo uso, estilo y ancho (redondeado a 5 cm)."""
    tp = {}
    for o in P.ops:
        kind = 'Sliding door' if o.get('style') == 'sliding' else 'Opening' if o.get('style') == 'opening' else \
            'Entry door' if o.get('entry') else 'Door' if o['kind'] == 'door' else 'Window'
        wdt = round(o['width'] * 20) / 20
        key = (o['kind'], kind, wdt)
        tp.setdefault(key, []).append(o)
    out = []
    nd = nw = 0
    for (k_, kind, wdt), os_ in sorted(tp.items(), key=lambda kv: (kv[0][0] != 'door', kv[0][2])):
        if k_ == 'door':
            nd += 1; code = f'D{nd}'
        else:
            nw += 1; code = f'W{nw}'
        for o in os_:
            o['type_code'] = code
        out.append(dict(code=code, kind=kind, width=wdt, height=2.10 if k_ == 'door' else 1.20, n=len(os_), door=k_ == 'door',
                        style=os_[0].get('style')))
    return out


def _elev(c, t, x, y, k):
    """Alzado esquemático de un tipo (k = puntos por metro); (x, y) = esquina inferior izquierda del vano."""
    w, h = t['width'] * k, t['height'] * k
    c.saveState(); c.setStrokeGray(0.1)
    sill = 0 if t['door'] else 1.0 * k
    c.setLineWidth(0.25); c.setStrokeGray(0.5); c.line(x - 3 * mm, y, x + w + 3 * mm, y)   # piso
    c.setStrokeGray(0.1); c.setLineWidth(0.6); c.rect(x, y + sill, w, h)
    c.setLineWidth(0.25)
    if t['door'] and t['style'] != 'opening':
        f = 0.05 * k
        c.rect(x + f, y + sill, w - 2 * f, h - f)
        if t['style'] == 'sliding':
            c.line(x + w / 2, y + sill, x + w / 2, y + sill + h - f)
        else:
            c.circle(x + w - 2.2 * f, y + sill + 1.0 * k, 0.6, stroke=1, fill=0)
            c.setDash(1.5, 1); c.line(x + f, y + sill + h - f, x + w - f, y + sill + h / 2); c.line(x + f, y + sill, x + w - f, y + sill + h / 2); c.setDash()
    elif not t['door']:
        n = max(1, int(round(t['width'] / 0.9)))
        for i in range(1, n):
            c.line(x + i * w / n, y + sill, x + i * w / n, y + sill + h)
        c.rect(x + 0.04 * k, y + sill + 0.04 * k, w - 0.08 * k, h - 0.08 * k)
    # cotas
    c.setFont(F, 5.2); c.setFillGray(0.2)
    c.line(x, y - 2 * mm, x + w, y - 2 * mm)
    c.drawCentredString(x + w / 2, y - 4.6 * mm, f"{t['width']:.2f}")
    c.line(x - 2 * mm, y + sill, x - 2 * mm, y + sill + h)
    c.saveState(); c.translate(x - 2.8 * mm, y + sill + h / 2); c.rotate(90); c.drawCentredString(0, 0, f"{t['height']:.2f}"); c.restoreState()
    c.restoreState()


def _kind(o):
    return ('Sliding door' if o.get('style') == 'sliding' else 'Opening' if o.get('style') == 'opening'
            else 'Entry door' if o.get('entry') else 'Door') if o['kind'] == 'door' else 'Window'


def sheet_schedules(c, P, meta, scale):
    """A-102 (v0.5): cantidades para cotizar por espacio y cuadro de puertas y ventanas con su área."""
    x0, y0, x1, y1 = FRAME
    meta['panel'] = _panel_schedules
    meta['keyplan'] = {}
    _CUR['P'] = P
    tb = _frame(c, 'QUANTITY TAKEOFF & OPENINGS', 'A-102', meta, 'as noted')
    dx0, dy0, dx1, dy1 = L.drawing_area()
    gut = 8 * mm
    W = dx1 - dx0
    c1w = W * 0.6
    c2w = W - c1w - gut
    cx1, cx2 = dx0, dx0 + c1w + gut
    top = dy1 - 2 * mm
    q = quantities(P)
    t = q['tot']
    code = lambda rid: f"S-{rid:02d}"

    # columna 1: cantidades por espacio, totales y diagrama de áreas
    y = L.header(c, cx1, top, c1w, 'Quantities by space  (m² and m)')
    inter = [v for v in q['rooms'].values() if not v['exterior']]
    rows = [(code(v['id']), _short(v['name'], 24), f"{v['floor']:.2f}", f"{v['ceiling']:.2f}", f"{v['perim']:.2f}",
             f"{v['gross']:.2f}", f"{v['open']:.2f}", f"{v['net']:.2f}", f"{v['skirting']:.2f}") for v in inter]
    fr = [0.075, 0.245, 0.085, 0.09, 0.085, 0.09, 0.105, 0.11, 0.115]
    y = L.table(c, cx1, y, ['Code', 'Space', 'Floor', 'Ceiling', 'Perim.', 'Walls', 'Openings', 'Walls net', 'Skirting'], rows,
                _fit_widths(fr, c1w), align=['l', 'l'] + ['r'] * 7, size=6.4, rh=4.5 * mm,
                total=('', 'Net interior', f"{t['floor']:.2f}", f"{t['ceiling']:.2f}", f"{t['perim']:.2f}", f"{t['gross']:.2f}",
                       f"{t['open']:.2f}", f"{t['net']:.2f}", f"{t['skirting']:.2f}"),
                max_h=(top - dy0) * 0.5, more='')
    exter = [v for v in q['rooms'].values() if v['exterior']]
    if exter:
        y = L.table(c, cx1, y - 1 * mm, ['Code', 'Exterior', 'Floor'], [(code(v['id']), _short(v['name'], 24), f"{v['floor']:.2f}") for v in exter],
                    _fit_widths(fr[:3], c1w * sum(fr[:3])), align=['l', 'l', 'r'], size=6.4, rh=4.5 * mm)
    y = L.wrap(c, f"Floor = net area to the inner face of walls. Ceiling = floor (flat ceiling assumed). Walls = perimeter × "
                  f"{CLEAR_H:.2f} m clear height; Walls net = minus the doors and windows of that space. Skirting = perimeter "
                  f"minus door widths. Partitions are counted once per face, in each space they face.",
               cx1, y - 1 * mm, c1w, size=5.9, leading=7.1, gray=0.35)
    # cifras grandes
    y -= 4 * mm
    tiles = [('Floor', f"{t['floor']:.1f} m²"), ('Ceilings', f"{t['ceiling']:.1f} m²"), ('Walls net', f"{t['net']:.1f} m²"),
             ('Skirting', f"{t['skirting']:.1f} m"), ('Doors + windows', f"{t['door_area'] + t['window_area']:.1f} m²")]
    tw = c1w / len(tiles)
    c.setStrokeGray(0.05); c.setLineWidth(0.9); c.line(cx1, y, cx1 + c1w, y)
    for i, (lb, v) in enumerate(tiles):
        tx = cx1 + i * tw
        L.label(c, tx, y - 4.6 * mm, lb, size=5.6)
        c.setFont(FB, 13); c.setFillGray(0.04); c.drawString(tx, y - 11 * mm, v)
        if i:
            c.setStrokeGray(0.75); c.setLineWidth(0.4); c.line(tx - 3 * mm, y - 2 * mm, tx - 3 * mm, y - 12.5 * mm)
    y -= 15 * mm
    c.setStrokeGray(0.75); c.setLineWidth(0.4); c.line(cx1, y, cx1 + c1w, y)
    y -= 5 * mm
    if y - dy0 > 40 * mm:
        y = L.header(c, cx1, y, c1w, 'Area diagram')
        pal = [(0.86, 0.91, 0.96), (0.93, 0.89, 0.82), (0.88, 0.93, 0.87), (0.95, 0.88, 0.88), (0.91, 0.88, 0.95), (0.95, 0.93, 0.84)]
        fills = {r['id']: pal[i % len(pal)] for i, r in enumerate(P.rooms)}
        L.key_plan(c, P, cx1, dy0 + 2 * mm, c1w, max(20 * mm, y - dy0 - 6 * mm), codes=True, fills=fills)

    # columna 2: cuadro de puertas y ventanas, tipos y supuestos
    types = _types(P)
    y = L.header(c, cx2, top, c2w, 'Door & window schedule')
    side = lambda o: ' / '.join(code(rid) for rid in o.get('between', [])) + (' / ext.' if len(o.get('between', [])) < 2 else '')
    ops = [(o['tag'], o.get('type_code', ''), _kind(o), f"{o['width']:.2f}", f"{o['height']:.2f}", f"{o['area']:.2f}", side(o))
           for o in P.ops]
    maxrows = int((top - dy0) * 0.5 / (4.1 * mm))
    shown = ops[:max(6, maxrows)]
    y = L.table(c, cx2, y, ['Tag', 'Type', 'Kind', 'Width', 'Height', 'm²', 'Between'], shown,
                _fit_widths([0.1, 0.09, 0.22, 0.12, 0.12, 0.11, 0.24], c2w), align=['l', 'l', 'l', 'r', 'r', 'r', 'l'], size=6.0, rh=4.1 * mm,
                total=('', '', 'Total', '', '', f"{t['door_area'] + t['window_area']:.2f}", ''))
    if len(shown) < len(ops):
        L.wrap(c, f'… and {len(ops) - len(shown)} more (same types).', cx2, y, c2w, size=5.8, gray=0.4); y -= 4 * mm
    for lb, os_, ar in (('Doors', t['doors'], t['door_area']), ('Windows', t['windows'], t['window_area'])):
        L.label(c, cx2, y - 1 * mm, lb); c.setFont(F, 6.4); c.setFillGray(0.1)
        c.drawString(cx2 + 16 * mm, y - 1 * mm, f"{len(os_)}  ·  total width {sum(o['width'] for o in os_):.2f} m  ·  {ar:.2f} m²")
        y -= 4.4 * mm
    y = L.wrap(c, f'Widths measured on the image; heights assumed: doors {DOOR_H:.2f} m, windows {WIN_H:.2f} m '
                  f'(sill 1.00, head 2.20). "ext." = exterior side.', cx2, y - 0.5 * mm, c2w, size=5.8, gray=0.4)
    y -= 4 * mm
    # supuestos (abajo) y tipos en el espacio que quede
    assume = [
        meta.get('assume1') or (f"1. Scale derived from {P.m.get('scale_from', 'declared area')}."),
        '2. Walls, doors and windows read from the image by small on-device models and squared by rules.',
        f'3. Clear height {CLEAR_H:.2f} m with flat ceilings, door height {DOOR_H:.2f} m, window height {WIN_H:.2f} m: assumed. '
        'Recompute walls and ceilings if the developer states other heights.',
        '4. Space functions read from the labels printed on the plan when present; otherwise inferred by rules.',
        ('5. Furniture on A-106 is indicative, at catalogue sizes; fixtures and casework are not drawn; the electrical sheet (A-105) is a proposal by rules.'
         if _CUR.get('movein') else '5. Beta: furniture, appliances, fixtures and casework are not drawn; the electrical sheet (A-105) is a proposal by rules.'),
        '6. ' + NOTE + '.']
    def _nlines(txt):
        n_, line = 0, ''
        for wd in txt.split():
            t_ = (line + ' ' + wd).strip()
            if c.stringWidth(t_, F, 5.9) <= c2w:
                line = t_
            else:
                n_ += 1; line = wd
        return n_ + (1 if line else 0)
    est = sum(_nlines(a_) * 7.1 + 1.2 for a_ in assume) + 10 * mm
    ty = y
    if ty - dy0 - est > 34 * mm:
        y = L.header(c, cx2, y, c2w, 'Types (elevations, schematic)')
        avail_h = y - dy0 - est - 8 * mm
        ke = min(12 * mm / 1.0, avail_h / 2.6)
        xx, yy = cx2 + 6 * mm, y - 3 * mm - 2.35 * ke
        row_h = 2.35 * ke + 13 * mm
        for tp in types:
            wpt = tp['width'] * ke
            if xx + wpt > cx2 + c2w:
                xx = cx2 + 6 * mm; yy -= row_h
            if yy - 11 * mm < dy0 + est:
                break
            _elev(c, tp, xx, yy, ke)
            c.setFont(FB, 6.4); c.setFillGray(0.05); c.drawString(xx, yy - 8.2 * mm, f"{tp['code']}  ×{tp['n']}")
            c.setFont(F, 5.6); c.setFillGray(0.35); c.drawString(xx, yy - 10.8 * mm, tp['kind'])
            xx += max(wpt, 16 * mm) + 9 * mm
    y = dy0 + est
    y = L.header(c, cx2, y, c2w, 'Assumptions')
    for s_ in assume:
        y = L.wrap(c, s_, cx2, y, c2w, size=5.9, leading=7.1) - 1.2
        if y < dy0:
            break
    L.view_title(c, x0 + 7 * mm, y0 + 12 * mm, 2, 'QUANTITY TAKEOFF & OPENINGS', 'Areas in m², lengths in m, net to the inner face of walls',
                 'Approximate quantities from a marketing plan, for budgeting. Verify on site before ordering material.')
    c.showPage()


# ------------------------------------------------------------------------------------------ G-001 portada
def _img_reader(img):
    import io
    import cv2
    from reportlab.lib.utils import ImageReader
    h, w = img.shape[:2]
    f = min(1.0, 1400.0 / max(h, w))
    if f < 1:
        img = cv2.resize(img, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
    ok, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, 82])
    return ImageReader(io.BytesIO(buf.tobytes())), img.shape[1], img.shape[0]


def sheet_cover(c, P, meta, index, image=None):
    x0, y0, x1, y1 = FRAME
    meta['panel'] = _panel_cover
    meta['keyplan'] = {}
    tb = _frame(c, 'COVER SHEET & INDEX', 'G-001', meta, 'n.t.s.')
    dx0, dy0, dx1, dy1 = L.drawing_area()
    W = dx1 - dx0
    y = dy1 - 6 * mm
    c.setFont(FB, 7.5); c.setFillColorRGB(*ACC)
    c.drawString(dx0, y, 'A R C H I T E C T U R A L   P L A N   S E T')
    c.setFillGray(0.04); c.setFont(FB, 26)
    proj = meta['project']
    while c.stringWidth(proj, FB, 26) > W and len(proj) > 6:
        proj = proj[:-2]
    c.drawString(dx0, y - 12 * mm, proj)
    c.setFont(F, 13); c.setFillGray(0.25); c.drawString(dx0, y - 19.5 * mm, meta['unit'])
    y -= 27 * mm
    c.setStrokeGray(0.05); c.setLineWidth(1.2); c.line(dx0, y, dx1, y)
    # cifras
    inter = [r for r in P.rooms if not r.get('exterior')]
    t = quantities(P)['tot']
    nd, nw = len(t['doors']), len(t['windows'])
    tiles = [('Floor, net interior', f"{t['floor']:.1f} m²"), ('Ceilings', f"{t['ceiling']:.1f} m²"),
             ('Walls, net of openings', f"{t['net']:.1f} m²"), ('Doors / windows', f'{nd} / {nw}'),
             ('Exterior' if t['ext'] else 'Footprint', f"{t['ext']:.1f} m²" if t['ext'] else f'{P.W:.2f} × {P.H:.2f} m')]
    tw = W / len(tiles)
    for i, (lb, v) in enumerate(tiles):
        tx = dx0 + i * tw
        L.label(c, tx, y - 5 * mm, lb, size=5.8)
        c.setFont(FB, 15); c.setFillGray(0.04); c.drawString(tx, y - 12.5 * mm, v)
        if i:
            c.setStrokeGray(0.75); c.setLineWidth(0.4); c.line(tx - 3 * mm, y - 2 * mm, tx - 3 * mm, y - 14 * mm)
    y -= 18 * mm
    c.setStrokeGray(0.75); c.setLineWidth(0.4); c.line(dx0, y, dx1, y)
    y -= 6 * mm
    # imagen de origen (izquierda) e índice (derecha)
    lw = W * 0.55
    rx = dx0 + lw + 9 * mm
    rw = dx1 - rx
    L.header(c, dx0, y, lw, 'Source: marketing floor plan')
    box_h = y - 8 * mm - (dy0 + 2 * mm)
    if image is not None:
        try:
            rd, iw, ih = _img_reader(image)
            f = min(lw / iw, box_h / ih)
            c.drawImage(rd, dx0 + (lw - iw * f) / 2, y - 7 * mm - ih * f, iw * f, ih * f)
            c.setStrokeGray(0.8); c.setLineWidth(0.4); c.rect(dx0 + (lw - iw * f) / 2, y - 7 * mm - ih * f, iw * f, ih * f)
        except Exception:
            L.wrap(c, 'Source image not embedded.', dx0, y - 10 * mm, lw, size=6.4, gray=0.4)
    else:
        L.key_plan(c, P, dx0, dy0 + 2 * mm, lw, box_h)
    yy = L.header(c, rx, y, rw, 'Sheet index')
    yy = L.table(c, rx, yy, ['Sheet', 'Title', 'Scale'], index, _fit_widths([0.2, 0.58, 0.22], rw), align=['l', 'l', 'l'], size=6.6, rh=5.0 * mm)
    yy -= 4 * mm
    yy = L.header(c, rx, yy, rw, 'Spaces')
    qr = quantities(P)['rooms']
    rows = [(f"S-{r['id']:02d}", _short(r.get('name', '—'), 30), f"{r['area']:.1f}",
             f"{qr[r['id']]['net']:.1f}" if not r.get('exterior') else '—') for r in P.rooms]
    if len(rows) > 12:
        rows = rows[:11] + [('…', f'{len(rows) - 11} more on A-102', '', '')]
    yy = L.table(c, rx, yy, ['Code', 'Space', 'Floor m²', 'Walls m²'], rows, _fit_widths([0.15, 0.51, 0.17, 0.17], rw),
                 align=['l', 'l', 'r', 'r'], size=6.4, rh=4.5 * mm)
    yy -= 4 * mm
    yy = L.header(c, rx, yy, rw, 'What was read and what was assumed')
    for s_ in ('READ FROM THE IMAGE: walls, doors and windows, room names and printed dimensions, floor textures.',
               'MEASURED: the scale (' + meta.get('scaled_from', 'declared area.').rstrip('.') + '), every length and area.',
               f'ASSUMED: clear height {CLEAR_H:.2f} m with flat ceilings, doors {DOOR_H:.2f} m, windows {WIN_H:.2f} m high, '
               'and the electrical proposal.',
               ('FURNITURE: redrawn at catalogue sizes on A-106 with the move-in check. ' +
                ('SAMPLE: this reading was checked by hand against the brochure.' if P.m.get('checked') else 'LEFT OUT: fixtures and casework.')
                if _CUR.get('movein') else 'LEFT OUT IN THIS BETA: furniture, appliances, fixtures and casework, until they can be read reliably.'),
               NOTE.upper() + '.'):
        yy = L.wrap(c, s_, rx, yy, rw, size=6.3, leading=7.9) - 2
    c.showPage()


def scale_texts(model, P):
    """Textos del rótulo y de los supuestos según de dónde salió la escala (v6)."""
    out = {}
    chk = model.get('area_check') or {}
    kind = chk.get('kind')
    out['area_label'] = {'private': 'Declared private area', 'gross': 'Declared built (gross) area'}.get(kind, 'Declared area')
    fit = model.get('scale_fit')
    s = model['m_per_px']
    terms = model.get('area_terms_px') or {}
    net = sum(r['area'] for r in P.rooms if not r.get('exterior'))
    if fit:
        sp = fit.get('spread')
        out['scaled_from'] = f"scaled from {fit['n']} printed room dimensions."
        a1 = (f"1. Scale fitted to {fit['n']} of the {fit['n_values']} room dimensions printed on the plan "
              f"({fit['n_rooms']} spaces; 90 % agree within ±{100 * (sp or 0):.1f} %)")
        if fit.get('aniso_before'):
            sx, sy = fit['aniso_before']
            a1 += f"; the image was stretched {100 * (sy / sx - 1):+.1f} % in height and was corrected"
        a1 += '.'
        adj = model.get('adjust_info') or {}
        if adj.get('n'):
            a1 += (f" Walls then moved (up to {100 * adj['shift_px'] * s:.0f} cm) so that {adj['n']} of those dimensions "
                   f"are drawn as printed")
            if adj.get('dropped'):
                a1 += f"; {len(adj['dropped'])} did not agree with the drawing and were not forced"
            a1 += '.'
        if chk.get('area'):
            dev = chk.get('dev', 0.0)
            what = 'private area (net spaces + half of the partitions)' if kind == 'private' else 'built area (gross, with walls)'
            a1 += f" Declared {chk['area']:.1f} m² vs {what} measured at this scale: {100 * dev:+.1f} %."
        out['assume1'] = a1
    elif chk.get('area'):
        if kind == 'gross':
            out['scaled_from'] = 'scaled from the declared built (gross) area.'
            out['assume1'] = (f"1. Scale derived from the declared built area {chk['area']:.1f} m² (gross footprint with walls); "
                              f"net interior {net:.1f} m². No room dimensions printed on the plan to cross-check.")
        else:
            out['scaled_from'] = 'scaled from the declared private area.'
            out['assume1'] = (f"1. Scale derived from the declared private area {chk['area']:.1f} m² (net spaces + half of the partitions); "
                              f"net interior {net:.1f} m². No room dimensions printed on the plan to cross-check.")
    return out


def make_pdf(model, out_pdf, project='Marketing floor plan', unit='Unit', area=None, fin=None, area_kind=None, image=None):
    P = Plan(model, fin)
    from . import sections
    cuts = sections.pick_cuts(P) if (fin and SHOW_OBJECTS) else []
    net = sum(r['area'] for r in P.rooms if not r.get('exterior'))
    lay = plan_layout(P)
    quantities(P)
    # v0.5: G-001, A-101, A-102 y, con la versión acabada, A-103 pisos, A-104 muros y cielos, A-105 eléctrico
    extra = [('A-103', 'Floor finishes plan', 'finishes', 'FLOOR FINISHES PLAN'),
             ('A-104', 'Walls & ceilings plan', 'walls', 'WALLS & CEILINGS PLAN'),
             ('A-105', 'Electrical layout (schematic)', 'electrical', 'ELECTRICAL LAYOUT (SCHEMATIC)')]
    if SHOW_OBJECTS:
        extra.append(('A-106', 'Furniture layout', 'furniture', 'FURNITURE LAYOUT'))
    if fin and getattr(P, 'move_in', None):
        extra.append((f'A-10{len(extra) + 3}', 'Furniture & move-in check', 'movein', 'FURNITURE & MOVE-IN CHECK'))
    n = 3 + ((len(extra) + len(cuts)) if fin else 0)
    meta = dict(project=project, unit=unit, area=area or model.get('area_m2'), net=net, P=P, plan_layout=lay,
                date=datetime.date.today().isoformat(), sheet_n=n)
    meta.update(scale_texts(model, P))
    _CUR['meta'] = meta; _CUR['P'] = P; _CUR['movein'] = bool(fin and getattr(P, 'move_in', None))
    c = canvas.Canvas(out_pdf, pagesize=(PAGE_W, PAGE_H))
    c.setTitle(f'{project} — {unit} — architectural plan set')
    c.setAuthor('Zero Mouse Clicks')
    sc = f"1:{lay['scale']}"
    index = [('G-001', 'Cover sheet & index', 'n.t.s.'), ('A-101', 'Floor plan', sc), ('A-102', 'Quantity takeoff & openings', 'as noted')]
    if fin:
        index += [(num, ttl, sc) for num, ttl, _, _ in extra]
        index += [(f'A-20{i + 1}', cut['title'].title().replace('  ', ' '), f"1:{sections.section_scale(P, cut, SCALES)}") for i, cut in enumerate(cuts)]
    meta['sheet_i'] = 1
    sheet_cover(c, P, meta, index, image)
    meta['sheet_i'] = 2
    sheet_plan(c, P, meta, cuts=cuts)
    meta['sheet_i'] = 3
    sheet_schedules(c, P, meta, lay['scale'])
    if fin:
        for i, (num, _, mode, title) in enumerate(extra):
            meta['sheet_i'] = 4 + i
            sheet_plan(c, P, meta, mode=mode, title=title, number=num)
        for i, cut in enumerate(cuts):
            meta['sheet_i'] = 4 + len(extra) + i
            meta['panel'] = None
            meta['keyplan'] = dict(cut=cut, cuts=[q for q in cuts if q is not cut])
            sections.sheet_section(c, P, meta, cut, f'A-20{i + 1}', _frame, F, FB, FRAME, TB_W, SCALES, _dim)
    c.save()
    return P
