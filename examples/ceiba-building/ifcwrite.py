"""A small layer over IfcOpenShell to write one discipline model of the Ceiba Building: solids, types, materials,
colours, storeys and systems. Metres, Z up. Every GlobalId is derived from a key, so a rebuild gives the same ids."""
import math
import uuid

import ifcopenshell
import ifcopenshell.guid

NS = uuid.UUID('5d5d5d5d-0000-4000-8000-00000ce1ba00')
STOREYS = [('Level 1', 0.0), ('Level 2', 4.0), ('Level 3', 7.2), ('Roof', 10.4)]

# key: (material name, colour, transparency)
MATS = {
    'concrete': ('Concrete', 'b9b6af', 0), 'conc_lt': ('Concrete', 'cfccc5', 0), 'brick': ('Brick', 'bf866c', 0), 'gypsum': ('Gypsum board', 'f1eee8', 0),
    'glass': ('Glass', '9cc7d8', .62), 'bronze': ('Aluminium', '2f2d2b', 0), 'alu': ('Aluminium', 'b9bec2', 0), 'timber': ('Wood', 'b98f63', 0),
    'oak': ('Wood', 'c9a274', 0), 'walnut': ('Wood', '7a5538', 0), 'white': ('Painted metal', 'f4f3ef', 0), 'steel': ('Steel', '596067', 0),
    'tile': ('Porcelain', 'd5d1c8', 0), 'wtile': ('Ceramic', '7fa39a', 0), 'floorwood': ('Wood', 'c39a6b', 0), 'terrazzo': ('Polished concrete', 'c6c2ba', 0),
    'membrane': ('Membrane', 'dcdcd8', 0), 'paver': ('Stone', 'c2b8a8', 0), 'stone': ('Stone', 'dedad2', 0),
    'fabric': ('Fabric', '4d7a78', 0), 'fabric2': ('Fabric', 'd98d4a', 0), 'linen': ('Fabric', 'f2efe9', 0), 'dark': ('Metal', '34363a', 0),
    'cold': ('Copper', '2f86d6', 0), 'hot': ('Copper', 'd8443a', 0), 'sewer': ('PVC', 'b8742a', 0), 'vent': ('PVC', 'd8c23a', 0), 'storm': ('PVC', '3c9a6e', 0),
    'ceramic': ('Vitreous china', 'fbfbfa', 0), 'chrome': ('Chrome', 'c8cdd1', 0), 'tank': ('Polyethylene', '3d6fa8', 0),
    'duct': ('Galvanized steel', 'b4c0ca', 0), 'ductx': ('Galvanized steel', '8fb0a0', 0), 'refrig': ('Copper', 'c07a45', 0), 'unit': ('Painted metal', 'e4e6e6', 0),
    'tray': ('Galvanized steel', 'e2a52b', 0), 'conduit': ('Galvanized steel', 'eec04a', 0), 'panel': ('Painted metal', '6b7480', 0), 'lamp': ('Glass', 'fff0c2', 0),
    'pv': ('Silicon', '16274a', 0), 'grass': ('Grass', '94ad74', 0), 'grass2': ('Grass', 'a3ba82', 0), 'soil': ('Soil', '6b513c', 0), 'earth': ('Soil', '9a8064', 0),
    'asphalt': ('Asphalt', '53565a', 0), 'walk': ('Concrete', 'd3cdc1', 0), 'plaza': ('Fired clay', 'cbb8a4', 0), 'curb': ('Concrete', 'bdbab3', 0),
    'paint': ('Paint', 'f7f7f3', 0), 'bark': ('Bark', '7b5d43', 0), 'leaf': ('Leaves', '7d9c5e', 0), 'leaf2': ('Leaves', '93ad6c', 0), 'leaf3': ('Leaves', '5f8a62', 0),
    'flower': ('Leaves', 'cf8fa8', 0), 'space': ('Air', '2ee6a8', .8),
}

r4 = lambda v: round(float(v), 4) + 0.0


