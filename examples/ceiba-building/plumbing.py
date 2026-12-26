from ifcwrite import Model, box, cyl, poly
from layout import *

COLD, HOT, SAN, VENT, STORM = (('Domestic cold water', 'DOMESTICCOLDWATER'), ('Domestic hot water', 'DOMESTICHOTWATER'), ('Sanitary drainage', 'SEWAGE'), ('Sanitary vent', 'VENT'), ('Storm water', 'RAINWATER'))
SP = {COLD: ('Copper pipe, cold water', 'cold'), HOT: ('Copper pipe, hot water', 'hot'), SAN: ('PVC pipe, sanitary', 'sewer'), VENT: ('PVC pipe, vent', 'vent'), STORM: ('PVC pipe, storm', 'storm')}
RX = {SAN: 3.42, VENT: 3.58, COLD: 3.72, HOT: 3.84, STORM: 4.15}      # pipes in the bathroom riser (y = 8.95)
KX = {SAN: 9.72, VENT: 9.87, COLD: 9.99, HOT: 10.1}                    # pipes in the kitchen chase (y = 4.2)


def run(m, sys, lv, pts, dn, cls='IfcPipeSegment', name=None, mat=None, joint=True, fit=None):
    """pipe through the points, with a fitting at every turn"""
    name, mat = name or SP[sys][0], mat or SP[sys][1]
    r = dn / 2000 * 1.08
    for i in range(len(pts) - 1):
        m.add(cls, f'{name} {dn} mm', LV[lv], [cyl(pts[i], pts[i + 1], r, mat)], system=sys, pre='CONDUITSEGMENT' if 'Cable' in cls else 'RIGIDSEGMENT')
        if joint and i:
            p = pts[i]
            s = []
            for q in (pts[i - 1], pts[i + 1]):
                d = [b - a for a, b in zip(p, q)]
                L = sum(v * v for v in d) ** .5
                k = min(L, r * 3.2) / L
                s.append(cyl(p, tuple(a + v * k for a, v in zip(p, d)), r * 1.28, mat))
            m.add('IfcPipeFitting', f'{fit or name.split(",")[0].replace("pipe", "elbow")} {dn} mm', LV[lv], s, system=sys, pre='BEND')


WC = lambda: [box(-.18, -.2, .38, .18, 0, .78, 'ceramic'), box(-.19, -.21, .78, .19, .0, .81, 'ceramic'), box(-.11, -.55, 0, .11, -.1, .3, 'ceramic'), cyl((0, -.42, .3), (0, -.42, .41), .19, 'ceramic'), box(-.18, -.42, .3, .18, -.19, .41, 'ceramic')]
LAV = lambda: [cyl((0, 0, 0), (0, 0, .12), .19, 'ceramic'), cyl((0, 0, .12), (0, 0, .125), .165, 'chrome'), cyl((0, .165, .0), (0, .165, .28), .014, 'chrome'), cyl((0, .165, .27), (0, .03, .27), .012, 'chrome')]
SHOWER = lambda: [box(-.78, -.45, 0, .78, .45, .06, 'ceramic'), cyl((.6, .4, .9), (.6, .4, 2.1), .012, 'chrome'), cyl((.6, .4, 2.1), (.6, .15, 2.1), .012, 'chrome'), cyl((.6, .15, 2.06), (.6, .15, 2.1), .11, 'chrome'), box(-.78, -.45, .06, .2, -.44, 2.0, 'glass')]
SINK = lambda: [box(-.3, -.2, -.17, .3, .2, .0, 'chrome'), cyl((0, .2, 0), (0, .2, .3), .014, 'chrome'), cyl((0, .2, .3), (0, .0, .3), .012, 'chrome')]


def valve(m, sys, lv, x, y, z, dn):
    m.add('IfcValve', f'Ball valve {dn} mm', LV[lv], [cyl((x, y, z - .05), (x, y, z + .05), dn / 2000 * 1.7, 'chrome'), box(x - .01, y - .09, z - .01, x + .01, y, z + .01, 'hot' if sys == HOT else 'cold')], system=sys, pre='ISOLATING')


