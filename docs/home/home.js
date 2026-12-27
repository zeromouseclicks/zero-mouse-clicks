import * as M from './model.js?v=2';
import { elevOf, levelName, F, TOP } from './tower.js?v=2';
const $ = (i) => document.getElementById(i), root = document.documentElement, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const usd = (x, d = 0) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const day = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }), UN = { m2: 'm²', m3: 'm³', ea: 'ea', m: 'm' };
const T = M.sched.T, REST = 101, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let view = null; try { if (!document.createElement('canvas').getContext('webgl2')) throw 0; view = (await import('./scene.js?v=2')).createScene($('view')); } catch (e) { root.classList.add('flat'); console.warn('3D not available', e); }

/* ---------- the schedule: bars by trade, the planned cost curve and the day ---------- */
const TR = [['STR', 'Structure'], ['WAL', 'Walls'], ['MEP', 'Services'], ['ENV', 'Envelope'], ['FIN', 'Finishes'], ['DOR', 'Doors']];
const G = $('gantt').firstElementChild; let gw = 0, gh = 0, gx = 0, bars = [], phone = false;
function gantt() {
  gw = G.clientWidth; gh = G.clientHeight; gx = phone ? 66 : 78; const X = (d) => gx + (gw - gx) * d / T, top = 6, rh = (gh - top - 20) / TR.length; let h = ''; bars = [];
  const fx = M.budget.total / M.budget.direct, Y = (c) => gh - 20 - (gh - 20 - top) * c * fx / M.budget.total;
  TR.forEach(([ch, n], r) => { const y = top + r * rh, b = Math.min(8, rh * .52); h += `<text x="0" y="${y + rh / 2 + 4}">${n}</text>`; M.sched.acts.filter((a) => a.ch === ch).forEach((a) => { const x = X(a.es) + .5, w = Math.max(1, X(a.ef) - x - .8); h += `<rect class="bar" x="${x}" y="${y + (rh - b) / 2}" width="${w}" height="${b}" rx="1.5"/><rect class="fill" x="${x}" y="${y + (rh - b) / 2}" width="0" height="${b}" rx="1.5"/>`; bars.push([a, w]); }); });
  let last = -1; for (let d = 0; d < T; d += 1) { const t = M.sched.cal.date(d), m = t.getMonth(); if (m !== last) { if (last >= 0 || d === 0) { const e = phone || gw < 260 ? 4 : 2; if ((m + 12) % e === 0) h += `<text x="${X(d)}" y="${gh - 2}">${t.toLocaleDateString('en-US', { month: 'short' })}</text>`; } last = m; } }
  let c = ''; for (let d = 0; d <= T; d += 3) c += (c ? 'L' : 'M') + X(d).toFixed(1) + ' ' + Y(M.spent(d)).toFixed(1);
  G.innerHTML = h + `<path class="cur" d="${c}"/><line class="play" y1="0" y2="${gh - 18}"/><circle class="knob" r="5"/>`; G.bars = Array.from(G.querySelectorAll('.fill')); G.X = X; G.Y = Y; tick(cur.day, true);
}
let shown = -1;
function tick(d, force) {
  if (!force && Math.abs(d - shown) < .02) return; shown = d;
  bars.forEach(([a, w], i) => { const k = clamp((d - a.es) / (a.dur || 1)), r = G.bars[i]; r.setAttribute('width', (w * k).toFixed(1)); r.setAttribute('class', k > 0 && k < 1 ? 'fill run' : 'fill'); });
  const x = G.X(d), c = M.spent(d), P = G.querySelector('.play'), K = G.querySelector('.knob'); P.setAttribute('x1', x); P.setAttribute('x2', x); K.setAttribute('cx', x); K.setAttribute('cy', G.Y(c));
  const s = c * M.budget.total / M.budget.direct, n = Math.min(T, Math.floor(d) + 1);
  $('kDate').textContent = day(M.sched.cal.date(Math.min(T - 1, Math.floor(d)))); $('kDay').textContent = `${phone ? 'Day' : 'Working day'} ${n} of ${T}`; $('kCost').textContent = usd(Math.round(s / 1000) * 1000); $('kPct').textContent = `${Math.round(c / M.budget.direct * 100)}% of ${usd(M.budget.total / 1e6, 2)}M${phone ? '' : ' planned'}`;
  $('gantt').setAttribute('aria-valuenow', n); $('gantt').setAttribute('aria-valuetext', $('kDate').textContent);
}

