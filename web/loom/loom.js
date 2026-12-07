/* LOOM · loom.js — the library's motion and interaction layer.
   Plain script (no modules, no fetch): pages run from a double-clicked file.
   Exposes window.Loom = { field, stage, scrub, reveal, reduced }.
   Written from scratch for Spider's library; ideas credited in README.md. */
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var reduced = function () { return mq.matches || /[?&]still\b/.test(location.search); };

  /* ── 1. Reveal: words rise out of a mask; threads draw; blocks lift ── */
  function splitWords(el) {
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var w = document.createElement('span'); w.className = 'w';
            var s = document.createElement('span'); s.textContent = p; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && !n.classList.contains('w')) walk(n);
      });
    })(el);
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  }
  function reveal(root) {
    root = root || document;
    var els = root.querySelectorAll('[data-reveal],[data-rise],.thread-rule');
    Array.prototype.forEach.call(root.querySelectorAll('[data-reveal]'), splitWords);
    if (reduced() || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(els, function (e) { e.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
    }, { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
    Array.prototype.forEach.call(els, function (e) { io.observe(e); });
  }

  /* ── 2. Field: the living background. A sheet of warp threads seen in
        perspective, rippling slowly; the pointer presses a soft dent.
        opts: { color: '26,24,20', accent: '194,65,12', density: 1 } ── */
  function field(canvas, opts) {
    if (!canvas || !canvas.getContext) return null;
    opts = opts || {};
    var ctx = canvas.getContext('2d'), W = 0, H = 0, dpr = 1, t0 = performance.now(), raf = 0;
    var ink = opts.color || '26,24,20', acc = opts.accent || '194,65,12';
    var px = 0.5, py = 0.6, tx = 0.5, ty = 0.6, press = 0, pressT = 0;
    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    function project(x, z, y) {          // world (x across, z depth, y up) -> screen
      var cam = 2.6, f = H * 0.9 / (z + cam);
      return [W * 0.5 + x * f, H * 0.34 + (1.25 - y) * f * 0.62];
    }
    function height(x, z, t) {
      var h = 0.11 * Math.sin(x * 1.7 + t * 0.35) * Math.cos(z * 1.3 - t * 0.27)
            + 0.05 * Math.sin((x + z) * 3.1 - t * 0.6);
      var dx = x - (px - 0.5) * 6, dz = z - (1.2 + (1 - py) * 3.2);
      return h - press * 0.42 * Math.exp(-(dx * dx + dz * dz) * 0.9);
    }
    function draw(now) {
      var t = (now - t0) / 1000;
      px += (tx - px) * 0.05; py += (ty - py) * 0.05;
      press += ((now - pressT < 1600 ? 1 : 0.35) - press) * 0.04;
      ctx.clearRect(0, 0, W, H);
      var cols = Math.round(26 * (opts.density || 1) * Math.min(1.4, Math.max(0.6, W / 1200))), rows = 34;
      var x0 = -3.2, x1 = 3.2, z0 = 0.15, z1 = 6.5, c, r, x, z, p;
      ctx.lineWidth = 1;
      for (c = 0; c <= cols; c++) {            // warp threads, front to back
        x = x0 + (x1 - x0) * c / cols;
        var isAcc = c === Math.round(cols * 0.62);
        ctx.beginPath();
        for (r = 0; r <= rows; r++) {
          z = z0 + (z1 - z0) * r / rows; p = project(x, z, height(x, z, t));
          r ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
        }
        ctx.strokeStyle = isAcc ? 'rgba(' + acc + ',.55)' : 'rgba(' + ink + ',.13)';
        ctx.lineWidth = isAcc ? 1.4 : 1;
        ctx.stroke();
      }
      for (r = 0; r <= rows; r += 3) {          // sparse weft, fading with depth
        z = z0 + (z1 - z0) * r / rows;
        ctx.beginPath();
        for (c = 0; c <= cols; c++) {
          x = x0 + (x1 - x0) * c / cols; p = project(x, z, height(x, z, t));
          c ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]);
        }
        ctx.strokeStyle = 'rgba(' + ink + ',' + (0.09 * (1 - r / rows) + 0.02).toFixed(3) + ')';
        ctx.lineWidth = 1; ctx.stroke();
      }
      if (!reduced() && !document.hidden) raf = requestAnimationFrame(draw);
    }
    function onMove(e) { var pt = e.touches ? e.touches[0] : e; if (!pt) return; tx = pt.clientX / W; ty = pt.clientY / H; pressT = performance.now(); }
    size(); addEventListener('resize', function () { size(); if (reduced()) draw(t0 + 4000); });
    addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !reduced()) { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); } });
    draw(reduced() ? t0 + 4000 : performance.now());
    return { redraw: function () { draw(performance.now()); } };
  }

  /* ── 3. Stage: the camera move into a plate. Each .spot names a rect of
        the world (data-rect="x y w h", fractions). Selecting it moves the
        camera until that rect fills the stage; the close-up IS the same
        drawing (vector), so there is no cross-fade and no second asset. ── */
  function stage(el, opts) {
    opts = opts || {};
    var world = el.querySelector('.world'), detail = el.querySelector('.detail');
    var spots = Array.prototype.slice.call(el.querySelectorAll('.spot'));
    var cur = -1, anim = null;
    function rectOf(s) { return s.getAttribute('data-rect').split(/\s+/).map(Number); }
    function place() {
      spots.forEach(function (s) {
        var r = rectOf(s);
        s.style.left = (r[0] + r[2] / 2) * 100 + '%'; s.style.top = (r[1] + r[3] / 2) * 100 + '%';
        s.style.width = s.style.height = '44px'; s.style.marginLeft = s.style.marginTop = '-22px';
      });
    }
    function camera(r) {
      var W = el.clientWidth, H = el.clientHeight;
      var over = detail && !detail.hidden && getComputedStyle(detail).position === 'absolute';
      var visH = H - (detail && !detail.hidden ? detail.offsetHeight : 0);
      if (!over) H = visH;                       // note sits below the stage: the world keeps its full height
      var k = Math.min(1 / r[2], visH / H / r[3]);
      var tx = W / 2 - (r[0] + r[2] / 2) * W * k, ty = visH / 2 - (r[1] + r[3] / 2) * H * k;
      return 'translate(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px) scale(' + k.toFixed(4) + ')';
    }
    function go(to) {
      var from = getComputedStyle(world).transform; if (from === 'none') from = 'translate(0px,0px) scale(1)';
      if (anim) anim.cancel();
      anim = world.animate([{ transform: from }, { transform: to }],
        { duration: reduced() ? 1 : 900, easing: 'cubic-bezier(.45,.05,.2,1)', fill: 'forwards' });
    }
    function open(i) {
      cur = i; var s = spots[i];
      if (detail && opts.fill) opts.fill(detail, s, i);
      el.classList.add('zoomed');
      requestAnimationFrame(function () { go(camera(rectOf(s))); });
      if (detail) { detail.hidden = false; var b = detail.querySelector('.back'); if (b) setTimeout(function () { b.focus({ preventScroll: true }); }, 60); }
      if (opts.onOpen) opts.onOpen(i);
    }
    function close() {
      if (cur < 0) return; var was = cur; cur = -1;
      el.classList.remove('zoomed'); go('translate(0px,0px) scale(1)');
      if (detail) setTimeout(function () { if (cur < 0) detail.hidden = true; }, reduced() ? 0 : 900);
      spots[was].focus({ preventScroll: true });
      if (opts.onClose) opts.onClose(was);
    }
    spots.forEach(function (s, i) { s.addEventListener('click', function () { open(i); }); });
    if (detail) detail.addEventListener('click', function (e) { if (e.target.closest('.back')) close(); });
    el.addEventListener('keydown', function (e) {
      if (cur < 0) return;
      if (e.key === 'Escape') { e.preventDefault(); close(); }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); open((cur + (e.key === 'ArrowRight' ? 1 : spots.length - 1)) % spots.length); }
    });
    addEventListener('resize', function () { if (cur >= 0) { if (anim) anim.cancel(); world.style.transform = camera(rectOf(spots[cur])); } });
    place();
    return { open: open, close: close };
  }

  /* ── 4. Scrub: a chapter whose plate follows scroll. One eased cursor
        (frame-rate independent), callback only when the value moves. ── */
  function scrub(el, cb) {
    var beats = Array.prototype.slice.call(el.querySelectorAll('.beat'));
    var p = 0, last = -1, prev = performance.now();
    function target() {
      var r = el.getBoundingClientRect(), span = r.height - innerHeight;
      return Math.max(0, Math.min(1, span > 0 ? -r.top / span : 0));
    }
    function tick(now) {
      var dt = Math.min(64, now - prev); prev = now;
      var g = target();
      p = reduced() ? g : p + (g - p) * (1 - Math.exp(-dt / 140));
      if (Math.abs(p - last) > 0.0005) {
        last = p;
        var idx = Math.min(beats.length - 1, Math.floor(p * beats.length * 0.999));
        beats.forEach(function (b, i) { b.classList.toggle('on', i === idx); });
        cb && cb(p, idx);
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  window.Loom = { field: field, stage: stage, scrub: scrub, reveal: reveal, reduced: reduced };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { reveal(); });
  else reveal();
})();