def build():
    m = Model('Plumbing', 'plu')
    Y = 8.95
    # ---------- apartments: bathroom core, twice on Level 2 and once on Level 3 ----------
    for lv, mm in APTS:
        z = Z[lv]
        X = lambda x: mx(x, mm)
        put = lambda typ, key, make, x, y, zz, rot: m.put('IfcSanitaryTerminal', typ, LV[lv], key, make, X(x), y, z + zz, rot, system=SAN)
        put('Water closet, dual flush', 'wc', WC, 3.6, 8.62, FF, 0)
        put('Water closet, dual flush', 'wc', WC, 4.35, 9.28, FF, 180)
        put('Lavatory basin 400 mm', 'lav', LAV, 4.33, 8.42, .83, 0)
        put('Lavatory basin 400 mm', 'lav', LAV, 3.62, 9.46, .83, 180)
        put('Shower tray 1.55 x 0.9 m with mixer', 'shw', SHOWER, 3.95, 10.86, FF, 180 if mm else 0)
        m.put('IfcWasteTerminal', 'Floor drain 50 mm', LV[lv], 'fd', lambda: [box(-.06, -.06, 0, .06, .06, .012, 'chrome')], X(3.95), 9.95, z + FF, system=SAN)
        zd = z - .34      # drains hang under the slab, above the ceiling below
        sx = RX[SAN]
        run(m, SAN, lv - 1, [(X(3.6), 8.3, z + .02), (X(3.6), 8.3, zd), (X(3.6), 8.62, zd), (X(sx), 8.62, zd), (X(sx), Y, zd)], 100)
        run(m, SAN, lv - 1, [(X(4.35), 9.6, z + .02), (X(4.35), 9.6, zd), (X(sx), 9.6, zd), (X(sx), Y, zd)], 100)
        run(m, SAN, lv - 1, [(X(3.95), 10.86, z + .02), (X(3.95), 10.86, zd), (X(3.95), 9.6, zd)], 50)
        run(m, SAN, lv - 1, [(X(4.33), 8.42, z + .8), (X(4.33), 8.42, zd), (X(3.6), 8.42, zd)], 50)
        for sys, h in ((COLD, .5), (HOT, .62)):
            rx, n = RX[sys], 20
            zz = z + h
            run(m, sys, lv, [(X(rx), Y, zz), (X(rx), 8.63, zz)], n)
            run(m, sys, lv, [(X(rx), 8.63, zz), (X(4.33), 8.63, zz)], 15)
            run(m, sys, lv, [(X(rx), Y, zz), (X(rx), 9.29, zz)], n)
            run(m, sys, lv, [(X(rx), 9.29, zz), (X(3.62), 9.29, zz)], 15)
            run(m, sys, lv, [(X(rx), 9.29, zz), (X(4.6 if sys == COLD else 4.66), 9.29, zz), (X(4.6 if sys == COLD else 4.66), 11.28, zz), (X(4.6 if sys == COLD else 4.66), 11.28, z + 1.05)], 15)
            valve(m, sys, lv, X(rx), Y, z + .9, 32)
        run(m, COLD, lv, [(X(3.72), 8.63, z + .5), (X(3.6), 8.63, z + .5)], 15)
        # kitchen: island hob, sink on the back wall
        kx = X(9.05)
        m.put('IfcSanitaryTerminal', 'Kitchen sink with mixer', LV[lv], 'sink', SINK, kx, 4.0, z + .915, 0, system=SAN)
        for sys, h in ((COLD, .5), (HOT, .62), (SAN, .4)):
            run(m, sys, lv, [(kx + (.06 if sys == HOT else -.06 if sys == COLD else 0), 4.1, z + .74), (kx + (.06 if sys == HOT else -.06 if sys == COLD else 0), 4.1, z + h), (KX[sys], 4.1, z + h), (KX[sys], 4.2, z + h)], 50 if sys == SAN else 15)
    # ---------- risers, floor by floor ----------
    for mm in (False, True):
        top = 3 if not mm else 2
        for sys, dn in ((SAN, 100), (VENT, 50), (COLD, 32), (HOT, 25), (STORM, 100)):
            x = mx(RX[sys], mm)
            z0 = {SAN: -.7, STORM: -.86, VENT: 3.66}.get(sys, 3.42)
            for lv in range(top + 1):
                a = z0 if lv == 0 else Z[lv]
                b = Z[lv + 1] if lv < top else {SAN: Z[top] - .34, VENT: Z[top] + .9, COLD: Z[top] - 2.1, HOT: Z[top] - 2.1, STORM: Z[top] - .02}[sys]
                if mm and lv == top and sys not in (VENT, STORM):
                    continue
                if lv == top and b <= a:
                    continue
                run(m, sys, lv, [(x, Y, a), (x, Y, b)], dn)
        m.add('IfcWasteTerminal', 'Roof drain 100 mm with dome strainer', LV[top], [cyl((mx(RX[STORM], mm), Y, Z[top]), (mx(RX[STORM], mm), Y, Z[top] + .16), .13, 'dark')], system=STORM)
    for sys, dn in ((SAN, 75), (VENT, 50), (COLD, 25), (HOT, 20)):
        x = KX[sys]
        z0 = {SAN: -.7, VENT: 4.3}.get(sys, 3.42)
        for lv in range(4):
            a = z0 if lv == 0 else max(Z[lv], z0)
            b = Z[lv + 1] if lv < (3 if sys == VENT else 2) else Z[3] + .9 if lv == 3 else Z[2] + (.4 if sys == SAN else .7)
            if lv == 3 and sys != VENT or b <= a:
                continue
            run(m, sys, lv, [(x, 4.2, a), (x, 4.2, b)], dn)

    # ---------- Level 1: pump room, mains and restrooms ----------
    zc, zh = 3.42, 3.27
    m.add('IfcTank', 'Domestic water tank 2000 L', LV[0], [cyl((5.55, 10.55, .12), (5.55, 10.55, 1.95), .6, 'tank'), cyl((5.55, 10.55, 1.95), (5.55, 10.55, 2.05), .25, 'tank'), box(4.92, 9.92, .02, 6.18, 11.18, .12, 'concrete')], system=COLD, pre='STORAGE')
    pump = lambda: [box(-.3, -.2, 0, .3, .2, .1, 'concrete'), cyl((-.2, 0, .28), (.1, 0, .28), .1, 'panel'), cyl((.1, 0, .28), (.22, 0, .28), .13, 'cold'), cyl((.16, 0, .28), (.16, 0, .62), .025, 'cold')]
    for y in (8.6, 9.2):
        m.put('IfcPump', 'Booster pump 1.5 kW', LV[0], 'pump', pump, 5.5, y, FF, 0, system=COLD, pre='ENDSUCTION')
        run(m, COLD, 0, [(5.66, y, .64), (5.66, y, 1.2), (6.05, y, 1.2)], 32)
    m.add('IfcTank', 'Pressure vessel tank 100 L', LV[0], [cyl((6.55, 8.0, .1), (6.55, 8.0, 1.0), .22, 'hot'), cyl((6.55, 8.0, 0.02), (6.55, 8.0, .1), .15, 'dark')], system=COLD, pre='EXPANSION')
    m.add('IfcTank', 'Heat pump water heater tank 500 L', LV[0], [cyl((6.95, 10.7, .05), (6.95, 10.7, 1.7), .38, 'unit'), cyl((6.95, 10.7, 1.7), (6.95, 10.7, 2.15), .36, 'dark')], system=HOT, pre='STORAGE')
    run(m, COLD, 0, [(6.05, 9.2, 1.2), (6.05, 8.6, 1.2), (6.05, 7.95, 1.2), (6.05, 7.95, zc), (RX[COLD], 7.95, zc), (RX[COLD], Y, zc)], 50)
    run(m, COLD, 0, [(6.05, 7.95, zc), (6.05, 5.5, zc), (KX[COLD], 5.5, zc), (mx(RX[COLD], True), 5.5, zc), (mx(RX[COLD], True), Y, zc)], 40)
    run(m, COLD, 0, [(KX[COLD], 5.5, zc), (KX[COLD], 4.2, zc)], 25)
    run(m, COLD, 0, [(6.05, 9.2, 1.2), (6.95, 9.2, 1.2), (6.95, 10.32, 1.2)], 32)
    run(m, HOT, 0, [(6.95, 10.7, 2.15), (6.95, 10.7, zh), (6.3, 10.7, zh), (6.3, 7.8, zh), (RX[HOT], 7.8, zh), (RX[HOT], Y, zh), (RX[HOT], Y, zc)], 32)
    run(m, HOT, 0, [(6.3, 7.8, zh), (6.3, 5.28, zh), (KX[HOT], 5.28, zh), (mx(RX[HOT], True), 5.28, zh), (mx(RX[HOT], True), Y, zh), (mx(RX[HOT], True), Y, zc)], 32)
    run(m, HOT, 0, [(KX[HOT], 5.28, zh), (KX[HOT], 4.2, zh), (KX[HOT], 4.2, zc)], 20)
    for x, y, z, s in ((6.05, 7.95, 2.2, COLD), (5.66, 8.6, 1.0, COLD), (5.66, 9.2, 1.0, COLD), (6.95, 10.7, 2.6, HOT)):
        valve(m, s, 0, x, y, z, 40)
    for mm in (False, True):
        X = lambda x: mx(x, mm)
        m.put('IfcSanitaryTerminal', 'Water closet, dual flush', LV[0], 'wc', WC, X(3.17), 8.05, FF, -90 if mm else 90, system=SAN)
        m.put('IfcSanitaryTerminal', 'Lavatory basin 400 mm, wall hung', LV[0], 'lav', LAV, X(4.45), 8.46, .8, 0, system=SAN)
        run(m, SAN, 0, [(X(3.5), 8.05, .02), (X(3.5), 8.05, -.7), (X(RX[SAN]), Y, -.7)], 100)
        run(m, SAN, 0, [(X(4.45), 8.48, .78), (X(4.45), 8.48, -.7), (X(3.5), 8.05, -.7)], 50)
        for sys, dx in ((COLD, -.05), (HOT, .07)):
            zz = zc if sys == COLD else zh
            run(m, sys, 0, [(X(RX[sys]), Y, zz), (X(RX[sys]), Y, .6 + dx), (X(RX[sys]), 8.63, .6 + dx), (X(4.45), 8.63, .6 + dx)], 15)
        run(m, SAN, 0, [(X(RX[SAN]), Y, -.7), (X(RX[SAN]), 12.7, -.7)], 100)
        run(m, STORM, 0, [(X(RX[STORM]), Y, -.86), (X(RX[STORM]), 13.3, -.86)], 100)
    m.put('IfcSanitaryTerminal', 'Commercial kitchen sink with mixer', LV[0], 'sink', SINK, 1.6, 10.95, .925, 0, system=SAN)
    run(m, SAN, 0, [(1.6, 11.0, .75), (1.6, 11.0, -.7), (1.6, 12.7, -.7)], 75)
    for sys, dx, zz in ((COLD, -.06, zc), (HOT, .06, zh)):
        run(m, sys, 0, [(RX[sys], Y, zz), (RX[sys], 11.29, zz), (1.6 + dx, 11.29, zz), (1.6 + dx, 11.29, .75)], 15)
    # ---------- underground: sewer and storm collectors to the street, water service ----------
    run(m, SAN, 0, [(KX[SAN], 4.2, -.7), (KX[SAN], 5.3, -.7), (-1.6, 5.3, -.85)], 100)
    run(m, SAN, 0, [(16.58, 12.7, -.7), (-1.6, 12.7, -.85), (-1.6, 5.3, -.87), (-1.6, -9.5, -1.05)], 150)
    run(m, STORM, 0, [(15.85, 13.3, -.86), (-2.4, 13.3, -1.0), (-2.4, -9.5, -1.15)], 150)
    for x, y, s in ((-1.6, 12.7, SAN), (-1.6, 5.3, SAN), (-1.6, -6.9, SAN), (-2.4, 13.3, STORM), (-2.4, -7.9, STORM)):
        m.add('IfcWasteTerminal', 'Inspection chamber, access drain 600 mm', LV[0], [cyl((x, y, -1.3), (x, y, -.06), .28, 'concrete'), cyl((x, y, -.06), (x, y, .012), .3, 'dark')], 'concrete', system=s)
    run(m, COLD, 0, [(-3.2, -9.5, -.8), (-3.2, -5.2, -.8), (-3.2, 14.0, -.8), (5.2, 14.0, -.8), (5.2, 10.9, -.8), (5.2, 10.9, .12)], 40)
    m.add('IfcFlowMeter', 'Water meter in box', LV[0], [box(-3.45, -5.4, -.5, -2.95, -5.0, .0, 'concrete'), box(-3.42, -5.37, 0, -2.98, -5.03, .015, 'cold')], 'cold', system=COLD, pre='WATERMETER')
    return m
