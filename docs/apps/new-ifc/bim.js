/* New IFC: a Revit .rvt opened in the browser. rvt-rs (WebAssembly, in worker.js) reads the file; three.js draws it;
   this file measures quantities from the drawn geometry and fills the views. Nothing leaves the page. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const $ = (id) => document.getElementById(id);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const app = $('app');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (v, d = 2) => (v == null || !isFinite(v) || v === 0) ? '' : v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const fint = (v) => (v || 0).toLocaleString('en-US');
const mb = (n) => (n / 1048576).toFixed(n > 10485760 ? 0 : 1) + ' MB';
const SAMPLE = { url: '/apps/new-ifc/samples/snowdon-towers-structural.rvt', name: 'Snowdon Towers Sample Structural.rvt' };

/* ---------- categories: IFC class -> plain name, colour, how it is measured ---------- */
const CAT = {
  IFCWALL: ['Walls', '#c9c4b8', 'face'], IFCWALLSTANDARDCASE: ['Walls', '#c9c4b8', 'face'], IFCCURTAINWALL: ['Curtain walls', '#7fc4ff', 'face'],
  IFCSLAB: ['Floors and slabs', '#9aa3a8', 'top'], IFCROOF: ['Roofs', '#b07a5a', 'top'], IFCCOVERING: ['Ceilings and finishes', '#e2dccd', 'top'],
  IFCCOLUMN: ['Columns', '#8e9bb0', 'len'], IFCBEAM: ['Beams and framing', '#b3926a', 'len'], IFCMEMBER: ['Mullions and members', '#6f7f8f', 'len'],
  IFCPLATE: ['Panels and glazing', '#7fd8ff', 'top'], IFCFOOTING: ['Foundations', '#80786c', 'top'], IFCPILE: ['Piles', '#80786c', 'len'],
  IFCDOOR: ['Doors', '#d79b5a', 'count'], IFCWINDOW: ['Windows', '#6fd0ff', 'count'], IFCSTAIR: ['Stairs', '#c4a46a', 'count'], IFCSTAIRFLIGHT: ['Stairs', '#c4a46a', 'count'],
  IFCRAMP: ['Ramps', '#c4a46a', 'top'], IFCRAILING: ['Railings', '#a7b0b8', 'len'], IFCFURNITURE: ['Furniture', '#d8b07a', 'count'], IFCFURNISHINGELEMENT: ['Furniture', '#d8b07a', 'count'],
  IFCSANITARYTERMINAL: ['Plumbing fixtures', '#f0f0f0', 'count'], IFCPIPESEGMENT: ['Pipes', '#4fb6ff', 'len'], IFCPIPEFITTING: ['Pipe fittings', '#3a8fd0', 'count'],
  IFCDUCTSEGMENT: ['Ducts', '#b8c7d6', 'len'], IFCDUCTFITTING: ['Duct fittings', '#93a6b8', 'count'], IFCAIRTERMINAL: ['Air terminals', '#d4e1ee', 'count'],
  IFCLIGHTFIXTURE: ['Lighting fixtures', '#ffe28a', 'count'], IFCELECTRICAPPLIANCE: ['Electrical equipment', '#ffd36a', 'count'], IFCOUTLET: ['Electrical devices', '#ffd36a', 'count'],
  IFCFLOWTERMINAL: ['Fixtures', '#e0e0e0', 'count'], IFCOPENINGELEMENT: ['Openings', '#5a5a55', 'count'], IFCTRANSPORTELEMENT: ['Elevators', '#a9b4bf', 'count'], IFCSHADINGDEVICE: ['Shading devices', '#b9b2a0', 'count'], IFCSPACE: ['Rooms', '#2ee6a8', 'top'], IFCBUILDINGELEMENTPROXY: ['Generic models', '#9b8fb0', 'count'],
};
const catOf = (t) => { t = String(t || '').toUpperCase(); return CAT[t] || [t.replace(/^IFC/, '').toLowerCase().replace(/^./, (c) => c.toUpperCase()), '#9b9b94', 'count']; };

/* ---------- the worker that runs rvt-rs ---------- */
let worker = null, seq = 0; const waiting = new Map(); let onProgress = null;
function rpc(cmd, arg, transfer) {
  if (!worker) {
    worker = new Worker('/apps/new-ifc/worker.js?v=3', { type: 'module' });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.progress) { onProgress && onProgress(m.progress); return; }
      const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id);
      m.ok ? w.res(m.data) : w.rej(new Error(m.data));
    };
    worker.onerror = (e) => { waiting.forEach((w) => w.rej(new Error(e.message || 'The reader stopped (the browser may have run out of memory).'))); waiting.clear(); worker = null; };
  }
  return new Promise((res, rej) => { const id = ++seq; waiting.set(id, { res, rej }); worker.postMessage({ id, cmd, arg }, transfer || []); });
}

/* ---------- state ---------- */
const S = { name: '', size: 0, meta: null, diag: null, rows: [], byIdx: new Map(), csv: [], csvById: new Map(), rooms: [], q: new Map(), levels: [], cats: new Map(), loaded: false, sample: false };

/* ---------- ribbon, views, status ---------- */
$$('.rtabs button').forEach((b) => b.addEventListener('click', () => ribbon(b.dataset.rt)));
function ribbon(t) { $$('.rtabs button').forEach((x) => x.classList.toggle('on', x.dataset.rt === t)); $$('.rpanel').forEach((p) => (p.hidden = p.dataset.rp !== t)); }
$$('.side button').forEach((b) => b.addEventListener('click', () => view(b.dataset.v)));
function view(v) {
  $$('.side button').forEach((x) => x.classList.toggle('on', x.dataset.v === v)); const sb = document.querySelector('.side button.on'); if (sb) sb.scrollIntoView({ inline: 'center', block: 'nearest' });
  $$('.view').forEach((s) => s.classList.toggle('on', s.dataset.view === v));
  app.dataset.view = v;
  if (v === 'model') resize();
}
$('helpBtn').addEventListener('click', () => view('help'));
document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-goto]'); if (g) { e.preventDefault(); view(g.dataset.goto); const d = g.dataset.faq && $('faq-' + g.dataset.faq); if (d) { d.open = true; d.classList.remove('flash'); void d.offsetWidth; d.classList.add('flash'); d.scrollIntoView({ block: 'center' }); } }
  if (e.target.closest('[data-open]')) $('file').click();
  if (e.target.closest('[data-sample]')) openSample();
  if (e.target.closest('[data-tour]')) tour.start();
});
function status(text, state) {
  $('statusbar').innerHTML = `<span class="zs-cell"><i></i>${esc(state || 'Ready')}</span>` +
    (S.loaded ? `<span class="zs-cell">Revit <b>${esc(S.meta && S.meta.version || '?')}</b></span><span class="zs-cell"><b>${fint(S.rows.length)}</b> elements</span><span class="zs-cell"><b>${S.levels.length}</b> levels</span>` : '') +
    `<span class="zs-cell grow">${esc(text)}</span><span class="zs-cell">nothing uploaded</span>`;
}

/* ---------- open a file ---------- */
$('openBtn').addEventListener('click', () => $('file').click());
$('sampleBtn').addEventListener('click', openSample);
$('file').addEventListener('change', (e) => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; });
let dragN = 0;
addEventListener('dragenter', (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) { dragN++; $('drop').hidden = false; e.preventDefault(); } });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('drop').hidden = true; } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); dragN = 0; $('drop').hidden = true; const f = e.dataTransfer.files[0]; if (f) openFile(f); });

