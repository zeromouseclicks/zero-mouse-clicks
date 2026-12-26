import math

from ifcwrite import Model, box, cyl, mesh
from layout import *
from plumbing import run

PWR, LGT, PV, COM = ('Power', 'ELECTRICAL'), ('Lighting', 'LIGHTING'), ('Solar power', 'POWERGENERATION'), ('Data', 'DATA')

FX = {
    'pend': ('Pendant light', lambda: [cyl((0, 0, 0), (0, 0, .9), .006, 'dark'), cyl((0, 0, -.2), (0, 0, 0), .16, 'bronze'), cyl((0, 0, -.215), (0, 0, -.2), .14, 'lamp')]),
    'down': ('Downlight LED 12 W', lambda: [cyl((0, 0, -.012), (0, 0, .07), .06, 'lamp'), cyl((0, 0, -.015), (0, 0, -.01), .075, 'white')]),
    'lin': ('Linear LED light 1.5 m, suspended', lambda: [box(-.75, -.03, 0, .75, .03, .06, 'white'), box(-.74, -.025, -.008, .74, .025, 0, 'lamp'), cyl((-.6, 0, .06), (-.6, 0, .75), .004, 'dark'), cyl((.6, 0, .06), (.6, 0, .75), .004, 'dark')]),
    'disc': ('Ceiling light LED disc 24 W', lambda: [cyl((0, 0, -.07), (0, 0, 0), .2, 'white'), cyl((0, 0, -.08), (0, 0, -.07), .185, 'lamp')]),
    'wall': ('Exterior wall light', lambda: [box(-.05, -.09, -.12, .05, 0, .12, 'bronze'), box(-.04, -.08, -.13, .04, -.01, -.12, 'lamp')]),
    'out': ('Duplex outlet 120 V', lambda: [box(-.036, -.012, -.057, .036, 0, .057, 'white'), box(-.012, -.014, -.035, .012, -.012, -.012, 'dark'), box(-.012, -.014, .012, .012, -.012, .035, 'dark')]),
    'sw': ('Light switch', lambda: [box(-.036, -.012, -.057, .036, 0, .057, 'white'), box(-.014, -.018, -.03, .014, -.012, .03, 'alu')]),
    'data': ('Data outlet RJ45', lambda: [box(-.036, -.012, -.057, .036, 0, .057, 'alu')]),
    'smoke': ('Smoke detector', lambda: [cyl((0, 0, -.05), (0, 0, 0), .055, 'white')]),
}
POLE = lambda: [cyl((0, 0, 0), (0, 0, 5.2), .055, 'dark'), box(-.05, -1.1, 5.12, .05, .05, 5.18, 'dark'), box(-.12, -1.35, 5.1, .12, -.85, 5.17, 'dark'), box(-.1, -1.32, 5.085, .1, -.88, 5.1, 'lamp'), box(-.15, -.15, 0, .15, .15, .12, 'concrete')]
BOLL = lambda: [cyl((0, 0, 0), (0, 0, .72), .05, 'dark'), cyl((0, 0, .72), (0, 0, .8), .05, 'lamp'), cyl((0, 0, .8), (0, 0, .82), .055, 'dark')]