/* ---------- one piece ---------- */
const find = (f, re, k = 0) => M.els.filter((e) => e.f === f && re.test(e.type))[k];
const STOPS = [find(6, /550 x 320/, 5), find(8, /Concrete column/, 12), find(2, /Brick veneer on/, 3)];
let sel = null, manual = false;
const start0 = new Map(), total0 = M.budget.total;
function card() {
  if (!sel) return; const it = M.item(sel), own = start0.has(it.key), p0 = own ? start0.get(it.key) : it.price, u = UN[it.unit] || it.unit, q = (x) => (it.unit === 'ea' ? Math.round(x) : x.toLocaleString('en-US', { maximumFractionDigits: x < 100 ? 1 : 0, minimumFractionDigits: x < 100 ? 1 : 0 })) + ' ' + u;
  $('cName').textContent = sel.type; const a = sel.act; $('cWhere').textContent = sel.level + (a ? ', ' + a.start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' to ' + day(a.finish) : '');
  $('cQty').textContent = q(sel.qty); $('cCost').textContent = usd(sel.qty * it.price); $('cAllN').textContent = it.n === 1 ? 'Only one' : `All ${it.n.toLocaleString('en-US')}`; $('cAllQ').textContent = q(it.qty); $('cAll').textContent = usd(it.total);
  if (document.activeElement !== $('cPrice')) $('cPrice').value = it.price.toLocaleString('en-US', { maximumFractionDigits: 2 }); $('cUnit').textContent = '/ ' + u; if (document.activeElement !== $('cSlide') || !drag) $('cSlide').value = Math.log(it.price / p0) / Math.log(3);
  const parts = [['Materials', it.mat, '#15181c'], ['Labour', it.lab, '#6a4fd6'], ['Equipment', it.eq, '#a7adb5']].filter((x) => x[1] > 0); $('cSplit').innerHTML = parts.map(([n, v, c]) => `<span style="flex:${v};border-color:${c}">${n} ${Math.round(v * 100)}%</span>`).join('');
  const t = M.budget.total; $('cTotal').textContent = usd(t); $('cTotal').className = t > total0 + 1 ? 'up' : t < total0 - 1 ? 'down' : ''; $('cBack').hidden = !own;
}
function choose(e, byHand) { if (!e || !M.item(e) || M.item(e).skip) return; sel = e; manual = !!byHand; if (view) { view.U.uSel.value = e.id; view.touch(); } card(); wake(); }
let queued = 0;
function setPrice(p) { if (!(p >= 0) || !sel) return; const it = M.item(sel); if (!start0.has(it.key)) start0.set(it.key, it.price); M.base.items[it.key] = { price: p }; if (!queued) queued = requestAnimationFrame(() => { queued = 0; M.price(); card(); }); }
let drag = false; $('cSlide').addEventListener('input', (e) => { drag = true; const k = sel.key, p0 = start0.has(k) ? start0.get(k) : M.item(sel).price; const p = p0 * Math.pow(3, +e.target.value); setPrice(p >= 100 ? Math.round(p) : Math.round(p * 10) / 10); }); $('cSlide').addEventListener('change', () => { drag = false; gantt(); });
$('cPrice').addEventListener('input', (e) => setPrice(parseFloat(e.target.value.replace(/[^\d.]/g, '')))); $('cPrice').addEventListener('blur', () => { card(); gantt(); }); $('cPrice').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
$('cBack').addEventListener('click', () => { const k = sel.key; delete M.base.items[k]; start0.delete(k); M.price(); card(); gantt(); });