async function openSample() {
  S.sample = true;
  busy('Downloading the sample', 'Snowdon Towers, structural model (Revit 2024, 27 MB)', 0);
  try {
    const r = await fetch(SAMPLE.url); if (!r.ok) throw new Error('The sample could not be downloaded.');
    const total = +r.headers.get('content-length') || 28057600; const reader = r.body.getReader(); const parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; setBar(Math.min(99, got / total * 100)); }
    const blob = new Blob(parts);
    await openBuffer(await blob.arrayBuffer(), SAMPLE.name);
  } catch (err) { fail(err); }
}
function openFile(f) {
  S.sample = false;
  if (!/\.(rvt|rfa|rte|rft)$/i.test(f.name)) { fail(new Error(/\.ifc$/i.test(f.name) ? 'That is an IFC file. New IFC opens Revit .rvt files for now; IFC files open in any BIM viewer.' : 'New IFC opens Revit files (.rvt). That file is a ' + (f.name.split('.').pop() || 'different') + ' file.')); return; }
  busy('Reading ' + f.name, 'Loading the file into the page (' + mb(f.size) + ')', 0);
  f.arrayBuffer().then((b) => openBuffer(b, f.name), fail);
}

const STEPS = [
  ['start', 'Opening the file and checking the Revit version'],
  ['schema', 'Reading the file structure'],
  ['scan', 'Finding the elements'],
  ['decode', 'Decoding walls, floors, doors and the rest'],
  ['mesh', 'Reading the shapes Revit saved'],
  ['3d', 'Building the 3D view'],
  ['qty', 'Measuring quantities'],
];
const STAGE = { 'schema-parse': 'schema', 'candidate-scan': 'scan', 'partition-scan': 'scan', 'partition-recovery': 'scan', 'element-decode': 'decode', 'saved-graphics': 'mesh', 'saved-meshes': 'mesh' };
function busy(t, s, pct) {
  $('busy').hidden = false; $('empty').hidden = true; $('busyT').textContent = t; $('busyS').textContent = s;
  $('busySteps').innerHTML = STEPS.map((x) => `<li data-s="${x[0]}">${x[1]}</li>`).join('');
  setBar(pct); status(s, 'Working');
}
function setBar(p) { const b = $('busyBar').parentNode; if (p == null) b.classList.add('ind'); else { b.classList.remove('ind'); $('busyBar').style.width = p + '%'; } }
function step(key, sub, pct) {
  let past = true;
  $$('#busySteps li').forEach((li) => { if (li.dataset.s === key) { li.className = 'on'; past = false; } else li.className = past ? 'done' : ''; });
  if (sub) { $('busyS').textContent = sub; status(sub, 'Working'); }
  setBar(pct);
}
function fail(err) {
  console.error(err);
  $('busy').hidden = true; if (!S.loaded) $('empty').hidden = false;
  const msg = String(err && err.message || err);
  status('Could not open the model: ' + msg, 'Error');
  const box = $('empty'); if (!S.loaded) {
    box.querySelector('b').textContent = 'That model did not open';
    box.querySelector('span').innerHTML = esc(msg) + ' <a href="#" data-goto="help" data-faq="versions">Which files work?</a>';
  }
}
const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function openBuffer(buf, name) {
  try {
    S.name = name; S.size = buf.byteLength;
    ifcState.run++; ifcState.st = 'idle'; ifcState.buf = null; $('ifcCard').hidden = true; $('ifcBtn').classList.remove('ready', 'working'); $('ifcBtn').querySelector('span').textContent = 'IFC';
    $('busyT').textContent = 'Reading ' + name;
    step('start', 'Starting the Revit reader (4 MB, only the first time)', null);
    await rpc('boot');
    step('start', 'Checking the Revit version', null);
    onProgress = (p) => { const k = STAGE[p.stage] || 'decode'; step(k, STEPS.find((s) => s[0] === k)[1] + (p.pct >= 0 ? ' · ' + p.pct + '%' : ''), p.pct >= 0 ? p.pct : null); };
    const res = await rpc('open', { buf }, [buf]);
    onProgress = null;
    const ver = res.meta && res.meta.revit_version;
    S.meta = { version: ver ? String(ver) : '', title: res.meta && res.meta.title };
    S.diag = res.diagnostics || {};
    step('3d', 'Building the 3D view', null); await tick();
    const [glb, rows, csv, rooms] = await Promise.all([rpc('glb'), rpc('schedule'), rpc('csv', 'elements'), rpc('csv', 'rooms')]);
    S.rows = rows || []; S.byIdx = new Map(S.rows.map((r) => [r.entity_index, r]));
    S.csv = parseCSV(csv); S.csvById = new Map(S.csv.map((r) => [r.revit_element_id, r]));
    S.rooms = parseCSV(rooms);
    await loadGLB(glb);
    step('qty', 'Measuring quantities from the geometry', null); await tick();
    measure();
    S.loaded = true;
    $('busy').hidden = true; $('empty').hidden = true; $('vpbar').hidden = false;
    $$('.need').forEach((b) => (b.disabled = false)); $('levelSel').disabled = false; $('cut').disabled = false;
    $('fileName').innerHTML = `<b>${esc(name)}</b> · Revit ${esc(S.meta.version || '?')} · ${mb(S.size)}`;
    fillKpis(); fillChips(); applyVisibility(); fillLevels(); fillQty(); fillElements(); fillRooms(); fillReport(); showModelPanel();
    status('Opened ' + name + '. Click any element to see its properties.');
    setTimeout(makeIfc, 600);
    document.title = name.replace(/\.rvt$/i, '') + ' — New IFC';
  } catch (err) { onProgress = null; fail(err); }
}

function parseCSV(text) {
  text = String(text || '').replace(/^﻿/, '');
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return rows.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

/* ---------- 3D ---------- */
const vp = $('vp');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
vp.prepend(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);
const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = true;
scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2f2c, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(1, 2, 1.4); scene.add(sun);
const fill = new THREE.DirectionalLight(0xbfd8ff, 0.5); fill.position.set(-1.5, 0.6, -1); scene.add(fill);
let root = null, edgesGroup = null, box = new THREE.Box3(), grid = null;
const meshesByIdx = new Map(); let allMeshes = [];
const cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);

function resize() { const w = vp.clientWidth, h = vp.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe(vp); resize();
let spin = false;
(function loop() { requestAnimationFrame(loop); if (spin && root) { controls.autoRotate = true; controls.autoRotateSpeed = 1.2; } else controls.autoRotate = false; controls.update(); renderer.render(scene, camera); })();

function clearScene() {
  if (!root) return;
  scene.remove(root); root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) [].concat(o.material).forEach((m) => m.dispose()); });
  if (edgesGroup) { scene.remove(edgesGroup); edgesGroup.traverse((o) => o.geometry && o.geometry.dispose()); edgesGroup = null; }
  if (grid) { scene.remove(grid); grid = null; }
  root = null; meshesByIdx.clear(); allMeshes = []; select(null);
}

