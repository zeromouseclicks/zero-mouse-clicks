from ifcwrite import Model, box, cyl
from layout import *
from plumbing import run

SUP, EXH, OA, REF = ('Supply air', 'AIRCONDITIONING'), ('Exhaust air', 'EXHAUST'), ('Outdoor air', 'VENTILATION'), ('Refrigerant', 'REFRIGERATION')


def duct(m, sys, lv, x0, y0, x1, y1, z0, z1, mat='duct', typ=None):
    w = min(abs(x1 - x0), abs(y1 - y0))
    m.add('IfcDuctSegment', typ or f'Rectangular duct {round(w * 1000)} x {round((z1 - z0) * 1000)}', LV[lv], [box(x0, y0, z0, x1, y1, z1, mat)], system=sys, pre='RIGIDSEGMENT')


def grille(m, sys, lv, axis, x, y, z, w=.4, h=.15):
    """wall grille: slats in a frame, facing along the axis"""
    d = .02
    q = (lambda a, b, u, v: box(x + a, y - d / 2, z + u, x + b, y + d / 2, z + v, 'white')) if axis == 'x' else (lambda a, b, u, v: box(x - d / 2, y + a, z + u, x + d / 2, y + b, z + v, 'white'))
    s = [q(-w / 2, w / 2, -h / 2, -h / 2 + .015), q(-w / 2, w / 2, h / 2 - .015, h / 2), q(-w / 2, -w / 2 + .015, -h / 2, h / 2), q(w / 2 - .015, w / 2, -h / 2, h / 2)]
    s += [q(-w / 2, w / 2, -h / 2 + .035 + i * .03, -h / 2 + .045 + i * .03) for i in range(int((h - .05) / .03))]
    m.add('IfcAirTerminal', f'Supply grille {round(w * 1000)} x {round(h * 1000)}' if sys == SUP else f'Exhaust grille {round(w * 1000)} x {round(h * 1000)}', LV[lv], s, system=sys, pre='GRILLE')


def fcu(m, lv, x0, y0, x1, y1, z0, z1, typ):
    m.add('IfcUnitaryEquipment', typ, LV[lv], [box(x0, y0, z0, x1, y1, z1, 'unit'), box(x0 + .05, y0 + .05, z0 - .02, x1 - .05, y1 - .05, z0, 'ductx')], system=SUP, pre='SPLITSYSTEM')


