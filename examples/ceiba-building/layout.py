"""Axes, levels and room layout shared by the six discipline models. Metres; X east, Y north, Z up. The street is to the south."""
GX, GY = [0, 7.6, 12.4, 20], [0, 6, 11.5]
E = .425                                   # slab edge and outer face of the façade, past the outer axes
Z = [0, 4.0, 7.2, 10.4]                    # top of slab: Level 1, 2, 3, Roof
TOP = 13.0                                 # top of the stair bulkhead
LV = ['Level 1', 'Level 2', 'Level 3', 'Roof']
H = [4.0, 3.2, 3.2]
T, BD = .2, .45                            # slab thickness; beam depth, slab included
FF = .02                                   # floor finish
STAIR, LIFT, SHAFT = (7.7, 7.7, 10.2, 11.4), (10.4, 6.5, 12.3, 8.6), (10.4, 8.8, 12.3, 11.4)
CHASE = (9.62, 4.06, 10.38, 4.34)          # kitchen chase
RISER = (3.3, 8.78, 4.65, 9.12)            # bathroom riser, west apartment (east: mirrored)


def mx(x, m):
    """mirror the west apartment onto the east one"""
    return 20 - x if m else x


def mrect(r, m):
    return (20 - r[2], r[1], 20 - r[0], r[3]) if m else r


# the three apartments: (level index, mirrored)
APTS = [(1, False), (1, True), (2, False)]


def rooms_apt(lv, m):
    front = 12.33 if lv == 2 else 9.94
    r = [('Living and dining', (-.175, -.175, 7.54, 5.14), 'wood'), ('Kitchen', (7.54, -.175, front, 3.98), 'wood'), ('Corridor', (-.175, 5.26, 7.54, 6.34), 'wood'),
         ('Main bedroom', (-.175, 6.46, 3.04, 11.325), 'wood'), ('Bedroom', (4.86, 6.46, 7.48, 11.325), 'wood'),
         ('Powder room', (3.16, 6.46, 4.74, 8.64), 'tile'), ('Bathroom', (3.16, 9.26, 4.74, 11.325), 'tile')]
    return [(n, mrect(b, m), f) for n, b, f in r]


ROOMS_L1 = [('Café', (-.175, 1.12, 7.5, 7.44), 'terrazzo'), ('Lobby', (7.7, 1.12, 12.3, 6.28), 'terrazzo'), ('Coworking', (12.5, 1.12, 20.175, 7.44), 'terrazzo'),
            ('Café kitchen', (-.175, 7.56, 3.04, 11.325), 'tile'), ('Café restroom', (3.16, 7.56, 4.74, 8.64), 'tile'), ('Café store', (3.16, 9.26, 4.74, 11.325), 'sealed'), ('Pump room', (4.86, 7.56, 7.48, 11.325), 'sealed'),
            ('Meeting room', (16.96, 7.56, 20.175, 11.325), 'carpet'), ('Restroom', (15.26, 7.56, 16.84, 8.64), 'tile'), ('Storage', (15.26, 9.26, 16.84, 11.325), 'sealed'), ('Electrical room', (12.52, 7.56, 15.14, 11.325), 'sealed')]