async function loadGLB(buf) {
  clearScene();
  const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buf, '', res, rej));
  root = gltf.scene; scene.add(root);
  root.updateMatrixWorld(true);
  let tris = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n && !(n.userData && n.userData.entityIndex != null)) n = n.parent;
    const ud = (n && n.userData) || {}; o.userData.entityIndex = ud.entityIndex; o.userData.ifcType = ud.ifcType;
    o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();   // own material per element, so a selection colours only it
    [].concat(o.material).forEach((m) => { m.side = THREE.DoubleSide; m.clippingPlanes = [cutPlane]; m.userData.base = { opacity: m.opacity, transparent: m.transparent, color: m.color.clone() }; });
    if (ud.entityIndex != null) { if (!meshesByIdx.has(ud.entityIndex)) meshesByIdx.set(ud.entityIndex, []); meshesByIdx.get(ud.entityIndex).push(o); }
    allMeshes.push(o);
    const g = o.geometry; tris += g.index ? g.index.count / 3 : g.attributes.position.count / 3;
  });
  S.tris = tris;
  box.setFromObject(root);
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  grid = new THREE.GridHelper(Math.max(size.x, size.z) * 1.6, 40, 0x2ee6a8, 0x1d2622); grid.position.set(c.x, box.min.y - 0.02, c.z);
  grid.material.transparent = true; grid.material.opacity = 0.35; scene.add(grid);
  camera.near = Math.max(0.05, size.length() / 2000); camera.far = size.length() * 20; camera.updateProjectionMatrix();
  buildEdges();
  $('cut').value = 1000; cutPlane.constant = 1e6; $('cutv').textContent = 'off';
  cam('iso');
}
function buildEdges() {
  if (edgesGroup) { scene.remove(edgesGroup); edgesGroup = null; }
  if (!$('edges').checked || !root) return;
  if (S.tris > 1500000) { $('edges').checked = false; status('Edges are off for this model: it has ' + fint(Math.round(S.tris)) + ' triangles.'); return; }
  edgesGroup = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({ color: 0x0b0d0c, transparent: true, opacity: 0.55, clippingPlanes: [cutPlane] });
  allMeshes.forEach((m) => { const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 35), mat); e.matrixAutoUpdate = false; e.matrix.copy(m.matrixWorld); e.userData.src = m; edgesGroup.add(e); });
  scene.add(edgesGroup); applyVisibility();
}
function cam(k) {
  if (!root) return;
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), r = size.length() * 0.62 || 10;
  const d = { iso: [1, 0.75, 1.15], top: [0.0001, 1, 0.0001], front: [0, 0.18, 1], fit: null }[k];
  const dir = d ? new THREE.Vector3(...d).normalize() : camera.position.clone().sub(controls.target).normalize();
  const vf = THREE.MathUtils.degToRad(camera.fov / 2), hf = Math.atan(Math.tan(vf) * camera.aspect);   // fit the narrower of the two angles (phones are tall)
  controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, r / Math.tan(Math.min(vf, hf)) * 0.62);
  camera.updateProjectionMatrix(); controls.update();
}
$$('[data-cam]').forEach((b) => b.addEventListener('click', () => { view('model'); cam(b.dataset.cam); }));
$('xray').addEventListener('change', applyVisibility);
$('edges').addEventListener('change', buildEdges);
$('spin').addEventListener('change', (e) => (spin = e.target.checked));
$('cut').addEventListener('input', (e) => {
  const v = +e.target.value; if (!root) return;
  if (v >= 1000) { cutPlane.constant = 1e6; $('cutv').textContent = 'off'; return; }
  const y = box.min.y + (box.max.y - box.min.y) * v / 1000; cutPlane.constant = y; $('cutv').textContent = (y - box.min.y).toFixed(1) + ' m';
});

/* visibility: category toggles, level isolation, x-ray, selection highlight */
const hiddenCats = new Set(); let level = '';
function visible(m) {
  const r = S.byIdx.get(m.userData.entityIndex), cat = catOf(m.userData.ifcType || (r && r.ifc_type))[0];
  if (hiddenCats.has(cat)) return false;
  if (level && (!r || r.storey !== level)) return false;
  return true;
}
let sel = null;
function applyVisibility() {
  const xr = $('xray').checked;
  allMeshes.forEach((m) => {
    m.visible = visible(m);
    const on = sel != null && m.userData.entityIndex === sel;
    [].concat(m.material).forEach((mt) => {
      const b = mt.userData.base;
      if (on) { mt.color.set(0x2ee6a8); mt.transparent = false; mt.opacity = 1; mt.depthWrite = true; }
      else { mt.color.copy(b.color); mt.transparent = xr || b.transparent; mt.opacity = xr ? Math.min(b.opacity, 0.12) : b.opacity; mt.depthWrite = !xr; }
      mt.needsUpdate = true;
    });
  });
  if (edgesGroup) edgesGroup.children.forEach((e) => (e.visible = e.userData.src.visible && !xr));
}

/* picking */
const ray = new THREE.Raycaster(); let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || !root || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const r = renderer.domElement.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), camera);
  const hit = ray.intersectObjects(allMeshes.filter((m) => m.visible), false).find((h) => cutPlane.distanceToPoint(h.point) >= 0);
  select(hit ? hit.object.userData.entityIndex : null);
});
async function select(idx, fly) {
  sel = idx == null ? null : idx; applyVisibility();
  app.classList.toggle('sel', sel != null); $('propsClose').hidden = sel == null;
  if (sel == null) { showModelPanel(); return; }
  if (fly) flyTo(sel);
  const row = S.byIdx.get(sel), q = S.q.get(sel), c = row && S.csvById.get(row.guid);
  let p = null; try { p = await rpc('element', sel); } catch (e) { /* the row is enough */ }
  if (sel !== idx) return;
  const kv = (k, v) => (v == null || v === '') ? '' : `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`;
  const grp = (t, body) => body ? `<div class="pg"><span>${esc(t)}</span><dl>${body}</dl></div>` : '';
  const cat = catOf((row && row.ifc_type) || (p && p.ifc_type));
  let h = `<div class="ptitle">${esc((p && p.name) || (row && row.name) || 'Element')}</div><div class="psub">${esc(cat[0])} · ${esc((row && row.ifc_type) || (p && p.ifc_type) || '')}</div>`;
  h += grp('Identity', kv('Category', cat[0]) + kv('Level', (row && row.storey) || (p && p.storey_name)) + kv('Material', (p && p.material_name) || (row && row.material)) + kv('Revit id', row && row.guid) + kv('Predefined type', p && p.predefined_type));
  if (q) h += grp('Quantities (from geometry)', kv('Length', q.len ? fmt(q.len) + ' m' : '') + kv('Area', q.area ? fmt(q.area) + ' m²' : '') + kv('Volume', q.vol ? fmt(q.vol, 3) + ' m³' : '') + kv('Shape', q.box ? 'Box of the right size (shape not decoded)' : 'Decoded'));
  if (c) h += grp('Size', kv('Width', c.width_m && fmt(+c.width_m) + ' m') + kv('Depth', c.depth_m && fmt(+c.depth_m) + ' m') + kv('Height', c.height_m && fmt(+c.height_m) + ' m') + kv('Level elevation', c.level_elevation_m && fmt(+c.level_elevation_m) + ' m'));
  if (p) {
    // Revit's own names, in plain words and metres; the reader's bookkeeping (sources, ids, streams) stays out
    const NAME = { FamilyName: 'Family', TypeName: 'Type', 'Type Mark': 'Type mark', AxisLength: 'Axis length', SectionWidth: 'Section width', SectionDepth: 'Section depth', BoundingBoxHeight: 'Overall height' };
    const metric = (v) => String(v).replace(/(-?\d+(?:\.\d+)?) ft\b/g, (m, n) => (n * 0.3048).toFixed(3) + ' m').replace(/(-?\d+(?:\.\d+)?) ft²/g, (m, n) => (n * 0.092903).toFixed(2) + ' m²');
    const props = (p.properties || []).filter(([k]) => !/Source|Resolved|ElementId|Stream|RevitClass|BindSource|^Join|Profile|Vertex|BoundingBox/.test(k)).map(([k, v]) => kv(NAME[k] || k.replace(/([a-z])([A-Z])/g, '$1 $2'), metric(v))).join('');
    h += grp('Revit properties', props);
    if (p.host) h += grp('Hosted by', kv(p.host.ifc_type || 'Host', p.host.name));
    if (p.missing && p.missing.length) h += `<p class="fine" style="margin-top:10px">Not read from this element yet: ${esc(p.missing.join(', '))}.</p>`;
  }
  h += `<div class="row" style="margin-top:12px"><button type="button" class="zs-btn ghost" data-intext>Show in IFC text</button></div>`;
  $('propsBody').innerHTML = h;
  const it = $('propsBody').querySelector('[data-intext]'); if (it) it.addEventListener('click', () => showInText(row && row.guid, (p && p.name) || (row && row.name)));
  status(((p && p.name) || (row && row.name) || 'Element') + ' selected · ' + cat[0] + (row && row.storey ? ' · ' + row.storey : ''));
}
$('propsClose').addEventListener('click', () => select(null));
function flyTo(idx) {
  const ms = meshesByIdx.get(idx); if (!ms) return;
  const b = new THREE.Box3(); ms.forEach((m) => b.expandByObject(m));
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(b.getSize(new THREE.Vector3()).length(), 2);
  const dir = camera.position.clone().sub(controls.target).normalize();
  controls.target.copy(c); camera.position.copy(c).addScaledVector(dir, r * 2.2); controls.update();
}

