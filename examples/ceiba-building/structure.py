from ifcwrite import Model, box, elev, poly, rect
from layout import *

LB = lambda: ('Pset_ColumnCommon', {'LoadBearing': True})


def build():
    m = Model('Structure', 'str')
    # foundations: isolated footings, a mat under the core, pedestals and grade beams
    core = {(1, 1), (2, 1), (1, 2), (2, 2)}
    for i, x in enumerate(GX):
        for j, y in enumerate(GY):
            if (i, j) not in core:
                a = 1.0 if j == 1 or i in (1, 2) else .85
                m.add('IfcFooting', f'Isolated footing {a * 2:.1f} x {a * 2:.1f} x 0.45 m', LV[0], [box(x - a, y - a, -1.5, x + a, y + a, -1.05, 'concrete')], pre='PAD_FOOTING')
            m.add('IfcColumn', 'Concrete pedestal 400 x 400 mm', LV[0], [box(x - .2, y - .2, -1.05, x + .2, y + .2, -.15, 'concrete')], pre='COLUMN')
    m.add('IfcFooting', 'Core mat footing 500 mm', LV[0], [box(6.7, 5.1, -1.55, 13.3, 12.4, -1.05, 'concrete')], pre='PAD_FOOTING')
    for i, x in enumerate(GX):
        for j in range(2):
            m.add('IfcFooting', 'Grade beam footing 300 x 400 mm', LV[0], [box(x - .15, GY[j] + .2, -.55, x + .15, GY[j + 1] - .2, -.15, 'concrete')], pre='FOOTING_BEAM')
    for y in GY:
        for i in range(3):
            m.add('IfcFooting', 'Grade beam footing 300 x 400 mm', LV[0], [box(GX[i] + .2, y - .15, -.55, GX[i + 1] - .2, y + .15, -.15, 'concrete')], pre='FOOTING_BEAM')
    m.add('IfcSlab', 'Concrete slab on grade 150 mm', LV[0], [poly(rect(-E, -E, 20 + E, 11.5 + E), -.15, 0, 'conc_lt')], pre='BASESLAB')

    # suspended slabs, poured around the stair, the lift, the shafts, the bathroom risers and the kitchen chase
    core_h = [rect(*STAIR), rect(*LIFT), rect(*SHAFT), rect(*CHASE)]
    a, b = rect(*RISER), rect(*mrect(RISER, True))
    slab = lambda lv, x1, holes: m.add('IfcSlab', 'Concrete slab 200 mm', LV[lv], [poly(rect(-E, -E, x1, 11.5 + E), Z[lv] - T, Z[lv], 'conc_lt', holes)], pre='FLOOR', props=('Pset_SlabCommon', {'LoadBearing': True, 'FireRating': '2 h'}))
    slab(1, 20 + E, core_h + [a, b])
    slab(2, 20 + E, core_h + [a, b])
    slab(3, 12.825, core_h + [a])
    m.add('IfcSlab', 'Concrete slab 200 mm', LV[3], [box(7.5, 6.2, TOP - T, 12.5, 11.7, TOP, 'conc_lt')], pre='ROOF')
    for lv, mm in APTS:
        x0, _, x1, _ = mrect((.8, 0, 6.8, 0), mm)
        m.add('IfcSlab', 'Concrete balcony slab 180 mm', LV[lv], [box(x0, -1.9, Z[lv] - .2, x1, -E, Z[lv] - .02, 'conc_lt')], pre='FLOOR')

    # frame
    for lv in range(3):
        for i, x in enumerate(GX):
            for y in GY:
                if lv < 2 or i < 3:
                    m.add('IfcColumn', 'Concrete column 350 x 350 mm', LV[lv], [box(x - .175, y - .175, Z[lv], x + .175, y + .175, Z[lv + 1] - T, 'concrete')], pre='COLUMN', props=LB())
    for x in GX[1:3]:
        for y in GY[1:]:
            m.add('IfcColumn', 'Concrete column 350 x 350 mm', LV[3], [box(x - .175, y - .175, Z[3], x + .175, y + .175, TOP - T, 'concrete')], pre='COLUMN', props=LB())
    for lv in range(1, 4):
        n = 3 if lv < 3 else 2
        z0, z1 = Z[lv] - BD, Z[lv] - T
        bm = lambda *q: m.add('IfcBeam', 'Concrete beam 300 x 450 mm', LV[lv], [box(q[0], q[1], z0, q[2], q[3], z1, 'concrete')], pre='BEAM')
        for i in range(n):
            for j, y in enumerate(GY):
                if not (i == 1 and j == 2):
                    bm(GX[i] + .175, y - .15, GX[i + 1] - .175, y + .15)
        for i in range(n + 1):
            for j in range(2):
                if not (i in (1, 2) and j == 1):
                    bm(GX[i] - .15, GY[j] + .175, GX[i] + .15, GY[j + 1] - .175)

    # core walls, with the doors of the stair and the lift
    for lv in range(4):
        z0, z1 = Z[lv], (Z + [TOP])[lv + 1] - T
        w = lambda s: m.add('IfcWall', 'Concrete core wall 200 mm', LV[lv], [s], pre='SHEAR', props=('Pset_WallCommon', {'LoadBearing': True, 'FireRating': '2 h', 'IsExternal': False}))
        d = z0 + 2.12
        w(box(7.5, 6.175, z0, 7.7, 11.325, z1, 'concrete'))
        w(box(12.3, 6.175, z0, 12.5, 11.325, z1, 'concrete'))
        front = [(7.7, z0), (8.2, z0), (8.2, d), (9.14, d), (9.14, z0)]
        if lv < 3:
            front += [(10.9, z0), (10.9, d), (11.8, d), (11.8, z0)]
        w(elev('x', 6.3, .2, front + [(12.3, z0), (12.3, z1), (7.7, z1)], 'concrete'))
        w(box(7.775, 11.4, z0, 12.225, 11.6, z1, 'concrete'))
        w(box(10.2, 6.5, z0, 10.4, 11.4, z1, 'concrete'))
        w(box(10.4, 8.6, z0, 12.3, 8.8, z1, 'concrete'))

    # stairs: two flights and a landing per floor
    for lv in range(3):
        h2, n = H[lv] / 2, 11 if lv == 0 else 9
        rise, tread = h2 / n, 2.5 / (n - 1)
        for k, (x0, z0, sgn, y0) in enumerate([(7.72, Z[lv], 1, 7.7), (9.02, Z[lv] + h2, -1, 10.2)]):
            p = [(y0, z0)]
            for s in range(n - 1):
                p += [(y0 + sgn * s * tread, z0 + (s + 1) * rise), (y0 + sgn * (s + 1) * tread, z0 + (s + 1) * rise)]
            p += [(y0 + sgn * 2.5, z0 + (n - 1) * rise - .2), (y0 + sgn * .3, z0)] if k == 0 and lv == 0 else [(y0 + sgn * 2.5, z0 + (n - 1) * rise - .2), (y0, z0 - .16)]
            if sgn < 0:
                p = p[::-1]
            m.add('IfcStairFlight', 'Concrete stair flight 1.2 m', LV[lv], [elev('y', x0, 1.16, p, 'conc_lt')], pre='STRAIGHT')
        zl = Z[lv] + h2
        m.add('IfcSlab', 'Stair landing 160 mm', LV[lv], [box(7.7, 10.2, zl - .16, 10.2, 11.4, zl, 'conc_lt')], pre='LANDING')
    return m
