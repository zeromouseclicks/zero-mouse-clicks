import math

from ifcwrite import Model, box, cyl, mesh, poly, rect
from layout import *
from plants import blob, tree

X0, Y0, X1, Y1 = -8, -14.6, 28.5, 18.5


def build():
    m = Model('Site', 'sit')
    S = 'Site'
    top = 0.0
    # the ground itself is the shape of the IfcSite
    g = poly(rect(X0, Y0, X1, Y1), -1.9, -.21, 'earth')
    m.site.Representation = m.f.create_entity('IfcProductDefinitionShape', None, None, [m.shape([g], (X0, Y0, -1.9))])
    m.site.ObjectPlacement = m.f.create_entity('IfcLocalPlacement', None, m.f.create_entity('IfcAxis2Placement3D', m.pt((X0, Y0, -1.9))))
    m.building.ObjectPlacement.PlacementRelTo = None      # the site moved, the building stays at the origin
    m.lps['Site'] = m.f.create_entity('IfcLocalPlacement', None, m.world)
    plate = lambda typ, pts, mat, t=.2, z=top, holes=(): m.add('IfcSlab', typ, S, [poly(pts, z - t, z, mat, holes)])

    # street, crossing, kerbs and sidewalk
    plate('Asphalt driveway paving', rect(X0, Y0, X1, -9.2), 'asphalt', .11, -.1)
    for a, b in ((X0, 21.6), (27.2, X1)):
        m.add('IfcSlab', 'Curb paving stone, concrete', S, [box(a, -9.2, -.2, b, -9.0, 0, 'curb')])
    plate('Sidewalk, concrete', rect(X0, -8.4, 21.6, -5.9), 'walk')
    plate('Sidewalk guide strip', rect(X0, -9.0, 21.6, -8.4), 'plaza')
    for i in range(9):
        m.add('IfcRailing', 'Pavement marking, crossing stripe', S, [box(8.0 + i * .48, -14.2, -.1, 8.26 + i * .48, -9.5, -.094, 'paint')])
    for i in range(9):
        x = X0 + .6 + i * 4.0
        if not 6 < x < 13:
            m.add('IfcRailing', 'Pavement marking, lane stripe', S, [box(x, -12.0, -.1, x + 2, -11.88, -.094, 'paint')])
    # entrance plaza and café terrace
    plate('Plaza paving, clay units', [(-.6, -5.9), (20.6, -5.9), (20.6, -.43), (-.6, -.43)], 'plaza', holes=[rect(2.0, -4.6, 6.2, -3.4), rect(13.8, -4.6, 18.0, -3.4)])
    plate('Sidewalk, timber deck terrace', rect(-4.2, -.4, -.45, 7.4), 'timber', .15, 0.0)
    # parking for four cars, with permeable pavers
    plate('Driveway paving, permeable', [(21.6, -9.2), (27.2, -9.2), (27.2, 10.6), (21.6, 10.6)], 'walk')
    for i in range(5):
        y = .1 + i * 2.6
        m.add('IfcRailing', 'Parking stripe 100 mm', S, [box(21.7, y - .05, 0, 26.4, y + .05, .006, 'paint')])
    for i in range(4):
        m.add('IfcFurniture', 'Wheel stop, site furnishing', S, [box(22.0, .7 + i * 2.6, 0, 22.15, 2.1 + i * 2.6, .1, 'curb')])
    # paths and lawns
    path = [(-6.2, 14.6), (20.9, 14.6), (20.9, 16.2), (-6.2, 16.2)]
    plate('Sidewalk, garden path', path, 'walk')
    plate('Sidewalk, garden path', [(-6.2, -5.9), (-5.0, -5.9), (-5.0, 14.6), (-6.2, 14.6)], 'walk')
    plate('Sidewalk, service apron', rect(4.6, 11.93, 15.4, 14.6), 'walk')
    lawn = lambda pts, k=0: plate('Lawn turf', pts, 'grass2' if k else 'grass', .2, -.01)
    lawn(rect(X0, -5.9, -6.2, Y1))
    lawn(rect(-6.2, 16.2, 21.6, Y1), 0)
    lawn([(-5.0, 7.4), (-.43, 7.4), (-.43, 11.93), (4.6, 11.93), (4.6, 14.6), (-5.0, 14.6)], 1)
    lawn(rect(15.4, 11.93, 20.9, 14.6), 1)
    lawn(rect(-5.0, -5.9, -.6, -.4), 1)
    lawn([(20.6, -5.9), (21.6, -5.9), (21.6, 16.2), (20.9, 16.2), (20.9, 11.93), (20.43, 11.93), (20.43, -.43), (20.6, -.43)], 1)
    lawn([(21.6, 10.6), (X1, 10.6), (X1, Y1), (21.6, Y1)])
    lawn(rect(27.2, -9.0, X1, 10.6))
    lawn(rect(-5.0, -.4, -4.2, 7.4), 1)
    # planted beds in the plaza
    k = 0
    sh = lambda i: (lambda: [mesh(*blob(.34 + i * .05, .32 + i * .06, 90 + i, 1), ('leaf', 'leaf2', 'flower', 'leaf3')[i])])
    def shrub(x, y, i, z=0.0):
        m.put('IfcGeographicElement', f'Shrub, {("boxwood", "grass", "azalea", "fern")[i]}', S, f'sh{i}', sh(i), x, y, z + .2, pre='USERDEFINED')
    for x0 in (2.0, 13.8):
        z = .42
        s = [box(x0, -4.6, -.2, x0 + 4.2, -4.48, z, 'stone'), box(x0, -3.52, -.2, x0 + 4.2, -3.4, z, 'stone'), box(x0, -4.48, -.2, x0 + .12, -3.52, z, 'stone'), box(x0 + 4.08, -4.48, -.2, x0 + 4.2, -3.52, z, 'stone'), box(x0 + .12, -4.48, -.2, x0 + 4.08, -3.52, z - .06, 'soil')]
        m.add('IfcFurniture', 'Raised garden bed with bench edge 4.2 x 1.2 m', S, s)
        for i in range(6):
            if i not in (2, 3):
                for y in (-4.25, -3.78):
                    shrub(x0 + .45 + i * .66, y, k % 3, z - .06)
                    k += 1
        m.put('IfcGeographicElement', 'Tree, round street tree 4.5 m', S, 't1', lambda: tree(1), x0 + 2.1, -4.0, z - .06, 40 * (x0 > 5), pre='USERDEFINED')
    # trees
    for x, y, t, r in ((-6.9, 11.0, 0, 0), (24.6, 14.6, 0, 50), (1.0, 17.3, 1, 20), (6.6, 17.4, 1, 80), (12.2, 17.4, 1, 140), (17.8, 17.3, 1, 200), (-2.8, 10.2, 1, 65), (-7.1, 4.6, 2, 0), (-7.1, 2.2, 2, 40), (-7.1, -.2, 2, 80), (-7.1, -2.6, 2, 20),
                       (27.9, 8.6, 2, 0), (27.9, 6.2, 2, 30), (27.9, 3.8, 2, 60), (27.9, 1.4, 2, 90), (27.9, -1.0, 2, 10)):
        m.put('IfcGeographicElement', ('Tree, ceiba 6.5 m', 'Tree, round street tree 4.5 m', 'Tree, slender 5 m')[t], S, f't{t}', lambda t=t: tree(t), x, y, 0, r, pre='USERDEFINED')
    for x in (-3.4, 1.2, 17.4):      # street trees in their pits
        m.add('IfcSlab', 'Curb paving, tree pit', S, [poly(rect(x - .6, -7.9, x + .6, -6.7), 0, .05, 'curb', [rect(x - .5, -7.8, x + .5, -6.8)]), box(x - .5, -7.8, 0, x + .5, -6.8, .03, 'soil')])
        m.put('IfcGeographicElement', 'Tree, round street tree 4.5 m', S, 't1', lambda: tree(1), x, -7.3, .03, x * 30, pre='USERDEFINED')
    # hedges and beds along the building
    for i in range(13):
        shrub(21.05, -4.9 + i * .55 if i < 8 else 11.95 - (i - 8) * .5, (0, 2, 0, 3)[i % 4])
    for i in range(7):
        shrub(-4.6, .0 + i * 1.1, i % 4)
    for i in range(6):
        shrub(-3.9 + i * .62, 7.85, (1, 2)[i % 2])
        shrub(16.0 + i * .75, 12.4, (0, 3)[i % 2])
        shrub(-.2 + i * .75, 12.4, (0, 2)[i % 2])
    # benches, bikes, bollards, tables under umbrellas
    bench = lambda: [box(-.9, -.22 + i * .15, .42, .9, -.1 + i * .15, .46, 'timber') for i in range(3)] + [box(-.75, -.2, 0, -.67, .2, .42, 'dark'), box(.67, -.2, 0, .75, .2, .42, 'dark')]
    for x, y, r in ((8.0, -4.0, 90), (12.0, -4.0, 90), (1.0, 14.35, 0), (17.5, 14.35, 0), (-5.35, 9.2, 90)):
        m.put('IfcFurniture', 'Bench 1.8 m, timber and steel', S, 'bench', bench, x, y, 0, r)
    rack = lambda: [cyl((-.3, 0, 0), (-.3, 0, .8), .024, 'chrome'), cyl((.3, 0, 0), (.3, 0, .8), .024, 'chrome'), cyl((-.324, 0, .8), (.324, 0, .8), .024, 'chrome')]
    for i in range(5):
        m.put('IfcFurniture', 'Bicycle stand, site furnishing', S, 'rack', rack, 18.9, -5.4 + i * .6, 0, 0)
    boll = lambda: [cyl((0, 0, 0), (0, 0, .85), .06, 'dark'), cyl((0, 0, .7), (0, 0, .76), .063, 'paint')]
    for x in (7.0, 8.4, 9.8, 11.2, 12.6):
        m.put('IfcFurniture', 'Bollard, steel, site furnishing', S, 'boll', boll, x, -8.7, 0)
    umb = lambda: [cyl((0, 0, 0), (0, 0, 2.55), .025, 'timber'), cyl((0, 0, 0), (0, 0, .06), .25, 'dark'), umbrella('linen')]
    from architecture import F
    for i, y in enumerate((1.0, 3.5, 6.0)):
        x = -2.4
        m.put('IfcFurniture', 'Terrace parasol, site furnishing', S, 'umb', umb, x, y, 0)
        m.put('IfcFurniture', 'Café table, outdoor 0.7 m', S, 'otab', F['round'][1], x + .5, y, 0)
        for d, r in ((-.6, 180), (.6, 0)):
            m.put('IfcFurniture', 'Dining chair, outdoor', S, 'ochair', F['chair'][1], x + .5, y + d, 0, r)
    m.put('IfcFurniture', 'Litter bin, site furnishing', S, 'bin', lambda: [cyl((0, 0, 0), (0, 0, .9), .2, 'dark'), cyl((0, 0, .9), (0, 0, .93), .21, 'alu')], 6.6, -6.4, 0)
    return m


def umbrella(mat, r=1.35, n=8):
    v = [(0, 0, 2.62)] + [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 2.2) for i in range(n)] + [(0, 0, 2.58)] + [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), 2.16) for i in range(n)]
    f = []
    for i in range(n):
        a, b = 1 + i, 1 + (i + 1) % n
        f += [(0, a, b), (n + 1, n + 1 + b, n + 1 + a), (a, n + 1 + a, n + 1 + b), (a, n + 1 + b, b)]
    return mesh(v, f, mat)
