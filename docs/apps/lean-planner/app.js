/* Gantt -> Last Planner: the page. Logic lives in lean.js (window.Lean). */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = window.Lean;

/* ---------------- words ---------------- */
const I = {
  en: {
    nav_apps: 'Apps', nav_ai: 'AI chats', home: 'Home', kicker: 'New Project · Gantt to Lean / Last Planner · beta',
    h1: 'Drop your Gantt.<br><em>Get the whole Last Planner set.</em>',
    lead: 'The MS Project or Excel schedule you already have becomes a master plan, a phase pull plan, a takt plan, a line of balance, a six-week lookahead with its constraint log and a weekly work plan with PPC. No retyping, no setup.',
    drop: 'Drop your schedule here', drop_types: 'MS Project .xml · Excel .xlsx · .csv', private: 'Read in your browser. Nothing is uploaded.',
    samples: 'Sample files:', reading: 'Reading…', sample_name: 'Sample: 8-storey residential tower',
    meta: '{0} tasks · {1} → {2} · {3}',
    t_master: 'Master', t_pull: 'Phase pull', t_takt: 'Takt', t_lob: 'Line of balance', t_look: 'Lookahead', t_week: 'Weekly plan',
    x_xlsx: 'Excel ↓', x_print: 'PDF ↓',
    h_master: 'Master plan', w_master: 'Phases and milestones only: the plan everyone agrees on, with the proposed takt train drawn in.',
    h_pull: 'Phase pull plan', w_pull: 'Read it right to left, the way a pull session works: from the phase milestone back to the start, each note is a hand-off another trade needs.',
    phase: 'Phase',
    h_takt: 'Takt plan', w_takt: 'Repetitive work by zone, at one beat. Every trade gets one zone per takt and moves on: no trade waits, no two trades share a zone.',
    takt_time: 'Takt time', buffer: 'One empty zone between trades', workdays: 'Work week', wd5: 'Mon–Fri', wd6: 'Mon–Sat',
    h_lob: 'Line of balance', w_lob: 'Each line is a trade going up the building. Your Gantt is the solid line; the takt plan is dashed. Lines that touch are two trades in one zone; lines that fan out are crews waiting.',
    show_takt: 'Show takt plan',
    h_look: 'Six-week lookahead and constraint log', w_look: 'Everything due in the next six weeks, with the constraints we found in the schedule itself. Release a constraint when it is solved: the task becomes ready and can enter the weekly plan.',
    status: 'Week of', h_log: 'Constraint log',
    h_week: 'Weekly work plan', w_week: 'Only ready tasks are committed. Tick what was done on Friday: PPC measures how reliable the promises were, not how much was built, and every miss needs its reason.',
    close_week: 'Close the week and plan the next →', h_blocked: 'Not committed: constraints still open', h_how: 'How it reads your Gantt',
    how1: '<b>Zones</b> come from task names or their summary rows: “Floor 3”, “Piso 3”, “Level 2”, “Zone B”, “Tower 1”, “P3”…',
    how2: '<b>Trades</b> are the task name without the zone, or its summary row (“Masonry › Floor 3”). A trade that repeats in three or more zones joins the takt train.',
    how3: '<b>Constraints</b> come from the schedule: unfinished predecessors, the first run of each trade, long-lead materials, crews that must grow to keep the takt, and trades sharing a zone.',
    how4: '<b>MS Project .mpp</b> is a closed format: in Project use <i>File › Save As › XML</i>. From Excel, any sheet with name, start and finish (or duration) columns works.',
    k_tasks: 'tasks read from your Gantt', k_grid: 'zones × repetitive trades', k_takt: 'working days saved on the repetitive work with a {0}-day takt',
    k_takt_neg: 'working days more with a {0}-day takt (try a shorter takt)',
    k_clash: 'times two trades share a zone in your Gantt', k_idle: 'crew days waiting between zones', k_cons: 'constraints to release in the next 6 weeks',
    k_ready: 'tasks ready to commit this week',
    d: 'd', wd: 'working days', today: 'week', start: 'Start', finish: 'Finish', days: 'Days', milestones: 'Milestones',
    takt_train: 'Takt train (proposed)', gantt: 'Gantt', takt: 'Takt',
    orig_rep: 'Repetitive work in your Gantt', takt_rep: 'With takt', finish_cmp: 'Last zone finishes', periods: '{0} takts of {1} d',
    crews_h: ['Trade', 'Work per zone (avg / max)', 'Fits the takt?', 'Crew size needed', 'Idle days in your Gantt'],
    fits: 'yes, {0} d spare', grow: 'grow crew ×{0}', same: 'same crew',
    no_rep: 'We found no work that repeats by zone. Name tasks by location (“Masonry – Floor 3”) or group them under a summary per floor or zone, and the takt plan and line of balance appear here.',
    zone: 'Zone', trade: 'Trade', task: 'Task', cons: 'Constraints', state: 'Status', ready: 'ready', blocked: 'blocked', resp: 'Responsible', due: 'Due', released: 'Released', type: 'Type', what: 'What has to happen',
    c_prereq: 'Prerequisite', c_design: 'Information', c_material: 'Materials', c_labor: 'Labour', c_space: 'Space',
    cd_prereq: 'Finish first: {0}', cd_design: 'First run of this trade: agree method, mock-up and shop drawings',
    cd_material: 'Order long-lead material (about 3 weeks ahead)', cd_labor: 'Crew ×{0} to keep a {1}-day takt',
    cd_space: 'Shares the zone with {0} for {1} d: re-sequence or split the zone',
    l_window: 'tasks in the window', l_open: 'constraints open', l_late: 'overdue', l_ready: 'made ready',
    week_of: 'Week of {0}', done: 'Done', reason: 'Reason if not done', ppc: 'PPC this week', ppc_of: '{0} of {1} commitments',
    pareto: 'Reasons for variance', hist: 'PPC by week', no_reasons: 'No misses recorded yet.', no_hist: 'Close a week to start the history.',
    nothing_ready: 'Nothing is ready this week: release constraints in the Constraints view.', none_blocked: 'All tasks of the week are ready.',
    reasons: ['Prerequisite work', 'Information / design', 'Materials', 'Labour', 'Equipment', 'Weather', 'Space / access', 'Changed priorities', 'Under-estimated', 'Other'],
    dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    e_mpp: 'An .mpp file is a closed binary format that a browser cannot read. In your scheduling software use Save As › XML (*.xml), then open that file here.', no_rep_short: 'No work repeats by zone in this schedule.',
    e_xls: 'Old .xls files are not supported: save the sheet as .xlsx or .csv and drop it again.',
    e_columns: 'We could not find the task and date columns. Use headers such as Name, Start, Finish, Duration, Predecessors (or Nombre, Comienzo, Fin, Duración, Predecesoras).',
    e_dates: 'The tasks have no dates we can read. Add Start and Finish columns (or Start and Duration).', e_other: 'We could not read this file: {0}',
    pull_need: 'needs {0}', phase_end: 'End of {0}', pull_w: 'wk −{0}', pull_ms: 'milestone',
    sh: ['Master plan', 'Milestones', 'Takt plan', 'Takt crews', 'Lookahead', 'Constraint log', 'Weekly plan', 'PPC history'],
    yes: 'yes', no: 'no',
  }
};
const qs = new URLSearchParams(location.search);
const LANG = 'en';
if (!I[LANG]) LANG = 'en';
const t = (k, ...a) => { let s = I[LANG][k]; if (s == null) s = I.en[k]; if (s == null) return k; if (typeof s !== 'string') return s; a.forEach((v, i) => { s = s.split('{' + i + '}').join(v); }); return s; };
const fmt = (dn, o) => new Intl.DateTimeFormat(LANG === 'es' ? 'es' : 'en', Object.assign({ day: 'numeric', month: 'short', timeZone: 'UTC' }, o)).format(L.toDate(dn));
const fmtY = dn => fmt(dn, { year: 'numeric' });
const num = (x, d) => new Intl.NumberFormat(LANG, { maximumFractionDigits: d == null ? 1 : d }).format(x);