/* ---------- planned against built ---------- */
const AMBER = '#e59a1c', CUT = REST, cutDate = M.sched.cal.date(CUT - 1), real = { STR: 1, WAL: 1, MEP: .92, ENV: .7 };
$('lDay').textContent = day(cutDate); $('lRows').innerHTML = TR.slice(0, 4).map(([c, n]) => `<label>${n}<input type="range" min="0" max="100" data-c="${c}" value="${real[c] * 100}"><b></b></label>`).join('');
function control() {
  const P = {}; for (const a of M.sched.acts) if (!(a.ch in real)) P[a.key] = { pct: M.E.planPct(a, CUT) * 100 };
  for (const c in real) { const A = M.sched.acts.filter((a) => a.ch === c), pv = A.reduce((s, a) => s + a.cost * M.E.planPct(a, CUT), 0); let left = pv * real[c]; for (const a of A) { const v = Math.min(left, a.cost * M.E.planPct(a, CUT)); left -= v; P[a.key] = { pct: a.cost ? v / a.cost * 100 : 0 }; } }
  control.P = P; const r = M.E.evm(M.sched, P, cutDate), k = M.budget.total / M.budget.direct, late = r.spi < .999;
  document.querySelectorAll('#lRows b').forEach((b, i) => { b.textContent = Math.round(real[TR[i][0]] * 100) + '%'; });
  $('lPV').textContent = usd(Math.round(r.pv * k / 1000) * 1000); $('lEV').textContent = usd(Math.round(r.ev * k / 1000) * 1000); $('lSPI').textContent = r.spi.toFixed(2); $('lEnd').textContent = r.forecastDays > 3000 ? 'Not in sight' : day(M.sched.cal.date(Math.max(0, r.forecastDays - 1))); $('lEnd').className = late ? 'late' : '';
}
const isLate = (e) => { if (!e.act || e.t0 > CUT) return null; return e.r > (control.P[e.act.key] || { pct: 100 }).pct / 100 + .001 ? AMBER : null; };
$('lRows').addEventListener('input', (e) => { real[e.target.dataset.c] = e.target.value / 100; control(); paint(true); });

/* ---------- the model by IFC class ---------- */
const KIND = [['Wall', 'Walls', '#b58a63', 'side'], ['Slab', 'Slabs', '#8f99a3', 'vol'], ['Beam', 'Beams', '#5d7488', 'vol'], ['Column', 'Columns', '#3d5063', 'vol'], ['Window', 'Windows', '#4aa3c7', 'opening'], ['Door', 'Doors', '#c4577c', 'count'], ['DuctSegment', 'Ducts', '#14a06a', 'len'], ['PipeSegment', 'Pipes', '#e07b39', 'len']];
const showing = new Set(['Column', 'DuctSegment', 'PipeSegment']), MU = { side: 'm²', vol: 'm³', opening: 'm²', len: 'm' };
$('iRows').innerHTML = KIND.map(([c, n, k, m]) => { const E = M.els.filter((e) => e.ifc === c), q = E.reduce((s, e) => s + M.E.qtyOf(e, m, e.type), 0); return `<button type="button" data-c="${c}" aria-pressed="${showing.has(c)}" style="--c:${k}"><i></i><b>${n}</b><span>${E.length}</span><span>${m === 'count' ? '' : Math.round(q).toLocaleString('en-US') + ' ' + MU[m]}</span></button>`; }).join('');
const kindOf = Object.fromEntries(KIND.map((k) => [k[0], k[2]])), byKind = (e) => (showing.has(e.ifc) ? kindOf[e.ifc] : 'hide');
$('iRows').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const c = b.dataset.c; showing.has(c) ? showing.delete(c) : showing.add(c); b.setAttribute('aria-pressed', showing.has(c)); paint(true); });

