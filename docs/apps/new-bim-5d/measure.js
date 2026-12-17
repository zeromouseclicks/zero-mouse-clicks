/* Quantities from geometry, for one element: its triangles in world coordinates (metres, Y up).
   Each triangle is counted once even when the mesh holds it twice (Revit saves both sides of every face).
   Layered walls, floors and ceilings (one solid per layer) are measured on one outer face, not on every layer.
   vol = closed-solid volume · top = horizontal faces / 2 (top face of a floor or roof) · side = the larger pair of opposite
   vertical faces / 2 (one face of a wall or panel) · len = longest side · dims = bounding box sides, largest first · y0 = bottom. */
export function measureTris(parts) {
  let vol = 0, horiz = 0, vert = 0, tris = 0;
  const buckets = new Float64Array(18), seen = new Set(), HY = [], HA = [], VB = [], VX = [], VZ = [], VA = [], VN = [];
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  let ox = null, oy = 0, oz = 0;          // volume is summed relative to a point of the element, so an open mesh cannot add the volume of its distance to the origin
  const key = (x, y, z) => Math.round(x * 1000) + ',' + Math.round(y * 1000) + ',' + Math.round(z * 1000);
  for (const { pos, idx, stride } of parts) {
    const s = stride || 3, N = idx ? idx.length : pos.length / s;
    for (let i = 0; i + 2 < N; i += 3) {
      const a = (idx ? idx[i] : i) * s, b = (idx ? idx[i + 1] : i + 1) * s, c = (idx ? idx[i + 2] : i + 2) * s;
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2], bx = pos[b], by = pos[b + 1], bz = pos[b + 2], cx = pos[c], cy = pos[c + 1], cz = pos[c + 2];
      const ka = key(ax, ay, az), kb = key(bx, by, bz), kc = key(cx, cy, cz);
      const k = ka < kb ? (kb < kc ? ka + kb + kc : ka < kc ? ka + kc + kb : kc + ka + kb) : (ka < kc ? kb + ka + kc : kb < kc ? kb + kc + ka : kc + kb + ka);
      if (seen.has(k)) continue; seen.add(k); tris++;
      if (ax < x0) x0 = ax; if (ax > x1) x1 = ax; if (bx < x0) x0 = bx; if (bx > x1) x1 = bx; if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
      if (ay < y0) y0 = ay; if (ay > y1) y1 = ay; if (by < y0) y0 = by; if (by > y1) y1 = by; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
      if (az < z0) z0 = az; if (az > z1) z1 = az; if (bz < z0) z0 = bz; if (bz > z1) z1 = bz; if (cz < z0) z0 = cz; if (cz > z1) z1 = cz;
      if (ox === null) { ox = ax; oy = ay; oz = az; }
      { const px = ax - ox, py = ay - oy, pz = az - oz, qx = bx - ox, qy = by - oy, qz = bz - oz, rx = cx - ox, ry = cy - oy, rz = cz - oz;
        vol += (px * (qy * rz - qz * ry) - py * (qx * rz - qz * rx) + pz * (qx * ry - qy * rx)) / 6; }
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const L = Math.hypot(nx, ny, nz); if (!(L > 0)) continue;
      const A = L / 2; nx /= L; ny /= L; nz /= L;
      if (Math.abs(ny) > 0.7) { horiz += A; HY.push((ay + by + cy) / 3); HA.push(A); }
      else if (Math.abs(ny) < 0.3) { vert += A; const ang = (Math.atan2(nz, nx) + Math.PI) % Math.PI, b = Math.round(ang / Math.PI * 18) % 18; buckets[b] += A; VB.push(b); VN.push(ang); VX.push((ax + bx + cx) / 3); VZ.push((az + bz + cz) / 3); VA.push(A); }
    }
  }
  if (!tris) return null;
  let face = 0, fk = 0; for (let k = 0; k < 18; k++) { const f = buckets[k] + buckets[(k + 1) % 18]; if (f > face) { face = f; fk = k; } }
  // one outer face of a planar element made of layers: the area on the outermost plane (either side), when most of the area lies on a few planes
  const outer = (off, area, total) => {
    if (!off.length || !(total > 0)) return null;
    const bins = new Map(); for (let i = 0; i < off.length; i++) { const k = Math.round(off[i] * 500); bins.set(k, (bins.get(k) || 0) + area[i]); }
    let mx = 0; bins.forEach((a) => { if (a > mx) mx = a; });
    const sig = Array.from(bins.entries()).filter(([, a]) => a >= mx * 0.15); const sum = sig.reduce((t, [, a]) => t + a, 0);
    if (sum < total * 0.8) return null;
    const ks = sig.map(([k]) => k), lo = Math.min(...ks), hi = Math.max(...ks), at = (c) => (bins.get(c - 1) || 0) + (bins.get(c) || 0) + (bins.get(c + 1) || 0);
    return lo === hi ? at(lo) : Math.max(at(lo), at(hi));
  };
  let topA = horiz / 2, sideA = face > vert * 0.3 ? face / 2 : vert / 2;
  { const t = outer(HY, HA, horiz); if (t != null && t < topA) topA = t; }
  if (face >= vert * 0.6) {
    const inPair = (i) => VB[i] === fk || VB[i] === (fk + 1) % 18;
    let C = 0, S2 = 0; for (let i = 0; i < VB.length; i++) if (inPair(i)) { C += VA[i] * Math.cos(2 * VN[i]); S2 += VA[i] * Math.sin(2 * VN[i]); }
    const phi = Math.atan2(S2, C) / 2, ux = Math.cos(phi), uz = Math.sin(phi), off = [], ar = [];   // the mean normal of the wall's faces
    for (let i = 0; i < VB.length; i++) if (inPair(i)) { off.push(VX[i] * ux + VZ[i] * uz); ar.push(VA[i]); }
    const t = outer(off, ar, face); if (t != null && t < sideA) sideA = t;
  }
  const dims = [x1 - x0, y1 - y0, z1 - z0], horizDims = [x1 - x0, z1 - z0];
  const sorted = dims.slice().sort((p, q) => q - p);
  // length: horizontal run for walls and beams; vertical members (columns, risers) use their height when it is the longest side
  const bbv = (x1 - x0) * (y1 - y0) * (z1 - z0);
  return { vol: Math.min(Math.abs(vol), bbv), top: topA, side: sideA, len: sorted[0], dims: sorted, hdims: horizDims, h: dims[1], y0, y1, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, tris };
}