/* ---------------- state ---------------- */
const COLORS = ['#9fd0ff', '#a0ffc8', '#ffd27a', '#ff9f9f', '#c7a6ff', '#7fe3e0', '#ffb27a', '#e3f07f', '#f2a6d8', '#b4c0cc', '#8fb3ff', '#d9b38c'];
let RAW = null, A = null, K = null, CONS = null, WEEK = null, S = null, KEY = '', FILE = '', IS_SAMPLE = false;
const colorOf = tr => COLORS[(tr && tr.index != null ? tr.index : 0) % COLORS.length];
const taskColor = tk => tk.repTrade ? colorOf(tk.repTrade) : '#b4c0cc';
const label = tk => tk.repTrade ? `${tk.trade} · ${tk.loc.label}` : tk.name;

function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
function initState() {
  KEY = 'lp:' + (A.name || FILE) + ':' + A.leaves.length + ':' + A.start;
  let saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
  const def = {
    released: {}, resp: {}, done: {}, reason: {}, history: [], status: null, T: null, buffer: false, excluded: null, wd: 5, collapsed: [], zoom: null
  };
  S = Object.assign(def, saved || {});
  if (S.excluded == null) S.excluded = A.trades.filter(tr => tr.isStructure).map(tr => tr.key);
  const inc = included();
  if (!S.T) S.T = L.defaultTakt(A, inc);
  if (S.status == null) {
    const today = Math.floor(Date.now() / 86400000);
    S.status = A.status != null ? L.mondayOf(A.status) : (!IS_SAMPLE && today >= A.start && today <= A.finish) ? L.mondayOf(today) : L.busiestMonday(A);
  }
}
const included = () => new Set(A.trades.map(tr => tr.key).filter(k => !S.excluded.includes(k)));

/* ---------------- loading ---------------- */
async function load(file, sample) {
  $('#err').hidden = true;
  status('Reading ' + file.name + '…');
  try {
    const raw = await L.readFile(file);
    IS_SAMPLE = !!sample; FILE = file.name; RAW = raw;
    analyse(true);
    $('#loaded-name').textContent = sample ? t('sample_name') : file.name;
    render();
  } catch (e) {
    const m = String(e && e.message || e);
    const map = { mpp: 'e_mpp', xls: 'e_xls', columns: 'e_columns', dates: 'e_dates' };
    $('#err').textContent = map[m] ? t(map[m]) : t('e_other', m);
    $('#err').hidden = false; console.error(e);
    if (A) render(); else status('No schedule open');
  }
}
function analyse(fresh) {
  const wd = S && !fresh ? S.wd : null;
  A = L.analyse(RAW, { workdays: wd === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5] });
  if (fresh) {
    initState();
    if (S.wd === 6) A = L.analyse(RAW, { workdays: [1, 2, 3, 4, 5, 6] });
  }
  // summary spans, for tables that give none
  for (const tk of A.tasks) if (tk.summary) {
    const kids = A.leaves.filter(l => l.path.includes(tk));
    if (kids.length) { tk.s0 = Math.min(...kids.map(k => k.start)); tk.f0 = Math.max(...kids.map(k => k.finish)); }
  }
}

/* ---------------- render ---------------- */
function compute() {
  const inc = included();
  K = inc.size ? L.takt(A, S.T, inc, S.buffer ? 1 : 0) : null;
  CONS = L.constraints(A, S.status, 6, K ? S.T : null);
  WEEK = L.weekPlan(A, S.status, CONS, S.released);
}
const RENDER = { gantt: () => renderGantt(), master: () => renderMaster(), pull: () => renderPull(), takt: () => renderTakt(), lob: () => renderLob(),
  lookahead: () => renderLook(), constraints: () => renderLook(), weekly: () => renderWeek(), help: () => {} };
function render() {
  if (!A) return;
  compute();
  $('#loaded-meta').textContent = t('meta', A.leaves.length, fmtY(A.start), fmtY(A.finish), A.source === 'table' ? (FILE.split('.').pop() || '').toUpperCase() : A.source);
  renderKpis(); renderRibbon();
  $('#sampleBanner').hidden = !IS_SAMPLE;
  RENDER[VIEW]();
}

function kpiList() {
  const idle = A.trades.filter(tr => included().has(tr.key)).reduce((s, tr) => s + tr.idle, 0);
  const open = CONS.list.filter(c => !isReleased(c)).length;
  return [
    ['', 'gantt', A.leaves.length, t('k_tasks')],
    ['', 'takt', `${A.zones.length}<small> × </small>${A.trades.length}`, t('k_grid')],
    K ? [K.gain >= 0 ? 'good' : 'bad', 'takt', (K.gain >= 0 ? '−' : '+') + Math.abs(K.gain) + '<small> d</small>', K.gain >= 0 ? t('k_takt', S.T) : t('k_takt_neg', S.T)] : ['', 'takt', '—', t('k_takt', '—')],
    [A.clashes.length ? 'bad' : 'good', 'lob', A.clashes.length, t('k_clash')],
    [idle ? 'bad' : 'good', 'lob', idle + '<small> d</small>', t('k_idle')],
    [open ? 'bad' : 'good', 'constraints', open, t('k_cons')],
    ['good', 'weekly', WEEK.sound.length, t('k_ready')],
  ];
}
function renderKpis() {
  $('#kpis').innerHTML = kpiList().map((x, i) => `<div class="kpi ${x[0]}" data-go="${x[1]}" style="animation-delay:${i * 50}ms"><b>${x[2]}</b><span>${esc(x[3])}</span></div>`).join('');
}
function renderRibbon() {
  $('#T').value = S.T; $('#Tv').textContent = S.T + ' ' + t('d'); $('#buf').checked = S.buffer; $('#wd').value = String(S.wd);
  $('#status').value = L.iso(S.status);
  $('#trades').innerHTML = A.trades.length ? A.trades.map(tr => `<button type="button" class="chip ${S.excluded.includes(tr.key) ? 'off' : ''}" data-k="${esc(tr.key)}"><i style="background:${colorOf(tr)}"></i>${esc(tr.name)}</button>`).join('') : `<span class="dim">${esc(t('no_rep_short'))}</span>`;
  const open = CONS.list.filter(c => !isReleased(c)).length;
  const n = WEEK.sound.length, d = WEEK.sound.filter(r => S.done[wid(r.task)]).length;
  $('#rk').innerHTML = `<div class="${K && K.gain >= 0 ? 'good' : ''}"><b>${K ? (K.gain >= 0 ? '−' : '+') + Math.abs(K.gain) + ' d' : '—'}</b>with takt</div>
    <div class="${A.clashes.length ? 'bad' : 'good'}"><b>${A.clashes.length}</b>zone clashes</div>
    <div class="${open ? 'bad' : 'good'}"><b>${open}</b>open constraints</div>
    <div><b>${n ? Math.round(d / n * 100) : 0}%</b>PPC this week</div>`;
  const n2 = n;
  $('#statusbar').innerHTML = `<span class="zs-cell"><i></i><b>Ready</b></span>
    <span class="zs-cell">${A.leaves.length} tasks · ${A.zones.length} zones × ${A.trades.length} trades</span>
    <span class="zs-cell">${esc(t('week_of', fmtY(S.status)))}</span>
    <span class="zs-cell acc">Takt <b>${S.T} d</b></span>
    <span class="zs-cell">PPC <b>${n2 ? Math.round(d / n2 * 100) : 0}%</b> · ${d}/${n2}</span>
    <span class="zs-cell">${S.wd === 6 ? 'Mon–Sat' : 'Mon–Fri'}</span>
    <span class="grow"></span><span class="zs-cell" style="border-right:0">${esc(A.source === 'table' ? 'Table' : A.source)} · read locally</span>`;
}
function status(msg) { $('#statusbar').innerHTML = `<span class="zs-cell"><b>${esc(msg)}</b></span>`; }

function width() { return Math.max(680, Math.floor($('#stage').clientWidth - 40 - 26)); }

