import math

from ifcwrite import Model, box, cyl, elev, mesh, poly, rect
from layout import *

BEAMS_Y = [(-.15, .15), (5.85, 6.15), (11.35, 11.65)]        # beams a wall along Y goes under
FT = .25                                                     # façade thickness


def outline(s0, s1, z0, z1, doors=(), dips=()):
    """elevation polygon of a wall: door gaps from the floor and dips under the beams"""
    p = [(s0, z0)]
    for a, b, h in sorted(doors):
        p += [(a, z0), (a, z0 + h), (b, z0 + h), (b, z0)]
    p.append((s1, z0))
    top, dz = [], BD - T
    for a, b in sorted(dips):
        a, b = max(a, s0), min(b, s1)
        if b - a > .01:
            top += [(a, z1), (a, z1 - dz), (b, z1 - dz), (b, z1)]
    seq = [(s0, z1)] + top + [(s1, z1)]
    out = []
    for q in p + seq[::-1]:
        if not out or abs(out[-1][0] - q[0]) + abs(out[-1][1] - q[1]) > 1e-6:
            out.append(q)
    return out


def build():
    m = Model('Architecture', 'arc')
    A = m.add

    # ---------- doors, windows and glazing ----------
    def door(typ, lv, axis, pos, a, b, h=2.1, t=.12, leaf='oak', frame='white', fire=None):
        z = Z[lv] + FF
        e = lambda s0, s1, z0, z1, p, tt, mat: elev(axis, p, tt, [(s0, z0), (s1, z0), (s1, z1), (s0, z1)], mat)
        s = [e(a, a + .05, z, z + h, pos, t, frame), e(b - .05, b, z, z + h, pos, t, frame), e(a, b, z + h, z + h + .05, pos, t, frame),
             e(a + .05, b - .05, z + .01, z + h, pos + t / 2 - .02, .04, leaf), e(b - .17, b - .13, z + .95, z + 1.1, pos + t / 2 - .06, .12, 'chrome')]
        A('IfcDoor', typ, LV[lv], s, leaf, pre='DOOR', props=('Pset_DoorCommon', {'FireRating': fire or 'none', 'IsExternal': 'Exterior' in typ}))

    def glazed(cls, typ, lv, axis, pos, a, b, z0, z1, n, t=.09, mid=None, pre=None):
        """a framed opening with n panes, in the middle of the façade"""
        e = lambda s0, s1, u0, u1, p, tt, mat: elev(axis, p, tt, [(s0, u0), (s1, u0), (s1, u1), (s0, u1)], mat)
        f = .05
        s = [e(a, b, z0, z0 + f, pos, t, 'bronze'), e(a, b, z1 - f, z1, pos, t, 'bronze')]
        w = (b - a - f) / n
        s += [e(a + i * w, a + i * w + f, z0 + f, z1 - f, pos, t, 'bronze') for i in range(n + 1)]
        if mid:
            s += [e(a + f, b - f, mid, mid + f, pos, t, 'bronze')]
        s += [e(a + i * w + f, a + (i + 1) * w, z0 + f, z1 - f, pos + t / 2 - .012, .024, 'glass') for i in range(n)]
        A(cls, typ, LV[lv], s, 'glass', pre=pre)

    def facade(lv, axis, pos, s0, s1, z0, z1, wins=(), doors=(), gaps=()):
        """brick wall; wins: (a, b, sill, head, panes); doors: (a, b, head, panes); gaps: (a, b, head), for doors placed apart"""
        holes = [[(a, Z[lv] + s), (b, Z[lv] + s), (b, Z[lv] + h), (a, Z[lv] + h)] for a, b, s, h, _ in wins]
        A('IfcWall', 'Exterior wall: brick veneer, insulation and stud, 250 mm', LV[lv], [elev(axis, pos, FT, outline(s0, s1, z0, z1, [(a, b, h) for a, b, h, *_ in list(doors) + list(gaps)]), 'brick', holes)],
          pre='STANDARD', props=('Pset_WallCommon', {'IsExternal': True, 'LoadBearing': False, 'ThermalTransmittance': .35}))
        for a, b, s, h, n in wins:
            glazed('IfcWindow', f'Aluminium window {b - a:.1f} x {h - s:.1f} m', lv, axis, pos + .1, a, b, Z[lv] + s, Z[lv] + h, n, pre='WINDOW')
            o = -.03 if pos < 5 else FT - .01      # precast sill
            q = (a - .05, pos + o, b + .05, pos + o + .04) if axis == 'x' else (pos + o, a - .05, pos + o + .04, b + .05)
            if s > .1:
                A('IfcBuildingElementProxy', 'Window sill trim, precast', LV[lv], [box(q[0], q[1], Z[lv] + s - .08, q[2], q[3], Z[lv] + s, 'conc_lt')])
        for a, b, h, n in doors:
            glazed('IfcDoor', f'Sliding glass door {b - a:.1f} x {h:.1f} m', lv, axis, pos + .1, a, b, Z[lv] + FF, Z[lv] + h, n, pre='DOOR')

    def part(lv, axis, c, s0, s1, doors=(), typ='Interior partition 120 mm', t=.12, dips=None, z1=None, mat='gypsum', leaf='Wood door 800 x 2100 mm'):
        d = BEAMS_Y if dips is None and axis == 'y' else dips or []
        A('IfcWall', typ, LV[lv], [elev(axis, c - t / 2, t, outline(s0, s1, Z[lv], z1 or Z[lv + 1] - T, [(a, b, 2.17) for a, b in doors], d), mat)], pre='PARTITIONING' if t < .15 else 'STANDARD',
          props=('Pset_WallCommon', {'IsExternal': False, 'LoadBearing': False, 'FireRating': '1 h' if 'rated' in typ else 'none'}))
        for a, b in doors:
            door(leaf, lv, axis, c - t / 2, a, b, t=t, leaf='oak' if 'Wood' in leaf else 'panel', frame='white' if 'Wood' in leaf else 'dark', fire='60 min' if 'Fire' in leaf else None)

    # ---------- façade ----------
    W, N, EA = -E, 11.675, 20.175
    zt = lambda lv: Z[lv + 1] - T
    # Level 1: glass set back behind the arcade, brick on the sides
    facade(0, 'y', W, .87, N, 0, zt(0), wins=[(1.6, 4.6, .45, 2.9, 3), (5.2, 6.8, .45, 2.9, 2), (8.6, 10.2, 1.5, 2.9, 2)])
    facade(0, 'y', EA, .87, N, 0, zt(0), wins=[(1.6, 4.6, .45, 2.9, 3), (5.2, 6.8, .45, 2.9, 2), (8.2, 10.6, .9, 2.9, 2)])
    facade(0, 'x', N, W, 20 + E, 0, zt(0), wins=[(.6, 2.4, 1.5, 2.9, 2), (3.55, 4.35, 2.1, 2.9, 1), (15.65, 16.45, 2.1, 2.9, 1), (17.6, 19.6, .9, 2.9, 2)], gaps=[(5.7, 6.7, 2.17), (13.3, 14.3, 2.17)])
    xs = [-.17, 1.38, 2.93, 4.48, 6.03, 7.58, 9.0, 11.0, 12.42, 13.97, 15.52, 17.07, 18.62, 20.17]
    y0, zh, zc, dr = 1.0, 2.75, Z[1] - BD, {3: 'café', 6: 'lobby', 9: 'coworking'}
    for i, x in enumerate(xs):
        A('IfcMember', 'Curtain wall mullion 60 x 120 mm, aluminium', LV[0], [box(x - .03, y0, 0, x + .03, y0 + .12, zc, 'bronze')], pre='MULLION')
        if i == len(xs) - 1:
            break
        a, b = x + .03, xs[i + 1] - .03
        A('IfcMember', 'Curtain wall transom 60 x 120 mm, aluminium', LV[0], [box(a, y0, zh, b, y0 + .12, zh + .06, 'bronze')], pre='MULLION')
        A('IfcPlate', 'Curtain wall vision glass', LV[0], [box(a, y0 + .045, zh + .06, b, y0 + .075, zc, 'glass')], pre='CURTAIN_PANEL')
        if i in dr:
            mid = (a + b) / 2
            s = []
            for u, v in ((a, mid - .003), (mid + .003, b)):
                s += [box(u, y0 + .03, .02, u + .06, y0 + .09, zh, 'bronze'), box(v - .06, y0 + .03, .02, v, y0 + .09, zh, 'bronze'), box(u + .06, y0 + .03, .02, v - .06, y0 + .09, .12, 'bronze'),
                      box(u + .06, y0 + .03, zh - .07, v - .06, y0 + .09, zh, 'bronze'), box(u + .06, y0 + .05, .12, v - .06, y0 + .07, zh - .07, 'glass')]
            s += [cyl((mid + d, y0 - .02, .8), (mid + d, y0 - .02, 1.7), .014, 'chrome') for d in (-.12, .12)]
            A('IfcDoor', 'Aluminium and glass entrance door, two leaves', LV[0], s, 'glass', pre='DOOR', name=f'Entrance door {dr[i]}')
        else:
            A('IfcPlate', 'Curtain wall vision glass', LV[0], [box(a, y0 + .045, 0, b, y0 + .075, zh, 'glass')], pre='CURTAIN_PANEL')
    for a, b in ((.15, 7.45), (7.75, 12.25), (12.55, 19.85)):      # closes the gap between the beams, over the glass
        A('IfcPlate', 'Curtain wall spandrel panel, aluminium', LV[0], [box(a, y0 + .03, zc, b, y0 + .09, zt(0), 'bronze')], pre='CURTAIN_PANEL')
    A('IfcCovering', 'Exterior soffit, timber boards', LV[0], [box(-.17, -.4, 3.42, 20.17, .99, 3.45, 'timber')], pre='CLADDING')
    A('IfcBuildingElementProxy', 'Entrance canopy, steel and timber', LV[0], [box(8.6, -1.5, 3.02, 11.4, .98, 3.1, 'bronze'), box(8.64, -1.46, 3.0, 11.36, .96, 3.02, 'timber')] +
      [cyl((x, -1.3, 3.1), (x, -.17, 3.5), .012, 'bronze') for x in (8.8, 11.2)])
    A('IfcBuildingElementProxy', 'Building sign letters', LV[0], [x for i, ch in enumerate('CEIBA') for x in letter(ch, 9.0 + i * .42)])

    # upper levels
    side = [(1.6, 4.2, .9, 2.45, 2), (7.6, 9.8, .9, 2.45, 2)]
    facade(1, 'x', W, W, 20 + E, Z[1], zt(1), wins=[(7.9, 9.5, .3, 2.45, 2), (10.5, 12.1, .3, 2.45, 2)], doors=[(1.2, 6.4, 2.45, 4), (13.6, 18.8, 2.45, 4)])
    facade(1, 'y', W, -.175, N, Z[1], zt(1), wins=side)
    facade(1, 'y', EA, -.175, N, Z[1], zt(1), wins=side)
    north = [(.7, 2.3, .9, 2.45, 2), (3.55, 4.35, 1.65, 2.45, 1), (5.5, 6.9, .9, 2.45, 2)]
    facade(1, 'x', N, W, 20 + E, Z[1], zt(1), wins=north + [(20 - b, 20 - a, s, h, n) for a, b, s, h, n in north])
    facade(2, 'x', W, W, 12.825, Z[2], zt(2), wins=[(8.4, 11.4, .3, 2.45, 3)], doors=[(1.2, 6.4, 2.45, 4)])
    facade(2, 'y', W, -.175, N, Z[2], zt(2), wins=side)
    facade(2, 'x', N, W, 12.825, Z[2], zt(2), wins=north)
    facade(2, 'y', 12.575, -.175, N, Z[2], zt(2), doors=[(.9, 3.7, 2.45, 2), (4.75, 5.65, 2.15, 1)])
    # bulkhead
    facade(3, 'x', 5.575, 7.25, 12.75, Z[3], TOP, doors=[(8.2, 9.14, 2.12, 1)])
    facade(3, 'x', 11.7, 7.25, 12.75, Z[3], TOP)
    facade(3, 'y', 7.25, 5.825, 11.7, Z[3], TOP)
    facade(3, 'y', 12.5, 5.825, 11.7, Z[3], TOP)
    A('IfcRoof', 'Roof membrane on rigid insulation', LV[3], [box(7.25, 5.575, TOP, 12.75, 11.95, TOP + .1, 'membrane')], pre='FLAT_ROOF')
    # parapets with a precast cap
    ph = .55
    for lv, segs in ((3, [('x', W, W, 12.825), ('x', N, W, 7.25), ('y', W, -.175, N), ('y', 12.575, -.175, 5.575)]), (2, [('x', W, 12.825, 20 + E), ('x', N, 12.825, 20 + E), ('y', EA, -.175, N)])):
        for ax, pos, a, b in segs:
            z = Z[lv]
            A('IfcWall', 'Exterior parapet, brick 250 mm', LV[lv], [elev(ax, pos, FT, outline(a, b, z, z + ph), 'brick')], pre='PARAPET')
            q = (a, pos - .02, b, pos + FT + .02) if ax == 'x' else (pos - .02, a, pos + FT + .02, b)
            A('IfcBuildingElementProxy', 'Parapet coping trim, precast', LV[lv], [box(q[0], q[1], z + ph, q[2], q[3], z + ph + .05, 'conc_lt')])

    # ---------- roofs and terrace ----------
    A('IfcRoof', 'Roof membrane on rigid insulation', LV[3], [poly([(-.175, -.175), (12.575, -.175), (12.575, 5.575), (7.25, 5.575), (7.25, 11.675), (-.175, 11.675)], Z[3], Z[3] + .12, 'membrane', [rect(*RISER)])], pre='FLAT_ROOF')
    zt2 = Z[2]
    A('IfcSlab', 'Roof terrace pavers on pedestals', LV[2], [poly([(12.825, -.175), (20.175, -.175), (20.175, 9.2), (12.825, 9.2)], zt2, zt2 + .06, 'paver')], pre='FLOOR')
    A('IfcSlab', 'Green roof planting, sedum on drainage layer', LV[2], [poly([(12.825, 9.3), (20.175, 9.3), (20.175, 11.675), (12.825, 11.675)], zt2, zt2 + .3, 'grass', [rect(*mrect(RISER, True))] if RISER[3] > 9.3 else ())], pre='ROOF')
    g = []
    for ax, pos, a, b in (('x', -.3, 12.95, 20.3), ('y', 20.3, -.3, 9.2)):
        g += [elev(ax, pos - .008, .016, [(a, zt2 + ph + .05), (b, zt2 + ph + .05), (b, zt2 + 1.12), (a, zt2 + 1.12)], 'glass'),
              box(*((a, pos - .025, zt2 + 1.12, b, pos + .025, zt2 + 1.16) if ax == 'x' else (pos - .025, a, zt2 + 1.12, pos + .025, b, zt2 + 1.16)), 'bronze')]
    A('IfcRailing', 'Glass railing on parapet', LV[2], g, pre='GUARDRAIL')
    p = [box(x, y, zt2 + .06, x + .12, y + .12, zt2 + 2.5, 'timber') for x in (14.4, 19.3) for y in (4.9, 8.4)]
    p += [box(14.2, y, zt2 + 2.5, 19.62, y + .12, zt2 + 2.68, 'timber') for y in (4.9, 8.4)] + [box(14.3 + i * .4, 4.65, zt2 + 2.68, 14.36 + i * .4, 8.77, zt2 + 2.82, 'timber') for i in range(14)]
    A('IfcBuildingElementProxy', 'Timber pergola 5.4 x 4.1 m', LV[2], p)

    # ---------- balconies ----------
    for lv, mm in APTS:
        a, b = sorted((mx(.8, mm), mx(6.8, mm)))
        z = Z[lv] - .02
        A('IfcCovering', 'Balcony porcelain tile floor', LV[lv], [box(a, -1.9, z, b, -E, z + .02, 'paver')], pre='FLOORING')
        r = []
        for q in ((a, -1.88, b, -1.864), (a + .004, -1.86, a + .02, -.43), (b - .02, -1.86, b - .004, -.43)):
            r += [box(q[0], q[1], z + .06, q[2], q[3], z + 1.06, 'glass')]
        r += [box(a, -1.895, z + 1.06, b, -1.85, z + 1.1, 'bronze'), box(a, -1.85, z + 1.06, a + .045, -.43, z + 1.1, 'bronze'), box(b - .045, -1.85, z + 1.06, b, -.43, z + 1.1, 'bronze')]
        r += [box(x - .02, -1.88, z + .02, x + .02, -1.86, z + 1.06, 'bronze') for x in (a + .03, a + 2, a + 4, b - .03)]
        A('IfcRailing', 'Glass railing 1.1 m, balcony', LV[lv], r, pre='GUARDRAIL')
        for x0, x1 in ((.85, 2.15), (5.0, 6.3)) if lv == 1 else ((2.9, 4.2), (5.4, 6.7)):
            c0, c1 = sorted((mx(x0, mm), mx(x1, mm)))
            zz = Z[lv + 1] - .24
            fins = [box(c0, -1.80, zz - .05, c1, -1.72, zz, 'bronze'), box(c0, -1.80, z + .06, c1, -1.72, z + .1, 'bronze')]
            nf = int((c1 - c0) / .11)
            fins += [box(c0 + .02 + i * .11, -1.80, z + .1, c0 + .06 + i * .11, -1.72, zz - .05, 'timber') for i in range(nf)]
            A('IfcShadingDevice', 'Timber louver screen 1.3 x 2.9 m', LV[lv], fins, 'timber', pre='SHUTTER')
        if lv == 2:   # a light canopy over the top balcony
            A('IfcBuildingElementProxy', 'Balcony canopy, timber', LV[lv], [box(a, -1.9, Z[3] - .22, b, -E, Z[3] - .14, 'timber'), box(a, -1.92, Z[3] - .24, b, -1.9, Z[3] - .1, 'bronze')])

    # a slatted timber screen gives the blank north wall of the core some depth
    for lv in (1, 2):
        A('IfcShadingDevice', 'Timber louver screen, fixed, north wall', LV[lv], [box(7.9 + i * .3, N + FT, Z[lv] + .1, 7.96 + i * .3, N + FT + .12, Z[lv + 1] - .3, 'timber') for i in range(15)] +
          [box(7.85, N + FT, z, 12.2, N + FT + .04, z + .05, 'bronze') for z in (Z[lv] + .4, Z[lv + 1] - .6)], pre='SHUTTER')

    # ---------- interior walls and doors ----------
    P4 = [(5.85, 6.15)]
    part(0, 'y', 7.6, 1.12, 5.825, typ='Interior glazed partition 100 mm', t=.1, dips=[], z1=Z[1] - BD, mat='glass')
    part(0, 'y', 12.4, 1.12, 5.825, typ='Interior glazed partition 100 mm', t=.1, dips=[], z1=Z[1] - BD, mat='glass')
    # behind the wall on the south side the lobby has a feature wall that hides the kitchen risers
    A('IfcWall', 'Chase wall, timber lined', LV[0], [poly(rect(9.0, 3.9, 11.0, 4.5), 0, zt(0), 'walnut', [rect(9.06, 3.98, 10.94, 4.42)])], pre='PLUMBINGWALL')
    for mm in (False, True):
        q = lambda a, b: sorted((mx(a, mm), mx(b, mm)))
        part(0, 'x', 7.5, *((-.175, 7.5) if not mm else (12.5, 15.2)), doors=[(1.0, 1.9), (3.9, 4.7)] if not mm else [])
        if mm:
            part(0, 'x', 7.5, 15.2, 16.9, doors=[(15.3, 16.1)])
            part(0, 'x', 7.5, 16.9, 20.175, typ='Interior glazed partition 100 mm', t=.1, mat='glass', doors=[(17.2, 18.1)], leaf='Glass door 900 x 2100 mm, aluminium frame')
        part(0, 'y', mx(3.1, mm), 7.56, 11.35, doors=[(9.5, 10.3)], dips=[])
        part(0, 'x', 8.7, *q(3.16, 4.74))
        part(0, 'x', 9.2, *q(3.16, 4.74))
        part(0, 'y', mx(4.8, mm), 7.56, 11.35, dips=[])
    for x0 in (5.7, 13.3):
        door('Exterior service door 1000 x 2100 mm, steel', 0, 'x', N, x0, x0 + 1.0, t=.0 + FT, leaf='panel', frame='dark')
    # Level 2 and 3
    for lv in (1, 2):
        ends = [False, True] if lv == 1 else [False]
        fr = 'Fire-rated partition 120 mm'
        part(lv, 'y', 7.6, 4.46, 5.825, typ=fr, doors=[(4.75, 5.65)], leaf='Fire door 900 x 2100 mm, wood', dips=[], z1=Z[lv + 1] - BD)
        if lv == 1:
            part(lv, 'y', 12.4, 4.46, 5.825, typ=fr, doors=[(4.75, 5.65)], leaf='Fire door 900 x 2100 mm, wood', dips=[], z1=Z[lv + 1] - BD)
            part(lv, 'y', 10, -.175, 3.98, typ=fr)
        part(lv, 'x', 4.4, 7.54, 12.46 if lv == 1 else 12.575, typ=fr, dips=[(7.45, 7.75), (12.25, 12.6)])
        A('IfcWall', 'Chase wall, one side, moisture resistant', LV[lv], [poly([(9.5, 3.98), (10.5, 3.98), (10.5, 4.34), (10.42, 4.34), (10.42, 4.05), (9.58, 4.05), (9.58, 4.34), (9.5, 4.34)], Z[lv], zt(lv), 'gypsum')], pre='PLUMBINGWALL')
        for mm in ends:
            def mp(axis, c, a, b, doors=(), **k):
                if axis == 'x':
                    a, b = sorted((mx(a, mm), mx(b, mm)))
                    doors = [tuple(sorted((mx(u, mm), mx(v, mm)))) for u, v in doors]
                    beams = [(mx(0, mm) - .15, mx(0, mm) + .15)]
                    part(lv, axis, c, a, b, doors, dips=beams, **k)
                else:
                    part(lv, axis, mx(c, mm), a, b, doors, dips=[], **k)
            mp('x', 5.2, -.175, 5.9)
            mp('x', 6.4, -.175, 7.5, doors=[(1.3, 2.1), (3.3, 4.1), (5.6, 6.4)])
            mp('y', 3.1, 6.46, 11.35, doors=[(9.45, 10.15)], leaf='Wood door 700 x 2100 mm')
            mp('y', 4.8, 6.46, 11.35)
            mp('x', 8.7, 3.16, 4.74)
            mp('x', 9.2, 3.16, 4.74)
    for lv in range(4):
        if lv < 3:
            door('Fire door 900 x 2100 mm, steel, 90 min', lv, 'x', 6.3, 8.2, 9.14, h=2.05, t=.2, leaf='panel', frame='dark', fire='90 min')

    # ---------- finishes, ceilings and rooms ----------
    fin = {'wood': ('Hardwood oak floor 15 mm', 'floorwood'), 'tile': ('Porcelain tile floor 600 x 600', 'tile'), 'terrazzo': ('Polished concrete floor', 'terrazzo'), 'sealed': ('Sealed concrete floor', 'conc_lt'), 'carpet': ('Carpet tiles', 'fabric')}
    fin['carpet'] = ('Carpet, loop pile', 'fabric')
    rooms = [(0, n, b, f, '') for n, b, f in ROOMS_L1] + [(lv, n, b, f, ' ' + {(1, False): '201', (1, True): '202', (2, False): '301'}[(lv, mm)]) for lv, mm in APTS for n, b, f in rooms_apt(lv, mm)]
    rooms += [(lv, 'Hall', (7.67, 4.47, 12.33, 6.28), 'tile', ' ' + LV[lv]) for lv in (1, 2)]
    for k, (lv, n, (x0, y0_, x1, y1), f, sfx) in enumerate(rooms):
        z, no = Z[lv], f'{lv + 1}{k % 30 + 1:02d}'
        A('IfcCovering', fin[f][0], LV[lv], [box(x0, y0_, z, x1, y1, z + FF, fin[f][1])], pre='FLOORING')
        hc = {'Corridor': 2.42, 'Powder room': 2.42, 'Bathroom': 2.42, 'Hall': 2.42, 'Café kitchen': 2.9, 'Café restroom': 2.9, 'Restroom': 2.9, 'Café store': 2.9, 'Storage': 2.9, 'Meeting room': 2.95}.get(n)
        if hc:
            ac = n in ('Meeting room', 'Café kitchen')
            A('IfcCovering', 'Acoustic ceiling 600 x 600 on grid' if ac else 'Gypsum board ceiling, painted', LV[lv], [box(x0, y0_, z + hc, x1, y1, z + hc + .015, 'white' if ac else 'gypsum')], pre='CEILING')
        if n == 'Café kitchen':
            A('IfcCovering', 'Wall tile, glazed ceramic', LV[lv], [box(x0, y0_, z + FF, x0 + .01, y1, z + 2.2, 'wtile')], pre='CLADDING')
        elif n in ('Bathroom', 'Powder room'):
            A('IfcCovering', 'Wall tile, glazed ceramic', LV[lv], [box(x0, y1 - .01, z + FF, x1, y1, z + 1.6, 'wtile')], pre='CLADDING')
        m.add('IfcSpace', n, LV[lv], [box(x0, y0_, z + FF, x1, y1, z + (hc or H[lv] - T - .02), 'space')], pre='INTERNAL', name=no, long=n + sfx)
    A('IfcCovering', 'Sealed concrete floor', LV[3], [box(7.7, 6.5, Z[3], 10.2, 7.7, Z[3] + .015, 'conc_lt')], pre='FLOORING')

    # ---------- stair railing and lift ----------
    for lv in range(3):
        z, h2 = Z[lv], H[lv] / 2
        r = [cyl((8.95, 7.75, z + .95), (8.95, 10.2, z + h2 + .9), .02, 'bronze'), cyl((8.95, 10.2, z + h2 + .92), (8.95, 7.75, z + 2 * h2 + .95), .02, 'bronze')]
        r += [cyl((8.95, 7.75 + i * .49, z + i * h2 / 5 + .1), (8.95, 7.75 + i * .49, z + i * h2 / 5 + .94), .01, 'bronze') for i in range(6)]
        A('IfcRailing', 'Steel railing, stair', LV[lv], r, pre='HANDRAIL')
    cab = [box(10.6, 6.72, .02, 12.1, 8.2, .1, 'dark'), box(10.6, 6.72, 2.3, 12.1, 8.2, 2.4, 'alu'), box(10.6, 8.17, .1, 12.1, 8.2, 2.3, 'alu'), box(10.6, 6.72, .1, 10.63, 8.17, 2.3, 'alu'), box(12.07, 6.72, .1, 12.1, 8.17, 2.3, 'alu')]
    cab += [box(x, 7.5, 0, x + .06, 7.6, 12.6, 'steel') for x in (10.42, 12.22)] + [box(11.0, 8.35, 12.1, 11.7, 8.58, 12.6, 'dark')]
    for lv in range(3):
        z = Z[lv]
        cab += [box(10.9, 6.36, z + .02, 11.345, 6.4, z + 2.1, 'chrome'), box(11.355, 6.36, z + .02, 11.8, 6.4, z + 2.1, 'chrome')]
    A('IfcTransportElement', 'Elevator, 630 kg, 3 stops, machine-room-less', LV[0], cab, 'alu', pre='ELEVATOR')

    furniture(m)
    return m