/* ---------- quantities from the geometry ---------- */
function measure() {
  // Revit's saved display meshes hold every face twice (once per side): each triangle is counted once, by its corners.
  // Areas are taken orientation-free (horizontal faces / 2 for floors, the larger pair of opposite vertical faces for walls).
  S.q = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3(), n = new THREE.Vector3(), t = new THREE.Vector3();
  const bb = new THREE.Box3();
  const key = (v) => Math.round(v.x * 1000) + ',' + Math.round(v.y * 1000) + ',' + Math.round(v.z * 1000);
  meshesByIdx.forEach((ms, idx) => {
    let vol = 0, horiz = 0, vert = 0, tris = 0; const buckets = new Float64Array(18), seen = new Set();
    bb.makeEmpty();
    ms.forEach((m) => {
      const pos = m.geometry.attributes.position, ix = m.geometry.index, W = m.matrixWorld;
      const N = ix ? ix.count : pos.count;
      for (let i = 0; i < N; i += 3) {
        const i0 = ix ? ix.getX(i) : i, i1 = ix ? ix.getX(i + 1) : i + 1, i2 = ix ? ix.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(W); b.fromBufferAttribute(pos, i1).applyMatrix4(W); c.fromBufferAttribute(pos, i2).applyMatrix4(W);
        const k = [key(a), key(b), key(c)].sort().join('|'); if (seen.has(k)) continue; seen.add(k); tris++;
        bb.expandByPoint(a); bb.expandByPoint(b); bb.expandByPoint(c);
        vol += a.dot(t.crossVectors(b, c)) / 6;
        ab.subVectors(b, a); ac.subVectors(c, a); n.crossVectors(ab, ac);
        const A = n.length() / 2; if (!(A > 0)) continue; n.divideScalar(2 * A);
        if (Math.abs(n.y) > 0.7) horiz += A;
        else if (Math.abs(n.y) < 0.3) { vert += A; const ang = (Math.atan2(n.z, n.x) + Math.PI) % Math.PI; buckets[Math.round(ang / Math.PI * 18) % 18] += A; }
      }
    });
    const row = S.byIdx.get(idx), ty = String((row && row.ifc_type) || ms[0].userData.ifcType || '').toUpperCase(), how = catOf(ty)[2];
    const csv = row && S.csvById.get(row.guid);
    const size = bb.isEmpty() ? new THREE.Vector3() : bb.getSize(new THREE.Vector3());
    const dims = csv && (+csv.width_m || +csv.depth_m) ? [+csv.width_m || 0, +csv.depth_m || 0, +csv.height_m || 0] : [size.x, size.z, size.y];
    let face = 0; for (let k = 0; k < 18; k++) face = Math.max(face, buckets[k] + buckets[(k + 1) % 18]);
    const len = how === 'face' ? Math.max(dims[0], dims[1]) : how === 'len' ? Math.max(...dims) : 0;
    const area = how === 'face' ? (face > vert * 0.3 ? face / 2 : vert / 2) : how === 'top' ? horiz / 2 : 0;
    const box = tris <= 12 && !!(csv && /bbox/i.test(csv.body_source || ''));
    S.q.set(idx, { vol: Math.abs(vol), area, len, box });
  });
  // levels in elevation order, categories with counts
  const lv = new Map(); S.csv.forEach((r) => { if (r.level && !lv.has(r.level)) lv.set(r.level, +r.level_elevation_m || 0); });
  S.rows.forEach((r) => { if (r.storey && !lv.has(r.storey)) lv.set(r.storey, 0); });
  S.levels = Array.from(lv.entries()).sort((x, y) => x[1] - y[1]).map((x) => x[0]);
  S.cats = new Map(); S.rows.forEach((r) => { const c = catOf(r.ifc_type); const e = S.cats.get(c[0]) || { n: 0, color: c[1], how: c[2] }; e.n++; S.cats.set(c[0], e); });
}