# ---------- solids (plain tuples, world coordinates) ----------
def box(x0, y0, z0, x1, y1, z1, mat):
    x0, x1, y0, y1, z0, z1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1), min(z0, z1), max(z0, z1)
    return ('ext', [(-(x1 - x0) / 2, -(y1 - y0) / 2), ((x1 - x0) / 2, (y1 - y0) / 2)], None, ((x0 + x1) / 2, (y0 + y1) / 2, z0), (0, 0, 1), (1, 0, 0), z1 - z0, mat)


def poly(pts, z0, z1, mat, holes=()):
    """plan polygon, extruded upwards"""
    return ('ext', list(pts), [list(h) for h in holes], (0, 0, z0), (0, 0, 1), (1, 0, 0), z1 - z0, mat)


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def elev(axis, pos, t, pts, mat, holes=()):
    """polygon in elevation (s, z), extruded over the thickness t from pos; axis 'x': s runs along X, 'y': along Y"""
    if axis == 'x':   # local x = X, local y = Z, extrusion = -Y
        return ('ext', list(pts), [list(h) for h in holes], (0, pos + t, 0), (0, -1, 0), (1, 0, 0), t, mat)
    return ('ext', list(pts), [list(h) for h in holes], (pos, 0, 0), (1, 0, 0), (0, 1, 0), t, mat)


def cyl(p, q, r, mat):
    d = [b - a for a, b in zip(p, q)]
    n = math.sqrt(sum(v * v for v in d))
    a = tuple(v / n for v in d)
    ref = (1, 0, 0) if abs(a[0]) < .9 else (0, 1, 0)
    return ('cyl', r, tuple(p), a, ref, n, mat)


def mesh(verts, faces, mat):
    return ('mesh', verts, faces, mat)


