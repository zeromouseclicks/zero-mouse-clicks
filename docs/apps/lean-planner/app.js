/* Gantt -> Last Planner: the page. Logic lives in lean.js (window.Lean). */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const L = window.Lean;

/* ---------------- words ---------------- */
const I = {
  en: {
    nav_apps: 'Apps', nav_ai: 'AI chats', home: 'Home', kicker: '04 · Lean construction · in development',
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
    nothing_ready: 'Nothing is ready this week: release the constraints in the log above.', none_blocked: 'All tasks of the week are ready.',
    reasons: ['Prerequisite work', 'Information / design', 'Materials', 'Labour', 'Equipment', 'Weather', 'Space / access', 'Changed priorities', 'Under-estimated', 'Other'],
    dow: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    e_mpp: 'An .mpp file is MS Project\'s closed binary format and cannot be read in a browser. In Project: File › Save As › XML format (*.xml), then drop that file here.',
    e_xls: 'Old .xls files are not supported: save the sheet as .xlsx or .csv and drop it again.',
    e_columns: 'We could not find the task and date columns. Use headers such as Name, Start, Finish, Duration, Predecessors (or Nombre, Comienzo, Fin, Duración, Predecesoras).',
    e_dates: 'The tasks have no dates we can read. Add Start and Finish columns (or Start and Duration).', e_other: 'We could not read this file: {0}',
    pull_need: 'needs {0}', phase_end: 'End of {0}', pull_w: 'wk −{0}', pull_ms: 'milestone',
    sh: ['Master plan', 'Milestones', 'Takt plan', 'Takt crews', 'Lookahead', 'Constraint log', 'Weekly plan', 'PPC history'],
    yes: 'yes', no: 'no',
  },
  es: {
    nav_apps: 'Apps', nav_ai: 'Chats de IA', home: 'Inicio', kicker: '04 · Lean construction · en desarrollo',
    h1: 'Suelta tu Gantt.<br><em>Recibe todo el set de Last Planner.</em>',
    lead: 'La programación de MS Project o Excel que ya tienes se convierte en programa maestro, plan de fase (pull), plan takt, línea de balance, lookahead de seis semanas con su registro de restricciones y plan semanal con PPC. Sin volver a digitar nada.',
    drop: 'Suelta aquí tu programación', drop_types: 'MS Project .xml · Excel .xlsx · .csv', private: 'Se lee en tu navegador. No se sube nada.',
    samples: 'Archivos de ejemplo:', reading: 'Leyendo…', sample_name: 'Ejemplo: torre residencial de 8 pisos',
    meta: '{0} tareas · {1} → {2} · {3}',
    t_master: 'Maestro', t_pull: 'Fases (pull)', t_takt: 'Takt', t_lob: 'Línea de balance', t_look: 'Intermedio', t_week: 'Semanal',
    x_xlsx: 'Excel ↓', x_print: 'PDF ↓',
    h_master: 'Programa maestro', w_master: 'Solo fases e hitos: el plan en el que todos están de acuerdo, con el tren takt propuesto dibujado encima.',
    h_pull: 'Plan de fase (pull)', w_pull: 'Se lee de derecha a izquierda, como en una sesión pull: desde el hito de la fase hacia el inicio, cada nota es una entrega que otro oficio necesita.',
    phase: 'Fase',
    h_takt: 'Plan takt', w_takt: 'El trabajo repetitivo por zonas, a un solo ritmo. Cada oficio tiene una zona por takt y avanza: ningún oficio espera, dos oficios nunca comparten zona.',
    takt_time: 'Tiempo takt', buffer: 'Una zona vacía entre oficios', workdays: 'Semana laboral', wd5: 'Lun–Vie', wd6: 'Lun–Sáb',
    h_lob: 'Línea de balance', w_lob: 'Cada línea es un oficio subiendo por el edificio. Tu Gantt es la línea continua; el plan takt, la punteada. Líneas que se tocan son dos oficios en una misma zona; líneas que se abren son cuadrillas esperando.',
    show_takt: 'Mostrar plan takt',
    h_look: 'Programa intermedio (lookahead) de seis semanas y restricciones', w_look: 'Todo lo que viene en las próximas seis semanas, con las restricciones que encontramos en la misma programación. Libera una restricción cuando se resuelva: la tarea queda lista y puede entrar al plan semanal.',
    status: 'Semana del', h_log: 'Registro de restricciones',
    h_week: 'Plan semanal', w_week: 'Solo se comprometen tareas listas. El viernes marca lo cumplido: el PPC mide qué tan confiables fueron las promesas, no cuánto se construyó, y cada incumplimiento necesita su causa.',
    close_week: 'Cerrar la semana y planear la siguiente →', h_blocked: 'No comprometidas: restricciones abiertas', h_how: 'Cómo lee tu Gantt',
    how1: 'Las <b>zonas</b> salen del nombre de la tarea o de su fila resumen: «Piso 3», «Nivel 2», «Floor 3», «Zona B», «Torre 1», «P3»…',
    how2: 'El <b>oficio</b> es el nombre de la tarea sin la zona, o su fila resumen («Mampostería › Piso 3»). Un oficio que se repite en tres o más zonas entra al tren takt.',
    how3: 'Las <b>restricciones</b> salen de la programación: predecesoras sin terminar, primera ejecución de cada oficio, materiales de largo plazo de entrega, cuadrillas que deben crecer para sostener el takt y oficios que comparten zona.',
    how4: '<b>MS Project .mpp</b> es un formato cerrado: en Project usa <i>Archivo › Guardar como › XML</i>. Desde Excel sirve cualquier hoja con columnas de nombre, comienzo y fin (o duración).',
    k_tasks: 'tareas leídas de tu Gantt', k_grid: 'zonas × oficios repetitivos', k_takt: 'días hábiles menos en el trabajo repetitivo con takt de {0} días',
    k_takt_neg: 'días hábiles más con takt de {0} días (prueba un takt más corto)',
    k_clash: 'veces que dos oficios comparten zona en tu Gantt', k_idle: 'días de cuadrilla esperando entre zonas', k_cons: 'restricciones por liberar en las próximas 6 semanas',
    k_ready: 'tareas listas para comprometer esta semana',
    d: 'd', wd: 'días hábiles', today: 'semana', start: 'Comienzo', finish: 'Fin', days: 'Días', milestones: 'Hitos',
    takt_train: 'Tren takt (propuesto)', gantt: 'Gantt', takt: 'Takt',
    orig_rep: 'Trabajo repetitivo en tu Gantt', takt_rep: 'Con takt', finish_cmp: 'La última zona termina', periods: '{0} takts de {1} d',
    crews_h: ['Oficio', 'Trabajo por zona (prom. / máx.)', '¿Cabe en el takt?', 'Tamaño de cuadrilla', 'Días de espera en tu Gantt'],
    fits: 'sí, sobran {0} d', grow: 'crecer ×{0}', same: 'la misma',
    no_rep: 'No encontramos trabajo que se repita por zonas. Nombra las tareas por ubicación («Mampostería – Piso 3») o agrúpalas bajo una fila resumen por piso o zona, y aquí aparecen el plan takt y la línea de balance.',
    zone: 'Zona', trade: 'Oficio', task: 'Tarea', cons: 'Restricciones', state: 'Estado', ready: 'lista', blocked: 'restringida', resp: 'Responsable', due: 'Fecha límite', released: 'Liberada', type: 'Tipo', what: 'Qué tiene que pasar',
    c_prereq: 'Prerrequisito', c_design: 'Información', c_material: 'Materiales', c_labor: 'Mano de obra', c_space: 'Espacio',
    cd_prereq: 'Terminar antes: {0}', cd_design: 'Primera ejecución del oficio: acordar método, muestra y planos de taller',
    cd_material: 'Pedir material de largo plazo de entrega (unas 3 semanas antes)', cd_labor: 'Cuadrilla ×{0} para sostener un takt de {1} días',
    cd_space: 'Comparte zona con {0} durante {1} d: resecuenciar o partir la zona',
    l_window: 'tareas en la ventana', l_open: 'restricciones abiertas', l_late: 'vencidas', l_ready: 'listas',
    week_of: 'Semana del {0}', done: 'Cumplida', reason: 'Causa si no se cumplió', ppc: 'PPC de la semana', ppc_of: '{0} de {1} compromisos',
    pareto: 'Causas de incumplimiento', hist: 'PPC por semana', no_reasons: 'Aún no hay incumplimientos registrados.', no_hist: 'Cierra una semana para empezar el histórico.',
    nothing_ready: 'Nada está listo esta semana: libera las restricciones del registro de arriba.', none_blocked: 'Todas las tareas de la semana están listas.',
    reasons: ['Trabajo previo', 'Información / diseño', 'Materiales', 'Mano de obra', 'Equipos', 'Clima', 'Espacio / acceso', 'Cambio de prioridades', 'Mala estimación', 'Otra'],
    dow: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
    e_mpp: 'Un archivo .mpp es el formato binario cerrado de MS Project y no se puede leer en el navegador. En Project: Archivo › Guardar como › Formato XML (*.xml), y suelta aquí ese archivo.',
    e_xls: 'Los .xls antiguos no se admiten: guarda la hoja como .xlsx o .csv y suéltala de nuevo.',
    e_columns: 'No encontramos las columnas de tarea y fechas. Usa encabezados como Nombre, Comienzo, Fin, Duración, Predecesoras (o Name, Start, Finish, Duration, Predecessors).',
    e_dates: 'Las tareas no tienen fechas legibles. Agrega columnas de Comienzo y Fin (o Comienzo y Duración).', e_other: 'No pudimos leer este archivo: {0}',
    pull_need: 'necesita {0}', phase_end: 'Fin de {0}', pull_w: 'sem −{0}', pull_ms: 'hito',
    sh: ['Programa maestro', 'Hitos', 'Plan takt', 'Cuadrillas takt', 'Intermedio', 'Restricciones', 'Plan semanal', 'Histórico PPC'],
    yes: 'sí', no: 'no',
  }
};
const qs = new URLSearchParams(location.search);
let LANG = qs.get('lang') || localStorage.getItem('lp:lang') || ((navigator.language || 'en').toLowerCase().startsWith('es') ? 'es' : 'en');
if (!I[LANG]) LANG = 'en';
const t = (k, ...a) => { let s = I[LANG][k]; if (s == null) s = I.en[k]; if (s == null) return k; if (typeof s !== 'string') return s; a.forEach((v, i) => { s = s.split('{' + i + '}').join(v); }); return s; };
const fmt = (dn, o) => new Intl.DateTimeFormat(LANG === 'es' ? 'es' : 'en', Object.assign({ day: 'numeric', month: 'short', timeZone: 'UTC' }, o)).format(L.toDate(dn));
const fmtY = dn => fmt(dn, { year: 'numeric' });
const num = (x, d) => new Intl.NumberFormat(LANG, { maximumFractionDigits: d == null ? 1 : d }).format(x);

