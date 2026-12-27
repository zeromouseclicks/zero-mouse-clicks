/* New CAD app shell: ribbon, side bar, command line and status bar, wired to the plan-set tool on the page. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var body = document.body, hist = $('zsHist'), cmd = $('zsCmd'), file = $('file'), area = $('area'), pg = $('pgurl'), done = $('done');

  function say(html) {
    if (!hist) return;
    var p = document.createElement('p'); p.innerHTML = html; hist.appendChild(p);
    while (hist.children.length > 6) hist.removeChild(hist.firstChild);
  }
  function esc(t) { return String(t).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function state(t) { var el = $('zsState'); if (el) el.textContent = t; }
  function click(id) { var el = $(id); if (el && !el.hidden) { el.click(); return true; } return false; }
  function focus(el) { if (!el) return; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(function () { el.focus(); }, 250); }

  var actions = {
    open: function () { file && file.click(); },
    link: function (arg) {
      if (arg && pg) { pg.value = arg; click('pggo'); say('Looking for the floor plan on <b>' + esc(arg) + '</b>'); }
      else focus(pg);
    },
    area: function (arg) {
      if (arg && area) { area.value = arg; area.dispatchEvent(new Event('input', { bubbles: true })); say('Area set to <b>' + esc(arg) + '</b>'); }
      else focus(area);
    },
    run: function () { var b = $('send'); if (b) { b.click(); } },
    model: function () { setTab('model'); },
    sample: function () { if (window.ZMCLink) window.ZMCLink.sample(); },
    movein: function () { setTab('model'); if (window.ZMCMoveUI) window.ZMCMoveUI.edit(); },
    sheets: function () { if (!setTab('sheets')) say('Draw the plan set first: <b>open</b> a plan, then <b>run</b>.'); },
    pdf: function () { if (!setTab(noPdf ? 'sheets' : 'pdf')) say('Draw the plan set first: <b>open</b> a plan, then <b>run</b>.'); },
    '3d': function () { if (!setTab('3d')) say('The 3D view opens once the plan set is drawn.'); },
    xls: function () { if (!setTab('qty')) say('Quantities are ready once the plan set is drawn.'); },
    quote: function () { if (!setTab('quote')) say('Draw the plan set first, then check a quote against it.'); },
    help: function () { setTab('help'); },
    tour: function () { setTab('model'); if (tour) tour.start(); },
    contact: function () { body.classList.add('helpopen'); var c = $('contact'); if (c) c.scrollTop = 0; },
    grid: function () { body.classList.toggle('nogrid'); var g = $('zsGrid'); if (g) g.classList.toggle('on', !body.classList.contains('nogrid')); }
  };
  var alias = { o: 'open', l: 'link', a: 'area', r: 'run', go: 'run', plan: 'run', p: 'pdf', '3': '3d', q: 'quote', h: 'help', '?': 'help', g: 'grid', excel: 'xls', quantities: 'xls', qty: 'xls', s: 'sheets', m: 'model', move: 'movein', furniture: 'movein', example: 'sample', demo: 'sample' };

  document.querySelectorAll('[data-do]').forEach(function (b) {
    b.addEventListener('click', function () { var a = actions[b.getAttribute('data-do')]; if (a) a(); });
  });

  // views of the canvas: the model, every result of the plan set, and help
  var demo = document.querySelector('.demo'), tab = 'model', before = 'model', R = null, v3 = $('v3'), v3b = $('v3b');
  function vpBtn(t) { return document.querySelector('.zs-side [data-tab="' + t + '"]'); }
  function setTab(t) {
    var b = vpBtn(t);
    if (b && b.disabled) return false;
    if (t === tab) return true;
    if (tab === '3d' && v3 && !v3.hidden && $('v3x')) $('v3x').click();   // stop the 3D view when it is not on screen
    if (t !== 'help') before = t;
    tab = t;
    document.querySelectorAll('.zs-side [data-tab]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-tab') === t); x.setAttribute('aria-selected', x.getAttribute('data-tab') === t); });
    document.querySelectorAll('.zs-vp').forEach(function (v) { v.hidden = v.getAttribute('data-vp') !== t; });
    if (demo) demo.classList.toggle('vp-on', t !== 'model');
    if (t === 'pdf' && R && $('vpPdf').getAttribute('src') !== R.url) $('vpPdf').src = R.url;
    if (t === '3d' && v3 && v3.hidden && v3b && !v3b.hidden) v3b.click();
    if (t !== 'model' && demo && matchMedia('(max-width: 900px)').matches) demo.scrollIntoView({ block: 'start', behavior: 'smooth' });
    return true;
  }
  document.querySelectorAll('.zs-side [data-tab]').forEach(function (b) { b.addEventListener('click', function () { setTab(b.getAttribute('data-tab')); }); });
  document.querySelectorAll('.zs-side [data-view="grid"]').forEach(function (b) {
    b.addEventListener('click', function () { actions.grid(); b.classList.toggle('on', !body.classList.contains('nogrid')); });
  });
  var gb = document.querySelector('.zs-side [data-view="grid"]'); if (gb) gb.classList.add('on');

  // the 3D viewer and the quote check live in their views
  if (v3 && $('vp3d')) $('vp3d').appendChild(v3);
  if (v3b) v3b.addEventListener('click', function () { setTab('3d'); });
  if ($('vp3dGo') && v3b) $('vp3dGo').addEventListener('click', function () { v3b.click(); });
  var qk = $('qk'); if (qk && $('vpQuote')) $('vpQuote').appendChild(qk);

  // downloads from the views go through the panel's own buttons (they know how to save on an iPhone)
  document.querySelectorAll('[data-dl]').forEach(function (a) {
    a.addEventListener('click', function (e) { e.preventDefault(); click(a.getAttribute('data-dl') === 'xls' ? 'qtpl' : 'dl'); });
  });

  // a plan set is ready: fill every view
  function n2(v) { return v == null || !isFinite(v) ? '–' : Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function cap(t) { t = String(t || ''); return t.charAt(0) + t.slice(1).toLowerCase(); }
  function quantities(q) {
    var k = $('vpQk'), tb = $('vpQt'); if (!k || !tb) return;
    if (!q) { k.innerHTML = ''; tb.innerHTML = '<tbody><tr><td>No quantities for this plan.</td></tr></tbody>'; return; }
    if ($('vpQh') && q.height) $('vpQh').textContent = Number(q.height).toFixed(2);
    var K = [['Floor', q.floor, 'm²', 'net interior'], ['Ceilings', q.ceiling, 'm²', 'flat, assumed'], ['Walls', q.walls, 'm²', 'net of openings'],
             ['Skirting', q.skirting, 'm', 'less door widths'], ['Doors', q.doors, 'u', n2(q.door_area) + ' m²'], ['Windows', q.windows, 'u', n2(q.window_area) + ' m²']];
    if (q.exterior) K.push(['Balconies', q.exterior, 'm²', 'exterior floor']);
    k.innerHTML = K.map(function (x) { return '<div class="zs-kpi"><small>' + x[0] + '</small><b>' + (x[2] === 'u' ? x[1] : n2(x[1])) + '<em>' + (x[2] === 'u' ? '' : x[2]) + '</em></b><i>' + x[3] + '</i></div>'; }).join('');
    var h = '<thead><tr><th>Space</th><th>Floor m²</th><th>Ceiling m²</th><th>Perimeter m</th><th>Walls m²</th><th>Skirting m</th><th>Doors</th><th>Windows</th></tr></thead><tbody>';
    (q.rooms || []).forEach(function (r) {
      h += '<tr' + (r.exterior ? ' class="ext"' : '') + '><td>' + esc(cap(r.name)) + '</td><td>' + n2(r.floor) + '</td><td>' + n2(r.ceiling) + '</td><td>' + n2(r.perim) +
        '</td><td>' + n2(r.walls) + '</td><td>' + n2(r.skirting) + '</td><td>' + (r.doors || 0) + '</td><td>' + (r.windows || 0) + '</td></tr>';
    });
    h += '</tbody><tfoot><tr><td>Total interior</td><td>' + n2(q.floor) + '</td><td>' + n2(q.ceiling) + '</td><td></td><td>' + n2(q.walls) + '</td><td>' + n2(q.skirting) +
      '</td><td>' + (q.doors || 0) + '</td><td>' + (q.windows || 0) + '</td></tr></tfoot>';
    tb.innerHTML = h;
  }
  var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/', pdfjs = null, job = 0;
  function sheets(r) {
    var box = $('vpSheets'), note = $('vpSheetsNote'), my = ++job; if (!box) return;
    box.innerHTML = ''; note.hidden = true;
    var n = (r.summary && r.summary.sheets) || 6, cells = [];
    for (var i = 0; i < n; i++) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'zs-sheet';
      b.innerHTML = '<span class="pg wait"></span><span><b>Sheet ' + (i + 1) + '</b><em></em></span>';
      (function (p) { b.addEventListener('click', function () { openPage(p); }); })(i + 1);
      box.appendChild(b); cells.push(b);
    }
    if (r.sample && cells.length) cells[cells.length - 1].style.order = -1;   // the sample opens on its furnished plan
    $('vpSheetsMeta').textContent = n + ' sheets · A3';
    if (!pdfjs) pdfjs = import(PDFJS + 'pdf.min.mjs').then(function (L) { L.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return L; });
    pdfjs.then(function (L) { return r.pdf.arrayBuffer().then(function (buf) { return L.getDocument({ data: buf }).promise; }); }).then(function (doc) {
      var chain = Promise.resolve();
      for (var p = 1; p <= doc.numPages; p++) (function (p) {
        chain = chain.then(function () {
          if (my !== job) return;
          return doc.getPage(p).then(function (page) {
            var cell = cells[p - 1]; if (!cell) { cell = cells[0].cloneNode(true); box.appendChild(cell); cells.push(cell); }
            var vp1 = page.getViewport({ scale: 1 }), sc = Math.min(3, (noPdf ? 1800 : 1100) / vp1.width), vp = page.getViewport({ scale: sc });
            var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            var pg = cell.querySelector('.pg'); pg.style.aspectRatio = vp.width + '/' + vp.height;
            return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
              pg.classList.remove('wait'); pg.innerHTML = ''; pg.appendChild(c);
              return page.getTextContent().then(function (tc) {      // the sheet number and title printed in the title block
                // the title block prints the sheet number in the largest type on the page (the cover's index lists them all, small)
                var best = null;
                tc.items.forEach(function (x) { if (/^[A-Z]{1,2}-\d{3}$/.test(String(x.str).trim()) && (!best || (x.height || 0) > (best.height || 0))) best = x; });
                if (best) cell.querySelector('b').textContent = String(best.str).trim();
              });
            });
          });
        });
      })(p);
      return chain;
    }).catch(function () {
      if (my !== job) return;
      cells.forEach(function (c) { c.querySelector('.pg').classList.remove('wait'); });
      note.hidden = false; note.innerHTML = 'The sheet previews could not load here (they need a connection to cdn.jsdelivr.net). Open <b>PDF</b> to see every sheet.';
    });
  }
  // phones do not show a PDF inside a page (Android shows nothing, iPhone only the first sheet): there the sheet opens large, to slide and pinch
  var noPdf = navigator.pdfViewerEnabled === false || matchMedia('(pointer: coarse) and (max-width: 900px)').matches;
  if (noPdf && vpBtn('pdf')) vpBtn('pdf').hidden = true;
  function bigSheet(cell) {
    var c = cell && cell.querySelector('canvas'); if (!c) return;
    var o = document.createElement('div'), x = document.createElement('button'), im = document.createElement('img');
    o.className = 'zs-big'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', cell.querySelector('b').textContent);
    x.type = 'button'; x.className = 'zs-btn'; x.textContent = 'Close';
    im.alt = 'Sheet ' + cell.querySelector('b').textContent; im.src = c.toDataURL('image/png');
    function shut() { o.remove(); document.removeEventListener('keydown', key); cell.focus(); }
    function key(e) { if (e.key === 'Escape') shut(); }
    x.addEventListener('click', shut); document.addEventListener('keydown', key);
    o.appendChild(im); o.appendChild(x); document.body.appendChild(o); x.focus();
  }
  function openPage(p) {
    if (!R) return;
    if (noPdf) return bigSheet(document.querySelectorAll('#vpSheets .zs-sheet')[p - 1]);
    setTab('pdf'); var f = $('vpPdf'), u = R.url + '#page=' + p + '&view=Fit';
    f.src = 'about:blank'; setTimeout(function () { f.src = u; }, 30);
  }
  document.addEventListener('zmc:result', function (e) {
    R = e.detail; if (!R) return;
    var fe = $('zsFile'); if (fe && /Untitled/.test(fe.textContent)) fe.innerHTML = '<b>' + esc(R.name.replace(/_plan-set\.pdf$/, '')) + '</b> &middot; plan set ready';
    $('vpPdfMeta').textContent = R.name + ' · ' + Math.max(1, Math.round(R.pdf.size / 1024)) + ' KB';
    $('vpPdfNew').href = R.url; $('vpPdf').removeAttribute('src');
    sheets(R); quantities(R.summary && R.summary.q);
    // the panel reveals the result after a short animation: open the sheets as soon as the outputs light up
    var tries = 0;
    (function show() { outputs(); if (!setTab('sheets') && ++tries < 40) setTimeout(show, 100); })();
  });
  document.addEventListener('zmc:reset', function () {
    R = null; job++; setTab('model');
    if ($('vpPdf')) $('vpPdf').removeAttribute('src');
    setTimeout(outputs, 0);
  });
  if ($('zsGrid')) $('zsGrid').addEventListener('click', function () { actions.grid(); if (gb) gb.classList.toggle('on', !body.classList.contains('nogrid')); });

  // command line
  var F = $('zsCmdF');
  if (F) F.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = cmd.value.trim(); if (!t) { actions.run(); return; }
    var m = t.match(/^(\S+)\s*(.*)$/), k = m[1].toLowerCase(), arg = m[2];
    if (/^https?:\/\//i.test(t)) { k = 'link'; arg = t; }
    k = alias[k] || k;
    say('<b>Command:</b> ' + esc(t));
    if (actions[k]) actions[k](arg); else say('Unknown command. Try <b>open</b>, <b>sample</b>, <b>link</b>, <b>area 55</b>, <b>run</b>, <b>pdf</b>, <b>3d</b>, <b>quote</b> or <b>help</b>.');
    cmd.value = '';
  });
  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); actions.open(); return; }
    if (e.key === 'Escape') { body.classList.remove('helpopen'); if (location.hash === '#contact') history.replaceState(null, '', location.pathname + location.search); }
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 && cmd && matchMedia('(min-width: 901px)').matches) cmd.focus();
  });

  // drop a plan anywhere on the workspace
  var depth = 0;
  window.addEventListener('dragenter', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { depth++; body.classList.add('dragging'); } });
  window.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) body.classList.remove('dragging'); });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) {
    depth = 0; body.classList.remove('dragging');
    var t = e.target, inForm = t && t.closest && t.closest('#drop, #qdrop, #catt, .qk, #contact');
    if (inForm || !e.dataTransfer || !e.dataTransfer.files.length || !file) return;
    var f = e.dataTransfer.files[0];
    if (!/^image\//.test(f.type)) { say('That is not an image. New CAD reads JPG, PNG or WEBP floor plans.'); return; }
    try { var dt = new DataTransfer(); dt.items.add(f); file.files = dt.files; file.dispatchEvent(new Event('change', { bubbles: true })); } catch (x) {}
  });

  // the file name in the title bar
  if (file) file.addEventListener('change', function () {
    var f = file.files && file.files[0]; if (!f) return;
    var el = $('zsFile'); if (el) el.innerHTML = '<b>' + esc(f.name) + '</b> &middot; ' + Math.max(1, Math.round(f.size / 1024)) + ' KB';
    say('Opened <b>' + esc(f.name) + '</b>. Type the area if you know it, then <b>run</b>.'); state('Plan loaded');
  });

  // echo what the tool says into the command line, and light up the outputs when the set is ready
  var msg = $('msg'), last = '';
  if (msg && window.MutationObserver) new MutationObserver(function () {
    var t = msg.textContent.trim(); if (t && t !== last) { last = t; say(esc(t)); }
  }).observe(msg, { childList: true, characterData: true, subtree: true });
  var wl = $('wl'), lastStep = '';
  if (wl && window.MutationObserver) new MutationObserver(function () {
    var li = wl.querySelector('li.on') || wl.querySelector('li:last-child'), b = li && li.querySelector('b'); var t = b ? b.textContent.trim() : '';
    if (t && t !== lastStep) { lastStep = t; say('&gt; ' + esc(t)); state('Drawing…'); }
  }).observe(wl, { childList: true, subtree: true, characterData: true });
  var wasReady = false;
  function outputs() {
    var ready = done && !done.hidden;
    document.querySelectorAll('.zs-ribbon [data-out], .zs-side [data-out]').forEach(function (b) {
      b.disabled = !ready;
      if (b.getAttribute('data-do') === '3d' || b.getAttribute('data-tab') === '3d') b.disabled = !ready || !$('v3b') || $('v3b').hidden;
    });
    if (ready && !wasReady) { state('Plan set ready'); say('Plan set ready: see it in <b>sheets</b>, <b>pdf</b>, <b>3d</b>, <b>quantities</b> and <b>quote</b>, on the left.'); }
    if (!ready && wasReady) { state('Ready'); setTab('model'); }
    wasReady = ready;
  }
  if (done && window.MutationObserver) {
    new MutationObserver(outputs).observe(done, { attributes: true, attributeFilter: ['hidden'] });
    var v3b = $('v3b'); if (v3b) new MutationObserver(outputs).observe(v3b, { attributes: true, attributeFilter: ['hidden'] });
  }

  document.querySelectorAll('input[name="unit"]').forEach(function (r) {
    r.addEventListener('change', function () { var u = $('zsUnit'); if (u) u.textContent = r.value === 'sqft' ? 'ft' : 'm'; });
  });

  // the move-in: open it from the 3D view, and look at the plan as it was read
  var rb = $('mvRead'), rt = document.documentElement;
  function asRead(on) { rt.classList.toggle('asread', on); if (rb) rb.setAttribute('aria-pressed', on); }
  if (rb) rb.addEventListener('click', function () { asRead(!rt.classList.contains('asread')); });
  document.addEventListener('zmc:result', function (e) { if (rb) rb.hidden = !!(e.detail && e.detail.sample); asRead(false); });
  document.addEventListener('zmc:reset', function () { if (rb) rb.hidden = true; asRead(false); });

  // help sheet: a close button, and links that used to jump to #contact open it
  var c = $('contact');
  if (c && !c.querySelector('.zs-x')) {
    var x = document.createElement('button'); x.type = 'button'; x.className = 'zs-x'; x.textContent = 'Close ✕';
    x.addEventListener('click', function () { body.classList.remove('helpopen'); if (location.hash === '#contact') history.replaceState(null, '', location.pathname + location.search); });
    c.insertBefore(x, c.firstChild);
  }
  document.querySelectorAll('a[href="#contact"]').forEach(function (a) { a.addEventListener('click', function () { body.classList.add('helpopen'); }); });
  if (location.hash === '#contact') body.classList.add('helpopen');

  // help: the ? button, and the guided tour (once per browser, skippable, again from Help)
  if ($('helpBtn')) $('helpBtn').addEventListener('click', function () { setTab(tab === 'help' ? before : 'help'); });
  document.querySelectorAll('[data-close-help]').forEach(function (b) { b.addEventListener('click', function () { setTab(before); }); });
  document.querySelectorAll('[data-tour]').forEach(function (b) { b.addEventListener('click', function () { setTab('model'); if (tour) tour.start(); }); });
  var wide = function () { return matchMedia('(min-width: 901px)').matches; };
  var tour = window.ZSTour && window.ZSTour({ key: 'cad:toured', steps: [
    { title: 'Welcome to New CAD', before: function () { setTab('model'); },
      text: 'It turns the floor plan of a brochure or a listing into a plan set: <b>sheets</b>, a <b>PDF</b>, a <b>3D</b> model, <b>quantities</b> and a <b>quote check</b>. And it checks if your things get in. It all runs in your browser; nothing is uploaded.' },
    { sel: '#drop', title: 'Open a floor plan', text: 'Drop a JPG or PNG here, click to pick one, or drag it anywhere on the window. A straight phone photo of a brochure works too.' },
    { sel: '#smp', title: 'Just looking?', text: 'Open the sample: a two-bedroom brochure with its sheets, 3D, quantities and move-in, in one click.' },
    { sel: '#pg', title: 'No image at hand?', text: 'Paste the link of the project or listing page, and New CAD finds the floor plans on it.' },
    { sel: '#area', title: 'The area, if you know it', text: 'Optional. If the plan prints dimensions or the area, New CAD reads them.' },
    { sel: '#send', title: 'Draw the plan set', text: 'One button. It takes about a minute the first time, while the small models load in your browser.' },
    { sel: '#zsViews', title: 'Every result, right here', text: '<b>Move-in</b> plays the move, piece by piece, and says what does not get in. When the set is ready, open <b>Sheets</b>, <b>PDF</b>, <b>3D</b>, <b>Quantities</b> and <b>Quote</b> here. Each one also downloads.' },
    { sel: '#mvEdit', title: 'Will your things get in?', text: 'This is a sample home. Give the sizes of your own furniture and appliances, and every piece is followed from the hall to its place.' },
    { sel: '.zs-ribbon', title: 'The ribbon', text: 'The same steps as buttons: open, scale, draw, then the outputs.' },
    { sel: '.zs-cmd', title: 'Prefer the keyboard?', text: 'Just type: <b>open</b>, <b>sample</b>, <b>area 55</b>, <b>run</b>, <b>sheets</b>, <b>pdf</b>, <b>3d</b>, <b>quote</b>, <b>help</b>. Ctrl+O opens a plan.' },
    { sel: '#helpBtn', title: 'Questions?', text: 'Help answers the common questions, and you can take this tour again from there.' }
  ] });
  // first visit: start the tour, unless the page was opened to draw a plan straight away (a link from an AI chat)
  if (tour && !/[?&](plan|page|sample)\b/.test(location.search) && location.hash !== '#contact') tour.auto(700);
})();