def letter(ch, x):
    """sign letters made of bars, 0.30 m high"""
    y0, y1, z, w, h, t = -1.52, -1.48, 3.12, .28, .30, .055
    b = lambda a, c, d, e: box(x + a, y0, z + c, x + d, y1, z + e, 'white')
    L, R, TP, M, B = b(0, 0, t, h), b(w - t, 0, w, h), b(t, h - t, w, h), b(t, h / 2 - t / 2, w - t, h / 2 + t / 2), b(t, 0, w, t)
    return {'C': [L, TP, B], 'E': [L, TP, M, B], 'I': [b(w / 2 - t / 2, 0, w / 2 + t / 2, h)], 'B': [L, R, b(t, h - t, w - t, h), M, b(t, 0, w - t, t)], 'A': [L, R, b(t, h - t, w - t, h), M]}[ch]


# ---------- furniture: made once around its own origin (back to the +Y side), then copied ----------
def legs(w, d, h, t, mat):
    return [box(sx * w / 2 - (t if sx > 0 else 0), sy * d / 2 - (t if sy > 0 else 0), 0, sx * w / 2 + (0 if sx > 0 else t), sy * d / 2 + (0 if sy > 0 else t), h, mat) for sx in (-1, 1) for sy in (-1, 1)]


F = {
    'sofa': ('Sofa, three seats', lambda: [box(-1.05, -.42, .12, 1.05, .42, .42, 'fabric'), box(-1.05, .2, .42, 1.05, .42, .82, 'fabric'), box(-1.05, -.42, .42, -.85, .2, .6, 'fabric'), box(.85, -.42, .42, 1.05, .2, .6, 'fabric'), *[box(-.83 + i * .56, -.4, .42, -.29 + i * .56, .19, .52, 'linen') for i in range(3)]]),
    'armchair': ('Lounge chair', lambda: [box(-.38, -.38, .15, .38, .38, .42, 'fabric2'), box(-.38, .22, .42, .38, .38, .8, 'fabric2'), *legs(.7, .7, .15, .04, 'walnut')]),
    'coffee': ('Coffee table', lambda: [cyl((0, 0, .34), (0, 0, .38), .45, 'walnut'), cyl((0, 0, 0), (0, 0, .34), .06, 'dark')]),
    'dining': ('Dining table 1.6 x 0.9 m', lambda: [box(-.8, -.45, .71, .8, .45, .75, 'oak'), *legs(1.5, .8, .71, .05, 'dark')]),
    'chair': ('Dining chair', lambda: [box(-.22, -.22, .43, .22, .22, .47, 'oak'), box(-.22, .19, .47, .22, .22, .82, 'oak'), *legs(.42, .42, .43, .03, 'dark')]),
    'stool': ('Bar stool', lambda: [cyl((0, 0, .7), (0, 0, .75), .18, 'oak'), cyl((0, 0, .02), (0, 0, .7), .03, 'dark'), cyl((0, 0, 0), (0, 0, .02), .2, 'dark')]),
    'bed': ('Bed, queen 1.6 x 2.0 m', lambda: [box(-.8, -1.0, .1, .8, 1.0, .3, 'oak'), box(-.78, -.98, .3, .78, .98, .52, 'linen'), box(-.8, -1.0, .5, .8, .35, .56, 'fabric'), box(-.7, .5, .52, -.08, .92, .64, 'white'), box(.08, .5, .52, .7, .92, .64, 'white'), box(-.85, 1.0, .1, .85, 1.06, 1.05, 'walnut')]),
    'twin': ('Bed, twin 1.0 x 2.0 m', lambda: [box(-.5, -1.0, .1, .5, 1.0, .3, 'oak'), box(-.48, -.98, .3, .48, .98, .5, 'linen'), box(-.5, -1.0, .48, .5, .3, .54, 'fabric2'), box(-.32, .5, .5, .32, .9, .62, 'white')]),
    'night': ('Nightstand table', lambda: [box(-.22, -.2, .08, .22, .2, .5, 'walnut')]),
    'ward': ('Wardrobe cabinet 1.6 m', lambda: [box(-.8, -.3, 0, .8, .3, 2.3, 'oak'), box(-.005, -.312, .05, .005, -.3, 2.25, 'dark'), box(-.05, -.32, 1.0, -.03, -.3, 1.3, 'dark'), box(.03, -.32, 1.0, .05, -.3, 1.3, 'dark')]),
    'desk': ('Work desk 1.4 x 0.7 m', lambda: [box(-.7, -.35, .71, .7, .35, .74, 'oak'), *legs(1.3, .62, .71, .04, 'white'), box(-.28, .12, .86, .28, .14, 1.2, 'dark'), box(-.03, .1, .74, .03, .16, .88, 'dark')]),
    'task': ('Task chair', lambda: [cyl((0, 0, .44), (0, 0, .5), .24, 'fabric'), box(-.2, .2, .55, .2, .24, 1.0, 'fabric'), cyl((0, 0, .06), (0, 0, .44), .03, 'dark'), box(-.3, -.03, .02, .3, .03, .07, 'dark'), box(-.03, -.3, .02, .03, .3, .07, 'dark')]),
    'meet': ('Meeting table 2.4 x 1.1 m', lambda: [box(-1.2, -.55, .71, 1.2, .55, .75, 'walnut'), box(-.9, -.3, 0, -.8, .3, .71, 'dark'), box(.8, -.3, 0, .9, .3, .71, 'dark')]),
    'round': ('Café table, round 0.7 m', lambda: [cyl((0, 0, .72), (0, 0, .75), .35, 'white'), cyl((0, 0, .02), (0, 0, .72), .035, 'dark'), cyl((0, 0, 0), (0, 0, .02), .22, 'dark')]),
    'fridge': ('Refrigerator 600 mm', lambda: [box(-.3, -.32, .02, .3, .32, 1.85, 'alu'), box(-.3, -.345, .62, .3, -.32, .63, 'dark'), box(.22, -.36, .8, .24, -.32, 1.4, 'dark')]),
    'stove': ('Cooktop and oven 600 mm', lambda: [box(-.3, -.3, .1, .3, .3, .88, 'dark'), box(-.29, -.28, .9, .29, .28, .912, 'dark'), box(-.24, -.315, .68, .24, -.3, .7, 'chrome')]),
    'tv': ('TV shelf 1.8 m', lambda: [box(-.9, -.2, .15, .9, .2, .5, 'oak'), box(-.65, -.02, .7, .65, .03, 1.45, 'dark')]),
    'shelf': ('Bookshelf 1.2 m, open shelving', lambda: [box(-.6, -.15, i * .4, .6, .15, i * .4 + .03, 'oak') for i in range(6)] + [box(-.6, -.15, 0, -.57, .15, 2.03, 'oak'), box(.57, -.15, 0, .6, .15, 2.03, 'oak')]),
    'plant': ('Indoor plant in pot', lambda: [cyl((0, 0, 0), (0, 0, .38), .17, 'white'), leafball(0, 0, .85, .36, .48, 'leaf3', 5), cyl((0, 0, .38), (0, 0, .7), .025, 'bark')]),
}


