"""Imagen de folleto -> juego de planos (v5). Sin tokens: 3 modelos ONNX pequeños + reglas.

El núcleo (`steps`) es un generador que pide al exterior dos cosas: correr un modelo
(('infer', nombre, x)) y leer textos (('ocr', [imágenes])). Así el mismo código corre en Python
(onnxruntime + Tesseract, `run`) y en el navegador (onnxruntime-web + tesseract.js, ver docs/app).
"""
import copy
import os
import cv2, numpy as np
from .vectorize import vectorize, SP, DR, WN, MS, AP, MU
from .vectorize5 import vectorize5
from . import finish, drawing, refine, debug as dbg, texts, calib, adjust, rectify, objects

ADJUST = True        # v0.4: las cotas impresas mandan también en el sitio (zmc/adjust.py)
RECTIFY = True       # v0.6: fotos de celular: se endereza la hoja (perspectiva) y el giro antes de leer (zmc/rectify.py)

MODELS = {'v4': ('unet_v4.onnx', 768), 'v5': ('unet_v5.onnx', 768), 'v2': ('unet_v2.onnx', 640), 'v3': ('unet_v3.onnx', 768),
          'objects': ('unet_objects.onnx', 768), 'walls': ('unet_walls.onnx', 768)}
# weight of the wall reader (dec. 2026: walls of any colour) against v2, v3 and v4, one each: to find the plan in the image,
# and in each reading of the plan. It is drawn with all of them and the one whose spaces make more sense stays (objects.sense);
# a later reading has to beat an earlier one by EDGE
WALLS, READINGS, EDGE = 0.0, (0.0, 3.0, 60.0), 0.03

_S = {}
def _sess(name):
    if name not in _S:
        import onnxruntime as ort
        d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'models')
        opt = ort.SessionOptions(); opt.log_severity_level = 3
        _S[name] = ort.InferenceSession(os.path.join(d, MODELS[name][0]), opt, providers=['CPUExecutionProvider'])
    return _S[name]

def local_backend(req):
    """Atiende las peticiones del generador en Python: modelos con onnxruntime, textos con Tesseract."""
    if req[0] == 'infer':
        s = _sess(req[1])
        return s.run(None, {s.get_inputs()[0].name: req[2][None].astype(np.float32)})[0][0]
    if req[0] == 'ocr':
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(len(req[1]) or 1) as ex:
            psm = req[2] if len(req) > 2 else 11
            return list(ex.map(lambda im: texts._tess(im, psm, 40 if psm == 11 else 10), req[1]))
    raise ValueError(req[0])

def drive(gen, backend=local_backend):
    """Corre un generador de pasos atendiendo sus peticiones con `backend` (síncrono)."""
    try:
        req = next(gen)
        while True:
            req = gen.send(backend(req))
    except StopIteration as e:
        return e.value