/* ---------- panels and tables ---------- */
function fillKpis() {
  const boxes = Array.from(S.q.values()).filter((q) => q.box).length;
  $('rk').innerHTML = `<div><b>${esc(S.meta.version || '?')}</b>Revit</div><div><b>${fint(S.rows.length)}</b>elements</div><div><b>${S.levels.length}</b>levels</div><div><b>${S.cats.size}</b>categories</div>` +
    `<div><b>${fint(S.rooms.length)}</b>rooms</div><div class="${boxes ? 'warn' : ''}"><b>${fint(boxes)}</b>drawn as boxes</div>`;
}
const HIDE_FIRST = ['Rooms', 'Openings'];   // like Revit's 3D view: room volumes and opening cutters stay off until asked for
function fillChips() {
  hiddenCats.clear(); HIDE_FIRST.forEach((k) => S.cats.has(k) && hiddenCats.add(k));
  $('chips').innerHTML = Array.from(S.cats.entries()).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<button type="button" class="chip${hiddenCats.has(k) ? ' off' : ''}" data-cat="${esc(k)}"><i style="background:${v.color}"></i>${esc(k)} <em>${fint(v.n)}</em></button>`).join('');
  $$('#chips .chip').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.cat; hiddenCats.has(k) ? hiddenCats.delete(k) : hiddenCats.add(k); b.classList.toggle('off'); applyVisibility(); }));
}
function fillLevels() {
  const o = '<option value="">All levels</option>' + S.levels.map((l) => `<option>${esc(l)}</option>`).join('');
  $('levelSel').innerHTML = o; $('qLevel').innerHTML = o; level = '';
}
$('levelSel').addEventListener('change', (e) => { level = e.target.value; applyVisibility(); view('model'); });
function showModelPanel() {
  if (!S.loaded) return;
  const d = S.diag || {};
  $('propsBody').innerHTML = `<div class="ptitle">${esc(S.name)}</div><div class="psub">Revit ${esc(S.meta.version || '?')} · ${mb(S.size)}</div>` +
    `<div class="pg"><span>Categories · click to isolate</span><div class="legend">` +
    Array.from(S.cats.entries()).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `<button type="button" data-iso="${esc(k)}"><i style="background:${v.color}"></i>${esc(k)}<em>${fint(v.n)}</em></button>`).join('') +
    `</div></div><p class="fine" style="margin-top:12px">Click an element in 3D to see its properties. ${(d.warnings || []).length ? '<a href="#" data-goto="report">The report</a> lists what was approximated.' : ''}</p>`;
  $$('#propsBody [data-iso]').forEach((b) => b.addEventListener('click', () => isolate(b.dataset.iso)));
}
function isolate(cat) {
  const all = Array.from(S.cats.keys()); const only = hiddenCats.size === all.length - 1 && !hiddenCats.has(cat);
  hiddenCats.clear(); if (!only) all.forEach((k) => k !== cat && hiddenCats.add(k));
  $$('#chips .chip').forEach((b) => b.classList.toggle('off', hiddenCats.has(b.dataset.cat)));
  applyVisibility(); view('model');
}

/* quantities table */
$('qGroup').addEventListener('change', fillQty); $('qLevel').addEventListener('change', fillQty);
function qtyGroups(groupBy, lvl) {
  const key = (r) => { const c = catOf(r.ifc_type)[0]; return groupBy === 'lvl' ? (r.storey || '(no level)') : groupBy === 'type' ? familyType(r) : groupBy === 'mat' ? (r.material || '(no material)') : groupBy === 'cat-lvl' ? c + '\u0001' + (r.storey || '(no level)') : c; };
  const g = new Map();
  S.rows.forEach((r) => {
    if (lvl && r.storey !== lvl) return;
    const q = S.q.get(r.entity_index) || {}; const k = key(r);
    const e = g.get(k) || { k, n: 0, len: 0, area: 0, vol: 0, box: 0, color: catOf(r.ifc_type)[1], idx: [] };
    e.n++; e.len += q.len || 0; e.area += q.area || 0; e.vol += q.vol || 0; e.box += q.box ? 1 : 0; e.idx.push(r.entity_index); g.set(k, e);
  });
  return Array.from(g.values());
}
function familyType(r) { const n = String(r.name || ''); const i = n.lastIndexOf(':'); return (i > 0 && /^\d+$/.test(n.slice(i + 1)) ? n.slice(0, i) : n) || '(unnamed)'; }
let qRows = [];
function fillQty() {
  if (!S.loaded) return;
  const gb = $('qGroup').value, lvl = $('qLevel').value;
  qRows = qtyGroups(gb, lvl);
  const lvOrder = new Map(S.levels.map((l, i) => [l, i]));
  if (gb === 'lvl') qRows.sort((a, b) => (lvOrder.get(a.k) ?? 999) - (lvOrder.get(b.k) ?? 999)); else qRows.sort((a, b) => gb === 'cat-lvl' ? a.k.localeCompare(b.k) || 0 : b.n - a.n);
  const head = gb === 'cat-lvl' ? ['Category', 'Level'] : [{ cat: 'Category', lvl: 'Level', type: 'Family and type', mat: 'Material' }[gb]];
  let h = `<table><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}<th class="n">Count</th><th class="n">Length m</th><th class="n">Area m²</th><th class="n">Volume m³</th></tr></thead><tbody>`;
  let last = null; const tot = { n: 0, len: 0, area: 0, vol: 0, box: 0 };
  qRows.forEach((e, i) => {
    let cells;
    if (gb === 'cat-lvl') { const [c, l] = e.k.split('\u0001'); cells = `<td>${c !== last ? `<span class="sw" style="background:${e.color}"></span>${esc(c)}` : ''}</td><td>${esc(l)}</td>`; last = c; }
    else cells = `<td class="w">${gb === 'cat' ? `<span class="sw" style="background:${e.color}"></span>` : ''}${esc(e.k)}${e.box ? `<span class="box" title="Drawn as boxes: shape not decoded">${e.box} box${e.box > 1 ? 'es' : ''}</span>` : ''}</td>`;
    h += `<tr data-q="${i}">${cells}<td class="n">${fint(e.n)}</td><td class="n">${fmt(e.len)}</td><td class="n">${fmt(e.area)}</td><td class="n">${fmt(e.vol, 3)}</td></tr>`;
    tot.n += e.n; tot.len += e.len; tot.area += e.area; tot.vol += e.vol; tot.box += e.box;
  });
  h += `<tr class="tot"><td${gb === 'cat-lvl' ? ' colspan="2"' : ''}>Total</td><td class="n">${fint(tot.n)}</td><td class="n">${fmt(tot.len)}</td><td class="n">${fmt(tot.area)}</td><td class="n">${fmt(tot.vol, 3)}</td></tr></tbody></table>`;
  $('qTable').innerHTML = h;
  $('qNote').textContent = tot.box ? fint(tot.box) + ' elements drawn as boxes' : 'all shapes decoded';
  $$('#qTable tr[data-q]').forEach((tr) => tr.addEventListener('click', () => highlightGroup(qRows[+tr.dataset.q])));
}
function highlightGroup(e) {
  view('model'); hiddenCats.clear(); $$('#chips .chip').forEach((b) => b.classList.remove('off'));
  const set = new Set(e.idx);
  allMeshes.forEach((m) => { m.visible = set.has(m.userData.entityIndex); });
  if (edgesGroup) edgesGroup.children.forEach((x) => (x.visible = x.userData.src.visible));
  status('Showing ' + fint(e.n) + ' elements: ' + e.k.replace('\u0001', ' · ') + '. Pick a category or level in the ribbon to show the rest.');
}

/* elements table */
let eList = [];
$('eFind').addEventListener('input', fillElements);
function fillElements() {
  if (!S.loaded) return;
  const f = $('eFind').value.trim().toLowerCase();
  eList = S.rows.filter((r) => !f || [r.name, r.ifc_type, r.storey, r.material, catOf(r.ifc_type)[0], r.guid].join(' ').toLowerCase().includes(f));
  const show = eList.slice(0, 1500);
  $('eCount').textContent = fint(eList.length) + ' elements' + (eList.length > show.length ? ' · showing the first 1,500, type to narrow' : '');
  $('eTable').innerHTML = `<table><thead><tr><th>Level</th><th>Category</th><th>Name</th><th>Material</th><th class="n">Length m</th><th class="n">Area m²</th><th class="n">Volume m³</th><th>Revit id</th></tr></thead><tbody>` +
    show.map((r, i) => { const q = S.q.get(r.entity_index) || {}; return `<tr data-e="${i}"><td>${esc(r.storey)}</td><td>${esc(catOf(r.ifc_type)[0])}</td><td class="w">${esc(r.name)}${q.box ? '<span class="box">box</span>' : ''}</td><td>${esc(r.material)}</td><td class="n">${fmt(q.len)}</td><td class="n">${fmt(q.area)}</td><td class="n">${fmt(q.vol, 3)}</td><td class="mono dim">${esc(r.guid)}</td></tr>`; }).join('') + '</tbody></table>';
  $$('#eTable tr[data-e]').forEach((tr) => tr.addEventListener('click', () => { const r = eList[+tr.dataset.e]; view('model'); level = ''; $('levelSel').value = ''; hiddenCats.clear(); $$('#chips .chip').forEach((b) => b.classList.remove('off')); select(r.entity_index, true); }));
}
function fillRooms() {
  if (!S.rooms.length) { $('rTable').innerHTML = '<p class="none">This model has no rooms or areas the reader could find.</p>'; return; }
  const tot = S.rooms.filter((r) => r.space_kind === 'room').reduce((s, r) => s + (+r.area_m2 || 0), 0);
  $('rTable').innerHTML = `<table><thead><tr><th>Level</th><th>Number</th><th>Name</th><th>Kind</th><th class="n">Area m²</th></tr></thead><tbody>` +
    S.rooms.map((r) => `<tr><td>${esc(r.level)}</td><td class="mono">${esc(r.number)}</td><td class="w">${esc(r.name)}</td><td>${esc(r.space_kind)}</td><td class="n">${fmt(+r.area_m2)}</td></tr>`).join('') +
    `<tr class="tot"><td colspan="4">Total of rooms</td><td class="n">${fmt(tot)}</td></tr></tbody></table>`;
}
function fillReport() {
  const d = S.diag || {}, q = Array.from(S.q.values()), boxes = q.filter((x) => x.box).length, ver = +S.meta.version;
  const good = ver >= 2024 && ver <= 2025, warns = d.warnings || [];
  const verdict = !ver ? 'The Revit version could not be read from this file.' :
    ver < 2023 ? `<b>Revit ${ver}:</b> files older than 2023 open, but their elements are not decoded yet. Expect an almost empty 3D view and IFC.` :
    good ? `<b>Revit ${ver}:</b> the best-supported versions. ${fint(S.rows.length)} elements read, ${fint(q.length - boxes)} with their decoded shape${boxes ? ` and ${fint(boxes)} as boxes of the right size and place` : ''}.` :
    `<b>Revit ${ver}:</b> partly supported. ${fint(S.rows.length)} elements read${boxes ? `, ${fint(boxes)} of them as boxes` : ''}. Check the 3D view against the drawings.`;
  const kept = (d.exported_element_count ?? d.elements_exported ?? S.rows.length);
  $('report').innerHTML = `<div class="verdict ${good ? '' : 'warn'}">${verdict}</div>
    <div class="rep"><div class="ok"><b>${fint(kept)}</b><span>elements in the IFC</span></div><div><b>${S.levels.length}</b><span>levels</span></div><div><b>${S.cats.size}</b><span>categories</span></div>
    <div class="${boxes ? 'warn' : 'ok'}"><b>${fint(boxes)}</b><span>drawn as boxes (shape not decoded)</span></div><div><b>${fint(Math.round(S.tris || 0))}</b><span>triangles in 3D</span></div><div><b>${fint(S.rooms.length)}</b><span>rooms and areas</span></div></div>
    ${warns.length ? `<details class="tech"><summary>Technical notes from the reader (${warns.length})</summary><ul class="warnlist">${warns.slice(0, 60).map((w) => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}
    <p class="fine" style="margin-top:12px">Read by <a href="https://github.com/DrunkOnJava/rvt-rs">rvt-rs</a>, an open-source Revit reader not affiliated with Autodesk. <a href="#" data-goto="help" data-faq="versions">What each Revit version supports</a>.</p>`;
}

