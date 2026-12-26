/* The tower, element by element, the way a BIM model holds it: class, type, storey, solids. Metres, Y up.
   Nothing here is a price or a date: those come out of the New BIM 5D engine. */
export const GX = [0, 6.3, 12.6, 18.9, 25.2], GZ = [0, 7.6, 14.4], F = 12, H0 = 4.2, H = 3.1;
export const bays = (f) => (f >= 9 ? 3 : 4);
export const elevOf = (f) => (f < 0 ? -1.6 : f === 0 ? 0 : H0 + (f - 1) * H);
export const levelName = (f) => (f < 0 ? 'Foundation' : f >= F ? 'Roof' : 'Level ' + (f + 1));
export const TOP = elevOf(F);
const S = 0.22, E = 0.25, W = 0.45;                       // slab, slab edge past the grid, outer face of the façade

export function buildTower() {
  const els = [];
  let lv = 0;
  // b: solids [x0,y0,z0, x1,y1,z1, material?, round?]
  const el = (cls, type, mat, b, tag) => { const e = { id: els.length + 1, cls: 'IFC' + cls.toUpperCase(), ifc: cls, type, name: type + ':' + (els.length + 1), f: lv, level: levelName(lv), elev: elevOf(lv), mat, b, tag: tag || '' }; els.push(e); return e; };

  // foundations: piles, caps, grade beams
  lv = -1;
  const col = []; GX.forEach((x) => GZ.forEach((z) => col.push([x, z])));
  col.forEach(([x, z]) => { for (const s of [-0.75, 0.75]) el('Pile', 'Concrete pile 550 x 550 mm', 'concrete', [[x + s - 0.275, -13, z - 0.275, x + s + 0.275, -1.6, z + 0.275]]); });
  col.forEach(([x, z]) => el('Footing', 'Pile cap 2.4 x 1.4 x 0.9 m', 'concrete', [[x - 1.2, -1.6, z - 0.7, x + 1.2, -0.7, z + 0.7]]));
  GZ.forEach((z) => { for (let i = 0; i < 4; i++) el('Footing', 'Grade beam footing 400 x 600 mm', 'concrete', [[GX[i] + 1.2, -1.3, z - 0.2, GX[i + 1] - 1.2, -0.7, z + 0.2]]); });
  GX.forEach((x) => { for (let i = 0; i < 2; i++) el('Footing', 'Grade beam footing 400 x 600 mm', 'concrete', [[x - 0.2, -1.3, GZ[i] + 0.7, x + 0.2, -0.7, GZ[i + 1] - 0.7]]); });

  const CX0 = 10, CX1 = 15.2, CZ0 = 2.4, CZ1 = 7.6;      // core
  for (let f = 0; f <= F; f++) {
    lv = f; const y = elevOf(f), h = f === 0 ? H0 : H, top = y + h, n = f >= F ? 3 : bays(f), nS = f === 0 ? 4 : bays(f - 1), X = GX[n];
    // slab of this floor, one pour per panel, around the core
    const st = f === 0 ? 'Concrete slab on grade 220 mm' : 'Concrete slab 220 mm';
    const slab = (x0, z0, x1, z1) => el('Slab', st, 'slab', [[x0, y - S, z0, x1, y, z1]]);
    const xs = [-E, GX[1], CX0, CX1, ...(nS === 4 ? [GX[3], GX[4] + E] : [GX[3] + E])];
    for (let i = 0; i < xs.length - 1; i++) {
      const core = xs[i] === CX0;
      slab(xs[i], -E, xs[i + 1], core ? CZ0 : GZ[1]);
      slab(xs[i], GZ[1], xs[i + 1], GZ[2] + E);
    }
    // beams under this slab
    if (f > 0) {
      const y1 = y - S, y0 = y - 0.55, bm = (x0, z0, x1, z1) => el('Beam', 'Concrete beam 300 x 550 mm', 'concrete', [[x0, y0, z0, x1, y1, z1]]);
      for (let i = 0; i < nS; i++) GZ.forEach((z, k) => { if (k === 1 && (i === 1 || i === 2)) return; const s = k === 0 ? -E : k === 2 ? E - 0.3 : -0.15; bm(GX[i] + 0.25, z + s, GX[i + 1] - 0.25, z + s + 0.3); });
      for (let i = 0; i <= nS; i++) for (let k = 0; k < 2; k++) { if (i === 2 && k === 0) continue; const s = i === 0 ? -E : i === nS ? E - 0.3 : -0.15; bm(GX[i] + s, GZ[k] + 0.25, GX[i] + s + 0.3, GZ[k + 1] - 0.25); }
    }
    if (f === F) break;
    const yc = top - S;
    // columns, core, stair
    for (let i = 0; i <= n; i++) GZ.forEach((z, k) => { if (i === 2 && k === 1) return; el('Column', 'Concrete column 500 x 500 mm', 'concrete', [[GX[i] - 0.25, y, z - 0.25, GX[i] + 0.25, yc, z + 0.25]]); });
    const cw = (b) => el('Wall', 'Concrete core wall 250 mm', 'concrete', b);
    cw([[CX0, y, CZ0, CX0 + 0.25, yc, CZ1]]); cw([[CX1 - 0.25, y, CZ0, CX1, yc, CZ1]]); cw([[CX0 + 0.25, y, CZ0, CX1 - 0.25, yc, CZ0 + 0.25]]);
    cw([[12.5, y, CZ0 + 0.25, 12.75, yc, CZ1 - 0.25]]);
    const zf = CZ1 - 0.25, dh = y + 2.2;
    cw([[CX0 + 0.25, y, zf, 10.7, yc, CZ1], [11.7, y, zf, 13.1, yc, CZ1], [14.1, y, zf, CX1 - 0.25, yc, CZ1], [10.7, dh, zf, 11.7, yc, CZ1], [13.1, dh, zf, 14.1, yc, CZ1]]);
    const flight = (x0, x1, za, zb, ya, yb) => { const b = [], N = 9; for (let i = 0; i < N; i++) { const a = i / N, c = (i + 1) / N; b.push([x0, ya + (yb - ya) * a - 0.12, za + (zb - za) * a, x1, ya + (yb - ya) * c, za + (zb - za) * c].map((v, j, q) => v)); } return b.map((q) => [q[0], q[1], Math.min(q[2], q[5]), q[3], q[4], Math.max(q[2], q[5])]); };
    el('StairFlight', 'Concrete stair flight', 'slab', flight(10.3, 11.3, 6.3, 3.6, y, y + h / 2));
    el('StairFlight', 'Concrete stair flight', 'slab', flight(11.4, 12.4, 3.6, 6.3, y + h / 2, top));
    el('Slab', 'Stair landing', 'slab', [[10.25, y + h / 2 - 0.15, CZ0 + 0.25, 12.5, y + h / 2, 3.6]]);

    // partitions and doors
    const P = 'Interior partition 125 mm', gw = (b) => el('Wall', P, 'gypsum', b);
    const lobby = f === 0;
    const run = (x0, x1, z, doors) => { const b = []; let a = x0; doors.forEach((d) => { b.push([a, y, z, d, yc, z + 0.125], [d, y + 2.1, z, d + 0.9, yc, z + 0.125]); a = d + 0.9; el('Door', 'Wood door 900 x 2100 mm', 'wood', [[d, y, z + 0.03, d + 0.9, y + 2.1, z + 0.09]]); }); b.push([a, y, z, x1, yc, z + 0.125]); gw(b); };
    const cross = (x, z0, z1, d) => { if (d == null) return gw([[x - 0.06, y, z0, x + 0.065, yc, z1]]); gw([[x - 0.06, y, z0, x + 0.065, yc, d], [x - 0.06, y + 2.1, d, x + 0.065, yc, d + 0.9], [x - 0.06, y, d + 0.9, x + 0.065, yc, z1]]); el('Door', 'Wood door 900 x 2100 mm', 'wood', [[x - 0.03, y, d, x + 0.03, y + 2.1, d + 0.9]]); };
    if (!lobby) {
      for (let i = 0; i < n; i++) run(GX[i] + (i ? 0.07 : 0.05), GX[i + 1] - 0.07, 9.3, [GX[i] + (i % 2 ? 4.6 : 0.9)]);
      run(0.05, 9.95, 7.6, [4.2]); run(15.25, X - 0.05, 7.6, [16.6]);
      for (let i = 1; i < n; i++) cross(GX[i], 9.43, 14.1);
      for (let i = 0; i < n; i++) cross(GX[i] + 3.15, 9.43, 13.95, 12.4);
      cross(GX[1], 0.3, 7.3); cross(3.15, 0.05, 7.55, 5.8); if (n > 3) { cross(GX[3], 0.3, 7.3); cross(22, 0.05, 7.55, 5.8); }
    } else { run(0.05, 9.95, 7.6, [4.2]); run(15.25, 25.15, 7.6, [16.6, 21.4]); }
    [10.7, 13.1].forEach((x, k) => el('Door', k ? 'Elevator landing door, steel' : 'Steel fire door 90 min', 'steel', [[x, y, zf + 0.08, x + 1, y + 2.2, zf + 0.16]]));

    // façade
    const facade = (o0, o1, axis, face, opens, type) => {   // along the axis from o0 to o1; opens: [a, b, sill, head]
      const s = Math.sign(face[1] - face[0]), lo = Math.min(...face), hi = Math.max(...face);
      const box = (a, b, ya, yb, m, l = lo, u = hi) => (axis === 'x' ? [a, ya, l, b, yb, u, m] : [l, ya, a, u, yb, b, m]);
      const b = []; let a = o0; opens.forEach(([p, q, si, he]) => { b.push(box(a, p, y, top), box(p, q, y + he, top)); if (si > 0) b.push(box(p, q, y, y + si)); a = q; }); b.push(box(a, o1, y, top));
      el('Wall', type, 'brick', b);
      opens.forEach(([p, q, si, he, kind]) => {
        const at = face[0] + s * 0.02, u = Math.min(at, at + s * 0.07), v = Math.max(at, at + s * 0.07), g0 = (u + v) / 2 - 0.012, g1 = g0 + 0.024, t = 0.055, ya = y + si, yb = y + he, w = [];
        w.push(box(p, p + t, ya, yb, 'bronze', u, v), box(q - t, q, ya, yb, 'bronze', u, v), box(p + t, q - t, ya, ya + t, 'bronze', u, v), box(p + t, q - t, yb - t, yb, 'bronze', u, v));
        const k = q - p > 3 ? 3 : q - p > 1.4 ? 2 : 1; for (let i = 1; i < k; i++) { const c = p + (q - p) * i / k; w.push(box(c - t / 2, c + t / 2, ya + t, yb - t, 'bronze', u, v)); }
        w.push(box(p + t, q - t, ya + t, yb - t, 'glass', g0, g1));
        if (kind) el('Door', 'Sliding glass door ' + Math.round((q - p) * 1000) + ' x ' + Math.round((he - si) * 1000) + ' mm', 'bronze', w);
        else { el('Window', 'Aluminium window ' + Math.round((q - p) * 1000) + ' x ' + Math.round((he - si) * 1000) + ' mm', 'bronze', w); }
      });
    };
    const BR = 'Brick veneer on stud 200 mm';
    if (f > 0) for (let i = 0; i < n; i++) {
      const o0 = i ? GX[i] : -W, o1 = i === n - 1 ? X + W : GX[i + 1], c = (GX[i] + GX[i + 1]) / 2, bal = (i + f) % 2 === 0;
      facade(o0, o1, 'x', [14.65, 14.85], [[c - 1.8, c + 1.8, bal ? 0 : 0.55, 2.5, bal]], BR);
      if (bal) {
        el('Slab', 'Concrete balcony slab 180 mm', 'slab', [[c - 2.6, y - 0.18, 14.65, c + 2.6, y, 16.25]]);
        const r = [[c - 2.55, y + 0.06, 16.17, c + 2.55, y + 1.0, 16.185, 'glass'], [c - 2.56, y + 1.0, 16.15, c + 2.56, y + 1.05, 16.21, 'bronze'], [c - 2.56, y, 16.15, c + 2.56, y + 0.06, 16.21, 'bronze']];
        [-2.56, 2.51].forEach((d) => r.push([c + d + 0.018, y + 0.06, 14.87, c + d + 0.032, y + 1.0, 16.15, 'glass'], [c + d, y + 1.0, 14.86, c + d + 0.05, y + 1.05, 16.15, 'bronze'], [c + d, y, 14.86, c + d + 0.05, y + 0.06, 16.15, 'bronze']));
        el('Railing', 'Glass railing 1050 mm', 'bronze', r);
      }
    }
    const he = f ? 2.5 : 3.1;
    for (let i = 0; i < n; i++) { const o0 = i ? GX[i] : -W, o1 = i === n - 1 ? X + W : GX[i + 1]; facade(o0, o1, 'x', [-0.25, -0.45], (f ? [[GX[i] + 0.95, GX[i] + 2.45, 0.9, he], [GX[i] + 3.85, GX[i] + 5.35, 0.9, he]] : [[GX[i] + 0.95, GX[i] + 2.45, 2.2, 3.1], [GX[i] + 3.85, GX[i] + 5.35, 2.2, 3.1]]), BR); }
    for (const [x, sx] of [[0, -1], [X, 1]]) {
      const z1 = 14.65;
      facade(-0.25, GZ[1], 'z', [x + sx * 0.25, x + sx * 0.45], [[1.3, 2.5, f ? 0.55 : 1.2, he], [5, 6.2, f ? 0.55 : 1.2, he]], BR);
      facade(GZ[1], z1, 'z', [x + sx * 0.25, x + sx * 0.45], f ? [[8.9, 10.1, 0.55, he], [11.9, 13.1, 0.55, he]] : [[8.9, 10.1, 1.2, he]], BR);
    }
    if (lobby) {   // glazed lobby, set back behind the columns
      const z = 12.9; for (let k = 0; k < 12; k++) { const a = k * 2.1, door = k === 5 || k === 6;
        if (door) { el('Door', 'Aluminium entrance door 2100 x 2600 mm', 'bronze', [[a + 0.05, y, z, a + 0.11, y + 2.6, z + 0.07], [a + 1.99, y, z, a + 2.05, y + 2.6, z + 0.07], [a + 0.11, y + 2.54, z, a + 1.99, y + 2.6, z + 0.07], [a + 0.11, y, z + 0.025, a + 1.99, y + 2.54, z + 0.045, 'glass']]); el('Plate', 'Storefront vision glass', 'glass', [[a + 0.03, y + 2.66, z + 0.02, a + 2.07, top - 0.55, z + 0.05]]); }
        else el('Plate', 'Storefront vision glass', 'glass', [[a + 0.03, y + 0.1, z + 0.02, a + 2.07, top - 0.55, z + 0.05]]); }
      for (let k = 0; k <= 12; k++) el('Member', 'Storefront mullion 60 x 150 mm', 'bronze', [[k * 2.1 - 0.03, y, z - 0.05, k * 2.1 + 0.03, top - 0.55, z + 0.1]]);
      el('Covering', 'Exterior soffit, wood', 'wood', [[-0.2, top - 0.6, 12.95, 25.4, top - 0.56, 14.6]]);
    }

    // building services under the slab above
    const cy = top - 0.6, D = 'Galvanized duct ', br = f ? 1 : 1;
    const duct = (x0, z0, x1, z1, hh, w) => { const lx = x1 - x0 > z1 - z0, b = [[x0, cy - hh, z0, x1, cy, z1]]; for (let k = 0; k <= 1; k++) b.push(lx ? [k ? x1 - 0.05 : x0, cy - hh - 0.03, z0 - 0.03, k ? x1 : x0 + 0.05, cy + 0.03, z1 + 0.03] : [x0 - 0.03, cy - hh - 0.03, k ? z1 - 0.05 : z0, x1 + 0.03, cy + 0.03, k ? z1 : z0 + 0.05]); el('DuctSegment', D + w, 'duct', b); };
    for (let k = 0; k < n * 2; k++) duct(k * 3.15 + (k ? 0.005 : 0.4), 11.1, (k + 1) * 3.15 - (k === n * 2 - 1 ? 0.6 : 0.005), 11.65, 0.32, '550 x 320 mm');
    for (let i = 0; i < n; i++) for (const d of [1.6, 4.7]) { duct(GX[i] + d - 0.14, 11.68, GX[i] + d + 0.14, 13.4, 0.2, '280 x 200 mm'); el('AirTerminal', 'Linear air diffuser 900 mm', 'white', [[GX[i] + d - 0.45, cy - 0.24, 13.4, GX[i] + d + 0.45, cy, 13.62]]); }
    const pipe = (x0, z0, x1, z1, r, t, m, yy) => el('PipeSegment', t, m, [x1 - x0 > z1 - z0 ? [x0, yy - r, z0 - r, x1, yy + r, z0 + r, , 1] : [x0 - r, yy - r, z0, x0 + r, yy + r, z1, , 1]]);
    for (let i = 0; i < n; i++) {
      const a = GX[i] + 0.1, b = GX[i + 1] - 0.05;
      pipe(a, 13.78, b, 13.78, 0.035, 'Copper pipe 54 mm', 'copper', cy - 0.02); pipe(a, 13.95, b, 13.95, 0.027, 'Copper pipe 42 mm', 'copper', cy - 0.02);
      pipe(a, 12.6, b, 12.6, 0.03, 'Steel sprinkler pipe 50 mm', 'red', cy + 0.12); pipe(a, 10.8, b, 10.8, 0.055, 'PVC drain pipe 100 mm', 'white', cy - 0.1);
      for (const d of [0.7, 2.4, 3.9, 5.6]) pipe(GX[i] + d, 11.9, GX[i] + d, 13.9, 0.018, 'Steel sprinkler pipe 32 mm', 'red', cy + 0.12);
      el('CableCarrierSegment', 'Cable tray 300 mm', 'steel', [[a, cy - 0.06, 9.7, b, cy - 0.045, 10], [a, cy - 0.06, 9.7, b, cy + 0.01, 9.715], [a, cy - 0.06, 9.985, b, cy + 0.01, 10]]);
      for (const d of [1.6, 4.7]) el('LightFixture', 'LED linear light 1200 mm', 'white', [[GX[i] + d - 0.6, cy - 0.5, 12.2, GX[i] + d + 0.6, cy - 0.44, 12.32]]);
    }
    el('DuctSegment', D + '700 x 450 mm riser', 'duct', [[15.5, y, 5.6, 16.2, top - S, 6.05]]);
    for (let k = 0; k < 3; k++) el('PipeSegment', k < 2 ? 'Copper pipe 76 mm riser' : 'PVC stack 150 mm', k < 2 ? 'copper' : 'white', [[15.5 + k * 0.25, y, 6.5, 15.5 + k * 0.25 + (k < 2 ? 0.08 : 0.16), top - S, 6.5 + (k < 2 ? 0.08 : 0.16), , 1]]);
    // floors
    if (f) for (let i = 0; i < n; i++) el('Covering', 'Wood floor finish 15 mm', 'wood', [[GX[i] + 0.08, y, 9.45, GX[i + 1] - 0.08, y + 0.015, 14.6]]);
    else el('Covering', 'Porcelain tile floor', 'tile', [[0, y, 7.75, 25.2, y + 0.015, 12.85]]);
    if (f) for (let i = 0; i < n; i++) if (i !== 1 && i !== 2) el('Covering', 'Porcelain tile floor', 'tile', [[GX[i] + 0.08, y, 0, GX[i + 1] - 0.08, y + 0.015, 7.55]]);
  }

  // roofs, parapets, plant
  const roof = (x0, x1, y, f) => {
    lv = f;
    el('Roof', 'Membrane roof on insulation', 'roof', [[x0, y, -0.25, x1, y + 0.16, 14.65]]);
    const Pt = 'Brick veneer parapet 200 mm', yb = y - (f === F ? 0 : 0), yt = y + 1.05, pw = (b) => el('Wall', Pt, 'brick', [b, [b[0] - 0.03, yt, b[2] - 0.03, b[3] + 0.03, yt + 0.05, b[5] + 0.03, 'bronze']]);
    if (f === F) pw([-W, yb, -W, -E, yt, 14.85]);
    pw([x0, yb, 14.65, x1 + 0.2, yt, 14.85]); pw([x0, yb, -W, x1 + 0.2, yt, -E]); pw([x1, yb, -0.25, x1 + 0.2, yt, 14.65]);
  };
  roof(19.35, 25.45, elevOf(9), 9); roof(-0.25, 19.15, TOP, F);
  lv = F; const y = TOP + 0.16;
  [[10, 2.4, 10.2, 7.6], [15, 2.4, 15.2, 7.6], [10.2, 2.4, 15, 2.6], [10.2, 7.4, 15, 7.6]].forEach(([a, b, c, d]) => el('Wall', 'Concrete core wall 200 mm, lift overrun', 'concrete', [[a, TOP, b, c, TOP + 2.9, d]]));
  el('Slab', 'Concrete slab 200 mm, lift overrun', 'slab', [[9.9, TOP + 2.9, 2.3, 15.3, TOP + 3.1, 7.7]]);
  for (let k = 0; k < 3; k++) { const x = 1.6 + k * 2.7; el('UnitaryEquipment', 'Rooftop condensing unit', 'white', [[x, y + 0.15, 2, x + 1.9, y + 1.5, 3.3], [x + 0.25, y + 1.5, 2.15, x + 1.65, y + 1.56, 3.15, 'steel'], [x + 0.05, y, 2.1, x + 0.15, y + 0.15, 3.2, 'steel'], [x + 1.75, y, 2.1, x + 1.85, y + 0.15, 3.2, 'steel']]); }
  for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) { const x = 0.7 + k * 2.55, z = 9 + r * 1.75; el('Plate', 'Solar photovoltaic panel', 'pv', [[x, y + 0.25, z, x + 2.45, y + 0.29, z + 1.1], [x + 0.1, y, z + 0.1, x + 0.15, y + 0.25, z + 0.15, 'steel'], [x + 2.3, y, z + 0.1, x + 2.35, y + 0.25, z + 0.15, 'steel'], [x + 0.1, y, z + 0.95, x + 0.15, y + 0.25, z + 1, 'steel'], [x + 2.3, y, z + 0.95, x + 2.35, y + 0.25, z + 1, 'steel']]); }
  lv = 0; el('TransportElement', 'Passenger elevator 1000 kg', 'steel', [[13, 0.1, 3.2, 14.6, 2.5, 5.2]]);
  return els;
}

/* triangles of a solid, for the page and for the quantity takeoff */
export function solid(b) {
  const [x0, y0, z0, x1, y1, z1, , round] = b;
  if (!round) {
    const p = [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1];
    return { pos: p, idx: [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5] };
  }
  const d = [x1 - x0, y1 - y0, z1 - z0], ax = d.indexOf(Math.max(...d)), u = (ax + 1) % 3, v = (ax + 2) % 3, lo = [x0, y0, z0], hi = [x1, y1, z1], N = 12, pos = [], idx = [];
  for (let e = 0; e < 2; e++) for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI, q = [0, 0, 0]; q[ax] = e ? hi[ax] : lo[ax]; q[u] = (lo[u] + hi[u]) / 2 + Math.cos(a) * d[u] / 2; q[v] = (lo[v] + hi[v]) / 2 + Math.sin(a) * d[v] / 2; pos.push(...q); }
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; idx.push(i, j, N + j, i, N + j, N + i); }
  for (let i = 1; i < N - 1; i++) idx.push(0, i + 1, i, N, N + i, N + i + 1);
  return { pos, idx };
}
