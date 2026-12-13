/* /web2 views (order 20261207-partner-lonemind-site-fixes-bundle, register 1338).
   One container, four views: start, app (the console), key (where your key goes), status. A link or button with data-go="<view>",
   the view bar, the header's "Open the console" link, and the browser's Back/Forward all swap the view in place.
   The address keeps the view (#app, #key, #status), so a reload returns to it. Hashes that are not a view
   (the chat's #q links) leave the view as it is. */
(function () {
  var views = {}, names = [];
  document.querySelectorAll('main > section[data-view]').forEach(function (el) { views[el.dataset.view] = el; names.push(el.dataset.view); });
  var bar = document.querySelectorAll('.views-bar [data-go]');
  var cur = null;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fromHash() { var h = location.hash.slice(1); if (['talk','queue','board','files','folder'].includes(h)) return 'app'; return Object.hasOwn(views,h) ? h : (h ? null : 'start'); }
  function show(v, focus) {
    if (!views[v] || v === cur) return;
    names.forEach(function (n) { views[n].hidden = n !== v; });
    bar.forEach(function (a) { if (a.dataset.go === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (cur !== null) {
      window.scrollTo(0, 0);
      if (!still) { views[v].classList.remove('view-in'); void views[v].offsetWidth; views[v].classList.add('view-in'); }
      if (focus) { var h = views[v].querySelector('h1, h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    }
    cur = v;
    document.documentElement.setAttribute('data-shown', v);
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]'); if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var v = a.dataset.go || a.getAttribute('href').slice(1); if (!views[v]) return;
    e.preventDefault();
    if (v !== cur) history.pushState(null, '', v === 'start' ? location.pathname + location.search : '#' + v);
    show(v, true);
  });
  window.addEventListener('popstate', function () { var v = fromHash(); if (v) show(v, true); });
  window.addEventListener('hashchange', function () { var v = fromHash(); if (v) show(v, true); });
  show(fromHash() || 'start', false);
  window.__views = { show: show, get current() { return cur; } };
})();