/* ---------- export ---------- */
const base = () => (S.name || 'model').replace(/\.[^.]+$/, '');
function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
/* ---------- the IFC as text: line index over the bytes, only the visible lines decoded ---------- */
const T = { bytes: null, starts: null, n: 0, q: '', hit: -1, hitLine: -1, dec: new TextDecoder() };
const LH = 20;
function textLoad(buf) {
  T.bytes = new Uint8Array(buf); const b = T.bytes;
  let n = 1; for (let i = 0; i < b.length; i++) if (b[i] === 10) n++;
  const st = new Uint32Array(n); let k = 1; for (let i = 0; i < b.length; i++) if (b[i] === 10) st[k++] = i + 1;
  T.starts = st; T.n = n; T.hit = -1; T.hitLine = -1;
  $('tSp').style.height = (n * LH) + 'px'; $('tWait').hidden = true;
  $('tLines').style.setProperty('--gut', (String(n).length * 7.3 + 16) + 'px');
  ['tFind', 'tPrev', 'tNext', 'tDl'].forEach((id) => ($(id).disabled = false));
  $('tInfo').textContent = fint(n) + ' lines · ' + mb(b.length);
  $('tBox').scrollTop = 0; drawText();
}
function textReset(msg) {
  T.bytes = null; T.starts = null; T.n = 0; $('tSp').style.height = '0'; $('tLines').innerHTML = ''; $('tWait').hidden = false; $('tWait').textContent = msg;
  ['tFind', 'tPrev', 'tNext', 'tDl'].forEach((id) => ($(id).disabled = true)); $('tInfo').textContent = ''; $('tHit').textContent = '';
}
function lineOf(off) { let lo = 0, hi = T.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (T.starts[m] <= off) lo = m; else hi = m - 1; } return lo; }
function lineText(i) { const a = T.starts[i], z = i + 1 < T.n ? T.starts[i + 1] - 1 : T.bytes.length; return T.dec.decode(T.bytes.subarray(a, z > a && T.bytes[z - 1] === 13 ? z - 1 : z)); }
function paint(t) {
  let h = esc(t);
  if (/^\s*\/\*/.test(t)) return '<span class="cm">' + h + '</span>';
  h = h.replace(/'([^']*)'/g, '<span class="st">\'$1\'</span>')
       .replace(/(^|[^\w&])#(\d+)/g, '$1<span class="id" data-ref="$2">#$2</span>')
       .replace(/\b(IFC[A-Z0-9]+)\b/g, '<span class="en">$1</span>')
       .replace(/(\.[A-Z_]+\.)/g, '<span class="kw">$1</span>');
  if (T.q) { const q = T.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); h = h.replace(new RegExp('(' + esc(q).replace(/&amp;/g, '&amp;') + ')(?![^<]*>)', 'gi'), '<mark>$1</mark>'); }
  return h;
}
function drawText() {
  if (!T.bytes) return;
  const box = $('tBox'), first = Math.max(0, Math.floor(box.scrollTop / LH) - 5), last = Math.min(T.n, first + Math.ceil(box.clientHeight / LH) + 12);
  let h = '';
  for (let i = first; i < last; i++) h += `<div${i === T.hitLine ? ' class="hit"' : ''}><i>${i + 1}</i>${paint(lineText(i))}</div>`;
  const L = $('tLines'); L.style.top = (first * LH) + 'px'; L.innerHTML = h;
}
$('tBox').addEventListener('scroll', () => requestAnimationFrame(drawText));
new ResizeObserver(() => drawText()).observe($('tBox'));
function goLine(i) { T.hitLine = i; const box = $('tBox'); box.scrollTop = Math.max(0, i * LH - box.clientHeight / 3); drawText(); }
function enc(str) { return new TextEncoder().encode(str); }
function findBytes(pat, from, back) {
  const b = T.bytes, f = pat[0], m = pat.length;
  if (!back) { let i = from; while ((i = b.indexOf(f, i)) !== -1 && i <= b.length - m) { let k = 1; while (k < m && b[i + k] === pat[k]) k++; if (k === m) return i; i++; } return -1; }
  for (let i = Math.min(from, b.length - m); i >= 0; i = b.lastIndexOf(f, i - 1)) { if (i < 0) break; let k = 1; while (k < m && b[i + k] === pat[k]) k++; if (k === m) return i; if (i === 0) break; }
  return -1;
}
function find(back) {
  if (!T.bytes) return;
  const raw = $('tFind').value.trim(); T.q = raw;
  if (!raw) { T.hitLine = -1; $('tHit').textContent = ''; drawText(); return; }
  if (/^#?\d+$/.test(raw) && raw.startsWith('#')) { return jumpRef(raw.slice(1)); }
  const tries = [raw, raw.toUpperCase()].filter((x, i, a) => a.indexOf(x) === i).map(enc);
  const from = T.hit < 0 ? 0 : back ? T.hit - 1 : T.hit + 1;
  let at = -1;
  for (const pat of tries) { at = findBytes(pat, from, back); if (at < 0) at = findBytes(pat, back ? T.bytes.length : 0, back); if (at >= 0) break; }
  if (at < 0) { $('tHit').textContent = 'not found'; T.hitLine = -1; drawText(); return; }
  T.hit = at; const ln = lineOf(at); $('tHit').textContent = 'line ' + fint(ln + 1); goLine(ln);
}
function jumpRef(n) {
  const at = findBytes(enc('\n#' + n + '='), 0, false);
  if (at < 0) { $('tHit').textContent = '#' + n + ' not found'; return; }
  T.hit = at + 1; const ln = lineOf(at + 1); $('tHit').textContent = '#' + n + ' · line ' + fint(ln + 1); goLine(ln);
}
$('tFind').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); find(e.shiftKey); } });
$('tFind').addEventListener('input', () => { T.hit = -1; });
$('tNext').addEventListener('click', () => find(false)); $('tPrev').addEventListener('click', () => find(true));
$('tLines').addEventListener('click', (e) => { const r = e.target.closest('[data-ref]'); if (r) { T.q = ''; $('tFind').value = '#' + r.dataset.ref; jumpRef(r.dataset.ref); } });
function showInText(revitId, name) {
  view('ifc');
  if (!T.bytes) return;
  const q = revitId ? ",'" + revitId + "'" : name; $('tFind').value = revitId || name; T.q = revitId || name; T.hit = -1;
  const at = findBytes(enc(q), 0, false);
  if (at < 0) { find(false); return; }
  T.hit = at; const ln = lineOf(at); $('tHit').textContent = 'line ' + fint(ln + 1); goLine(ln);
}

