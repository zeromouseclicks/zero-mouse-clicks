"""Prepara el ejemplo que se abre con un clic en New CAD: el folleto docs/img/brochure.jpg ya dibujado.

    python web/sample.py            (necesita tesseract y pdftoppm)

Escribe docs/apps/new-cad/sample/ (plan-set.pdf y summary.json, lo mismo que entrega el motor del navegador) y
las láminas de muestra docs/img/sheets/. La lectura se revisa a mano en web/sample_home.py. Volver a correrlo cada vez que cambie lo que dibuja zmc/ y subir el
?v= de esos dos archivos en docs/apps/new-cad/index.html.
"""
import glob
import json
import os
import subprocess
import sys
import tempfile

import cv2
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from zmc import drawing, pipeline, texts  # noqa: E402
import sample_home  # noqa: E402

SHEETS = ('G-001', 'A-101', 'A-102', 'A-103', 'A-104', 'A-105', 'A-106')


def main():
    if not texts.available():
        sys.exit('Tesseract is needed: the sample reads its scale from the printed dimensions.')
    out = os.path.join(ROOT, 'docs', 'apps', 'new-cad', 'sample')
    os.makedirs(out, exist_ok=True)
    pdf = os.path.join(out, 'plan-set.pdf')
    r = pipeline.run(os.path.join(ROOT, 'docs', 'img', 'brochure.jpg'), None, 'Marketing floor plan', 'Unit', pdf)
    r['mod'], r['fin'] = sample_home.checked(r)            # la lectura, revisada contra el folleto
    P = drawing.make_pdf(r['mod'], pdf, project='Marketing floor plan', unit='Unit', fin=r['fin'], image=cv2.imread(os.path.join(ROOT, 'docs', 'img', 'brochure.jpg')))
    r.update(W=P.W, H=P.H, q=drawing.quantities_json(P), scene=drawing.scene_json(P))
    s = pipeline.summary(r, open(pdf, 'rb').read())
    json.dump(s, open(os.path.join(out, 'summary.json'), 'w'), separators=(',', ':'))
    if s['sheets'] != len(SHEETS):
        sys.exit(f"{s['sheets']} sheets instead of {len(SHEETS)}: the sheet pictures were not updated.")
    with tempfile.TemporaryDirectory() as t:
        subprocess.check_call(['pdftoppm', '-r', '270', '-png', pdf, os.path.join(t, 'p')])
        for name, f in zip(SHEETS, sorted(glob.glob(os.path.join(t, 'p*.png')))):
            im = Image.open(f).convert('RGB')
            for w, tail in ((2233, ''), (560, '_s')):
                im.resize((w, round(w * im.height / im.width)), Image.LANCZOS).save(
                    os.path.join(ROOT, 'docs', 'img', 'sheets', name + tail + '.jpg'), quality=84, optimize=True)
    print(f"{s['sheets']} sheets, {s['net']} m2, {len(s['rooms'])} spaces")


if __name__ == '__main__':
    main()
