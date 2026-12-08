/* Zero Mouse Clicks guided tour, shared by the apps. Skippable, shown once per browser, and again from Help.
   var t = ZSTour({ key: 'cad:toured', steps: [{ sel: '#drop' | null, title, text (HTML), before: fn }] });
   t.start(); t.auto(600);   // auto() starts it only on the first visit (and not with ?notour) */
(function () {
  function ZSTour(o) {
    var steps = o.steps, key = o.key, i = 0, root, spot, tip, tstep, ttitle, ttext, back, next, skip;
    function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }
    function build() {
      if (root) return;
      root = el('div', 'zs-tour'); root.hidden = true;
      spot = el('div', 'zs-spot'); tip = el('div', 'zs-tip'); tip.setAttribute('role', 'dialog'); tip.setAttribute('aria-live', 'polite');
      tstep = el('span', 'zs-tstep'); ttitle = el('b'); ttext = el('p');
      var nav = el('div', 'zs-tnav');
      skip = el('button', 'zs-skip', 'Skip tour'); back = el('button', 'zs-btn ghost', 'Back'); next = el('button', 'zs-btn', 'Next');
      [skip, back, next].forEach(function (b) { b.type = 'button'; });
      nav.appendChild(skip); nav.appendChild(el('span', 'grow')); nav.appendChild(back); nav.appendChild(next);
      tip.appendChild(tstep); tip.appendChild(ttitle); tip.appendChild(ttext); tip.appendChild(nav);
      root.appendChild(spot); root.appendChild(tip); document.body.appendChild(root);
      next.addEventListener('click', function () { i >= steps.length - 1 ? end() : show(i + 1, 1); });
      back.addEventListener('click', function () { show(i - 1, -1); });
      skip.addEventListener('click', end);
      document.addEventListener('keydown', function (e) {
        if (root.hidden) return;
        if (e.key === 'Escape') end(); else if (e.key === 'ArrowRight') next.click(); else if (e.key === 'ArrowLeft' && i > 0) back.click();
      });
      window.addEventListener('resize', function () { if (!root.hidden) place(); });
    }
    function target(st) { return st.sel ? document.querySelector(st.sel) : null; }
    function visible(e) { if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }
    function show(n, dir) {
      dir = dir || 1;
      while (n >= 0 && n < steps.length) {
        var st = steps[n]; if (st.before) st.before();
        if (!st.sel || visible(target(st))) break;   // a step whose target is hidden on this screen is skipped
        n += dir;
      }
      if (n >= steps.length) return end();
      if (n < 0) n = 0;
      i = n; var s = steps[i];
      root.hidden = false;
      tstep.textContent = (i + 1) + ' / ' + steps.length; ttitle.textContent = s.title; ttext.innerHTML = s.text;
      back.hidden = i === 0; next.textContent = i === steps.length - 1 ? 'Done' : 'Next';
      var t = target(s); if (t && t.scrollIntoView) t.scrollIntoView({ block: 'nearest' });
      place(); next.focus();
    }
    function place() {
      var s = steps[i], t = target(s), vw = innerWidth, vh = innerHeight;
      if (!t) {
        spot.className = 'zs-spot center';
        tip.style.left = Math.max(12, (vw - tip.offsetWidth) / 2) + 'px'; tip.style.top = Math.max(12, vh * .3) + 'px'; return;
      }
      var r = t.getBoundingClientRect(), pad = 6;
      var R = { l: Math.max(4, r.left - pad), t: Math.max(4, r.top - pad), r: Math.min(vw - 4, r.right + pad), b: Math.min(vh - 4, r.bottom + pad) };
      spot.className = 'zs-spot';
      spot.style.left = R.l + 'px'; spot.style.top = R.t + 'px'; spot.style.width = (R.r - R.l) + 'px'; spot.style.height = (R.b - R.t) + 'px';
      var tw = tip.offsetWidth, th = tip.offsetHeight, x, y;
      if (vw - R.r > tw + 24) { x = R.r + 14; y = R.t; }            // right of it
      else if (R.l > tw + 24) { x = R.l - tw - 14; y = R.t; }       // left of it
      else if (vh - R.b > th + 24) { x = R.l; y = R.b + 14; }       // below
      else { x = (vw - tw) / 2; y = Math.max(12, R.t - th - 14); }  // above
      tip.style.left = Math.min(vw - tw - 12, Math.max(12, x)) + 'px'; tip.style.top = Math.min(vh - th - 12, Math.max(12, y)) + 'px';
    }
    function start() { build(); show(0, 1); }
    function end() { if (root) root.hidden = true; try { localStorage.setItem(key, '1'); } catch (e) {} if (o.onEnd) o.onEnd(); }
    function seen() { try { return !!localStorage.getItem(key); } catch (e) { return true; } }
    function auto(ms) { if (seen() || /[?&]notour\b/.test(location.search)) return; setTimeout(start, ms || 500); }
    return { start: start, end: end, auto: auto, seen: seen };
  }
  window.ZSTour = ZSTour;
})();