/* the IFC is written as soon as the model is open; a card in the 3D view says what is happening and where the file goes */
const WHERE = /Mac|iPhone|iPad/.test(navigator.platform) ? 'Press <b>⌥⌘L</b> (Safari) or <b>⇧⌘J</b> (Chrome) to see your downloads.' : 'Press <b>Ctrl+J</b> to see your downloads.';
const ifcState = { st: 'idle', buf: null, run: 0 };
function ifcCard(html, cls) { const c = $('ifcCard'); c.className = 'ifccard ' + (cls || ''); c.innerHTML = html; c.hidden = false; }
async function makeIfc() {
  const run = ++ifcState.run; ifcState.st = 'working'; ifcState.buf = null; textReset('Converting to IFC… the file appears here as text in a moment.');
  const b = $('ifcBtn'); b.classList.remove('ready'); b.classList.add('working'); b.querySelector('span').textContent = 'IFC…';
  ifcCard(`<div class="ich"><span class="spin"></span><b>Converting to IFC</b><button type="button" class="icx" data-icx title="Hide">×</button></div>
    <p>Writing ${fint(S.rows.length)} elements, ${S.levels.length} levels and their shapes as an IFC4 file. You can keep looking at the model meanwhile.</p><div class="bar ind"><i></i></div>`, 'working');
  status('Converting to IFC4…', 'Working');
  const t0 = performance.now();
  try {
    const buf = await rpc('ifc');
    if (run !== ifcState.run) return;
    ifcState.buf = buf; ifcState.st = 'ready'; textLoad(buf);
    b.classList.remove('working'); b.classList.add('ready'); b.querySelector('span').textContent = 'IFC ready';
    ifcCard(`<div class="ich"><span class="ok">✓</span><b>Your IFC file is ready</b><button type="button" class="icx" data-icx title="Hide">×</button></div>
      <p class="fn mono">${esc(base())}.ifc · ${mb(buf.byteLength)} · IFC4 · ${((performance.now() - t0) / 1000).toFixed(1)} s</p>
      <div class="row"><button type="button" class="zs-btn" data-ifc-dl>Download IFC</button><button type="button" class="zs-btn ghost" data-goto="ifc">View as text</button></div>`, 'ready');
    status('IFC4 file ready: ' + base() + '.ifc (' + mb(buf.byteLength) + '). Click Download IFC to save it.');
  } catch (e) {
    if (run !== ifcState.run) return;
    ifcState.st = 'error'; b.classList.remove('working'); b.querySelector('span').textContent = 'IFC';
    ifcCard(`<div class="ich"><span class="bad">!</span><b>The IFC could not be written</b><button type="button" class="icx" data-icx title="Hide">×</button></div><p>${esc(e.message)}</p><div class="row"><button type="button" class="zs-btn ghost" data-ifc-retry>Try again</button></div>`, 'error');
    status('The IFC could not be written: ' + e.message, 'Error');
  }
}
function saveIfc() {
  if (ifcState.st !== 'ready') { if (ifcState.st !== 'working') makeIfc(); view('model'); $('ifcCard').hidden = false; return; }
  const name = base() + '.ifc';
  save(new Blob([ifcState.buf], { type: 'application/x-step' }), name);
  ifcCard(`<div class="ich"><span class="ok">✓</span><b>IFC downloaded</b><button type="button" class="icx" data-icx title="Hide">×</button></div>
    <p>Saved as <b class="mono">${esc(name)}</b> (${mb(ifcState.buf.byteLength)}) in your <b>Downloads</b> folder, or wherever your browser saves files. ${WHERE}</p>
    <p><b>What next?</b></p>
    <ul class="next"><li><b>See it in 3D right here.</b> The model behind this card is the same model, already open in New IFC: orbit it, click elements, read quantities.</li>
    <li><b>Keep working on it in Blender + Bonsai.</b> Free and open source: install <a href="https://www.blender.org/download/" target="_blank" rel="noopener">Blender</a>, add the <a href="https://bonsaibim.org/" target="_blank" rel="noopener">Bonsai</a> add-on, then <i>File › Open IFC Project</i> and pick this file to edit, document and re-export it as IFC.</li>
    <li>It also opens in Revit, Archicad, Navisworks, Solibri or any IFC viewer.</li></ul>
    <div class="row"><button type="button" class="zs-btn" data-goto="model" data-ifc-3d>See it in 3D</button><button type="button" class="zs-btn ghost" data-ifc-dl>Download again</button><button type="button" class="zs-btn ghost" data-goto="ifc">View as text</button></div>`, 'ready');
  toast('IFC saved to your downloads', name + ' · ' + mb(ifcState.buf.byteLength), 'See it in 3D right here, or open it in Blender + Bonsai.');
  status('IFC4 file downloaded: ' + name + ' (' + mb(ifcState.buf.byteLength) + '), in your Downloads folder.');
}
$('ifcBtn').addEventListener('click', saveIfc);
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-ifc-dl]')) saveIfc();
  if (e.target.closest('[data-ifc-retry]')) makeIfc();
  if (e.target.closest('[data-icx]') || e.target.closest('[data-ifc-3d]')) $('ifcCard').hidden = true;
});
let toastT = 0;
function toast(title, sub, hint) {
  const t = $('toast'); t.innerHTML = `<span class="ok">✓</span><div><b>${esc(title)}</b><span class="mono">${esc(sub)}</span><em>${WHERE}${hint ? ' ' + esc(hint) : ''}</em></div>`;
  t.hidden = false; t.classList.remove('in'); void t.offsetWidth; t.classList.add('in');
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 7000);
}
$('glbBtn').addEventListener('click', async () => { try { const buf = await rpc('glb'); save(new Blob([buf], { type: 'model/gltf-binary' }), base() + '.glb'); toast('3D model saved to your downloads', base() + '.glb · ' + mb(buf.byteLength)); status('3D model saved: ' + base() + '.glb'); } catch (e) { status(e.message, 'Error'); } });
$('shotBtn').addEventListener('click', () => { view('model'); requestAnimationFrame(() => renderer.domElement.toBlob((b) => { save(b, base() + '-3d.png'); toast('Picture saved to your downloads', base() + '-3d.png'); status('Picture of the 3D view saved.'); })); });
$('xlsxBtn').addEventListener('click', () => {
  const sum = (gb) => qtyGroups(gb, '');
  const qs = [['Category', 'Level', 'Count', 'Length (m)', 'Area (m2)', 'Volume (m3)', 'Drawn as boxes']];
  sum('cat-lvl').sort((a, b) => a.k.localeCompare(b.k)).forEach((e) => { const [c, l] = e.k.split('\u0001'); qs.push([c, l, e.n, +e.len.toFixed(3), +e.area.toFixed(3), +e.vol.toFixed(4), e.box]); });
  const cs = [['Category', 'Count', 'Length (m)', 'Area (m2)', 'Volume (m3)']]; sum('cat').sort((a, b) => b.n - a.n).forEach((e) => cs.push([e.k, e.n, +e.len.toFixed(3), +e.area.toFixed(3), +e.vol.toFixed(4)]));
  const es = [['Revit id', 'Level', 'Category', 'IFC class', 'Name', 'Family and type', 'Material', 'Length (m)', 'Area (m2)', 'Volume (m3)', 'Shape']];
  S.rows.forEach((r) => { const q = S.q.get(r.entity_index) || {}; es.push([r.guid, r.storey, catOf(r.ifc_type)[0], r.ifc_type, r.name, familyType(r), r.material, +(q.len || 0).toFixed(3), +(q.area || 0).toFixed(3), +(q.vol || 0).toFixed(4), q.box ? 'box' : 'decoded']); });
  const rs = [['Level', 'Number', 'Name', 'Kind', 'Area (m2)']]; S.rooms.forEach((r) => rs.push([r.level, r.number, r.name, r.space_kind, +(+r.area_m2 || 0).toFixed(3)]));
  const info = [['New IFC · zeromouseclicks.com/apps/new-ifc'], ['Model', S.name], ['Revit', S.meta.version], ['Elements', S.rows.length], ['Quantities', 'Measured from the decoded 3D geometry. Check against the drawings before pricing.'], ['Reader', 'rvt-rs (open source, not affiliated with Autodesk)']];
  save(writeXLSX([{ name: 'Quantities by level', rows: qs }, { name: 'By category', rows: cs }, { name: 'Elements', rows: es }, { name: 'Rooms', rows: rs }, { name: 'About', rows: info }]), base() + '-quantities.xlsx');
  toast('Excel saved to your downloads', base() + '-quantities.xlsx'); status('Excel workbook saved: ' + base() + '-quantities.xlsx');
});