/* ----- the Gantt: task sheet + timeline, like any scheduling tool ----- */
const ZOOM = [7, 11, 16, 24, 36, 56, 84];
function renderGantt() {
  const el = $('#c-gantt');
  const rows = [];
  const hidden = new Set(S.collapsed);
  for (const tk of A.tasks) { if (tk.path.some(p => hidden.has(String(p.uid)))) continue; rows.push(tk); }
  if (S.zoom == null) { // fit the whole project in the timeline
    const avail = el.clientWidth - 590, weeks = (A.finish + 21 - L.mondayOf(A.start) + 7) / 7;
    S.zoom = 0; ZOOM.forEach((z, i) => { if (z * weeks <= avail) S.zoom = i; });
  }
  const ww = ZOOM[S.zoom], t0 = L.mondayOf(A.start) - 7, t1 = A.finish + 21;
  const x = d => (d - t0) / 7 * ww, W = Math.ceil(x(t1)), RH = 24, H = rows.length * RH;
  const pos = new Map(rows.map((r, i) => [r, i]));
  // header
  let hd = '', bg = '';
  let y = L.toDate(t0).getUTCFullYear(), m = L.toDate(t0).getUTCMonth();
  for (;;) {
    const dn = L.dayOf(y, m + 1, 1), nx = L.dayOf(m === 11 ? y + 1 : y, m === 11 ? 1 : m + 2, 1);
    if (dn > t1) break;
    const a = Math.max(0, x(dn)), b = Math.min(W, x(nx));
    const lab = fmt(dn, { day: undefined, month: ww < 12 ? 'short' : 'long', year: m === 0 || dn <= t0 + 31 ? 'numeric' : undefined });
    if (b - a > lab.length * 6.6 + 10) hd += `<text x="${a + 6}" y="16" style="fill:var(--zs-fg)">${esc(lab)}</text>`;
    hd += `<line x1="${x(dn)}" x2="${x(dn)}" y1="0" y2="44" stroke="#2a2a27"/>`;
    bg += `<line x1="${x(dn)}" x2="${x(dn)}" y1="0" y2="${H}" stroke="#1d1d1b"/>`;
    m++; if (m > 11) { m = 0; y++; }
  }
  for (let d = L.mondayOf(t0); d <= t1; d += 7) {
    if (ww >= 16) hd += `<text x="${x(d) + 3}" y="38">${L.toDate(d).getUTCDate()}</text>`;
    hd += `<line x1="${x(d)}" x2="${x(d)}" y1="26" y2="44" stroke="#1d1d1b"/>`;
    if (ww >= 16) bg += `<line x1="${x(d)}" x2="${x(d)}" y1="0" y2="${H}" stroke="#121211"/>`;
  }
  hd = `<line x1="0" x2="${W}" y1="24" y2="24" stroke="#1d1d1b"/>` + hd;
  // bars
  let bars = '', links = '';
  rows.forEach((tk, i) => {
    const yy = i * RH;
    bg += `<rect class="rb" data-i="${i}" x="0" y="${yy}" width="${W}" height="${RH}" fill="${tk.summary ? '#0e0e0d' : 'transparent'}"/>`;
    if (tk.summary) {
      if (tk.s0 == null) return;
      const a = x(tk.s0), b = x(tk.f0 + 1);
      bars += `<path d="M${a} ${yy + 8}h${b - a}v8l-4 -4h${-(b - a) + 8}l-4 4z" fill="#d9d9d4"><title>${esc(tk.name)}</title></path>`;
    } else if (tk.milestone) {
      const cx = x(tk.start);
      bars += `<path d="M${cx} ${yy + 5}l7 7-7 7-7-7z" fill="var(--zs-acc)"><title>${esc(tk.name)} · ${esc(fmtY(tk.start))}</title></path><text x="${cx + 11}" y="${yy + 16}" style="fill:var(--zs-fg)">${esc(fmt(tk.start))}</text>`;
    } else {
      const a = x(tk.start), b = Math.max(a + 3, x(tk.finish + 1));
      bars += `<rect x="${a}" y="${yy + 6}" width="${b - a}" height="12" rx="3" fill="${taskColor(tk)}"><title>${esc(tk.name)} · ${esc(fmt(tk.start))} → ${esc(fmt(tk.finish))} · ${tk.dur} d${tk.pct ? ' · ' + Math.round(tk.pct) + '% complete' : ''}</title></rect>`;
      if (tk.pct > 0) bars += `<rect x="${a}" y="${yy + 10}" width="${(b - a) * Math.min(100, tk.pct) / 100}" height="4" rx="1" fill="#000" opacity=".55" pointer-events="none"/>`;
      if (tk.res && ww >= 11) bars += `<text x="${b + 6}" y="${yy + 16}">${esc(trunc(tk.res, 28))}</text>`;
    }
    if (!tk.summary) for (const p of tk.predTasks) {
      const j = pos.get(p.task); if (j == null || p.task.summary) continue;
      const fy = j * RH + 12, ty = yy + 12;
      const fx = p.type === 'SS' || p.type === 'SF' ? x(p.task.start) : x(p.task.finish + 1);
      const tx = tk.milestone ? x(tk.start) - 7 : x(tk.start);
      links += `<path d="M${fx} ${fy}h6V${ty}H${tx - 1}" fill="none" stroke="#4a4a46" stroke-width="1"/><path d="M${tx - 1} ${ty}l-4 -3v6z" fill="#4a4a46"/>`;
    }
  });
  const sx = x(S.status);
  bars += `<line x1="${sx}" x2="${sx}" y1="0" y2="${H}" stroke="var(--zs-acc)" stroke-dasharray="3 3" opacity=".8"/>`;
  if (K) {
    // the proposed takt train as a ghost band behind the work it replaces
    const f = rows.findIndex(r => r.repTrade && included().has(r.repTrade.key));
    if (f >= 0) bg += `<rect x="${x(K.startDay)}" y="0" width="${x(K.endDay + 1) - x(K.startDay)}" height="${H}" fill="var(--zs-acc)" opacity=".035"/>`;
  }
  const predTxt = tk => tk.preds.map(p => p.uid + (p.type !== 'FS' ? p.type : '') + (p.lag ? (p.lag > 0 ? '+' : '') + num(p.lag) + 'd' : '')).join(';');
  const sheet = rows.map((tk, i) => {
    const ind = (tk.level - 1) * 14;
    const tw = tk.summary ? `<span class="tw" data-tw="${esc(tk.uid)}">${hidden.has(String(tk.uid)) ? '▸' : '▾'}</span>` : '<span class="tw"></span>';
    const s0 = tk.summary ? tk.s0 : tk.start, f0 = tk.summary ? tk.f0 : tk.finish;
    const dur = tk.summary && s0 != null ? A.cal.span(s0, f0) : tk.dur;
    return `<div class="r ${tk.summary ? 'sum' : ''}" data-i="${i}"><span class="n">${esc(tk.uid)}</span><span class="nm" style="padding-left:${8 + ind}px" title="${esc(tk.name)}">${tw}${tk.milestone ? '◆ ' : ''}${esc(tk.name)}</span>
      <span class="d">${num(dur)} d</span><span class="d">${s0 != null ? esc(fmt(s0)) : ''}</span><span class="d">${f0 != null ? esc(fmt(f0)) : ''}</span><span class="d">${esc(predTxt(tk))}</span></div>`;
  }).join('');
  el.innerHTML = `<div class="g" style="grid-template-columns:auto ${W}px">
    <div class="h grid"><div class="cols"><span>ID</span><span>Task name</span><span>Dur.</span><span>Start</span><span>Finish</span><span>Pred.</span></div></div>
    <div class="h tl"><svg width="${W}" height="44">${hd}</svg></div>
    <div class="grid">${sheet}</div>
    <div class="tl"><svg width="${W}" height="${H}" id="gsvg">${bg}${links}${bars}</svg></div></div>`;
  if (!el.dataset.scrolled) { el.dataset.scrolled = 1; el.scrollLeft = Math.max(0, x(A.start) - 40); }
}
function timeAxis(t0, t1, x, y0, y1, monthly) {
  let s = '';
  const d0 = L.toDate(t0);
  if (monthly) {
    let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
    for (;;) {
      const dn = L.dayOf(y, m + 1, 1); if (dn > t1) break;
      if (dn >= t0) s += `<line x1="${x(dn)}" x2="${x(dn)}" y1="${y0}" y2="${y1}" stroke="#1c1c1a"/><text class="m" x="${x(dn) + 3}" y="${y0 - 4}">${esc(fmt(dn, { day: undefined, month: 'short' }))}${m === 0 ? ' ' + y : ''}</text>`;
      m++; if (m > 11) { m = 0; y++; }
    }
  } else {
    for (let d = L.mondayOf(t0); d <= t1; d += 7) {
      if (d < t0) continue;
      s += `<line x1="${x(d)}" x2="${x(d)}" y1="${y0}" y2="${y1}" stroke="#161615"/>`;
    }
    let y = d0.getUTCFullYear(), m = d0.getUTCMonth();
    for (;;) {
      const dn = L.dayOf(y, m + 1, 1); if (dn > t1) break;
      if (dn >= t0) s += `<line x1="${x(dn)}" x2="${x(dn)}" y1="${y0}" y2="${y1}" stroke="#2a2a27"/><text class="m" x="${x(dn) + 3}" y="${y0 - 4}">${esc(fmt(dn, { day: undefined, month: 'short' }))}</text>`;
      m++; if (m > 11) { m = 0; y++; }
    }
  }
  return s;
}