/* ---------- the next four weeks, one line per crew ---------- */
const CREW = { STR: '#4b5a68', WAL: '#b8743c', MEP: '#1f86a8', ENV: '#6a4fd6', FIN: '#c04b83', DOR: '#c99a16' }, WEEKS = Math.ceil(T / 5); let week = 13; $('wk').max = WEEKS - 3; $('wk').value = week;
const ahead = (e) => { const d = (week - 1) * 5; return e.act && e.t1 > d && e.t0 < d + 20 ? CREW[e.act.ch] || CREW.STR : null; };
function lob() {
  const s = $('lob'), w = s.clientWidth, h = s.clientHeight, x = (d) => 28 + (w - 32) * d / T, y = (z) => h - 18 - (h - 24) * z / 13, d = (week - 1) * 5; if (!w) return;
  s.innerHTML = `<rect x="${x(d)}" y="0" width="${x(d + 20) - x(d)}" height="${h - 16}" fill="#15181c" opacity=".08"/>` + [1, 6, 12].map((f) => `<text x="0" y="${y(f - .5) + 4}">L${f}</text>`).join('') + TR.map(([c]) => { const A = M.sched.acts.filter((a) => a.ch === c); return `<path fill="none" stroke="${CREW[c]}" stroke-width="2.5" stroke-linejoin="round" d="${A.map((a, i) => `${i ? 'L' : 'M'}${x(a.es).toFixed(1)} ${y(a.z)}L${x(a.ef).toFixed(1)} ${y(a.z + 1)}`).join('')}"/>`; }).join('') + `<text x="${x(0)}" y="${h - 2}">Week 1</text><text x="${w}" y="${h - 2}" text-anchor="end">${WEEKS}</text>`;
  $('wN').textContent = `${week} to ${week + 3}`; $('wD').textContent = day(M.sched.cal.date(d));
  $('wL').innerHTML = TR.map(([c, n]) => { const z = M.sched.acts.filter((a) => a.ch === c && a.es < d + 20 && a.ef > d).map((a) => a.z); if (!z.length) return ''; const N = (k) => (k >= 12 ? 'roof' : 'level ' + (k + 1)), a = Math.min(...z), b = Math.max(...z); return `<li><i style="background:${CREW[c]}"></i>${n}<span>${a === b ? N(a) : b >= 12 ? N(a) + ' to roof' : `levels ${a + 1} to ${b + 1}`}</span></li>`; }).join('');
}
$('wk').addEventListener('input', (e) => { week = +e.target.value; lob(); where(); paint(true); });

/* ---------- the fridge and the front door ---------- */
let fix = -1, fixTo = -1, fixAt = 0; function fridge(on) { fixTo = on ? 1 : 0; $('fA').setAttribute('aria-pressed', !on); $('fB').setAttribute('aria-pressed', !!on); wake(); }
$('fA').onclick = () => { fixAt = 0; fridge(false); }; $('fB').onclick = () => { fixAt = 0; fridge(true); };