class Model:
    def __init__(self, title, discipline):
        self.f = f = ifcopenshell.file(schema='IFC4')
        self.title, self.k = title, 0
        self.pts, self.dirs, self.prof, self.styles, self.mats, self.types, self.maps = {}, {}, {}, {}, {}, {}, {}
        self.in_level, self.of_type, self.of_mat, self.systems, self.psets = {}, {}, {}, {}, {}
        self.disc = discipline
        c = f.create_entity
        org = c('IfcOrganization', Name='Zero Mouse Clicks')
        person = c('IfcPerson', FamilyName='Zero Mouse Clicks')
        po = c('IfcPersonAndOrganization', person, org)
        app = c('IfcApplication', org, '1.0', 'Ceiba Building generator', 'ceiba')
        self.owner = c('IfcOwnerHistory', po, app, None, 'NOTDEFINED', None, None, None, 1798243200)
        self.o3 = self.pt((0, 0, 0))
        ax = c('IfcAxis2Placement3D', self.o3)
        self.world = ax
        self.a2 = c('IfcAxis2Placement2D', c('IfcCartesianPoint', (0., 0.)))
        ctx = c('IfcGeometricRepresentationContext', ContextType='Model', CoordinateSpaceDimension=3, Precision=1e-5, WorldCoordinateSystem=ax)
        self.ctx = c('IfcGeometricRepresentationSubContext', 'Body', 'Model', None, None, None, None, ctx, None, 'MODEL_VIEW', None)
        units = c('IfcUnitAssignment', [c('IfcSIUnit', None, 'LENGTHUNIT', None, 'METRE'), c('IfcSIUnit', None, 'AREAUNIT', None, 'SQUARE_METRE'),
                                        c('IfcSIUnit', None, 'VOLUMEUNIT', None, 'CUBIC_METRE'), c('IfcSIUnit', None, 'PLANEANGLEUNIT', None, 'RADIAN')])
        # project, site, building and storeys carry the same ids in the six files: they are the same ones
        self.project = c('IfcProject', self.gid('project', shared=True), self.owner, 'Ceiba Building', 'Sample building of New BIM 5D, zeromouseclicks.com', None, None, None, [ctx], units)
        lp = c('IfcLocalPlacement', None, ax)
        self.site = c('IfcSite', self.gid('site', shared=True), self.owner, 'Site', None, None, lp, None, None, 'ELEMENT', None, None, None, None, None)
        self.building = c('IfcBuilding', self.gid('building', shared=True), self.owner, 'Ceiba Building', None, None, c('IfcLocalPlacement', lp, ax), None, None, 'ELEMENT', None, None, None)
        self.storey, self.elevs = {'Site': self.site}, {'Site': 0.}
        self.lps = {'Site': lp}
        for n, z in STOREYS:
            pl = c('IfcLocalPlacement', self.building.ObjectPlacement, c('IfcAxis2Placement3D', self.pt((0, 0, z))))
            self.storey[n] = c('IfcBuildingStorey', self.gid(n, shared=True), self.owner, n, None, None, pl, None, None, 'ELEMENT', z)
            self.elevs[n], self.lps[n] = z, pl
        self.rel('IfcRelAggregates', self.project, [self.site])
        self.rel('IfcRelAggregates', self.site, [self.building])
        self.rel('IfcRelAggregates', self.building, [self.storey[n] for n, _ in STOREYS])

    # ---------- ids and shared small entities ----------
    def gid(self, key, shared=False):
        return ifcopenshell.guid.compress(uuid.uuid5(NS, key if shared else self.disc + '/' + key).hex)

    def rel(self, cls, a, b):
        self.k += 1
        self.f.create_entity(cls, GlobalId=self.gid(f'rel{self.k}'), OwnerHistory=self.owner, RelatingObject=a, RelatedObjects=b)

    def pt(self, p):
        k = tuple(r4(v) for v in p)
        if k not in self.pts:
            self.pts[k] = self.f.create_entity('IfcCartesianPoint', k)
        return self.pts[k]

    def dir(self, d):
        k = tuple(r4(v) for v in d)
        if k not in self.dirs:
            self.dirs[k] = self.f.create_entity('IfcDirection', k)
        return self.dirs[k]

    def style(self, mat):
        if mat not in self.styles:
            _, h, tr = MATS[mat]
            col = self.f.create_entity('IfcColourRgb', None, *[round(int(h[i:i + 2], 16) / 255, 4) for i in (0, 2, 4)])
            sh = self.f.create_entity('IfcSurfaceStyleRendering', SurfaceColour=col, Transparency=float(tr), ReflectanceMethod='NOTDEFINED')
            self.styles[mat] = self.f.create_entity('IfcSurfaceStyle', mat, 'BOTH', [sh])
        return self.styles[mat]

    def solid(self, s, o):
        c = self.f.create_entity
        if s[0] == 'mesh':
            it = c('IfcTriangulatedFaceSet', c('IfcCartesianPointList3D', [tuple(r4(a - b) for a, b in zip(v, o)) for v in s[1]]), None, True, [tuple(i + 1 for i in t) for t in s[2]])
        else:
            if s[0] == 'cyl':
                _, r, p, ax, ref, d, mat = s
                k = ('c', r4(r))
                if k not in self.prof:
                    self.prof[k] = c('IfcCircleProfileDef', 'AREA', None, self.a2, r4(r))
            else:
                _, pts, holes, p, ax, ref, d, mat = s
                if holes is None:
                    w, h = r4(pts[1][0] - pts[0][0]), r4(pts[1][1] - pts[0][1])
                    k = ('r', w, h)
                    if k not in self.prof:
                        self.prof[k] = c('IfcRectangleProfileDef', 'AREA', None, self.a2, w, h)
                else:
                    # polygon coordinates are absolute in its plane: move them with the element's origin
                    y = tuple(ax[(i + 1) % 3] * ref[(i + 2) % 3] - ax[(i + 2) % 3] * ref[(i + 1) % 3] for i in range(3))
                    ou, ov = sum(a * b for a, b in zip(o, ref)), sum(a * b for a, b in zip(o, y))
                    p = tuple(a + ou * b + ov * e for a, b, e in zip(p, ref, y))
                    pl = lambda q: c('IfcPolyline', [self.pt((u - ou, v - ov)) for u, v in q + q[:1]])
                    k = ('p', id(s))
                    self.prof[k] = c('IfcArbitraryProfileDefWithVoids', 'AREA', None, pl(pts), [pl(h) for h in holes]) if holes else c('IfcArbitraryClosedProfileDef', 'AREA', None, pl(pts))
            q = tuple(a - b for a, b in zip(p, o))
            pos = c('IfcAxis2Placement3D', self.pt(q)) if ax == (0, 0, 1) and ref == (1, 0, 0) else c('IfcAxis2Placement3D', self.pt(q), self.dir(ax), self.dir(ref))
            it = c('IfcExtrudedAreaSolid', self.prof[k], pos, self.dir((0, 0, 1)), r4(d))
        c('IfcStyledItem', it, [self.style(s[-1])], None)
        return it

    def shape(self, solids, o):
        items = [self.solid(s, o) for s in solids]
        kind = 'Tessellation' if all(s[0] == 'mesh' for s in solids) else 'SweptSolid' if all(s[0] != 'mesh' for s in solids) else 'SurfaceOrSolidModel'
        return self.f.create_entity('IfcShapeRepresentation', self.ctx, 'Body', kind, items)

    # ---------- elements ----------
    def add(self, cls, typ, level, solids, mat=None, origin=None, **kw):
        """one element from its own solids, in world coordinates"""
        if origin is None:
            origin = self.first(solids[0])
        rep = self.shape(solids, origin)
        pos = self.f.create_entity('IfcAxis2Placement3D', self.pt((origin[0], origin[1], origin[2] - self.elevs[level])))
        return self._put(cls, typ, level, rep, pos, mat or solids[0][-1], **kw)

    def put(self, cls, typ, level, key, make, x, y, z, rot=0, mat=None, **kw):
        """a repeated object: make() gives its solids once around the origin; every copy is a mapped item"""
        if key not in self.maps:
            sol = make()
            self.maps[key] = (self.f.create_entity('IfcRepresentationMap', self.world, self.shape(sol, (0, 0, 0))), sol[0][-1])
        rm, m0 = self.maps[key]
        if not hasattr(self, 'ident'):
            self.ident = self.f.create_entity('IfcCartesianTransformationOperator3D', None, None, self.o3, 1.0, None)
        rep = self.f.create_entity('IfcShapeRepresentation', self.ctx, 'Body', 'MappedRepresentation', [self.f.create_entity('IfcMappedItem', rm, self.ident)])
        p = self.pt((x, y, z - self.elevs[level]))
        a = math.radians(rot)
        pos = self.f.create_entity('IfcAxis2Placement3D', p, self.dir((0, 0, 1)), self.dir((math.cos(a), math.sin(a), 0))) if rot % 360 else self.f.create_entity('IfcAxis2Placement3D', p)
        return self._put(cls, typ, level, rep, pos, mat or m0, rmap=rm, **kw)

    @staticmethod
    def first(s):
        if s[0] == 'mesh':
            return s[1][0]
        if s[0] == 'cyl' or s[2] is None:
            return s[2] if s[0] == 'cyl' else s[3]
        u, v = s[1][0]
        p, ax, ref = s[3], s[4], s[5]
        y = tuple(ax[(i + 1) % 3] * ref[(i + 2) % 3] - ax[(i + 2) % 3] * ref[(i + 1) % 3] for i in range(3))
        return tuple(a + u * b + v * e for a, b, e in zip(p, ref, y))

    def _put(self, cls, typ, level, rep, pos, mat, rmap=None, system=None, pre=None, name=None, long=None, props=None):
        self.k += 1
        c = self.f.create_entity
        lp = c('IfcLocalPlacement', self.lps[level], pos)
        e = c(cls, GlobalId=self.gid(f'e{self.k}'), OwnerHistory=self.owner, Name=name or f'{typ}:{self.k}', ObjectType=typ, ObjectPlacement=lp,
              Representation=c('IfcProductDefinitionShape', None, None, [rep]))
        if pre:
            e.PredefinedType = pre
        if cls == 'IfcSpace':
            e.LongName, e.CompositionType = long, 'ELEMENT'
            self.rel('IfcRelAggregates', self.storey[level], [e])
            return e
        e.Tag = str(self.k)
        self.in_level.setdefault(level, []).append(e)
        self.of_type.setdefault((cls, typ, pre), []).append(e)
        if rmap:
            self.types[(cls, typ, pre)] = rmap
        self.of_mat.setdefault(MATS[mat][0], []).append(e)
        if system:
            self.systems.setdefault(system, []).append(e)
        if props:
            self.psets.setdefault((props[0], tuple(sorted(props[1].items()))), []).append(e)
        return e

    def write(self, path):
        f, c = self.f, self.f.create_entity
        root = lambda k: dict(GlobalId=self.gid(k), OwnerHistory=self.owner)
        for lv, els in self.in_level.items():
            c('IfcRelContainedInSpatialStructure', **root('in' + lv), RelatedElements=els, RelatingStructure=self.storey[lv])
        for (cls, typ, pre), els in self.of_type.items():
            t = {'IfcRoof': 'IfcRoofType', 'IfcFurniture': 'IfcFurnitureType'}.get(cls, cls + 'Type')
            decl = ifcopenshell.schema_by_name('IFC4').declaration_by_name(t).as_entity()
            a = {'Name': typ}
            for at in decl.all_attributes():
                if at.name() == 'PredefinedType':
                    en = at.type_of_attribute().declared_type().enumeration_items()
                    a['PredefinedType'] = pre if pre in en else 'NOTDEFINED'
                elif at.name() == 'OperationType' and not at.optional():
                    a['OperationType'] = 'NOTDEFINED'
                elif at.name() == 'PartitioningType' and not at.optional():
                    a['PartitioningType'] = 'NOTDEFINED'
                elif at.name() == 'AssemblyPlace' and not at.optional():
                    a['AssemblyPlace'] = 'NOTDEFINED'
            ty = c(t, **root(f'type{cls}{typ}{pre}'), **a)
            if pre == 'USERDEFINED':
                ty.ElementType = typ.split(',')[0]
            if (cls, typ, pre) in self.types:
                ty.RepresentationMaps = [self.types[(cls, typ, pre)]]
            c('IfcRelDefinesByType', **root(f'rtype{cls}{typ}{pre}'), RelatedObjects=els, RelatingType=ty)
        for m, els in self.of_mat.items():
            c('IfcRelAssociatesMaterial', **root('mat' + m), RelatedObjects=els, RelatingMaterial=c('IfcMaterial', m))
        for s, els in self.systems.items():
            name, pre = s
            y = c('IfcDistributionSystem', **root('sys' + name), Name=name, PredefinedType=pre)
            c('IfcRelAssignsToGroup', **root('rsys' + name), RelatedObjects=els, RelatingGroup=y)
            c('IfcRelServicesBuildings', **root('ssys' + name), RelatingSystem=y, RelatedBuildings=[self.building])
        for i, ((name, props), els) in enumerate(self.psets.items()):
            v = [c('IfcPropertySingleValue', k, None, c('IfcBoolean', x) if isinstance(x, bool) else c('IfcReal', x) if isinstance(x, float) else c('IfcLabel', x)) for k, x in props]
            ps = c('IfcPropertySet', **root(f'ps{i}'), Name=name, HasProperties=v)
            c('IfcRelDefinesByProperties', **root(f'rps{i}'), RelatedObjects=els, RelatingPropertyDefinition=ps)
        h = f.header
        h.file_name.name, h.file_name.time_stamp = path.name, '2026-12-26T00:00:00'
        h.file_name.author, h.file_name.organization = ('Zero Mouse Clicks',), ('zeromouseclicks.com',)
        h.file_description.description = ('ViewDefinition [ReferenceView_V1.2]',)
        f.write(str(path))
        return sum(len(v) for v in self.in_level.values())
