"""Low-polygon trees and shrubs, drawn from a fixed seed so every build is the same."""
import math
import random


def ico(n):
    t = (1 + 5 ** .5) / 2
    v = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    f = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    norm = lambda p: tuple(c / math.sqrt(sum(x * x for x in p)) for c in p)
    v = [norm(p) for p in v]
    for _ in range(n):
        mid, g = {}, []

        def half(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                v.append(norm(tuple((p + q) / 2 for p, q in zip(v[a], v[b]))))
                mid[k] = len(v) - 1
            return mid[k]
        for a, b, c in f:
            x, y, z = half(a, b), half(b, c), half(c, a)
            g += [(a, x, z), (b, y, x), (c, z, y), (x, y, z)]
        f = g
    return v, f


def blob(r, h, seed, n=1, rough=.12):
    """a crown: a sphere stretched to r x r x h with a slightly irregular surface"""
    rnd = random.Random(seed)
    v, f = ico(n)
    out = []
    for p in v:
        k = 1 + rnd.uniform(-rough, rough)
        out.append((p[0] * r * k, p[1] * r * k, p[2] * h * k))
    return out, f


def tube(pts, radii, n=7):
    """tapered trunk or branch through the points"""
    v, f = [], []
    for (x, y, z), r in zip(pts, radii):
        v += [(x + r * math.cos(2 * math.pi * i / n), y + r * math.sin(2 * math.pi * i / n), z) for i in range(n)]
    for k in range(len(pts) - 1):
        for i in range(n):
            a, b, c, d = k * n + i, k * n + (i + 1) % n, (k + 1) * n + i, (k + 1) * n + (i + 1) % n
            f += [(a, b, d), (a, d, c)]
    f += [(0, i + 1, i) for i in range(1, n - 1)]
    t = (len(pts) - 1) * n
    f += [(t, t + i, t + i + 1) for i in range(1, n - 1)]
    return v, f


def tree(kind):
    """kind 0: spreading (ceiba), 1: round street tree, 2: slender"""
    from ifcwrite import mesh
    rnd = random.Random(40 + kind)
    s = []
    if kind == 0:
        s.append(mesh(*tube([(0, 0, 0), (0, 0, .35), (.05, 0, 2.2), (.02, .05, 3.6)], [.42, .26, .2, .14], 9), 'bark'))
        for k in range(6):
            a = k * math.pi / 3 + .3
            x, y, z = 1.9 * math.cos(a), 1.9 * math.sin(a), 4.35 + rnd.uniform(-.2, .3)
            s.append(mesh(*tube([(.03, 0, 3.0), (x * .55, y * .55, 3.75), (x, y, z)], [.12, .08, .04], 5), 'bark'))
            v, f = blob(1.45, .85, 60 + k, 2)
            s.append(mesh([(p + x, q + y, r + z + .35) for p, q, r in v], f, 'leaf' if k % 2 else 'leaf2'))
        v, f = blob(1.9, 1.15, 77, 2)
        s.append(mesh([(p, q, r + 5.3) for p, q, r in v], f, 'leaf'))
    elif kind == 1:
        s.append(mesh(*tube([(0, 0, 0), (0, 0, 1.6), (.03, .02, 2.6)], [.12, .09, .06]), 'bark'))
        for k, (x, y, z, r, h) in enumerate([(0, 0, 3.4, 1.15, 1.2), (.55, .3, 2.8, .8, .7), (-.5, .35, 2.9, .8, .7), (.05, -.6, 2.85, .75, .7)]):
            v, f = blob(r, h, 20 + k, 2)
            s.append(mesh([(p + x, q + y, w + z) for p, q, w in v], f, 'leaf3' if k % 2 else 'leaf'))
    else:
        s.append(mesh(*tube([(0, 0, 0), (0, 0, 1.4)], [.09, .06]), 'bark'))
        for k, (z, r, h) in enumerate([(2.0, .75, .9), (3.1, .65, 1.0), (4.1, .42, .9)]):
            v, f = blob(r, h, 30 + k, 2)
            s.append(mesh([(p, q, w + z) for p, q, w in v], f, 'leaf3'))
    return s[::-1]