/* ---------- the scenes: where the camera and the day are, from the scroll ---------- */
const FROM = 7, SECS = 17, cur = { day: still || !view ? T : FROM }, goal = {}, KEYS = ['tx', 'ty', 'tz', 'az', 'el', 'fit', 'sx', 'sy'];
const SEC = ['hero', 'piece', 'piece', 'piece', 'ctl', 'ifc', 'plan', 'cad'], TINT = [null, null, null, null, isLate, byKind, ahead, null], secs = [...new Set(SEC)].map($);
const mid = (e) => { const x = [0, 1, 2].map((i) => [Math.min(...e.b.map((b) => b[i])), Math.max(...e.b.map((b) => b[i + 3]))]); return x.map(([a, b]) => (a + b) / 2); };
const shot = (e, az, el, fit) => { const c = mid(e); return phone ? { tx: c[0], ty: c[1], tz: c[2], az, el, fit: fit * 1.5, sx: 0, sy: -.14 } : { tx: c[0], ty: c[1], tz: c[2], az, el, fit, sx: .17, sy: -.02 }; };
// a subject m metres tall, centred at y, fits between what is above it and what is below
function fits(top, b, m, y, az, el, sx, x = 12.6, z = 7, w = 34) { const h = innerHeight; return { tx: x, ty: y, tz: z, az, el, fit: Math.max(m * h / Math.max(150, b - top), phone ? w * h / innerWidth : 0), sx, sy: (top + b) / 2 / h - .5 }; }
let CAM = [], HOLD = [];
function shots() {
  const h = innerHeight, low = (e) => e.offsetTop + e.offsetHeight + 8, box = (i) => { const c = $(i).firstElementChild, k = c.querySelector('.card'); return phone ? [low(c.querySelector('p')), k.offsetTop - 14] : [78, h - 34]; }, sx = phone ? 0 : .2;
  CAM = [fits(phone ? low($('hero').firstElementChild.lastElementChild) : 74, $('dock').offsetTop - (phone ? 6 : 24), 45, 19.5, .66, .045, sx), shot(STOPS[0], .3, -.07, 12.5), shot(STOPS[1], .72, .1, 15), shot(STOPS[2], .45, .05, 15),
    fits(...box('ctl'), 47, 19, .72, .05, sx), fits(...box('ifc'), 50, 18, .42, -.05, sx), fits(...box('plan'), 50, 18, .6, .1, sx), fits(...box('cad'), 9.6, .7, .06, 1.3, sx, 0, .6, 11)];
  const at = (i) => { const s = $(i), a = i === 'hero' ? 0 : s.offsetTop; return [a, a + Math.max(0, s.offsetHeight - h)]; }, [p, q] = at('piece'), L = q - p;
  HOLD = [[0, 6], [p, p + .18 * L], [p + .41 * L, p + .59 * L], [p + .82 * L, q], at('ctl'), at('ifc'), at('plan'), at('cad')];
}
let u = 0, scrub = null, playing = !still && !!view, heroDay = cur.day, painted = -1;
const dayAt = (i) => [heroDay, REST, REST, REST, REST, T, Math.min(T, (week - 1) * 5 + 20), T][i];
function paint(force) { const i = goal.i; if (!view || (i === painted && !force)) return; painted = i; view.tint(TINT[i]); view.U.uTintOn.value = TINT[i] ? 1 : 0; wake(); }
function where() {
  const y = scrollY, h = innerHeight; let i = HOLD.length - 1; while (i > 0 && y < HOLD[i][0]) i--;
  const f = i < HOLD.length - 1 ? clamp((y - HOLD[i][1]) / (HOLD[i + 1][0] - HOLD[i][1])) : 0, j = Math.min(i + 1, HOLD.length - 1), near = f < .5 ? i : j; u = i + f;
  const cut = j === 7 && i === 6, k = cut ? +(f >= .5) : ease(f), A = CAM[i], B = CAM[j]; KEYS.forEach((q) => { goal[q] = A[q] + (B[q] - A[q]) * k; });
  goal.i = near; goal.mode = near === 7 ? 'flat' : 'tower'; goal.op = cut ? clamp(Math.abs(f - .5) * 5) : 1; goal.day = dayAt(i) + (dayAt(j) - dayAt(i)) * (cut ? 0 : k);
  goal.sel = near > 0 && near < 4 ? clamp((u - .7) / .25) * clamp((3.4 - u) / .25) : 0; goal.marks = i ? 0 : clamp(1 - f * 5);
  if (u < 1) goal.az += .3 * (1 - cur.day / T) * (1 - ease(u));
  const step = clamp(near, 1, 3) - 1; if (step !== where.step) { where.step = step; choose(STOPS[step]); } paint();
  const on = $('foot').getBoundingClientRect().top < h * .6 ? '' : f < .25 ? SEC[i] : f > .8 || SEC[i] === SEC[j] ? SEC[j] : ''; secs.forEach((s) => s.firstElementChild.classList.toggle('on', s.id === on));
  $('dock').classList.toggle('off', u > .3); $('stage').style.setProperty('--veil', phone ? 0 : near > 0 && near < 4 ? clamp((u - .45) / .3) * clamp((3.5 - u) / .3) : 0);
  const r = $('real').getBoundingClientRect(); if (view) view.S.hid = (r.top < -90 && r.bottom > h + 90) || $('foot').getBoundingClientRect().top < -90; if (near === 7 && f < .1 && !fixAt && fixTo < 0) { fixTo = 0; fixAt = performance.now() + 2600; }
}