function applyLang() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i]').forEach(el => {
    const v = t(el.dataset.i);
    if (el.hasAttribute('data-html') || /<[a-z]/i.test(v)) el.innerHTML = v; else el.textContent = v;
  });
  document.querySelectorAll('[data-lang]').forEach(a => {
    if (a.dataset.lang === LANG) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    a.style.background = a.dataset.lang === LANG ? '#1c1c1a' : ''; a.style.color = a.dataset.lang === LANG ? 'var(--fg)' : '';
  });
  for (const k of ['xml', 'xlsx', 'csv']) { const a = $('#s-' + k); a.href = `samples/sample-${k === 'xlsx' && LANG === 'en' ? 'en' : LANG}.${k}`; }
}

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
    released: {}, resp: {}, done: {}, reason: {}, history: [], status: null, T: null, buffer: false, excluded: null, wd: 5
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
  const drop = $('#drop'); drop.classList.add('busy'); $('#err').hidden = true;
  try {
    IS_SAMPLE = !!sample; FILE = file.name;
    RAW = await L.readFile(file);
    analyse(true);
    $('#loaded').hidden = false;
    $('#loaded-name').textContent = sample ? t('sample_name') : file.name;
    showAll(true);
  } catch (e) {
    const m = String(e && e.message || e);
    const map = { mpp: 'e_mpp', xls: 'e_xls', columns: 'e_columns', dates: 'e_dates' };
    $('#err').textContent = map[m] ? t(map[m]) : t('e_other', m);
    $('#err').hidden = false; console.error(e);
    if (!A) showAll(false);
  } finally { drop.classList.remove('busy'); }
}
function analyse(fresh) {
  const wd = S && !fresh ? S.wd : null;
  A = L.analyse(RAW, { workdays: wd === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5] });
  if (fresh) {
    initState();
    if (S.wd === 6) A = L.analyse(RAW, { workdays: [1, 2, 3, 4, 5, 6] });
  }
}
function showAll(on) { for (const id of ['kpis', 'tabs']) $('#' + id).hidden = !on; document.querySelectorAll('.sec').forEach(s => { if (!s.classList.contains('how')) s.hidden = !on; }); if (on) render(); }