function renderMaster() {
  const el = $('#c-master'), W = width(el), LW = 210;
  const rows = A.phases.slice();
  const t0 = L.mondayOf(A.start) - 7, t1 = A.finish + 14;
  const x = d => LW + (d - t0) / (t1 - t0) * (W - LW - 12);
  const RH = 30, top = 26;
  const ms = A.milestones;
  const H = top + (rows.length + (K ? 1 : 0)) * RH + (ms.length ? 70 : 10);
  let s = timeAxis(t0, t1, x, top - 4, H - 6, true);
  rows.forEach((p, i) => {
    const y = top + i * RH;
    s += `<text class="b" x="0" y="${y + 18}">${esc(trunc(p.name, 30))}</text>`;
    s += `<rect x="${x(p.start)}" y="${y + 7}" width="${Math.max(3, x(p.finish + 1) - x(p.start))}" height="15" rx="4" fill="#9fd0ff" opacity=".85"><title>${esc(p.name)}: ${fmtY(p.start)} → ${fmtY(p.finish)}</title></rect>`;
    s += `<text class="m" x="${x(p.finish + 1) + 6}" y="${y + 18}">${A.cal.span(p.start, p.finish)} ${t('d')}</text>`;
  });
  let y = top + rows.length * RH;
  if (K) {
    s += `<text class="b" x="0" y="${y + 18}" style="fill:#a0ffc8">${esc(t('takt_train'))}</text>`;
    s += `<rect x="${x(K.startDay)}" y="${y + 7}" width="${x(K.endDay + 1) - x(K.startDay)}" height="15" rx="4" fill="none" stroke="#a0ffc8" stroke-dasharray="4 3"/>`;
    s += `<rect x="${x(K.origStart)}" y="${y + 12}" width="${x(K.origEnd + 1) - x(K.origStart)}" height="5" rx="2" fill="#ffb08a" opacity=".6"><title>${esc(t('orig_rep'))}</title></rect>`;
    s += `<text class="m" x="${x(Math.max(K.endDay, K.origEnd) + 1) + 6}" y="${y + 18}" style="fill:#a0ffc8">${K.taktDays} ${t('d')} · ${t('gantt')} ${K.origDays} ${t('d')}</text>`;
    y += RH;
  }
  if (ms.length) {
    s += `<text class="b" x="0" y="${y + 22}">${esc(t('milestones'))}</text>`;
    ms.forEach((m, i) => {
      const cx = x(m.start), cy = y + 18;
      s += `<path d="M${cx} ${cy - 6}l6 6-6 6-6-6z" fill="#a0ffc8"><title>${esc(m.name)} · ${fmtY(m.start)}</title></path>`;
      const anc = cx > W - 110 ? 'end' : cx < LW + 90 ? 'start' : 'middle';
      s += `<text x="${anc === 'end' ? cx + 6 : cx}" y="${cy + 22 + (i % 2) * 13}" text-anchor="${anc}" font-size="10">${esc(trunc(m.name, 26))} · ${esc(fmt(m.start))}</text>`;
    });
  }
  s += statusLine(x, top - 4, H - 6);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
}
function statusLine(x, y0, y1) {
  const d = S.status;
  return `<line x1="${x(d)}" x2="${x(d)}" y1="${y0}" y2="${y1}" stroke="#ff9f9f" stroke-dasharray="2 3"/><text class="m" x="${x(d) + 3}" y="${y1}" style="fill:#ff9f9f">${esc(t('week_of', fmt(d)))}</text>`;
}
const trunc = (s, n) => (s = String(s)).length > n ? s.slice(0, n - 1) + '…' : s;

function renderPull() {
  const sel = $('#phase');
  const cur = sel.value;
  sel.innerHTML = A.phases.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('');
  let idx = cur !== '' && A.phases[+cur] ? +cur : A.phases.findIndex(p => p.start <= S.status && p.finish >= S.status);
  if (idx < 0) idx = 0; sel.value = idx;
  const p = A.phases[idx]; if (!p) { $('#c-pull').innerHTML = ''; return; }
  const endW = L.mondayOf(p.finish);
  const cols = new Map();
  for (const tk of p.tasks) {
    const k = Math.round((endW - L.mondayOf(tk.finish)) / 7);
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push(tk);
  }
  if (!p.tasks.some(tk => tk.milestone && tk.finish === p.finish)) {
    if (!cols.has(0)) cols.set(0, []);
    cols.get(0).push({ milestone: true, name: t('phase_end', p.name), start: p.finish, finish: p.finish + 1 });
  }
  const keys = [...cols.keys()].sort((a, b) => b - a);
  $('#c-pull').innerHTML = keys.map(k => {
    const notes = cols.get(k).sort((a, b) => b.finish - a.finish).map((tk, i) => {
      if (tk.milestone) return `<div class="note ms" style="animation-delay:${i * 30}ms"><b>◆ ${esc(tk.name)}</b><small>${esc(t('pull_ms'))} · ${esc(fmt(tk.start))}</small></div>`;
      const need = tk.predTasks.filter(pp => !pp.task.summary).slice(0, 2).map(pp => trunc(label(pp.task), 34));
      return `<div class="note" style="--c:${taskColor(tk)};animation-delay:${i * 30}ms"><b>${esc(label(tk))}</b><small>${tk.dur} ${t('d')} · ${esc(fmt(tk.finish))}${need.length ? '<br>← ' + esc(t('pull_need', need.join(', '))) : ''}</small></div>`;
    }).join('');
    return `<div class="col"><h4><b>${k === 0 ? '◆' : esc(t('pull_w', k))}</b> · ${esc(fmt(endW - k * 7))}</h4>${notes}</div>`;
  }).join('');
  const b = $('#c-pull'); requestAnimationFrame(() => { b.scrollLeft = b.scrollWidth; });
}

