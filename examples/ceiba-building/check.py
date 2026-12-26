"""Checks the six models: valid IFC4, and no hard clash between disciplines (bounding boxes, walls and slabs aside: pipes go through them in sleeves)."""
import itertools
import multiprocessing
import pathlib
import sys

import ifcopenshell
import ifcopenshell.geom
import ifcopenshell.validate

D = pathlib.Path(__file__).resolve().parents[2] / 'docs/apps/new-bim-5d/samples/ceiba'
SKIP = ('IfcWall', 'IfcSlab', 'IfcSpace', 'IfcSite', 'IfcCovering', 'IfcRoof', 'IfcGeographicElement', 'IfcAirTerminal')
boxes, bad = [], 0
for p in sorted(D.glob('*.ifc')):
    f = ifcopenshell.open(str(p))
    log = ifcopenshell.validate.json_logger()
    ifcopenshell.validate.validate(f, log, express_rules='--rules' in sys.argv)
    print(p.name)
    # IFC4 itself has a typo in the rule for IfcTransformer ("IfcTranformerType"), so that rule can never pass
    log.statements = [s for s in log.statements if 'ifctranformertype' not in str(s)]
    for s in log.statements[:5]:
        print('   ', str(s.get('message'))[:300])
    print('   ', len(log.statements), 'validation messages')
    bad += len(log.statements)
    st = ifcopenshell.geom.settings()
    st.set('use-world-coords', True)
    it = ifcopenshell.geom.iterator(st, f, multiprocessing.cpu_count())
    n = 0
    if it.initialize():
        while True:
            s = it.get()
            e = f.by_id(s.id)
            v = s.geometry.verts
            n += 1
            if not e.is_a() in SKIP and len(v):
                boxes.append((p.stem, e.ObjectType, e.Name, [min(v[i::3]) for i in range(3)], [max(v[i::3]) for i in range(3)]))
            if not it.next():
                break
    print('   ', n, 'shapes')
tol, seen = .012, {}
SINKS = ('cabinet', 'counter', 'Vanity')      # pipes and basins belong inside these
for a, b in itertools.combinations(boxes, 2):
    if a[0] != b[0] and not any(w in a[1] + b[1] for w in SINKS) and 'site' not in a[0] + b[0] and all(a[3][i] + tol < b[4][i] and b[3][i] + tol < a[4][i] for i in range(3)):
        k = (a[1], b[1])
        seen.setdefault(k, []).append([round((max(a[3][i], b[3][i]) + min(a[4][i], b[4][i])) / 2, 2) for i in range(3)])
for k, v in sorted(seen.items(), key=lambda x: -len(x[1])):
    print(len(v), k, v[:3])
print(sum(map(len, seen.values())), 'overlaps of bounding boxes to look at')
sys.exit(bool(bad))