def leafball(x, y, z, r, h, mat, seed):
    from plants import blob
    v, f = blob(r, h, seed, 1)
    return mesh([(a + x, b + y, c + z) for a, b, c in v], f, mat)


def furniture(m):
    def put(key, lv, x, y, rot=0, z=None):
        typ, make = F[key]
        cls = 'IfcElectricAppliance' if key in ('fridge', 'stove') else 'IfcFurniture'
        m.put(cls, typ, LV[lv], key, make, x, y, (Z[lv] + FF) if z is None else z, rot)

    # café
    m.add('IfcFurniture', 'Café counter top with display cabinet', LV[0], [box(.4, 6.1, .02, 5.2, 6.6, 1.02, 'walnut'), box(.35, 6.0, 1.02, 5.25, 6.65, 1.08, 'stone'), box(3.7, 6.1, 1.08, 5.0, 6.5, 1.45, 'glass')])
    m.add('IfcFurniture', 'Back bar shelving', LV[0], [box(4.45, 7.14, .02, 7.2, 7.42, .95, 'walnut')] + [box(4.45, 7.2, z, 7.2, 7.42, z + .04, 'oak') for z in (1.4, 1.75, 2.1)])
    for x in (1.0, 2.0, 3.0):
        put('stool', 0, x, 5.65)
    for x, y in ((.8, 2.0), (.8, 3.9), (2.7, 2.6), (6.4, 2.0), (6.4, 4.0)):
        put('round', 0, x, y)
        put('chair', 0, x, y + .58)
        put('chair', 0, x, y - .58, 180)
    # lobby
    put('sofa', 0, 8.35, 2.6, 90)
    put('plant', 0, 11.9, 1.6)
    put('plant', 0, 8.1, 1.45)
    m.add('IfcFurniture', 'Mailbox cabinet', LV[0], [box(9.4, 3.72, .6, 10.6, 3.9, 1.7, 'bronze')] + [box(9.42 + i * .2, 3.71, .62 + j * .36, 9.59 + i * .2, 3.72, .95 + j * .36, 'alu') for i in range(6) for j in range(3)])
    # coworking and meeting room
    for y in (2.3, 4.9):
        for x in (14.2, 15.8, 17.4, 19.0):
            put('desk', 0, x, y - .36, 180)
            put('desk', 0, x, y + .36)
            put('task', 0, x, y - 1.0, 180)
            put('task', 0, x, y + 1.0)
    put('shelf', 0, 13.6, 7.25)
    put('plant', 0, 19.8, 7.1)
    put('meet', 0, 18.6, 9.5, 90)
    for y in (8.7, 9.5, 10.3):
        put('task', 0, 17.75, y, 90)
        put('task', 0, 19.45, y, 270)
    # café kitchen
    m.add('IfcFurniture', 'Stainless counter top and base cabinet', LV[0], [box(.0, 10.65, .1, 2.9, 11.3, .88, 'alu'), box(-.05, 10.62, .88, 2.95, 11.31, .92, 'chrome')])
    put('fridge', 0, .2, 9.4, 90)
    put('stove', 0, .2, 8.5, 90)

    for lv, mm in APTS:
        P = lambda k, x, y, r=0: put(k, lv, mx(x, mm), y, -r if mm else r)
        P('sofa', 3.2, 4.65)
        P('coffee', 3.2, 3.5)
        P('armchair', 1.2, 3.3, 90)
        P('shelf', .85, 4.98)
        P('dining', 6.3, 2.2, 90)
        for y in (1.75, 2.6):
            P('chair', 5.55, y, 90)
            P('chair', 7.05, y, 270)
        P('plant', .5, .55)
        P('bed', 1.1, 8.9, 90)
        P('night', .1, 7.75)
        P('night', .1, 10.05)
        P('ward', 2.72, 7.6, 270)
        P('twin', 6.9, 9.8)
        P('desk', 5.22, 8.4, 90)
        P('task', 5.95, 8.4, 270)
        P('ward', 5.17, 10.3, 90)
        # kitchen on the back wall
        z = Z[lv] + FF
        run = [(8.15, 9.45)] if lv == 1 else [(8.15, 9.45), (10.55, 12.1)]
        for a, b in run:
            a, b = sorted((mx(a, mm), mx(b, mm)))
            n = max(1, round((b - a) / .6))
            for i in range(n):
                u, v = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
                m.add('IfcFurniture', 'Kitchen base cabinet 600 mm', LV[lv], [box(u, 3.76, z + .1, v, 4.32, z + .86, 'white'), box(u + .01, 3.745, z + .11, v - .01, 3.76, z + .85, 'wtile')])
                m.add('IfcFurniture', 'Kitchen wall cabinet 600 mm', LV[lv], [box(u, 4.0, z + 1.45, v, 4.33, z + 2.15, 'white'), box(u + .01, 3.985, z + 1.46, v - .01, 4.0, z + 2.14, 'oak')])
            m.add('IfcFurniture', 'Quartz countertop 600 mm', LV[lv], [box(a, 3.72, z + .86, b, 4.33, z + .9, 'stone')])
        P('fridge', 9.72, 3.6)
        ix = mx(8.7, mm)
        m.add('IfcFurniture', 'Kitchen island countertop and cabinet', LV[lv], [box(ix - .6, 1.75, z + .05, ix + .6, 2.35, z + .86, 'white'), box(ix - .65, 1.6, z + .86, ix + .65, 2.4, z + .9, 'stone')])
        m.add('IfcElectricAppliance', 'Induction cooktop 600 mm', LV[lv], [box(ix - .28, 1.85, z + .9, ix + .28, 2.3, z + .908, 'dark')])
        for d in (-.35, .35):
            put('stool', lv, ix + d, 1.35)
        # vanity
        for (vx, vy) in ((3.62, 9.46), (4.33, 8.42)):
            x = mx(vx, mm)
            m.add('IfcFurniture', 'Vanity cabinet 700 mm', LV[lv], [box(x - .34, vy - .2, z + .3, x + .34, vy + .2, z + .8, 'oak'), box(x - .35, vy - .21, z + .8, x + .35, vy + .21, z + .83, 'stone')])
    # terrace
    z = Z[2] + .06
    for x in (15.9, 17.9):
        put('dining', 2, x, 6.9, 0, z)
        for d in (-.4, .4):
            put('chair', 2, x + d, 7.6, 0, z)
            put('chair', 2, x + d, 6.2, 180, z)
    for x, y, r in ((14.4, 1.6, 90), (16.4, 1.6, 270), (15.4, 2.7, 0)):
        put('armchair', 2, x, y, r, z)
    put('coffee', 2, 15.4, 1.6, 0, z)
    for x0, y0, x1, y1 in ((12.95, 5.9, 13.5, 9.1), (19.5, .2, 20.1, 3.6)):
        m.add('IfcFurniture', 'Raised garden bed, terrace site furnishing', LV[2], [box(x0, y0, z, x1, y1, z + .5, 'bronze'), box(x0 + .04, y0 + .04, z + .5, x1 - .04, y1 - .04, z + .52, 'soil')])
        from plants import blob
        k = 0
        yy = y0 + .35
        while yy < y1 - .2:
            v, f = blob(.27, .36, 11 + k, 1)
            m.add('IfcGeographicElement', 'Shrub, lavender in planter', LV[2], [mesh([(a + (x0 + x1) / 2, b + yy, c + z + .75) for a, b, c in v], f, 'flower' if k % 3 == 1 else 'leaf2')], pre='USERDEFINED')
            yy += .52
            k += 1
