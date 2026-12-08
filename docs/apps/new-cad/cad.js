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
    pdf: function () { if (!click('dl')) say('Draw the plan set first: <b>open</b> a plan, then <b>run</b>.'); },
    '3d': function () { if (!click('v3b')) say('The 3D view opens once the plan set is drawn.'); },
    xls: function () { if (!click('qtpl')) say('Quantities are ready once the plan set is drawn.'); },
    quote: function () { var q = $('qfile'); if (done && !done.hidden && q) q.click(); else say('Draw the plan set first, then check a quote against it.'); },
    help: function () { body.classList.add('helpopen'); var c = $('contact'); if (c) c.scrollTop = 0; },
    grid: function () { body.classList.toggle('nogrid'); var g = $('zsGrid'); if (g) g.classList.toggle('on', !body.classList.contains('nogrid')); }
  };
  var alias = { o: 'open', l: 'link', a: 'area', r: 'run', go: 'run', plan: 'run', p: 'pdf', '3': '3d', q: 'quote', h: 'help', '?': 'help', g: 'grid', excel: 'xls', quantities: 'xls' };

  document.querySelectorAll('.zs-ribbon [data-do]').forEach(function (b) {
    b.addEventListener('click', function () { var a = actions[b.getAttribute('data-do')]; if (a) a(); });
  });

  // side bar: views of the canvas
  var steps = document.querySelectorAll('#steps .step');
  document.querySelectorAll('.zs-side [data-view]').forEach(function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-view');
      if (v === 'grid') { actions.grid(); b.classList.toggle('on', !body.classList.contains('nogrid')); return; }
      document.querySelectorAll('.zs-side [data-view]:not([data-view="grid"])').forEach(function (x) { x.classList.toggle('on', x === b); });
      var s = v === 'sheets' ? steps[3] : steps[1]; if (s) s.click();
    });
  });
  var gb = document.querySelector('.zs-side [data-view="grid"]'); if (gb) gb.classList.add('on');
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
    if (actions[k]) actions[k](arg); else say('Unknown command. Try <b>open</b>, <b>link</b>, <b>area 55</b>, <b>run</b>, <b>pdf</b>, <b>3d</b>, <b>quote</b> or <b>help</b>.');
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
    var li = wl.querySelector('li:last-child'); var t = li ? li.textContent.trim() : '';
    if (t && t !== lastStep) { lastStep = t; say('&gt; ' + esc(t)); state('Drawing…'); }
  }).observe(wl, { childList: true, subtree: true, characterData: true });
  var wasReady = false;
  function outputs() {
    var ready = done && !done.hidden;
    document.querySelectorAll('.zs-ribbon [data-out]').forEach(function (b) {
      b.disabled = !ready;
      if (b.getAttribute('data-do') === '3d') b.disabled = !ready || !$('v3b') || $('v3b').hidden;
    });
    if (ready && !wasReady) { state('Plan set ready'); say('Plan set ready: <b>pdf</b> to download, <b>3d</b> to walk through, <b>quote</b> to check a quote.'); }
    if (!ready && wasReady) state('Ready');
    wasReady = ready;
  }
  if (done && window.MutationObserver) {
    new MutationObserver(outputs).observe(done, { attributes: true, attributeFilter: ['hidden'] });
    var v3b = $('v3b'); if (v3b) new MutationObserver(outputs).observe(v3b, { attributes: true, attributeFilter: ['hidden'] });
  }

  // coordinates under the cursor, in metres of the sample plan (9.02 x 7.22 m)
  var stage = $('stage'), xy = $('zsXY');
  if (stage && xy) stage.addEventListener('mousemove', function (e) {
    var r = stage.getBoundingClientRect();
    var x = (e.clientX - r.left) / r.width * 10.4, y = (1 - (e.clientY - r.top) / r.height) * 9.6;
    xy.textContent = 'X ' + x.toFixed(2) + '  Y ' + y.toFixed(2) + ' m';
  });
  document.querySelectorAll('input[name="unit"]').forEach(function (r) {
    r.addEventListener('change', function () { var u = $('zsUnit'); if (u) u.textContent = r.value === 'sqft' ? 'ft' : 'm'; });
  });

  // help sheet: a close button, and links that used to jump to #contact open it
  var c = $('contact');
  if (c && !c.querySelector('.zs-x')) {
    var x = document.createElement('button'); x.type = 'button'; x.className = 'zs-x'; x.textContent = 'Close ✕';
    x.addEventListener('click', function () { body.classList.remove('helpopen'); if (location.hash === '#contact') history.replaceState(null, '', location.pathname + location.search); });
    c.insertBefore(x, c.firstChild);
  }
  document.querySelectorAll('a[href="#contact"]').forEach(function (a) { a.addEventListener('click', function () { body.classList.add('helpopen'); }); });
  if (location.hash === '#contact') body.classList.add('helpopen');
})();