def _probs(name, im):
    # modelos con forma dinámica: se rellena solo hasta el siguiente múltiplo de 32 (antes, siempre 640/768).
    # A 768 px un modelo pedía ~650 MB de memoria en onnxruntime-web; a 448, ~150 MB (el iPhone se cerraba).
    h, w = im.shape[:2]; n = max(64, -(-max(h, w) // 32) * 32)
    x = np.full((n, n, 3), 255, np.uint8); x[:h, :w] = im
    z = (yield ('infer', name, x))[:h, :w]
    e = np.exp(z - z.max(-1, keepdims=True)); return e / e.sum(-1, keepdims=True)

def _fused(im):
    """Probabilidades: 5 clases (fondo, espacio, muro, puerta, ventana) promediando v2+v3+v4, y objetos de v4.
    v5 (dic. 2026, entrenado con cocinas abiertas y neveras de folleto) suma solo los aparatos fijos donde está seguro:
    solo, v5 perdía sofás y camas en la sala; así el baño sale con tina, sanitario y lavamanos y la sala no cambia."""
    p4 = yield from _probs('v4', im)
    p5 = yield from _probs('v5', im)
    sure = (p5[..., 6] > 0.6) & (np.argmax(p5, -1) == 6)
    p4 = p4.copy(); p4[..., 6] = np.where(sure, np.maximum(p4[..., 6], p5[..., 6]), p4[..., 6])
    q = p4[..., :5].copy(); q[..., 1] += p4[..., 5:].sum(-1)
    p2 = yield from _probs('v2', im)
    p3 = yield from _probs('v3', im)
    pw = yield from _probs('walls', im)
    return (q + p2 + p3) / 3.0, p4, pw


def predict(im, tta=False):
    """Versión síncrona de `predict_steps` (modelos locales)."""
    return drive(predict_steps(im, tta))

def predict_steps(im, tta=False, both=False):
    """Máscara de 8 clases. Lado máximo 640. Con tta=True promedia tres resoluciones (resultado más estable:
    una sola resolución cambia de plano según el tamaño de la imagen). both=True: una máscara por peso de READINGS."""
    acc = [np.array(v) for v in (yield from _fused(im))]
    if tta:
        h, w = im.shape[:2]
        n = 1
        for f in (0.85, 0.72):
            if max(h, w) * f < 352:
                continue
            sm = cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_AREA)
            more = yield from _fused(sm)
            for v, z in zip(acc, more):
                v += cv2.resize(z, (w, h), interpolation=cv2.INTER_LINEAR)
            n += 1
        for v in acc:
            v /= n
    st, p4, pw = acc
    ob = np.argmax(p4[..., 5:], -1).astype(np.uint8) + 5
    out = []
    for k in (READINGS if both else (WALLS,)):
        m = np.argmax(st + k / 3.0 * pw, -1).astype(np.uint8)
        use = (m == 1) & (p4[..., 5:].sum(-1) > p4[..., 1]); m[use] = ob[use]
        out.append(m)
    return out if both else out[0]

def _fit(im, side):
    r = side / max(im.shape[:2])
    return cv2.resize(im, None, fx=r, fy=r, interpolation=cv2.INTER_AREA if r < 1 else cv2.INTER_CUBIC)

def run(path, area, proj, unit, pdf, legacy=False, debug=None, side=None, area_kind=None):
    """Imagen -> PDF. area: área privada en m² (None = leerla del folleto). Devuelve el modelo y un resumen.
    `path` puede ser una ruta o una imagen BGR (numpy); `pdf` una ruta o un archivo abierto (BytesIO)."""
    im0 = cv2.imread(path) if isinstance(path, str) else path
    if im0 is None:
        raise FileNotFoundError(f'Cannot read image: {path}')
    return drive(steps(im0, area, proj, unit, pdf, legacy, debug, side, area_kind=area_kind))

def steps(im0, area, proj, unit, pdf, legacy=False, debug=None, side=None, progress=None, area_kind=None, side_max=None):
    """Núcleo de `run` como generador de pasos (ver arriba). progress(etapa) avisa el avance; con datos
    (image, mask, box, mod, fin) entrega resultados intermedios para mostrarlos mientras se trabaja.
    area_kind: definición del área dada ('private' | 'gross' | None = no se sabe; se trata como privada).
    side_max: lado máximo de la imagen que leen los modelos (teléfonos: 512, para no agotar la memoria)."""
    say = progress or (lambda *_, **__: None)
    info = {}
    if RECTIFY and not legacy:
        im0, _, rinfo = rectify.rectify(im0)
        if rinfo:
            info['rectified'] = rinfo
    cands = []                   # áreas declaradas: (rango, m², tipo)
    if area is not None:
        cands = [(0, float(area), area_kind)]
    else:                        # sin área: se busca en el folleto («Área privada: 47 m²»)
        say('area')
        w1 = yield from texts.read_words_steps(im0, 1600)
        w2 = yield from texts.read_words_steps(im0, 2200)
        cands = texts.find_areas(w1 + w2)
        info['areas_read'] = cands
        if legacy and not cands:
            raise ValueError('No private area given and none could be read from the image')
    area0 = cands[0][1] if cands else None
    if legacy:
        area = area0
        im = _fit(im0, side or 448); m = yield from predict_steps(im)
        mod = vectorize(m.copy(), area); fin = finish.build(im, m, mod)
    else:
        say('locate')
        imc = _fit(im0, 448); mc = yield from predict_steps(imc)
        mc, _ = refine.wall_color_filter(imc, mc)
        x0, y0, x1, y1 = refine.plan_bbox(mc)
        say('found', image=imc, mask=mc, box=(x0, y0, x1, y1))
        k = im0.shape[1] / imc.shape[1]
        box = [int(x0 * k), int(y0 * k), int(np.ceil(x1 * k)), int(np.ceil(y1 * k))]
        crop = im0[box[1]:box[3], box[0]:box[2]]
        fixed = side is not None
        top = side_max or 640
        side = side or top
        say('read')
        im = _fit(crop, side); m = yield from predict_steps(im, tta=fixed)
        # v0.5.1: si hay muro pegado a un borde del recorte, la planta se cortó: se abre ese lado y se vuelve a leer
        H0, W0 = im0.shape[:2]
        for _ in range(2):
            cut = refine.cut_sides(m, box, im0.shape)
            if not cut:
                break
            gx, gy = int(0.12 * (box[2] - box[0])) + 8, int(0.12 * (box[3] - box[1])) + 8
            box = [max(0, box[0] - gx) if 'l' in cut else box[0], max(0, box[1] - gy) if 't' in cut else box[1],
                   min(W0, box[2] + gx) if 'r' in cut else box[2], min(H0, box[3] + gy) if 'b' in cut else box[3]]
            info.setdefault('crop_grown', []).append(''.join(cut))
            crop = im0[box[1]:box[3], box[0]:box[2]]
            im = _fit(crop, side); m = yield from predict_steps(im, tta=fixed)
        info['crop'] = tuple(box)
        if not fixed:
            # resolución normalizada: ~55 px por metro, que es lo que el modelo vio al entrenar
            m1, _ = refine.wall_color_filter(im, m)
            say('seen', image=im, mask=m1)
            if area0:
                ppm = 1.0 / vectorize5(m1.copy(), area0, image=im)['m_per_px']
                if ppm > 64:
                    side = int(np.clip(side * 55 / ppm, min(416, top), top))
                    im = _fit(crop, side)
                info['ppm'] = round(ppm, 1)
            m = yield from predict_steps(im, tta=True, both=True)
        info['side'] = side
        info['kx'] = im.shape[1] / crop.shape[1]; info['ky'] = im.shape[0] / crop.shape[0]
        ms = m if isinstance(m, list) else [m]
        m, like = refine.wall_color_filter(im, ms[0], info)
        say('seen', image=im, mask=m)
        say('texts')
        words, labs, dims = yield from texts.read_texts_steps(crop, 2800)
        kk = im.shape[1] / crop.shape[1]
        say('vector')
        tries = []; im1, area1, err = im, area, None
        for i, raw in enumerate(ms):
            try:
                mi, like = (m, like) if i == 0 else refine.wall_color_filter(im1, raw)
                mi = mi.copy()
                for w in words:      # lo que el modelo «vio» debajo de un texto no es un objeto ni un vano
                    if w['conf'] >= 60 and len(w['text']) >= 3 and w['h'] * kk < 0.08 * max(im1.shape[:2]):
                        a, b = int(w['x'] * kk), int(w['y'] * kk); c, d = int((w['x'] + w['w']) * kk) + 1, int((w['y'] + w['h']) * kk) + 1
                        sub = mi[b:d, a:c]; sub[np.isin(sub, (DR, WN, MS, AP, MU))] = SP
                mod, im, m2, lb, dm, sc = _scaled_model(im1, mi, copy.deepcopy(labs), copy.deepcopy(dims), kk, cands, like, typed=area1 is not None)
                say('objects')
                what = yield from objects.read_steps(im, mod['m_per_px'], views=1 if side_max else 3)
                fin = finish.build(im, m2, mod, what)
                tries.append((objects.sense(fin['rooms'], fin['pieces']), -i, dict(mod=mod, im=im, m=m2, labs=lb, dims=dm, sc=sc, fin=fin)))
            except Exception as e:   # una lectura sin planta posible no impide usar las otras
                err = err or e
        if not tries:
            raise err
        info['sense'] = [round(t[0], 3) for t in tries]
        score, k_, best = max(tries, key=lambda t: t[0] + EDGE * t[1])
        info['reading'] = -k_
        mod, im, m, labs, dims, sc, fin = (best[k] for k in ('mod', 'im', 'm', 'labs', 'dims', 'sc', 'fin'))
        info.update(sc)
        area = sc['area_used'] if 'area_used' in sc else area0
        info['area'] = area
        say('drawn', image=im, mod=mod, fin=fin)
        info.update(labels=[(l['name'], l['primary']) for l in labs], dims=[(q['a'], q['b']) for q in dims],
                    scale=dict(used=mod['m_per_px'], declared=mod.get('scale_declared'), dims=mod.get('scale_dims'), src=mod['scale_from']))
    say('draw')
    src_img = crop if not legacy else im0
    P = drawing.make_pdf(mod, pdf, project=proj, unit=unit, area=area, fin=fin, area_kind=(mod.get('area_check') or {}).get('kind'),
                         image=src_img)
    if debug:
        cv2.imwrite(debug, dbg.render(im, m, mod, fin, 2), [cv2.IMWRITE_JPEG_QUALITY, 78])
    return dict(mod=mod, fin=fin, W=P.W, H=P.H, im=im, mask=m, info=info, q=drawing.quantities_json(P), scene=drawing.scene_json(P))


def _apply_texts(mod, labs, dims, kk):
    texts.apply(mod, labs, dims, kk)
    mod['scale_dims'] = None


def _scaled_model(im, m, labs, dims, kk, cands, like=None, typed=False):
    """Vectoriza y fija la escala con todas las evidencias (v6):
    1) medidas impresas (si cuadran entre sí); 2) área declarada con su definición; 3) cruce entre ambas."""
    out = {}
    area0, kind0 = (cands[0][1], cands[0][2]) if cands else (None, None)
    mod = vectorize5(m.copy(), area0, image=im)
    _apply_texts(mod, labs, dims, kk)
    fit = calib.fit_dims(mod, m, dims, kk, texts._room_at, like) if dims else None
    if fit and fit['aniso']:
        # folleto estirado: se vuelve a muestrear para que el píxel mida lo mismo en X y en Y
        f = fit['sy'] / fit['sx']
        h, w = m.shape
        nh = int(round(h * f))
        im = cv2.resize(im, (w, nh), interpolation=cv2.INTER_LINEAR)
        m = cv2.resize(m, (w, nh), interpolation=cv2.INTER_NEAREST)
        if like is not None:
            like = cv2.resize(like.astype(np.uint8), (w, nh), interpolation=cv2.INTER_NEAREST) > 0
        sy_ = lambda q: dict(q, y=q['y'] * f, h=q.get('h', 10) * f)
        labs = [sy_(q) for q in labs]; dims = [sy_(q) for q in dims]
        out['stretch_corrected'] = round(float(f), 4)
        mod = vectorize5(m.copy(), area0, image=im, scale=fit['sx'])
        _apply_texts(mod, labs, dims, kk)
        fit2 = calib.fit_dims(mod, m, dims, kk, texts._room_at, like)
        if fit2:
            fit2['aniso_before'] = (fit['sx'], fit['sy'])
            fit = fit2
    if fit and cands and fit['n_rooms'] < 3:
        # pocas medidas y un área que no cuadra con nada (±30 %): la lectura de medidas es dudosa
        terms0 = calib.area_terms(dict(mod, net_px=calib.regrow(mod)), im)
        s_ = float(np.sqrt(fit['sx'] * fit['sy']))
        if min(abs(calib.classify_area(c[1], s_, terms0)[1]) for c in cands) > 0.30:
            out['dims_rejected'] = dict(n=fit['n'], rooms=fit['n_rooms'])
            fit = None
    if fit:
        s = float(np.sqrt(fit['sx'] * fit['sy']))
        if abs(np.log(s / mod['s0'])) > 0.03:            # los vanos se clasifican en metros: rehacer con la escala buena
            mod = vectorize5(m.copy(), area0, image=im, scale=s)
            _apply_texts(mod, labs, dims, kk)
        mod['m_per_px'] = s
        mod['scale_from'] = f"{fit['n']} room dimensions printed on the plan"
        mod['scale_fit'] = fit
        out['dims_fit'] = dict(n=fit['n'], rooms=fit['n_rooms'], of=fit['n_values'], spread=fit['spread'], aniso=fit['aniso'])
        if ADJUST:
            h_old, w_old = m.shape
            res = adjust.apply(mod, im, m, fit, like)
            if res is not None:
                mod, im, m, like, wx, wy, ainfo = res
                ainfo['residual_cm'] = adjust.check(mod, m, fit, wx, wy)
                mod['adjust_info'] = ainfo
                xo, yo = np.arange(w_old + 1.0), np.arange(h_old + 1.0)        # para llevar puntos al plano ajustado
                mod['warp'] = dict(x_old=xo.tolist(), x_new=wx.fwd(xo).tolist(), y_old=yo.tolist(), y_new=wy.fwd(yo).tolist())
                out['adjust'] = dict(n=ainfo['n'], dropped=len(ainfo['dropped']), shift_cm=round(ainfo['shift_px'] * s * 100, 1),
                                     residual_cm=ainfo['residual_cm'])
    mod['net_px'] = calib.regrow(mod)
    terms = calib.area_terms(mod, im)
    mod['area_terms_px'] = terms
    if fit:
        chk = []
        for c in cands:
            k, e = calib.classify_area(c[1], mod['m_per_px'], terms)
            if c[2] and c[2] != k:                     # el rótulo manda sobre la definición; se informa el desvío
                k = c[2]; e = c[1] / (terms[k] * mod['m_per_px'] ** 2) - 1
            chk.append(dict(area=c[1], kind=k, dev=round(float(e), 4)))
        if not typed:
            # un número leído que no cuadra con nada (±15 %) no es el área del apartamento: se ignora
            chk = [q for q in chk if abs(q['dev']) <= 0.15]
        out['area_used'] = None
        if chk:
            best = min(chk, key=lambda q: (q['kind'] != 'private', abs(q['dev'])))
            mod['area_check'] = best
            out['area_used'] = best['area']
            mod['scale_declared'] = calib.scale_from_area(best['area'], best['kind'], terms)
        out['area_check'] = chk
    elif area0:
        kind = kind0 or 'private'
        s = calib.scale_from_area(area0, kind, terms)
        if abs(np.log(s / mod['s0'])) > 0.04:
            mod = vectorize5(m.copy(), area0, image=im, scale=s)
            _apply_texts(mod, labs, dims, kk)
            mod['net_px'] = calib.regrow(mod); terms = calib.area_terms(mod, im); mod['area_terms_px'] = terms
            s = calib.scale_from_area(area0, kind, terms)
        mod['m_per_px'] = s
        mod['scale_from'] = 'declared area'
        mod['scale_declared'] = s
        mod['area_check'] = dict(area=area0, kind=kind, dev=0.0)
        out['area_used'] = area0
    else:
        raise ValueError('No private area given and none could be read from the image, and the plan has no printed room dimensions')
    mod['area_m2'] = out['area_used'] if 'area_used' in out else area0
    return mod, im, m, labs, dims, out


def summary(r, pdf, area=None):
    """Resumen de una corrida para la página (JSON): cifras, espacios, escala, cantidades y escena 3D. pdf: bytes del PDF."""
    info = r['info']
    rooms = [dict(name=x['name'], area=round(float(x['area']), 2)) for x in r['fin']['rooms'].values()]
    mod = r['mod']
    fit = mod.get('scale_fit') or {}
    chk = mod.get('area_check') or {}
    net = round(float(sum(x['area'] for x in r['fin']['rooms'].values() if x.get('type') != 'patio')), 1)
    return dict(sheets=pdf.count(b'/Type /Page') - pdf.count(b'/Type /Pages'), W=round(float(r['W']), 2), H=round(float(r['H']), 2), area=info.get('area', area),
                area_read=area is None, rooms=rooms, net=net,
                scale=dict(src='dims' if fit else 'area', n=int(fit.get('n', 0)), of=int(fit.get('n_values', 0)),
                           spread=round(float(fit.get('spread') or 0), 4), stretch=info.get('stretch_corrected'),
                           area_kind=chk.get('kind'), area_dev=round(float(chk.get('dev', 0.0)), 4),
                           adj=int((mod.get('adjust_info') or {}).get('n', 0))),
                photo=bool(info.get('rectified')), q=r.get('q'), scene=r.get('scene'))