/* ---------- lines and levels drawn over the model ---------- */
const mk = $('marks');
function marks() {
  let h = ''; const a = goal.marks * (phone ? 0 : 1), P = view.project;
  if (a > .01) { const e = false; h += `<g opacity="${a.toFixed(2)}">`; for (let f = 0; f <= F; f++) { const s = M.els.find((q) => q.f === f && /^Concrete slab/.test(q.type)); if (s.t1 > cur.day) break; const x = !e ? -.45 : f > 9 ? 19.35 : 25.65, X = x + (e ? .95 : -.95), [x0, y0] = P(x, elevOf(f), 14.85), [x1, y1] = P(X, elevOf(f), 14.85), d = e ? 1 : -1; h += `<path d="M${x0 + d * 6} ${y0}H${x1 + d * 6}"/><text x="${x1 + d * 12}" y="${y1 + 4}" text-anchor="${e ? 'start' : 'end'}">${levelName(f)}  <tspan opacity=".6">+${elevOf(f).toFixed(2)}</tspan></text>`; } h += '</g>'; }
  if (goal.mode === 'flat' && goal.op > .9) { const ok = fix > .85, [x, y] = P(-3.85, 1.2, 2.5), c = ok ? '#11734b' : '#b3261e', L = phone ? 84 : 110; if (fix > -.35) h += `<circle cx="${x}" cy="${y}" r="${phone ? 34 : 46}" style="fill:none;stroke:${c};stroke-width:2.5"/><rect x="${x - L / 2}" y="${y + (phone ? 42 : 56)}" width="${L}" height="28" rx="7" fill="${c}"/><text x="${x}" y="${y + (phone ? 61 : 75)}" text-anchor="middle" style="fill:#fff;font-weight:600">${ok ? 'Door opens' : 'Blocked'}</text>`; }
  if (sel && goal.sel > .4) { const c = $('card').getBoundingClientRect(), m = mid(sel), [x, y] = P(sel.b[0][0] * .5 + sel.b[0][3] * .5 || m[0], sel.b[0][1] * .5 + sel.b[0][4] * .5, sel.b[0][5]); if (x > 0 && x < innerWidth && y > 0 && y < innerHeight) h += phone ? `<path class="lead" d="M${x} ${y}V${c.top}"/><circle cx="${x}" cy="${y}" r="4"/>` : `<path class="lead" d="M${c.right} ${c.top + 34}H${Math.max(c.right + 20, Math.min(x, c.right + 60))}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="4"/>`; }
  mk.innerHTML = h;
}

/* ---------- the loop: runs only while something changes ---------- */
let raf = 0, lastT = 0;
function wake() { if (!raf) raf = requestAnimationFrame(loop); }
function loop(t) {
  raf = 0; if (!view) { cur.day = scrub ?? goal.day; tick(cur.day); return; }
  const dt = Math.min(.05, (t - lastT) / 1000 || .016); lastT = t; let move = false;
  // the building goes up by itself; touching the schedule or scrolling hands it over
  if (playing) { heroDay = Math.min(T, heroDay + dt * (T - FROM) / SECS); where(); move = true; if (heroDay >= T) play(false); }
  const gd = scrub != null ? scrub : goal.day;
  if (goal.mode !== view.S.mode) { view.S.mode = goal.mode; KEYS.forEach((q) => { view.S[q] = goal[q]; }); cur.day = goal.day; move = true; }
  if (view.S.op !== goal.op) { view.S.op = goal.op; move = true; }
  if (goal.mode === 'flat') { if (fixAt && t > fixAt) { fixAt = -1; fridge(true); } if (fix !== fixTo) { const d = fixTo - fix, s = dt * .9; fix = still || Math.abs(d) <= s ? fixTo : fix + Math.sign(d) * s; view.S.fix = fix <= 0 ? fix : ease(fix); move = true; } }
  const k = 1 - Math.exp(-dt * 7), S = view.S, set = (o, q, g, e) => { const d = g - o[q]; if (Math.abs(d) > e) { o[q] += d * (playing && q === 'day' ? 1 : k); move = true; } else if (d) { o[q] = g; move = true; } };
  set(cur, 'day', gd, .03); KEYS.forEach((q) => set(S, q, goal[q], q === 'fit' || q[0] === 't' ? .004 : .0003)); if (still) KEYS.forEach((q) => { S[q] = goal[q]; });
  set(view.U.uSelA, 'value', goal.sel, .01); set(view.U.uAct, 'value', goal.i < 4 ? 1 : 0, .02); S.day = cur.day;
  if (move) { view.touch(); tick(cur.day); } const more = view.S.hid && !move ? false : view.frame(); if (move) marks(); if (move || more || (goal.mode === 'flat' && fixAt > 0)) wake();
}
const PHONE = matchMedia('(max-width:820px) and (min-height:501px),(max-aspect-ratio:1/1)');   // the same rule as home.css
function resize() { phone = PHONE.matches; if (view) { const c = $('stage'); view.size(c.clientWidth, c.clientHeight); } shots(); where(); gantt(); lob(); wake(); }
const ICON = { pause: 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z', play: 'M8 5v14l11-7z', again: 'M12 4.2a8 8 0 1 1-7.7 5.9l2.4.6A5.5 5.5 0 1 0 12 6.7V10L6.6 5.45 12 .9z' };
function play(on) { playing = on; const k = on ? 'pause' : heroDay >= T ? 'again' : 'play'; $('play').querySelector('path').setAttribute('d', ICON[k]); $('play').setAttribute('aria-label', { pause: 'Pause', play: 'Play', again: 'Play again' }[k]); }
$('play').addEventListener('click', () => { if (!playing) { if (heroDay >= T || u > .05) { heroDay = cur.day = FROM; } scrub = null; if (u > .05) scrollTo({ top: 0, behavior: 'instant' }); } play(!playing); where(); wake(); }); $('play').hidden = !view;
addEventListener('scroll', () => { where(); if (playing && scrollY > 8) play(false); if (scrub != null) scrub = null; where(); wake(); }, { passive: true });
// out of sight (another tab, or gone to an app): give the graphics card its big buffers back, and take them again on return
if (view) document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; view.size(2, 2, 1); view.frame(); } else resize(); });
let rw = 0; addEventListener('resize', () => { if (innerWidth === rw && phone) return; rw = innerWidth; resize(); });

