/* Reads an IFC file with web-ifc: every element with geometry, its class, name, type, storey, material and its triangles.
   Shared by the page's worker (ifc-worker.js) and the tests. `api` is an initialised web-ifc IfcAPI. */
export function readIfc(api, W, bytes, onProgress) {
  const m = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: true });
  const schema = api.GetModelSchema(m);
  const val = (x) => (x && typeof x === 'object' && 'value' in x ? x.value : x);
  const line = (id) => { try { return api.GetLine(m, id, false); } catch (e) { return null; } };
  const ids = (t) => { try { const v = api.GetLineIDsWithType(m, t); const out = []; for (let i = 0; i < v.size(); i++) out.push(v.get(i)); return out; } catch (e) { return []; } };
  // storeys and their elevations
  const storey = new Map();
  ids(W.IFCBUILDINGSTOREY).forEach((id) => { const s = line(id); if (s) storey.set(id, { name: val(s.Name) || val(s.LongName) || ('Storey ' + id), elev: +val(s.Elevation) || 0 }); });
  // length unit of the storey elevations (geometry is already in metres)
  let scale = 1;
  ids(W.IFCSIUNIT).forEach((id) => { const u = line(id); if (u && val(u.UnitType) === 'LENGTHUNIT') scale = val(u.Prefix) === 'MILLI' ? 0.001 : val(u.Prefix) === 'CENTI' ? 0.01 : 1; });
  ids(W.IFCCONVERSIONBASEDUNIT).forEach((id) => { const u = line(id); if (u && val(u.UnitType) === 'LENGTHUNIT' && /foot|feet/i.test(val(u.Name) || '')) scale = 0.3048; if (u && val(u.UnitType) === 'LENGTHUNIT' && /inch/i.test(val(u.Name) || '')) scale = 0.0254; });
  storey.forEach((s) => { s.elev *= scale; });
  // element -> storey (contained, or through the element it is part of)
  const where = new Map(), parent = new Map();
  ids(W.IFCRELCONTAINEDINSPATIALSTRUCTURE).forEach((id) => { const r = line(id); if (!r) return; const st = val(r.RelatingStructure); (r.RelatedElements || []).forEach((e) => where.set(val(e), st)); });
  ids(W.IFCRELAGGREGATES).forEach((id) => { const r = line(id); if (!r) return; const p = val(r.RelatingObject); (r.RelatedObjects || []).forEach((e) => parent.set(val(e), p)); });
  const storeyOf = (id) => { for (let k = 0, x = id; k < 6 && x; k++, x = parent.get(x)) { const s = where.get(x); if (s != null) { if (storey.has(s)) return s; x = s; } if (storey.has(x)) return x; } return null; };
  // type names and materials
  const typeName = new Map();
  ids(W.IFCRELDEFINESBYTYPE).forEach((id) => { const r = line(id); if (!r) return; const t = line(val(r.RelatingType)); const n = t && val(t.Name); if (n) (r.RelatedObjects || []).forEach((e) => typeName.set(val(e), n)); });
  const matName = new Map();
  const nameOfMat = (mid, d = 0) => { const x = line(mid); if (!x || d > 3) return ''; if (val(x.Name)) return val(x.Name); if (x.ForLayerSet) return nameOfMat(val(x.ForLayerSet), d + 1); if (x.LayerSetName) return val(x.LayerSetName); if (x.MaterialLayers && x.MaterialLayers.length) return nameOfMat(val(x.MaterialLayers[0]), d + 1); if (x.Material) return nameOfMat(val(x.Material), d + 1); if (x.Materials && x.Materials.length) return nameOfMat(val(x.Materials[0]), d + 1); return ''; };
  ids(W.IFCRELASSOCIATESMATERIAL).forEach((id) => { const r = line(id); if (!r) return; const n = nameOfMat(val(r.RelatingMaterial)); if (n) (r.RelatedObjects || []).forEach((e) => matName.set(val(e), n)); });
  // geometry, element by element
  const els = [], seen = new Map(); let count = 0;
  api.StreamAllMeshes(m, (fm) => {
    const id = fm.expressID; const parts = [];
    for (let i = 0; i < fm.geometries.size(); i++) {
      const pg = fm.geometries.get(i), g = api.GetGeometry(m, pg.geometryExpressID);
      const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      const T = pg.flatTransformation, n = v.length / 6, pos = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) { const x = v[k * 6], y = v[k * 6 + 1], z = v[k * 6 + 2];
        pos[k * 3] = T[0] * x + T[4] * y + T[8] * z + T[12]; pos[k * 3 + 1] = T[1] * x + T[5] * y + T[9] * z + T[13]; pos[k * 3 + 2] = T[2] * x + T[6] * y + T[10] * z + T[14]; }
      const c = pg.color; parts.push({ pos, idx: new Uint32Array(ix), color: [c.x, c.y, c.z, c.w] });
      g.delete();
    }
    if (!parts.length) return;
    let e = seen.get(id);
    if (!e) {
      const L = line(id) || {}; const s = storeyOf(id); const st = s != null ? storey.get(s) : null;
      const cls = (api.GetNameFromTypeCode(L.type || 0) || '').toUpperCase();
      e = { id, cls, name: cls === 'IFCSPACE' && val(L.LongName) ? [val(L.Name), val(L.LongName)].filter(Boolean).join(' ') : (val(L.Name) || ''), type: typeName.get(id) || val(L.ObjectType) || '', material: matName.get(id) || '',
        level: st ? st.name : '', elev: st ? st.elev : null, guid: val(L.GlobalId) || '', tag: val(L.Tag) || '', parts: [] };
      if (e.type && e.name && !e.name.includes(e.type)) e.type = e.type; else if (!e.type) e.type = e.name.replace(/:\d+$/, '');
      seen.set(id, e); els.push(e);
    }
    e.parts.push(...parts);
    if (onProgress && ++count % 500 === 0) onProgress(count);
  });
  const levels = Array.from(storey.values()).sort((a, b) => a.elev - b.elev);
  // how far web-ifc moved this file towards the origin (metres, Y up), so several files of one project can be lined up again
  const M = api.GetCoordinationMatrix(m), shift = [M[12], M[13], M[14]];
  api.CloseModel(m);
  return { schema, levels, elements: els, shift };
}