def build():
    m = Model('Electrical', 'ele')

    def fx(key, lv, x, y, z, rot=0, sys=LGT):
        typ, make = FX[key]
        cls, pre = {'out': ('IfcOutlet', 'POWEROUTLET'), 'data': ('IfcOutlet', 'DATAOUTLET'), 'sw': ('IfcSwitchingDevice', 'TOGGLESWITCH'), 'smoke': ('IfcSensor', 'SMOKESENSOR')}.get(key, ('IfcLightFixture', 'POINTSOURCE'))
        m.put(cls, typ, LV[lv], key, make, x, y, z, rot, system=sys, pre=pre)

    def conduit(lv, pts, dn=25, sys=PWR):
        run(m, sys, lv, pts, dn, cls='IfcCableCarrierSegment', name='EMT conduit', mat='conduit', joint=False)

    def tray(lv, x0, y0, x1, y1, z, w=.3):
        ax = abs(x1 - x0) > abs(y1 - y0)
        a, b = (min(x0, x1), max(x0, x1)) if ax else (min(y0, y1), max(y0, y1))
        c = y0 if ax else x0
        q = (lambda s0, s1, u, v, h0, h1: box(s0, c + u, z + h0, s1, c + v, z + h1, 'tray')) if ax else (lambda s0, s1, u, v, h0, h1: box(c + u, s0, z + h0, c + v, s1, z + h1, 'tray'))
        s = [q(a, b, -w / 2, -w / 2 + .012, 0, .06), q(a, b, w / 2 - .012, w / 2, 0, .06)] + [q(a + .1 + i * .3, a + .13 + i * .3, -w / 2, w / 2, 0, .015) for i in range(int((b - a - .1) / .3) + 1)]
        m.add('IfcCableCarrierSegment', f'Cable tray, ladder {round(w * 1000)} mm', LV[lv], s, system=PWR, pre='CABLELADDERSEGMENT')

    def board(typ, lv, x0, y0, x1, y1, z0, z1, cls='IfcElectricDistributionBoard', sys=PWR, mat='panel', pre=None):
        m.add(cls, typ, LV[lv], [box(x0, y0, z0, x1, y1, z1, mat), box(x0 + .03, y0 - .008, z0 + .03, x1 - .03, y0, z1 - .03, 'unit') if abs(x1 - x0) > abs(y1 - y0) else box(x1, y0 + .03, z0 + .03, x1 + .008, y1 - .03, z1 - .03, 'unit')], mat, system=sys, pre=pre)

    # ---------- electrical room ----------
    board('Transformer 150 kVA, dry type', 0, 12.65, 10.3, 13.55, 11.1, FF, 1.5, 'IfcTransformer', pre='VOLTAGE')
    board('Main switchboard 400 A', 0, 12.55, 7.75, 12.95, 8.75, FF, 2.0, pre='SWITCHBOARD')
    board('Meter bank, 5 meters', 0, 12.55, 8.9, 12.75, 9.8, .9, 1.8, pre='DISTRIBUTIONBOARD')
    board('Solar inverter 20 kW', 0, 14.45, 11.12, 15.05, 11.31, 1.0, 1.7, 'IfcTransformer', PV, 'unit', 'INVERTER')
    board('Battery storage 26 kWh', 0, 14.35, 10.95, 15.05, 11.3, FF, .9, 'IfcElectricFlowStorageDevice', PV, 'white', 'BATTERY')
    tray(0, 12.9, 8.3, 12.9, 5.05, 3.12)
    tray(0, 13.0, 5.05, 5.0, 5.05, 3.12)
    tray(0, 13.0, 4.6, 19.2, 4.6, 3.42, .2)
    conduit(0, [(12.75, 8.25, 2.0), (12.75, 8.25, 3.12)], 50)
    # solar and data risers in the core shaft
    for lv in range(4):
        a, b = (3.35 if lv == 0 else Z[lv]), (Z[lv + 1] if lv < 3 else Z[3] + 2.2)
        conduit(lv, [(12.15, 9.05, a), (12.15, 9.05, b)], 40, PV)
        conduit(lv, [(12.0, 9.05, a), (12.0, 9.05, b)], 32, COM)
    conduit(0, [(12.15, 9.05, 3.35), (14.7, 9.05, 3.35), (14.7, 11.2, 3.35), (14.7, 11.2, 1.7)], 40, PV)
    # over the stair at ceiling height, never through the lift shaft, and down to the panels
    conduit(3, [(12.15, 9.05, Z[3] + 2.2), (6.9, 9.05, Z[3] + 2.2), (6.9, 9.05, Z[3] + .22), (6.9, 5.05, Z[3] + .22)], 40, PV)
    # power riser to the apartments in the kitchen chase
    conduit(0, [(10.28, 5.05, 3.17), (10.28, 4.2, 3.17), (10.28, 4.2, Z[1])], 40)
    conduit(1, [(10.28, 4.2, Z[1]), (10.28, 4.2, Z[2])], 40)
    conduit(2, [(10.28, 4.2, Z[2]), (10.28, 4.2, Z[2] + 2.6)], 40)

    # ---------- apartments ----------
    for lv, mm in APTS:
        z, X = Z[lv], lambda x: mx(x, mm)
        r = lambda a: -a if mm else a
        px = X(7.72)
        board('Apartment panel 100 A, 18 circuits', lv, px if not mm else px - .36, 4.22, px + .36 if not mm else px, 4.33, z + 1.5, z + 2.1, pre='CONSUMERUNIT')
        c = px + (.18 if not mm else -.18)
        zc = z + 2.72
        conduit(lv, [(10.28, 4.2, z + 2.6), (10.28, 4.28, z + 2.6), (c, 4.28, z + 2.6), (c, 4.28, z + 2.1)], 40)
        conduit(lv, [(c, 4.24, z + 2.1), (c, 4.24, zc), (X(.8), 4.24, zc)], 25, LGT)
        for x, y in ((1.55, 8.9), (3.95, 7.5), (6.2, 8.9)):
            conduit(lv, [(X(x), 4.24, zc), (X(x), y, zc)], 20, LGT)
        for x in (3.2, 6.3):
            conduit(lv, [(X(x), 4.24, zc), (X(x), 2.2, zc)], 20, LGT)
        cl = z + H[lv] - T
        fx('pend', lv, X(6.3), 1.85, cl - .9)
        fx('pend', lv, X(6.3), 2.55, cl - .9)
        fx('disc', lv, X(3.2), 2.2, cl)
        fx('disc', lv, X(1.0), 2.2, cl)
        fx('disc', lv, X(1.55), 8.9, cl)
        fx('disc', lv, X(6.2), 8.9, cl)
        for d in (-.4, .4):
            fx('pend', lv, X(8.7) + d, 2.0, cl - .9)
        for x, y in ((1.5, 5.8), (3.6, 5.95), (7.2, 5.8), (3.7, 7.2), (3.95, 10.4), (4.0, 9.6)):
            fx('down', lv, X(x), y, z + 2.42)
        if lv == 2:
            fx('pend', lv, 11.4, 1.6, cl - .9)
        for x, y, rot in ((1.9, 5.14, 0), (4.6, 5.14, 0), (-.175, .6, 90), (-.175, 4.7, 90), (.6, 11.325, 0), (2.4, 11.325, 0), (3.04, 7.0, 270), (4.86, 7.4, 90), (7.48, 8.3, 270), (5.2, 11.325, 0), (2.6, 6.34, 0), (8.0, 4.34, 0)):
            fx('out', lv, X(x), y, z + (.4 if y != 4.34 else 1.15), r(rot), PWR)
        for x, y, rot in ((5.6, 5.14, 0), (2.25, 6.46, 180), (6.55, 6.46, 180), (4.25, 6.34, 0), (7.54, 5.72, 270)):
            fx('sw', lv, X(x), y, z + 1.15, r(rot))
        fx('data', lv, X(3.0), 5.14, z + .4, 0, COM)
        fx('data', lv, X(4.86), 9.3, z + .4, r(90), COM)
        for x, y, h in ((3.8, 3.4, cl), (4.6, 5.8, z + 2.42), (.6, 7.4, cl), (6.9, 7.2, cl)):
            fx('smoke', lv, X(x), y, h, 0, COM)
        for x in (1.6, 6.2):
            fx('wall', lv, X(max(x, .95)), -E, z + 2.2)
    for lv in (1, 2):
        for x in (8.4, 10.0, 11.6):
            fx('down', lv, x, 5.4, Z[lv] + 2.42)
        fx('smoke', lv, 9.2, 5.6, Z[lv] + 2.42, 0, COM)

    # ---------- Level 1 ----------
    for x, y in ((.8, 2.0), (.8, 3.9), (6.4, 2.0), (6.4, 4.0), (1.0, 5.7), (2.0, 5.7), (3.0, 5.7)):
        fx('pend', 0, x, y, 2.9)
    for x in (8.6, 10.0, 11.4):
        for y in (1.9, 3.1):
            fx('pend', 0, x, y, 2.9)
    for x in (8.5, 10.0, 11.5):
        fx('disc', 0, x, 5.4, 3.8)
    for y in (2.3, 5.1):
        for x in (14.6, 18.4):
            fx('lin', 0, x, y, 3.05)
    for x, y in ((1.4, 8.6), (1.4, 10.2), (3.95, 8.1), (3.95, 10.4), (16.05, 8.1), (16.05, 10.4), (18.6, 8.6), (18.6, 9.5), (18.6, 10.4)):
        fx('down', 0, x, y, 2.9 if x < 17 else 2.95)
    for x, y in ((6.2, 9.6), (13.9, 9.4)):
        fx('disc', 0, x, y, 3.8)
    for x, y, rot in ((-.175, 4.9, 90), (-.175, 1.4, 90), (20.175, 4.9, 270), (20.175, 1.4, 270), (13.0, 7.44, 0), (14.6, 7.44, 0), (6.9, 7.44, 0), (5.4, 7.44, 0), (20.175, 8.0, 270), (20.175, 10.9, 270), (6.0, 7.56, 180), (13.9, 7.56, 180), (2.0, 7.56, 180)):
        fx('out', 0, x, y, .4, rot, PWR)
    for x, y, rot in ((2.1, 7.44, 0), (3.7, 7.44, 0), (16.3, 7.44, 0), (20.175, 7.2, 270)):
        fx('sw', 0, x, y, 1.15, rot)
    for x, y in ((13.6, 7.44), (15.0, 7.44)):
        fx('data', 0, x, y, .4, 0, COM)
    for x, y in ((3.6, 1.6), (10.9, 4.9), (14.6, 3.6), (6.9, 9.0), (14.4, 8.0)):
        fx('smoke', 0, x, y, 3.8, 0, COM)
    for x in (0, 7.6, 12.4, 20.0):
        fx('wall', 0, x, -.175, 2.4)

    # ---------- roof: solar panels tilted 10 degrees to the south ----------
    zr, w, l, a = Z[3] + .12, 1.12, 1.76, math.radians(10)
    cy, sz = l * math.cos(a), l * math.sin(a)

    def panel():
        p = lambda dx, dy, t: (dx, dy * math.cos(a) - t * math.sin(a), .18 + dy * math.sin(a) + t * math.cos(a))
        def slab(x0, y0, x1, y1, t0, t1, mat):
            v = [p(x, y, t) for t in (t0, t1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
            q = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            return mesh(v, [t for f in q for t in ((f[0], f[1], f[2]), (f[0], f[2], f[3]))], mat)
        s = [slab(0, 0, w, l, 0, .035, 'alu')]
        s += [slab(.025 + i * .357, .025 + j * .428, .025 + i * .357 + .35, .025 + j * .428 + .42, .035, .038, 'pv') for i in range(3) for j in range(4)]
        return s + [box(.1, .1, 0, .14, .14, .19, 'alu'), box(w - .14, .1, 0, w - .1, .14, .19, 'alu'), box(.1, cy - .16, 0, .14, cy - .12, .18 + sz * .9, 'alu'), box(w - .14, cy - .16, 0, w - .1, cy - .12, .18 + sz * .9, 'alu')]
    for j, y in enumerate((.35, 2.75, 5.15)):
        for i in range(10 if j < 2 else 5):
            if (i, j) == (8, 1):      # room for the kitchen vent
                continue
            m.put('IfcSolarDevice', 'Solar photovoltaic panel 440 W', LV[3], 'pv', panel, .35 + i * 1.16, y, zr, system=PV, pre='SOLARPANEL')
        conduit(3, [(.4, y - .1, zr + .1), (.35 + (10 if j < 2 else 5) * 1.16, y - .1, zr + .1)], 25, PV)

    # ---------- site: street lights, path lights and car chargers ----------
    for x, y, rot in ((-5, -8.75, 0), (4.6, -8.75, 0), (14.2, -8.75, 0), (23.4, -7.2, 90)):
        m.put('IfcLightFixture', 'Street light pole LED 5 m', LV[0], 'pole', POLE, x, y, 0, rot, system=LGT, pre='DIRECTIONSOURCE')
    for x, y in ((-4.7, -3.0), (-4.7, .5), (-4.7, 4), (7.7, -5.2), (12.3, -5.2), (3, 15.6), (8, 15.6), (13, 15.6), (18, 15.6)):
        m.put('IfcLightFixture', 'Bollard light LED 0.8 m', LV[0], 'boll', BOLL, x, y, 0, 0, system=LGT, pre='POINTSOURCE')
    ch = lambda: [box(-.12, -.08, 0, .12, .08, 1.35, 'white'), box(-.09, -.085, .95, .09, -.08, 1.2, 'pv'), box(-.03, -.12, .6, .03, -.08, .8, 'dark')]
    for y in (2.6, 5.2):
        m.put('IfcElectricAppliance', 'EV charger 11 kW, appliance on post', LV[0], 'ev', ch, 21.35, y, 0, 90, system=PWR)
    conduit(0, [(20.9, 9.0, -.5), (20.9, 2.6, -.5)], 50)
    conduit(0, [(12.75, 12.4, -.5), (20.9, 12.4, -.5), (20.9, 9.0, -.5)], 50)
    conduit(0, [(20.9, 2.6, -.5), (20.9, -8.5, -.5), (-5, -8.5, -.5)], 50, LGT)
    return m