// drag the schedule and the building follows
const gd = $('gantt'), at = (e) => { const r = gd.getBoundingClientRect(); hand(clamp((e.clientX - r.left - gx) / (r.width - gx)) * T); }; function hand(d) { if (u < .5) { heroDay = d; scrub = null; } else scrub = d; play(false); where(); wake(); }
gd.addEventListener('pointerdown', (e) => { gd.setPointerCapture(e.pointerId); at(e); }); gd.addEventListener('pointermove', (e) => e.buttons && at(e)); gd.setAttribute('aria-valuemax', T);
gd.addEventListener('keydown', (e) => { const d = { ArrowRight: 5, ArrowLeft: -5, ArrowUp: 5, ArrowDown: -5 }[e.key]; if (d) { e.preventDefault(); hand(clamp((scrub ?? cur.day) + d, 0, T)); } });
addEventListener('click', (e) => { if (!view || u < .7 || u > 3.4 || e.target.closest('#card,a,button,#dock,#real')) return; const p = view.pick(e.clientX, e.clientY); if (p) choose(p, true); });
addEventListener('pointermove', (e) => { if (!view || e.pointerType !== 'mouse') return; const on = u >= .7 && u <= 3.4 && !e.target.closest('#card,a,button,#dock,#real'); document.body.style.cursor = on ? 'crosshair' : ''; });

document.fonts?.ready.then(() => { shots(); where(); wake(); }); control();
play(playing); resize(); if (view) { KEYS.forEach((q) => { view.S[q] = goal[q]; }); wake(); }
window.zmc = { get hold() { return HOLD; },  view, M, cur, goal, STOPS, choose, setPrice, set hero(d) { heroDay = d; }, get playing() { return playing; }, get u() { return u; }, settle() { play(false); where(); KEYS.forEach((q) => { view.S[q] = goal[q]; }); cur.day = scrub ?? goal.day; view.U.uSelA.value = goal.sel; view.U.uAct.value = goal.i < 4 ? 1 : 0; view.S.mode = goal.mode; view.S.op = goal.op; view.S.fix = fix = zmc.fix ?? fix; view.S.day = cur.day; tick(cur.day, true); view.touch(); while (view.frame()); marks(); } };
