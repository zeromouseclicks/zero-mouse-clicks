/* New BIM 5D in English (default) or Spanish. The page is written in English; this file swaps the words shown on screen.
   Plain text nodes and the title / placeholder / aria-label attributes are looked up whole in ES; longer passages with
   markup (Help, the tour, notes) are looked up by their HTML in ESH. Model data (type names, levels) is never touched.
   window.T(s) translates a string from code; window.I18N.set('es' | 'en') switches; ?lang=es opens in Spanish. */
(function () {
  var ES = window.I18N_ES || {}, ESH = window.I18N_ESH || {}, PAT = window.I18N_PAT || [], HPAT = window.I18N_HPAT || [];
  var KEY = '5d:lang', q = new URLSearchParams(location.search);
  var lang = q.get('lang') === 'es' || q.get('lang') === 'en' ? q.get('lang') : (function () { try { return localStorage.getItem(KEY) || 'en'; } catch (e) { return 'en'; } })();
  var txt = new WeakMap(), att = new WeakMap(), htm = new WeakMap();
  var ATTRS = ['title', 'placeholder', 'aria-label'];
  var SKIP = /^(SCRIPT|STYLE|TEXTAREA|CODE)$/;
  var HSEL = 'p, li, summary, span, em, div.anote, div.empty > span, b';
  var squash = function (s) { return s.replace(/\s+/g, ' ').trim(); };

  function tr(s, force) {
    if ((lang !== 'es' && !force) || s == null) return s;
    var k = squash(String(s)); if (!k) return s;
    var v = ES[k];
    if (v == null) for (var i = 0; i < PAT.length; i++) { if (PAT[i][0].test(k)) { v = k.replace(PAT[i][0], PAT[i][1]); break; } }
    if (v == null) return s;
    var m = String(s).match(/^(\s*)[\s\S]*?(\s*)$/);
    return m[1] + v + m[2];
  }
  function skipped(el) { return el && el.closest && el.closest('[data-noi18n]'); }
  function doText(n) {
    var cur = n.nodeValue, r = txt.get(n);
    if (!r || cur !== r.out) { r = { en: cur }; txt.set(n, r); }
    var out = lang === 'es' ? tr(r.en) : r.en; r.out = out;
    if (out !== cur) n.nodeValue = out;
  }
  function doAttrs(el) {
    var r = att.get(el); if (!r) { r = {}; att.set(el, r); }
    ATTRS.forEach(function (a) {
      if (!el.hasAttribute(a)) return;
      var cur = el.getAttribute(a), x = r[a];
      if (!x || cur !== x.out) { x = r[a] = { en: cur }; }
      var out = lang === 'es' ? tr(x.en) : x.en; x.out = out;
      if (out !== cur) el.setAttribute(a, out);
    });
  }
  function doHtml(el) {
    var cur = el.innerHTML, r = htm.get(el);
    if (r && cur === r.out) { var want = lang === 'es' ? r.es : r.en; if (want !== cur) { r.out = want; el.innerHTML = want; } return true; }
    if (cur.indexOf('<') < 0) return false;
    var k = squash(cur), es = ESH[k];
    if (es == null) for (var i = 0; i < HPAT.length; i++) { if (HPAT[i][0].test(k)) { es = k.replace(HPAT[i][0], HPAT[i][1]); break; } }
    if (es == null) return false;
    r = { en: cur, es: es }; htm.set(el, r);
    r.out = lang === 'es' ? es : cur; if (r.out !== cur) el.innerHTML = r.out;
    return true;
  }
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { if (!skipped(root.parentNode)) doText(root); return; }
    if (root.nodeType !== 1 || SKIP.test(root.tagName) || skipped(root)) return;
    if (root.matches && root.matches(HSEL)) doHtml(root);
    doAttrs(root);
    root.querySelectorAll(HSEL).forEach(function (e) { if (!skipped(e)) doHtml(e); });
    root.querySelectorAll('[title], [placeholder], [aria-label]').forEach(function (e) { if (!skipped(e)) doAttrs(e); });
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) { var p = n.parentNode; return !p || SKIP.test(p.tagName) || skipped(p) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    var n, list = []; while ((n = w.nextNode())) list.push(n);
    list.forEach(doText);
  }
  var busy = false;
  var mo = new MutationObserver(function (ms) {
    if (busy) return; busy = true;
    try {
      ms.forEach(function (m) {
        if (m.type === 'characterData') { if (!skipped(m.target.parentNode)) doText(m.target); }
        else if (m.type === 'attributes') { if (!skipped(m.target)) doAttrs(m.target); }
        else {
          var tg = m.target;
          if (tg.nodeType === 1 && !skipped(tg) && !SKIP.test(tg.tagName) && tg.innerHTML.length < 4000 && doHtml(tg)) return;
          m.addedNodes.forEach(walk);
        }
      });
    } finally { busy = false; }
  });
  function marks() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-lang]').forEach(function (b) { b.classList.toggle('on', b.dataset.lang === lang); });
  }
  function set(l) {
    if (l !== 'es') l = 'en'; if (l === lang) return;
    lang = l; try { localStorage.setItem(KEY, l); } catch (e) { /* private mode */ }
    busy = true; try { walk(document.body); } finally { busy = false; }
    marks(); document.dispatchEvent(new CustomEvent('langchange', { detail: l }));
  }
  window.T = tr;
  window.I18N = { lang: function () { return lang; }, set: set, tr: tr, es: function (s) { return tr(s, true); },
    html: function (s) { if (lang !== 'es') return s; var d = document.createElement('div'); d.innerHTML = s; walk(d); return d.innerHTML; } };   // a report that leaves the page
  function start() {
    marks(); if (lang === 'es') walk(document.body);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-lang]'); if (b) set(b.dataset.lang); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