/* ---------------- render ---------------- */
function compute() {
  const inc = included();
  K = inc.size ? L.takt(A, S.T, inc, S.buffer ? 1 : 0) : null;
  CONS = L.constraints(A, S.status, 6, K ? S.T : null);
  WEEK = L.weekPlan(A, S.status, CONS, S.released);
}
function render() {
  compute();
  $('#loaded-meta').textContent = t('meta', A.leaves.length, fmtY(A.start), fmtY(A.finish), A.source === 'table' ? (FILE.split('.').pop() || '').toUpperCase() : A.source);
  renderKpis(); renderMaster(); renderPull(); renderTakt(); renderLob(); renderLook(); renderWeek();
}

function renderKpis() {
  const idle = A.trades.filter(tr => included().has(tr.key)).reduce((s, tr) => s + tr.idle, 0);
  const open = CONS.list.filter(c => !isReleased(c)).length;
  const k = [
    ['', A.leaves.length, t('k_tasks')],
    ['', `${A.zones.length}<small> × </small>${A.trades.length}`, t('k_grid')],
    K ? [K.gain >= 0 ? 'good' : 'bad', (K.gain >= 0 ? '−' : '+') + Math.abs(K.gain) + '<small> d</small>', K.gain >= 0 ? t('k_takt', S.T) : t('k_takt_neg', S.T)] : ['', '—', t('k_takt', '—')],
    [A.clashes.length ? 'bad' : 'good', A.clashes.length, t('k_clash')],
    [idle ? 'bad' : 'good', idle + '<small> d</small>', t('k_idle')],
    ['', `${WEEK.sound.length}<small> / ${open}</small>`, t('k_ready') + ' / ' + t('k_cons')],
  ];
  $('#kpis').innerHTML = k.map((x, i) => `<div class="kpi ${x[0]}" style="animation-delay:${i * 60}ms"><b>${x[1]}</b><span>${esc(x[2])}</span></div>`).join('');
}