/* minimal xlsx writer (stored zip), the same one New Project uses */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(entries) {
  const enc = new TextEncoder(); const parts = []; const central = []; let off = 0;
  for (const e of entries) {
    const name = enc.encode(e.name), data = enc.encode(e.text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(h, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(c, name); off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function writeXLSX(sheets) {
  const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const col = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const files = [];
  files.push({ name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' + sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>' });
  files.push({ name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' });
  files.push({ name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + sheets.map((s, i) => `<sheet name="${x(s.name.slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>' });
  files.push({ name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('') + '</Relationships>' });
  sheets.forEach((s, i) => {
    const rows = s.rows.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => { const ref = col(ci) + (ri + 1); if (v == null || v === '') return ''; if (typeof v === 'number' && isFinite(v)) return `<c r="${ref}"><v>${v}</v></c>`; return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; }).join('') + '</row>').join('');
    files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, text: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows}</sheetData></worksheet>` });
  });
  return zip(files);
}

/* ---------- guided tour (shared /apps/tour.js), detailed, first visit only ---------- */
const tour = window.ZSTour({
  key: 'bim:toured',
  steps: [
    { sel: null, title: 'Welcome to New IFC', text: 'New IFC opens <b>Revit models (.rvt)</b> right here in your browser. You do not need Revit, an account or an upload: the file never leaves your computer.<br><br>In about a minute you get the model in <b>3D</b>, every <b>element</b> by level, <b>quantities</b>, <b>rooms</b> and an <b>IFC</b> file. This short tour shows where everything is.', before: () => { view('model'); ribbon('home'); } },
    { sel: '#openBtn', title: '1. Open your model', text: 'Click <b>Open .rvt</b> and pick the Revit file you received. You can also <b>drag the file</b> from your folder and drop it anywhere on this window.' },
    { sel: '#sampleBtn', title: 'No model at hand? Try the sample', text: '<b>Sample</b> opens Snowdon Towers, a real structural model made in Revit 2024. Use it to try every button before opening your own.' },
    { sel: '#vp', title: '2. Watch it being read', text: 'While the file is read you see each step: the Revit version, the elements, their shapes, the 3D view and the quantities. A 100 MB model takes about a minute. When it is ready the building appears here.' },
    { sel: '#vp', title: 'Your IFC is made for you', text: 'As soon as the model is open, New IFC <b>converts it to IFC</b> on its own. A card in the corner says <b>Converting to IFC</b>, then <b>Your IFC file is ready</b> with a <b>Download IFC</b> button. The file goes to your <b>Downloads</b> folder, and the card tells you how to find it.' },
    { sel: '#vp', title: '3. Move around the 3D model', text: '<b>Drag</b> to turn the building. <b>Right-drag</b> (or two fingers) to slide it. <b>Scroll</b> (or pinch) to zoom. <b>Click</b> any wall, slab, beam or door to see what it is.' },
    { sel: '#props', title: '4. Properties of what you click', text: 'This panel shows the selected element: its category, level, material, size and the <b>quantities</b> measured from its shape. With nothing selected it lists the model\'s categories; click one to show only that.' },
    { sel: '[data-rp="home"] .zs-group:nth-child(2)', title: '5. Take it with you', text: '<b>IFC</b> saves the model as an IFC4 file that opens in any BIM software (it turns green and says <b>IFC ready</b> once the conversion is done). <b>Excel</b> saves the quantities, elements and rooms. <b>3D .glb</b> saves the 3D model and <b>Picture</b> the current view.', before: () => ribbon('home') },
    { sel: '#rk', title: 'The model at a glance', text: 'The Revit version, how many elements, levels, categories and rooms were read, and how many elements are only <b>boxes</b> because their exact shape could not be decoded.' },
    { sel: '[data-rp="view"]', title: '6. The View tab', text: '<b>3D, Top, Front, Fit</b> move the camera. <b>Level</b> shows one floor only. <b>Cut at height</b> slices the building so you can look inside. <b>X-ray</b> makes everything see-through; <b>Edges</b> draws the outlines.', before: () => ribbon('view') },
    { sel: '[data-rp="cats"]', title: '7. The Categories tab', text: 'Switch whole categories on and off: walls, floors, beams, doors, pipes… The number is how many there are. Handy to see only the structure, or only the plumbing.', before: () => ribbon('cats') },
    { sel: '.side [data-v="model"]', title: '8. The views on the left', text: '<b>3D</b> is the model. The buttons below it show the same model as tables.', before: () => ribbon('home') },
    { sel: '.side [data-v="qty"]', title: 'Quantities', text: 'Count, length, area and volume, grouped by <b>category, level, type or material</b>. Click a row to see those elements in 3D. Good for estimates: confirm against the drawings before you price.' },
    { sel: '.side [data-v="elements"]', title: 'Elements', text: 'Every element, one per row, with its level, material and quantities. Type in the search box to find one, and click it to fly to it in 3D.' },
    { sel: '.side [data-v="rooms"]', title: 'Rooms', text: 'Rooms and areas with their number, name, level and area in m², as Revit stored them.' },
    { sel: '.side [data-v="ifc"]', title: 'IFC text', text: 'The IFC file itself, as text, line by line, exactly as it is saved. Search for <b>IFCWALL</b>, a <b>#number</b> or a name, and click any <b>#number</b> to jump to it. Even a file of hundreds of MB scrolls smoothly.' },
    { sel: '.side [data-v="report"]', title: 'Report', text: 'What was read exactly, what was drawn as a box and what was left out. <b>Read it before you rely on the IFC</b>, especially for older Revit versions.' },
    { sel: '#helpBtn', title: '9. Help and limits', text: 'Help explains <b>which Revit versions work best</b> (2024 and 2025), what the conversion may simplify, and how quantities are measured. You can restart this tour from there any time.' },
    { sel: '#statusbar', title: 'The status bar', text: 'It always tells you what is happening and what is selected. The green dot means everything runs on your computer.' },
    { sel: null, title: 'You are ready', text: 'Open your <b>.rvt</b>, or try the <b>sample</b> first. Nothing is uploaded, nothing is kept after you close the tab.', before: () => { view('model'); ribbon('home'); } },
  ],
});
tour.auto(700);

/* deep links: ?sample opens the sample, ?view=qty opens a view */
const qs = new URLSearchParams(location.search);
if (qs.has('sample')) openSample();
if (qs.get('view')) view(qs.get('view'));
status('Open a Revit .rvt model to begin');
window.NB = { S, view, select, cam, meshesByIdx, THREE };