function renderTakt() {
  $('#T').value = S.T; $('#Tv').textContent = S.T + ' ' + t('d'); $('#buf').checked = S.buffer; $('#wd').value = String(S.wd);
  $('#trades').innerHTML = A.trades.map(tr => `<button type="button" class="chip ${S.excluded.includes(tr.key) ? 'off' : ''}" data-k="${esc(tr.key)}"><i style="background:${colorOf(tr)}"></i>${esc(tr.name)}</button>`).join('');
  if (!K) {
    $('#takt-cmp').innerHTML = ''; $('#c-crews').innerHTML = '';
    $('#c-takt').innerHTML = `<p class="empty">${esc(t('no_rep'))}</p>`; return;
  }
  const gainCls = K.gain >= 0 ? 'good' : 'bad';
  $('#takt-cmp').innerHTML = `
    <div><b>${K.origDays} ${t('d')}</b>${esc(t('orig_rep'))} · ${esc(fmt(K.origStart))} → ${esc(fmt(K.origEnd))}</div>
    <div class="${gainCls}"><b>${K.taktDays} ${t('d')}</b>${esc(t('takt_rep'))} · ${esc(t('periods', K.periods, S.T))}</div>
    <div class="${K.finishGain >= 0 ? 'good' : 'bad'}"><b>${esc(fmtY(K.endDay))}</b>${esc(t('finish_cmp'))} · ${t('gantt')} ${esc(fmtY(K.origEnd))}</div>`;
  // takt grid: zones (top floor up) x periods
  const tr = K.trades, Z = K.zones, step = 1 + K.buffer, P = (tr.length - 1) * step + Z.length;
  const el = $('#c-takt'), CW = Math.max(34, Math.min(64, Math.floor((width(el) - 110) / P))), RH = 24, LW = 100;
  const W = LW + P * CW + 10, H = 40 + Z.length * RH + 8;
  let s = '';
  for (let p = 0; p < P; p++) {
    const d = A.cal.day(K.S + p * S.T);
    s += `<text class="m" x="${LW + p * CW + CW / 2}" y="14" text-anchor="middle">${p + 1}</text><text class="m" x="${LW + p * CW + CW / 2}" y="28" text-anchor="middle">${esc(fmt(d))}</text>`;
  }
  Z.forEach((z, j) => {
    const y = 36 + (Z.length - 1 - j) * RH;
    s += `<text class="b" x="0" y="${y + 16}">${esc(trunc(z.label, 14))}</text>`;
    for (let p = 0; p < P; p++) {
      const q = p - j; let cell = '';
      if (q >= 0 && q % step === 0 && q / step < tr.length) {
        const trd = tr[q / step], w = trd.dur[j];
        if (trd.cells.get(z.key)) cell = `<rect x="${LW + p * CW + 1}" y="${y + 1}" width="${CW - 2}" height="${RH - 2}" rx="4" fill="${colorOf(trd)}" opacity="${w > S.T ? 1 : .8}"><title>${esc(trd.name)} · ${esc(z.label)} · ${w} ${t('d')} / takt ${S.T} ${t('d')}</title></rect>` +
          `<text x="${LW + p * CW + CW / 2}" y="${y + 16}" text-anchor="middle" style="fill:#000" font-size="10" font-weight="600">${esc(abbr(trd.name))}</text>` + (w > S.T ? `<circle cx="${LW + p * CW + CW - 6}" cy="${y + 6}" r="2.5" fill="#000"/>` : '');
      }
      s += cell || `<rect x="${LW + p * CW + 1}" y="${y + 1}" width="${CW - 2}" height="${RH - 2}" rx="4" fill="#0c0c0b"/>`;
    }
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
  const h = t('crews_h');
  $('#c-crews').innerHTML = `<table><thead><tr>${h.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${K.crews.map(c => `<tr>
    <td><span class="sw" style="background:${colorOf(c.trade)}"></span>${esc(c.trade.name)}</td>
    <td>${num(c.trade.avg)} / ${c.trade.max} ${t('d')}</td>
    <td>${c.factor <= 1 ? esc(S.T - c.trade.max >= 1 ? t('fits', num(S.T - c.trade.max, 0)) : t('yes')) : '<span class="late">' + esc(t('no')) + '</span>'}</td>
    <td>${c.factor <= 1 ? esc(t('same')) : esc(t('grow', num(c.factor, 2)))}</td>
    <td>${c.trade.idle ? c.trade.idle + ' ' + t('d') + ' (' + c.trade.gaps + '×)' : '0'}</td></tr>`).join('')}</tbody></table>`;
}
function abbr(name) {
  const w = String(name).replace(/\(.*?\)/g, '').split(/[\s,/–-]+/).filter(x => x.length > 2 && !/^(and|del|de|las|los|the|for|con|por|y)$/i.test(x));
  return (w.length > 1 ? w.slice(0, 2).map(x => x[0]).join('') : (w[0] || name).slice(0, 3)).toUpperCase();
}

function renderLob() {
  const el = $('#c-lob');
  if (!A.trades.length || A.zones.length < 2) { el.innerHTML = `<p class="empty">${esc(t('no_rep'))}</p>`; $('#lob-legend').innerHTML = ''; return; }
  const show = $('#showTakt').checked && K;
  const inc = included();
  const trs = A.trades;
  let t0 = Math.min(...trs.map(tr => tr.first)), t1 = Math.max(...trs.map(tr => tr.last));
  if (show) { t0 = Math.min(t0, K.startDay); t1 = Math.max(t1, K.endDay); }
  t0 = L.mondayOf(t0) - 7; t1 += 10;
  const W = width(el), LW = 80, Z = A.zones, RH = Math.max(26, Math.min(46, Math.floor(320 / Z.length))), top = 22, H = top + Z.length * RH + 30;
  const x = d => LW + (d - t0) / (t1 - t0) * (W - LW - 14);
  const yb = j => top + (Z.length - j) * RH, yt = j => top + (Z.length - 1 - j) * RH;
  let s = timeAxis(t0, t1, x, top - 4, H - 24, false);
  Z.forEach((z, j) => { s += `<line x1="${LW}" x2="${W - 10}" y1="${yb(j)}" y2="${yb(j)}" stroke="#1a1a18"/><text class="b" x="0" y="${yt(j) + RH / 2 + 4}">${esc(trunc(z.label, 11))}</text>`; });
  for (const tr of trs) {
    const c = colorOf(tr), dim = inc.has(tr.key) ? 1 : .35; let prev = null, path = '';
    Z.forEach((z, j) => {
      const cell = tr.cells.get(z.key); if (!cell) { prev = null; return; }
      const a = [x(cell.start), yb(j)], b = [x(cell.finish + 1), yt(j)];
      if (prev) path += `<line x1="${prev[0]}" y1="${prev[1]}" x2="${a[0]}" y2="${a[1]}" stroke="${c}" stroke-width="1" stroke-dasharray="1 3" opacity="${dim}"/>`;
      path += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${c}" stroke-width="2.4" stroke-linecap="round" opacity="${dim}"><title>${esc(tr.name)} · ${esc(z.label)} · ${esc(fmt(cell.start))} → ${esc(fmt(cell.finish))}</title></line>`;
      prev = b;
    });
    s += path;
  }
  if (show) for (const w of K.wagons) {
    if (w.j > 0) continue;
    const last = K.wagons.filter(v => v.trade === w.trade).reduce((m, v) => v.j > m.j ? v : m, w);
    s += `<line x1="${x(w.start)}" y1="${yb(0)}" x2="${x(last.finish + 1)}" y2="${yt(last.j)}" stroke="${colorOf(w.trade)}" stroke-width="1.6" stroke-dasharray="6 4" opacity=".95"><title>${esc(t('takt'))} · ${esc(w.trade.name)}</title></line>`;
  }
  for (const c of A.clashes) {
    const j = Z.findIndex(z => z.key === c.zone.key);
    s += `<circle cx="${x(c.day + c.days / 2 * 1.4)}" cy="${yt(j) + RH / 2}" r="5" fill="none" stroke="#ff6b6b" stroke-width="1.6"><title>${esc(c.a.name)} + ${esc(c.b.name)} · ${esc(c.zone.label)} · ${c.days} ${t('d')}</title></circle>`;
  }
  s += statusLine(x, top - 4, H - 24);
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${s}</svg>`;
  $('#lob-legend').innerHTML = `<div class="chips">${trs.map(tr => `<span class="chip ${inc.has(tr.key) ? '' : 'off'}"><i style="background:${colorOf(tr)}"></i>${esc(tr.name)}</span>`).join('')}
    <span class="chip"><i style="background:none;border:1.6px solid #ff6b6b;border-radius:50%"></i>${esc(t('k_clash'))}</span></div>`;
}

/* ----- lookahead and constraint log ----- */
const isReleased = c => !!S.released[c.id] || (c.type === 'prereq' && c.what.every(w => w.finish < S.status));
function consText(c) {
  if (c.type === 'prereq') return t('cd_prereq', c.what.slice(0, 3).map(w => label(w)).join(', ') + (c.what.length > 3 ? '…' : ''));
  if (c.type === 'design') return t('cd_design');
  if (c.type === 'material') return t('cd_material');
  if (c.type === 'labor') return t('cd_labor', num(c.factor, 2), S.T);
  if (c.type === 'space') return t('cd_space', c.with.name, c.days);
  return '';
}
function respOf(c) { return S.resp[c.id] != null ? S.resp[c.id] : (c.type === 'prereq' ? (c.what[0].res || c.what[0].trade) : (c.task.res || c.task.trade)); }
function dayCells(tk, monday, weeks) {
  const work = A.cal.work; let s = '';
  for (let w = 0; w < weeks; w++) for (let k = 0; k < 7; k++) {
    const d = monday + w * 7 + k; if (!work.has(L.weekday(d))) continue;
    s += `<i class="${tk.start <= d && tk.finish >= d ? 'on' : ''}${k === 0 && w ? ' wk' : ''}"></i>`;
  }
  return `<div class="days" style="--c:${taskColor(tk)}">${s}</div>`;
}
function renderLook() {
  $('#status').value = L.iso(S.status);
  const list = CONS.window.slice().sort((a, b) => a.start - b.start || a.finish - b.finish);
  const byTask = new Map(); for (const c of CONS.list) { if (!byTask.has(c.task)) byTask.set(c.task, []); byTask.get(c.task).push(c); }
  const open = CONS.list.filter(c => !isReleased(c));
  const late = open.filter(c => c.due < S.status);
  const readyN = list.filter(tk => !(byTask.get(tk) || []).some(c => !isReleased(c))).length;
  $('#look-kpi').innerHTML = `<div><b>${list.length}</b>${esc(t('l_window'))}</div><div class="${open.length ? 'bad' : 'good'}"><b>${open.length}</b>${esc(t('l_open'))}</div>
    <div class="${late.length ? 'bad' : 'good'}"><b>${late.length}</b>${esc(t('l_late'))}</div><div class="good"><b>${list.length ? Math.round(readyN / list.length * 100) : 0}%</b>${esc(t('l_ready'))}</div>`;
  const nd = A.cal.work.size;
  let head = '';
  for (let w = 0; w < 6; w++) head += `<span style="width:${nd * 13 + (w ? 5 : 0)}px;padding-left:${w ? 5 : 0}px">${esc(fmt(S.status + w * 7))}</span>`;
  $('#c-look').innerHTML = `<table><thead><tr><th>${esc(t('task'))}</th><th>${esc(t('zone'))}</th><th><div class="wkh">${head}</div></th><th>${esc(t('cons'))}</th><th>${esc(t('state'))}</th></tr></thead><tbody>${list.map(tk => {
    const cs = byTask.get(tk) || []; const blocked = cs.some(c => !isReleased(c));
    return `<tr class="${blocked ? 'blocked' : 'ready'}"><td class="w"><span class="sw" style="background:${taskColor(tk)}"></span>${esc(tk.repTrade ? tk.trade : tk.name)}</td><td>${esc(tk.loc ? tk.loc.label : '—')}</td>
      <td>${dayCells(tk, S.status, 6)}</td><td>${cs.map(c => `<span class="tag ${c.type} ${isReleased(c) ? 'rel' : ''}" title="${esc(consText(c))}">${esc(t('c_' + c.type))}</span>`).join('')}</td>
      <td class="${blocked ? 'st-blocked' : 'st-ready'}">${esc(t(blocked ? 'blocked' : 'ready'))}</td></tr>`;
  }).join('')}</tbody></table>`;
  const log = CONS.list.slice().sort((a, b) => a.due - b.due);
  $('#c-log').innerHTML = `<table><thead><tr><th>${esc(t('released'))}</th><th>${esc(t('type'))}</th><th>${esc(t('task'))}</th><th>${esc(t('what'))}</th><th>${esc(t('resp'))}</th><th>${esc(t('due'))}</th></tr></thead><tbody>${log.map(c => {
    const rel = isReleased(c), auto = c.type === 'prereq' && c.what.every(w => w.finish < S.status);
    return `<tr class="${rel ? 'done' : ''}"><td><input type="checkbox" data-rel="${esc(c.id)}" ${rel ? 'checked' : ''} ${auto ? 'disabled' : ''}></td>
      <td><span class="tag ${c.type}">${esc(t('c_' + c.type))}</span></td><td class="w">${esc(label(c.task))}</td><td class="w">${esc(consText(c))}</td>
      <td><input type="text" data-resp="${esc(c.id)}" value="${esc(respOf(c))}"></td><td class="${!rel && c.due < S.status ? 'late' : ''}">${esc(fmtY(c.due))}</td></tr>`;
  }).join('')}</tbody></table>`;
}

/* ----- weekly work plan and PPC ----- */
function renderWeek() {
  const mon = S.status, days = [];
  for (let k = 0; k < 7; k++) if (A.cal.work.has(L.weekday(mon + k))) days.push(mon + k);
  const R = t('reasons');
  const rows = WEEK.sound;
  $('#c-week').innerHTML = rows.length ? `<table><thead><tr><th>${esc(t('task'))}</th><th>${esc(t('zone'))}</th><th>${esc(t('resp'))}</th>${days.map(d => `<th>${esc(t('dow')[(L.weekday(d) + 6) % 7])} ${L.toDate(d).getUTCDate()}</th>`).join('')}<th>${esc(t('done'))}</th><th>${esc(t('reason'))}</th></tr></thead><tbody>${rows.map(({ task: tk }) => {
    const id = wid(tk), done = !!S.done[id];
    return `<tr class="${done ? 'done' : ''}"><td class="w"><span class="sw" style="background:${taskColor(tk)}"></span>${esc(tk.repTrade ? tk.trade : tk.name)}</td><td>${esc(tk.loc ? tk.loc.label : '—')}</td><td>${esc(tk.res || tk.trade)}</td>
      ${days.map(d => `<td><div class="days" style="--c:${taskColor(tk)}"><i class="${tk.start <= d && tk.finish >= d ? 'on' : ''}"></i></div></td>`).join('')}
      <td><input type="checkbox" data-done="${esc(id)}" ${done ? 'checked' : ''}></td>
      <td><select data-reason="${esc(id)}" ${done ? 'disabled' : ''}><option value="">—</option>${R.map((r, i) => `<option value="${i}" ${String(S.reason[id]) === String(i) ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></td></tr>`;
  }).join('')}</tbody></table>` : `<p class="empty">${esc(t('nothing_ready'))}</p>`;
  $('#c-blocked').innerHTML = WEEK.blocked.length ? `<table><tbody>${WEEK.blocked.map(({ task: tk, open }) => `<tr class="blocked"><td class="w"><span class="sw" style="background:${taskColor(tk)}"></span>${esc(label(tk))}</td><td class="w">${open.map(c => `<span class="tag ${c.type}">${esc(t('c_' + c.type))}</span> ${esc(consText(c))}`).join('<br>')}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">${esc(t('none_blocked'))}</p>`;
  // PPC
  const n = rows.length, d = rows.filter(r => S.done[wid(r.task)]).length;
  $('#ppc').innerHTML = `<span>${esc(t('ppc'))}</span><b>${n ? Math.round(d / n * 100) : 0}%</b><span>${esc(t('ppc_of', d, n))}</span>`;
  const counts = R.map(() => 0);
  for (const h of S.history) (h.reasons || []).forEach((c, i) => counts[i] += c);
  for (const r of rows) { const id = wid(r.task); if (!S.done[id] && S.reason[id] !== '' && S.reason[id] != null) counts[+S.reason[id]]++; }
  const mx = Math.max(1, ...counts);
  const order = counts.map((c, i) => [c, i]).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
  $('#pareto').innerHTML = `<span>${esc(t('pareto'))}</span>` + (order.length ? order.map(([c, i]) => `<div class="bar"><em>${esc(R[i])}</em><i style="width:${c / mx * 100}%"></i>${c}</div>`).join('') : `<p class="empty" style="padding:16px 0">${esc(t('no_reasons'))}</p>`);
  $('#hist').innerHTML = `<span>${esc(t('hist'))}</span>` + (S.history.length ? `<div class="cols">${S.history.slice(-12).map(h => `<div style="height:${Math.max(2, h.ppc)}%" title="${esc(fmtY(h.week))}"><span>${h.ppc}%</span></div>`).join('')}</div>` : `<p class="empty" style="padding:16px 0">${esc(t('no_hist'))}</p>`);
}
const wid = tk => tk.uid + '@' + S.status;

/* ---------------- export ---------------- */
function exportXLSX() {
  const sh = t('sh'), D = d => L.iso(d);
  const sheets = [];
  sheets.push({ name: sh[0], rows: [[t('phase'), t('start'), t('finish'), t('wd')], ...A.phases.map(p => [p.name, D(p.start), D(p.finish), A.cal.span(p.start, p.finish)])].concat(K ? [[t('takt_train'), D(K.startDay), D(K.endDay), K.taktDays]] : []) });
  sheets.push({ name: sh[1], rows: [[t('task'), t('finish')], ...A.milestones.map(m => [m.name, D(m.start)])] });
  if (K) {
    const step = 1 + K.buffer, P = (K.trades.length - 1) * step + K.zones.length;
    const head = [t('zone')]; for (let p = 0; p < P; p++) head.push(`${p + 1} · ${D(A.cal.day(K.S + p * S.T))}`);
    const rows = K.zones.slice().reverse().map(z => { const j = K.zones.indexOf(z); const r = [z.label]; for (let p = 0; p < P; p++) { const q = p - j; r.push(q >= 0 && q % step === 0 && q / step < K.trades.length ? K.trades[q / step].name : ''); } return r; });
    sheets.push({ name: sh[2], rows: [[`Takt = ${S.T} ${t('d')}`], head, ...rows] });
    sheets.push({ name: sh[3], rows: [t('crews_h'), ...K.crews.map(c => [c.trade.name, `${num(c.trade.avg)} / ${c.trade.max}`, c.factor <= 1 ? t('yes') : t('no'), c.factor <= 1 ? 1 : +c.factor.toFixed(2), c.trade.idle])] });
  }
  const byTask = new Map(); for (const c of CONS.list) { if (!byTask.has(c.task)) byTask.set(c.task, []); byTask.get(c.task).push(c); }
  sheets.push({ name: sh[4], rows: [[t('task'), t('zone'), t('trade'), t('start'), t('finish'), t('cons'), t('state')], ...CONS.window.map(tk => { const cs = byTask.get(tk) || []; const b = cs.some(c => !isReleased(c)); return [tk.name, tk.loc ? tk.loc.label : '', tk.trade, D(tk.start), D(tk.finish), cs.map(c => t('c_' + c.type)).join(', '), t(b ? 'blocked' : 'ready')]; })] });
  sheets.push({ name: sh[5], rows: [['ID', t('type'), t('task'), t('what'), t('resp'), t('due'), t('released')], ...CONS.list.map(c => [c.id, t('c_' + c.type), label(c.task), consText(c), respOf(c), D(c.due), isReleased(c) ? t('yes') : t('no')])] });
  sheets.push({ name: sh[6], rows: [[t('week_of', D(S.status))], [t('task'), t('zone'), t('resp'), t('start'), t('finish'), t('done'), t('reason')], ...WEEK.sound.map(({ task: tk }) => { const id = wid(tk); return [tk.name, tk.loc ? tk.loc.label : '', tk.res || tk.trade, D(tk.start), D(tk.finish), S.done[id] ? t('yes') : t('no'), S.reason[id] != null && S.reason[id] !== '' ? t('reasons')[+S.reason[id]] : '']; })] });
  sheets.push({ name: sh[7], rows: [[t('status'), 'PPC %', t('done'), 'N'], ...S.history.map(h => [D(h.week), h.ppc, h.done, h.n])] });
  const blob = L.writeXLSX(sheets);
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (FILE.replace(/\.[^.]+$/, '') || 'schedule') + '-new-project.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- shell: views, ribbon, events ---------------- */
let VIEW = 'gantt';
function setView(v) {
  if (!RENDER[v]) v = 'gantt';
  VIEW = v;
  document.querySelectorAll('#side [data-v]').forEach(b => b.classList.toggle('on', b.dataset.v === v)); const sb = document.querySelector('#side button.on'); if (sb) sb.scrollIntoView({ inline: 'center', block: 'nearest' });
  document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.dataset.view === v));
  if (location.hash.slice(1) !== v) history.replaceState(null, '', '#' + v);
  $('#stage').scrollTop = 0;
  if (A) RENDER[v]();
}
function setTab(rt) {
  document.querySelectorAll('[data-rt]').forEach(b => b.classList.toggle('on', b.dataset.rt === rt));
  document.querySelectorAll('[data-rp]').forEach(p => { p.hidden = p.dataset.rp !== rt; });
}

function bind() {
  const inp = $('#file'), drop = $('#drop');
  $('#open').addEventListener('click', () => inp.click());
  inp.addEventListener('change', () => { if (inp.files[0]) load(inp.files[0]); inp.value = ''; });
  let depth = 0;
  document.addEventListener('dragenter', e => { e.preventDefault(); depth++; drop.hidden = false; });
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('dragleave', e => { e.preventDefault(); if (--depth <= 0) { depth = 0; drop.hidden = true; } });
  document.addEventListener('drop', e => { e.preventDefault(); depth = 0; drop.hidden = true; const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) load(f); });
  document.querySelectorAll('[data-sample]').forEach(b => b.addEventListener('click', () => loadSample(b.dataset.sample)));

  document.querySelectorAll('.rtabs [data-rt]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.rt)));
  document.addEventListener('click', e => {
    const go = e.target.closest('[data-rt-go]'); if (go) { e.preventDefault(); setTab(go.dataset.rtGo); }
    const k = e.target.closest('[data-go]'); if (k) setView(k.dataset.go);
    const v = e.target.closest('#side [data-v]'); if (v) setView(v.dataset.v);
    const tw = e.target.closest('[data-tw]');
    if (tw) { const id = tw.dataset.tw; S.collapsed = S.collapsed.includes(id) ? S.collapsed.filter(x => x !== id) : S.collapsed.concat(id); save(); renderGantt(); }
  });
  window.addEventListener('hashchange', () => setView(location.hash.slice(1)));

  $('#T').addEventListener('input', e => { S.T = +e.target.value; save(); render(); });
  $('#buf').addEventListener('change', e => { S.buffer = e.target.checked; save(); render(); });
  $('#wd').addEventListener('change', e => { S.wd = +e.target.value; analyse(false); S.T = L.defaultTakt(A, included()); save(); render(); });
  $('#trades').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k; S.excluded = S.excluded.includes(k) ? S.excluded.filter(x => x !== k) : S.excluded.concat(k); save(); render();
  });
  $('#showTakt').addEventListener('change', () => { if (VIEW === 'lob') renderLob(); });
  $('#showInsights').addEventListener('change', e => { $('#app').classList.toggle('noins', !e.target.checked); if (A) RENDER[VIEW](); });
  document.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => {
    S.zoom = Math.max(0, Math.min(ZOOM.length - 1, (S.zoom == null ? 3 : S.zoom) + +b.dataset.zoom)); save(); if (VIEW !== 'gantt') setView('gantt'); else renderGantt();
  }));
  $('#collapse').addEventListener('click', () => {
    const tops = A.tasks.filter(tk => tk.summary && tk.level === Math.min(...A.tasks.filter(x => x.summary).map(x => x.level))).map(tk => String(tk.uid));
    S.collapsed = S.collapsed.length ? [] : tops; save(); if (VIEW !== 'gantt') setView('gantt'); else renderGantt();
  });
  $('#phase').addEventListener('change', renderPull);
  const setStatus = d => { if (d == null || isNaN(d)) return; S.status = L.mondayOf(d); save(); render(); };
  $('#status').addEventListener('change', e => setStatus(L.parseDay(e.target.value)));
  $('#prevW').addEventListener('click', () => setStatus(S.status - 7));
  $('#nextW').addEventListener('click', () => setStatus(S.status + 7));
  $('#stage').addEventListener('change', e => {
    const r = e.target.dataset.rel; if (r) { S.released[r] = e.target.checked; save(); render(); }
    const p = e.target.dataset.resp; if (p) { S.resp[p] = e.target.value; save(); }
    const d = e.target.dataset.done; if (d) { S.done[d] = e.target.checked; if (e.target.checked) delete S.reason[d]; save(); renderKpis(); renderRibbon(); renderWeek(); }
    const rs = e.target.dataset.reason; if (rs) { S.reason[rs] = e.target.value; save(); renderWeek(); }
  });
  // hover a row in the sheet or the timeline: highlight both
  $('#c-gantt').addEventListener('mouseover', e => {
    const r = e.target.closest('[data-i]'); const i = r ? r.dataset.i : null;
    document.querySelectorAll('#c-gantt .r.hov').forEach(x => x.classList.remove('hov'));
    document.querySelectorAll('#c-gantt rect.rb[fill="#161615"]').forEach(x => x.setAttribute('fill', x.dataset.f));
    if (i == null) return;
    const row = $(`#c-gantt .r[data-i="${i}"]`), rb = $(`#c-gantt rect.rb[data-i="${i}"]`);
    if (row) row.classList.add('hov');
    if (rb) { rb.dataset.f = rb.getAttribute('fill'); rb.setAttribute('fill', '#161615'); }
  });
  $('#close').addEventListener('click', () => {
    const rows = WEEK.sound, n = rows.length, d = rows.filter(r => S.done[wid(r.task)]).length;
    const reasons = t('reasons').map(() => 0);
    for (const r of rows) { const id = wid(r.task); if (!S.done[id] && S.reason[id] != null && S.reason[id] !== '') reasons[+S.reason[id]]++; }
    if (n) S.history.push({ week: S.status, ppc: Math.round(d / n * 100), done: d, n, reasons });
    S.status += 7; save(); setView('weekly'); render();
  });
  $('#xlsx').addEventListener('click', exportXLSX);
  $('#print').addEventListener('click', () => { document.querySelectorAll('.view').forEach(v => { const k = v.dataset.view; if (RENDER[k] && k !== 'gantt' && k !== 'help') RENDER[k](); }); window.print(); });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (A && ['master', 'takt', 'lob'].includes(VIEW)) RENDER[VIEW](); }, 200); });
}