function width(el) { return Math.max(680, Math.floor(el.clientWidth - 26)); }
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
  a.download = (FILE.replace(/\.[^.]+$/, '') || 'schedule') + '-last-planner.xlsx'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- events ---------------- */
function bind() {
  const drop = $('#drop'), inp = $('#file');
  drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  inp.addEventListener('change', () => { if (inp.files[0]) load(inp.files[0]); inp.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => { e.preventDefault(); if (ev === 'drop' || e.target === document.documentElement) drop.classList.remove('over'); }));
  document.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) load(f); });
  $('#T').addEventListener('input', e => { S.T = +e.target.value; save(); render(); });
  $('#buf').addEventListener('change', e => { S.buffer = e.target.checked; save(); render(); });
  $('#wd').addEventListener('change', e => { S.wd = +e.target.value; analyse(false); S.T = L.defaultTakt(A, included()); save(); render(); });
  $('#trades').addEventListener('click', e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const k = b.dataset.k; S.excluded = S.excluded.includes(k) ? S.excluded.filter(x => x !== k) : S.excluded.concat(k); save(); render();
  });
  $('#showTakt').addEventListener('change', renderLob);
  $('#phase').addEventListener('change', renderPull);
  const setStatus = d => { if (d == null || isNaN(d)) return; S.status = L.mondayOf(d); save(); render(); };
  $('#status').addEventListener('change', e => setStatus(L.parseDay(e.target.value)));
  $('#prevW').addEventListener('click', () => setStatus(S.status - 7));
  $('#nextW').addEventListener('click', () => setStatus(S.status + 7));
  $('#lookahead').addEventListener('change', e => {
    const r = e.target.dataset.rel; if (r) { S.released[r] = e.target.checked; save(); compute(); renderKpis(); renderLook(); renderWeek(); }
    const p = e.target.dataset.resp; if (p) { S.resp[p] = e.target.value; save(); }
  });
  $('#weekly').addEventListener('change', e => {
    const d = e.target.dataset.done; if (d) { S.done[d] = e.target.checked; if (e.target.checked) delete S.reason[d]; save(); renderWeek(); }
    const r = e.target.dataset.reason; if (r) { S.reason[r] = e.target.value; save(); renderWeek(); }
  });
  $('#close').addEventListener('click', () => {
    const rows = WEEK.sound, n = rows.length, d = rows.filter(r => S.done[wid(r.task)]).length;
    const reasons = t('reasons').map(() => 0);
    for (const r of rows) { const id = wid(r.task); if (!S.done[id] && S.reason[id] != null && S.reason[id] !== '') reasons[+S.reason[id]]++; }
    if (n) S.history.push({ week: S.status, ppc: Math.round(d / n * 100), done: d, n, reasons });
    S.status += 7; save(); render();
    document.getElementById('weekly').scrollIntoView({ behavior: 'smooth' });
  });
  $('#xlsx').addEventListener('click', exportXLSX);
  $('#print').addEventListener('click', () => window.print());
  document.querySelectorAll('[data-lang]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault(); LANG = a.dataset.lang; localStorage.setItem('lp:lang', LANG);
    history.replaceState(null, '', '?lang=' + LANG + location.hash); applyLang();
    if (IS_SAMPLE) loadSample(); else if (A) render();
  }));
  // highlight the section in view
  const tabs = [...document.querySelectorAll('#tabs a')];
  const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) tabs.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + en.target.id)); }), { rootMargin: '-40% 0px -55% 0px' });
  document.querySelectorAll('.sec[id]').forEach(s => io.observe(s));
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (A) { renderMaster(); renderTakt(); renderLob(); } }, 200); });
}

async function loadSample() {
  const kind = ['xml', 'csv', 'xlsx'].includes(qs.get('sample')) ? qs.get('sample') : 'xml';
  const name = `sample-${LANG}.${kind}`;
  try {
    const r = await fetch('samples/' + name); if (!r.ok) throw new Error(r.status);
    await load(new File([await r.blob()], name), true);
  } catch (e) { showAll(false); }
}

applyLang(); bind(); showAll(false); loadSample();
window.__lp = { get A() { return A; }, get K() { return K; }, get S() { return S; }, get WEEK() { return WEEK; }, get CONS() { return CONS; } };
})();
