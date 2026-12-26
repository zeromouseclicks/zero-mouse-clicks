"""Ceiba Building: the sample project of New BIM 5D, an original small building written as six IFC4 models that share
the same axes, levels and origin.

    pip install ifcopenshell
    python build.py            # writes docs/apps/new-bim-5d/samples/ceiba/*.ifc
"""
import pathlib
import sys

import architecture
import electrical
import hvac
import plumbing
import site_model
import structure

OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'docs/apps/new-bim-5d/samples/ceiba'
OUT.mkdir(parents=True, exist_ok=True)
for mod, name in ((architecture, 'architecture'), (structure, 'structure'), (plumbing, 'plumbing'), (electrical, 'electrical'), (hvac, 'hvac'), (site_model, 'site')):
    p = OUT / f'ceiba-{name}.ifc'
    n = mod.build().write(p)
    print(f'{name:13} {n:5} elements  {p.stat().st_size / 1e6:.2f} MB')