async function loadSample(kind) {
  kind = ['xml', 'csv', 'xlsx'].includes(kind) ? kind : 'xml';
  const name = `sample-en.${kind}`;
  try {
    const r = await fetch('/apps/lean-planner/samples/' + name); if (!r.ok) throw new Error(r.status);
    await load(new File([await r.blob()], name), true);
  } catch (e) { status('Could not load the sample: ' + e.message); }
}


/* ---------------- guided tour (first visit, skippable) and help ---------------- */
const TOUR = [
  { sel: null, title: 'Welcome to New Project', text: 'It turns the Gantt you already have into the Lean Construction and Last Planner set. What you see now is a <b>sample schedule</b> of an 8-storey residential tower, so you can try everything first.' },
  { sel: '#open', tab: 'home', title: 'Open your own schedule', text: 'Click <b>Open</b> or drop the file anywhere: MS Project XML, Excel or CSV. It is read in your browser; nothing is uploaded. Your schedule replaces the sample.' },
  { sel: '#c-gantt', view: 'gantt', title: 'Your Gantt, as you made it', text: 'The task sheet and the timeline, with summaries, milestones and links. Every other view is built from it, with no setup.' },
  { sel: '#side', title: 'The Lean views', text: '<b>Master</b>, phase <b>Pull</b> plan, <b>Takt</b> plan, line of <b>Balance</b>, six-week <b>Lookahead</b>, <b>Constraints</b> and the <b>Weekly</b> work plan. Click one to open it.' },
  { sel: '#insights', title: 'Lean insights', text: 'The numbers that matter: days saved with a takt plan, trades sharing a zone, crews waiting, constraints to release. Click a card to see where it comes from.' },
  { sel: '.rtabs', title: 'Tune the plan', text: 'The <b>Lean</b> tab sets the takt time, a buffer zone, the work week and which trades join the takt train. Every view updates at once.' },
  { sel: '.wk', tab: 'home', title: 'Plan week by week', text: 'Last Planner runs weekly. Pick the week here, release constraints, tick what was done, then <b>Close week</b> to record PPC and plan the next one.' },
  { sel: '#helpBtn', title: 'Questions?', text: 'Help explains how everything works, and you can take this tour again from there. Enjoy!' },
];
let TI = 0;
const visible = el => el && el.offsetParent !== null && el.getBoundingClientRect().width > 0;
function tourShow(i) {
  // skip steps whose target is hidden on this screen (e.g. insights on a phone)
  while (i < TOUR.length && TOUR[i].sel && !visible(document.querySelector(TOUR[i].sel)) && !TOUR[i].view && !TOUR[i].tab) i++;
  if (i >= TOUR.length) return tourEnd();
  TI = i; const st = TOUR[i];
  if (st.view && VIEW !== st.view) setView(st.view);
  if (st.tab) setTab(st.tab);
  const el = st.sel && document.querySelector(st.sel);
  if (st.sel && !visible(el)) return tourShow(i + 1);
  $('#tour').hidden = false;
  $('#tstep').textContent = `${i + 1} / ${TOUR.length}`; $('#ttitle').textContent = st.title; $('#ttext').innerHTML = st.text;
  $('#tback').hidden = i === 0; $('#tnext').textContent = i === TOUR.length - 1 ? 'Done' : 'Next';
  const spot = $('#spot'), tip = $('#tip'), vw = innerWidth, vh = innerHeight;
  if (!el) {
    spot.className = 'spot center';
    tip.style.left = Math.max(12, (vw - tip.offsetWidth) / 2) + 'px'; tip.style.top = Math.max(12, vh * .32) + 'px';
  } else {
    const r = el.getBoundingClientRect(), pad = 6;
    const R = { l: Math.max(4, r.left - pad), t: Math.max(4, r.top - pad), r: Math.min(vw - 4, r.right + pad), b: Math.min(vh - 4, r.bottom + pad) };
    spot.className = 'spot';
    Object.assign(spot.style, { left: R.l + 'px', top: R.t + 'px', width: (R.r - R.l) + 'px', height: (R.b - R.t) + 'px' });
    const tw = tip.offsetWidth, th = tip.offsetHeight; let x, y;
    if (vw - R.r > tw + 24) { x = R.r + 14; y = R.t; }                 // right of it
    else if (R.l > tw + 24) { x = R.l - tw - 14; y = R.t; }            // left of it
    else if (vh - R.b > th + 24) { x = R.l; y = R.b + 14; }            // below
    else { x = (vw - tw) / 2; y = Math.max(12, R.t - th - 14); }       // above
    tip.style.left = Math.min(vw - tw - 12, Math.max(12, x)) + 'px'; tip.style.top = Math.min(vh - th - 12, Math.max(12, y)) + 'px';
  }
  $('#tnext').focus();
}
function tourStart() { TI = 0; tourShow(0); }
function tourEnd() { $('#tour').hidden = true; try { localStorage.setItem('np:toured', '1'); } catch (e) {} }
function bindHelp() {
  $('#tnext').addEventListener('click', () => TI >= TOUR.length - 1 ? tourEnd() : tourShow(TI + 1));
  $('#tback').addEventListener('click', () => { let i = TI - 1; while (i > 0 && TOUR[i].sel && !visible(document.querySelector(TOUR[i].sel)) && !TOUR[i].view && !TOUR[i].tab) i--; tourShow(Math.max(0, i)); });
  $('#tskip').addEventListener('click', tourEnd);
  document.addEventListener('keydown', e => {
    if ($('#tour').hidden) return;
    if (e.key === 'Escape') tourEnd(); else if (e.key === 'ArrowRight') $('#tnext').click(); else if (e.key === 'ArrowLeft' && TI > 0) $('#tback').click();
  });
  window.addEventListener('resize', () => { if (!$('#tour').hidden) tourShow(TI); });
  $('#helpBtn').addEventListener('click', () => setView('help'));
  document.addEventListener('click', e => {
    if (e.target.closest('[data-tour]')) tourStart();
    if (e.target.closest('[data-open]')) $('#file').click();
  });
  $('#reset').addEventListener('click', () => {
    if (!A) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    S = null; analyse(true); render(); status('Progress reset for this schedule');
  });
}

bind(); bindHelp();
setView(location.hash.slice(1) || 'gantt');
loadSample(qs.get('sample')).then(() => {
  let seen = false; try { seen = !!localStorage.getItem('np:toured'); } catch (e) {}
  if (!seen && !qs.has('notour')) setTimeout(tourStart, 500);
});
window.__lp = { get A() { return A; }, get K() { return K; }, get S() { return S; }, get WEEK() { return WEEK; }, get CONS() { return CONS; }, setView };
})();