def build():
    m = Model('HVAC', 'hva')
    Y, xr, xe = 8.95, 3.97, 4.45
    # ---------- apartments: a ducted fan coil over the corridor ceiling ----------
    for lv, mm in APTS:
        z, X = Z[lv], lambda x: mx(x, mm)
        z0, z1 = z + 2.49, z + 2.67
        fcu(m, lv, X(5.95), 5.38, X(6.95), 5.8, z0, z1 + .02, 'Ducted fan coil unit 5 kW')
        duct(m, SUP, lv, X(3.2), 5.45, X(5.9), 5.75, z0, z1)
        duct(m, SUP, lv, X(1.1), 5.5, X(3.15), 5.7, z0, z1)
        m.add('IfcDuctFitting', 'Duct reducer 300 to 200', LV[lv], [box(X(3.15), 5.48, z0, X(3.2), 5.72, z1, 'duct')], system=SUP, pre='TRANSITION')
        m.add('IfcDuctFitting', 'Flexible duct connector', LV[lv], [box(X(5.9), 5.42, z0, X(5.95), 5.78, z1, 'dark')], 'duct', system=SUP, pre='CONNECTOR')
        for x, w in ((1.7, .2), (4.3, .2)):
            duct(m, SUP, lv, X(x) - w / 2, 5.13, X(x) + w / 2, 5.45 if x > 3 else 5.5, z0 + .02, z1 - .02)
            grille(m, SUP, lv, 'x', X(x), 5.12, (z0 + z1) / 2)
        for x, y0 in ((1.3, 5.7), (5.3, 5.75)):
            duct(m, SUP, lv, X(x) - .1, y0, X(x) + .1, 6.47, z0 + .02, z1 - .02)
            grille(m, SUP, lv, 'x', X(x), 6.48, (z0 + z1) / 2)
        grille(m, EXH, lv, 'x', X(6.75), 5.13, z + 2.58, .5, .15)      # return
        # refrigerant lines to the riser, over the corridor and the powder room
        run(m, REF, lv, [(X(6.4), 5.8, z + 2.6), (X(6.4), 6.2, z + 2.6), (X(4.6), 6.2, z + 2.6), (X(4.6), 8.86, z + 2.6), (X(xr), 8.86, z + 2.6), (X(xr), Y, z + 2.6)], 25, name='Copper pipe, refrigerant', mat='refrig')
        # bathroom exhaust
        for y, s in ((8.0, 1), (9.9, -1)):
            m.add('IfcAirTerminal', 'Exhaust grille with fan 100 mm', LV[lv], [box(X(xe) - .14, y - .14, z + 2.44, X(xe) + .14, y + .14, z + 2.62, 'white'), box(X(xe) - .16, y - .16, z + 2.405, X(xe) + .16, y + .16, z + 2.42, 'white')], system=EXH, pre='GRILLE')
            m.add('IfcDuctSegment', 'Round duct 100 mm, exhaust', LV[lv], [cyl((X(xe), y + s * .14, z + 2.54), (X(xe), Y, z + 2.54), .05, 'ductx')], system=EXH, pre='RIGIDSEGMENT')
    # ---------- risers ----------
    for mm in (False, True):
        top, X = (2 if mm else 3), lambda x: mx(x, mm)
        for lv in range(1, top + 1):
            b = Z[lv + 1] if lv < top else Z[lv] + .75
            a = Z[lv] + (2.54 if lv == 1 else 0)
            m.add('IfcDuctSegment', 'Round duct 125 mm, exhaust riser', LV[lv], [cyl((X(xe), Y, a), (X(xe), Y, b), .0625, 'ductx')], system=EXH, pre='RIGIDSEGMENT')
        m.add('IfcAirTerminal', 'Exhaust roof cowl 125 mm', LV[top], [cyl((X(xe), Y, Z[top] + .75), (X(xe), Y, Z[top] + .8), .16, 'alu')], system=EXH, pre='LOUVRE')
    # refrigerant: from Level 1 to the roof units; the east apartment has its own unit on the terrace
    for lv in (1, 2, 3):
        a, b = Z[lv] + (2.6 if lv == 1 else 0), (Z[lv + 1] if lv < 3 else Z[3] + .35)
        run(m, REF, lv, [(xr, Y, a), (xr, Y, b)], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    run(m, REF, 3, [(xr, Y, Z[3] + .35), (xr, 8.6, Z[3] + .35), (2.5, 8.6, Z[3] + .35)], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    ex = mx(xr, True)
    run(m, REF, 1, [(ex, Y, Z[1] + 2.6), (ex, Y, Z[2])], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    run(m, REF, 2, [(ex, Y, Z[2]), (ex, Y, Z[2] + .5), (ex, 10.2, Z[2] + .5)], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    vrf = lambda: [box(-.55, -.3, .1, .55, .3, 1.35, 'unit'), cyl((-.02, -.31, .95), (-.02, -.3, .95), .27, 'dark'), cyl((-.02, -.31, .4), (-.02, -.3, .4), .27, 'dark'), box(-.5, -.3, 0, -.4, .3, .1, 'steel'), box(.4, -.3, 0, .5, .3, .1, 'steel')]
    for x in (.9, 2.3):
        m.put('IfcUnitaryEquipment', 'VRF outdoor unit 22 kW', LV[3], 'vrf', vrf, x, 9.4, Z[3] + .12, 0, system=REF, pre='SPLITSYSTEM')
    m.put('IfcUnitaryEquipment', 'VRF outdoor unit 22 kW', LV[2], 'vrf', vrf, 16.0, 10.55, Z[2] + .3, 0, system=REF, pre='SPLITSYSTEM')

    # ---------- Level 1: exposed ducts over the café and the coworking ----------
    for mm in (False, True):
        X = lambda x: mx(x, mm)
        cx = X(3.6)
        z0, z1 = 2.93, 3.23
        fcu(m, 0, cx - .6, 6.55, cx + .6, 7.35, 2.9, 3.24, 'Ducted fan coil unit 14 kW')
        m.add('IfcDuctFitting', 'Flexible duct connector', LV[0], [box(cx - .24, 6.45, z0, cx + .24, 6.55, z1, 'dark')], 'duct', system=SUP, pre='CONNECTOR')
        duct(m, SUP, 0, cx - .25, 3.9, cx + .25, 6.45, z0, z1)
        m.add('IfcDuctFitting', 'Duct reducer 500 to 350', LV[0], [box(cx - .21, 3.8, z0, cx + .21, 3.9, z1, 'duct')], system=SUP, pre='TRANSITION')
        duct(m, SUP, 0, cx - .175, 1.7, cx + .175, 3.8, z0, z1)
        for y in (2.2, 3.3):
            for s in (-1, 1):
                grille(m, SUP, 0, 'y', cx + s * .186, y, 3.08, .5, .18)
        for y in (4.4, 5.6):
            for s in (-1, 1):
                grille(m, SUP, 0, 'y', cx + s * .261, y, 3.08, .5, .18)
        for y in (8.6,):
            grille(m, EXH, 0, 'y', X(3.18), 9.6, 2.6, .3, .2)
    # refrigerant for the two Level 1 units, up the bathroom risers
    run(m, REF, 0, [(3.6, 7.35, 3.1), (3.6, 7.62, 3.1), (4.6, 7.62, 3.1), (4.6, 8.8, 3.1), (xr, 8.8, 3.1), (xr, Y, 3.1), (xr, Y, 3.9)], 25, name='Copper pipe, refrigerant', mat='refrig')
    run(m, REF, 1, [(xr, Y, 3.9), (xr, Y, Z[1] + 2.6)], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    run(m, REF, 0, [(16.4, 7.35, 3.1), (16.4, 7.62, 3.1), (15.4, 7.62, 3.1), (15.4, 8.8, 3.1), (ex, 8.8, 3.1), (ex, Y, 3.1), (ex, Y, 3.9)], 25, name='Copper pipe, refrigerant', mat='refrig')
    run(m, REF, 1, [(ex, Y, 3.9), (ex, Y, Z[1] + 2.6)], 32, name='Copper pipe, refrigerant riser', mat='refrig')
    # café kitchen: hood and exhaust through the north wall
    m.add('IfcElectricAppliance', 'Kitchen exhaust hood, stainless', LV[0], [box(-.15, 7.9, 1.95, .75, 9.0, 2.3, 'chrome'), box(.25, 8.2, 2.3, .75, 8.7, 2.6, 'chrome')], system=EXH)
    duct(m, EXH, 0, .3, 8.25, .7, 8.65, 2.6, 3.45, 'ductx', 'Kitchen exhaust duct 400 x 400, riser')
    duct(m, EXH, 0, .3, 8.65, .7, 11.8, 3.05, 3.45, 'ductx', 'Kitchen exhaust duct 400 x 400')
    grille(m, EXH, 0, 'x', .5, 11.94, 3.25, .5, .45)

    # ---------- fresh air: heat recovery unit on the roof, riser in the core shaft, coworking and hall ----------
    rx, ry = 11.35, 10.1
    for lv in range(4):
        a, b = (3.0 if lv == 0 else Z[lv]), (Z[lv + 1] if lv < 3 else TOP - .5)
        duct(m, OA, lv, rx - .2, ry - .2, rx + .2, ry + .2, a, b, 'ductx', 'Outdoor air riser duct 400 x 400')
    duct(m, OA, 0, rx + .2, ry - .15, 13.4, ry + .15, 2.95, 3.21, 'ductx', 'Outdoor air duct 300 x 260')
    duct(m, OA, 0, 13.4, 5.2, 13.7, ry + .15, 2.95, 3.21, 'ductx', 'Outdoor air duct 300 x 260')
    for y in (5.6, 6.9):
        grille(m, SUP, 0, 'y', 13.39, y, 3.08, .4, .18)
    zr = Z[3]
    duct(m, OA, 3, rx + .2, ry - .2, 12.55, ry + .2, zr + 1.0, zr + 1.4, 'ductx', 'Outdoor air duct 400 x 400, roof')
    m.add('IfcAirToAirHeatRecovery', 'Heat recovery ventilation unit 1500 m3/h', LV[3], [box(10.45, 9.0, zr + .15, 11.85, 9.7, zr + 1.1, 'unit'), box(10.5, 8.98, zr + .3, 10.95, 9.0, zr + .9, 'dark')], system=OA, pre='FIXEDPLATECOUNTERFLOWEXCHANGER')
    grille(m, OA, 3, 'y', 12.76, ry, zr + 1.2, .5, .5)
    return m
