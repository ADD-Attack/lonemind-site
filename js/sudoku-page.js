/* LoneMind puzzle exhibit: page side (ticket 20261127-spider-lonemind-puzzle; moved to app.html, no-refusal and
   weight mesh added by ticket 20261206-spider-lonemind-ai-page-bundle; chips and cloud mesh by
   ticket 20261206-partner-app-html-gui-makeover).
   The visitor sets or deals a Sudoku. The model (in js/sudoku-worker.js) writes one digit per move.
   A referee on this page, sharing no code with the model's runtime, marks every digit legal or illegal.
   If the model cannot load or stops answering, the page says so. There is no replay and no fallback solver. */
(function () {
  'use strict';
  var root = document.getElementById('puzzle');
  if (!root) return;
  var grid = root.querySelector('.sgrid'), feed = root.querySelector('.feed'), say = root.querySelector('.say'),
      bSolve = root.querySelector('[data-act=solve]'), bStep = root.querySelector('[data-act=step]'),
      bDeal = root.querySelector('[data-act=deal]'), bClear = root.querySelector('[data-act=clear]'),
      bStop = root.querySelector('[data-act=stop]'), bGuess = root.querySelector('[data-act=guess]'), meter = root.querySelector('.meter');
  var RUNTIME = root.getAttribute('data-runtime'), MODEL = root.getAttribute('data-model');
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MOVE_TIMEOUT = 10000, PACE = reduce ? 60 : 380;

  // ---------- board ----------
  var cells = [], val = new Array(81).fill(0), kind = new Array(81).fill(''); // '' | 'given' | 'model' | 'bad'
  for (var i = 0; i < 81; i++) {
    var inp = document.createElement('input');
    inp.type = 'text'; inp.inputMode = 'numeric'; inp.maxLength = 1; inp.autocomplete = 'off';
    inp.setAttribute('aria-label', 'Row ' + ((i / 9 | 0) + 1) + ', column ' + (i % 9 + 1));
    inp.dataset.i = i;
    grid.appendChild(inp); cells.push(inp);
  }
  function boardString() { return val.join(''); }
  function paint(i) {
    var c = cells[i];
    c.value = val[i] ? String(val[i]) : '';
    c.className = kind[i];
    c.readOnly = kind[i] === 'model' || kind[i] === 'bad' || running;
    if (kind[i] === 'bad') c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid');
  }
  function paintAll() { for (var i = 0; i < 81; i++) paint(i); chips(); }
  // live chips under the board and in the model card (ticket 20261206-partner-app-html-gui-makeover)
  var givChip = root.querySelector('[data-givens] span'), refChip = root.querySelector('[data-ref]');
  function chips() {
    var g = 0; for (var i = 0; i < 81; i++) if (kind[i] === 'given') g++;
    if (givChip) givChip.textContent = 'Givens: ' + g + '/81';
    if (refChip) {
      refChip.lastChild.textContent = illegal ? 'referee: ' + illegal + ' illegal' : 'referee checked';
      refChip.classList.toggle('has-bad', illegal > 0);
    }
  }
  function clearHeat() { for (var i = 0; i < 81; i++) cells[i].style.removeProperty('--h'); grid.classList.remove('thinking'); }

  grid.addEventListener('input', function (e) {
    var i = +e.target.dataset.i, ch = (e.target.value || '').replace(/[^1-9]/g, '').slice(-1);
    if (running) stop('Stopped: you changed the board.');
    if (kind[i] === 'model' || kind[i] === 'bad') clearModelDigits();
    val[i] = ch ? +ch : 0; kind[i] = ch ? 'given' : '';
    paint(i); localClashes(); resetFeed(); chips();
    if (ready) setSay('Your board. Press Solve and the model takes it from here.', ''); else sayWait();
  });
  grid.addEventListener('keydown', function (e) {
    var i = +e.target.dataset.i, k = e.key, j = -1;
    if (k === 'ArrowRight') j = i % 9 < 8 ? i + 1 : i; else if (k === 'ArrowLeft') j = i % 9 ? i - 1 : i;
    else if (k === 'ArrowDown') j = i < 72 ? i + 9 : i; else if (k === 'ArrowUp') j = i > 8 ? i - 9 : i;
    if (j >= 0) { e.preventDefault(); cells[j].focus(); cells[j].select && cells[j].select(); }
  });
  function clearModelDigits() {
    for (var i = 0; i < 81; i++) if (kind[i] === 'model' || kind[i] === 'bad') { val[i] = 0; kind[i] = ''; }
    clearHeat(); paintAll();
  }
  // visitor-side hint only: shows clashes among the visitor's own digits before the model starts
  function localClashes() {
    for (var i = 0; i < 81; i++) cells[i].classList.remove('clash');
    for (var a = 0; a < 81; a++) if (val[a] && kind[a] === 'given') for (var b = a + 1; b < 81; b++)
      if (val[b] === val[a] && kind[b] === 'given' && sameUnit(a, b)) { cells[a].classList.add('clash'); cells[b].classList.add('clash'); }
  }
  function sameUnit(a, b) {
    return (a / 9 | 0) === (b / 9 | 0) || a % 9 === b % 9 ||
      ((a / 27 | 0) === (b / 27 | 0) && ((a % 9) / 3 | 0) === ((b % 9) / 3 | 0));
  }

  // ---------- referee (independent of the model's runtime) ----------
  function referee(board, i, d) {
    if (board[i] !== 0) return 'r' + (i / 9 + 1 | 0) + 'c' + (i % 9 + 1) + ' is not empty';
    var r = i / 9 | 0, c = i % 9, br = (r / 3 | 0) * 3, bc = (c / 3 | 0) * 3;
    for (var k = 0; k < 9; k++) {
      if (board[r * 9 + k] === d) return d + ' already in row ' + (r + 1);
      if (board[k * 9 + c] === d) return d + ' already in column ' + (c + 1);
      if (board[(br + (k / 3 | 0)) * 9 + bc + k % 3] === d) return d + ' already in its box';
    }
    return '';
  }
  root._referee = referee; // read by qa/page-fixtures.mjs only

  // ---------- deal: a random full grid, then squares emptied (the visitor can edit it after) ----------
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function fullGrid() {
    var g = new Array(81).fill(0);
    (function fill(p) {
      if (p === 81) return true;
      var ds = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      for (var k = 0; k < 9; k++) if (!referee(g, p, ds[k])) { g[p] = ds[k]; if (fill(p + 1)) return true; g[p] = 0; }
      return false;
    })(0);
    return g;
  }
  function deal() {
    if (running) stop('');
    var g = fullGrid(), order = shuffle(Array.from({ length: 81 }, function (_, i) { return i; })), keep = 30 + (Math.random() * 7 | 0);
    for (var i = 0; i < 81; i++) { val[i] = 0; kind[i] = ''; }
    for (var n = 0; n < keep; n++) { val[order[n]] = g[order[n]]; kind[order[n]] = 'given'; }
    clearHeat(); paintAll(); localClashes(); resetFeed();
    if (ready) setSay('A fresh puzzle with ' + keep + ' digits. Edit any square, or press Solve.', ''); else sayWait();
  }
  function clearBoard() {
    if (running) stop('');
    for (var i = 0; i < 81; i++) { val[i] = 0; kind[i] = ''; }
    clearHeat(); paintAll(); localClashes(); resetFeed();
    if (downMsg) sayWait(); else setSay('Empty board. Type digits 1 to 9 to set your own puzzle.', '');
  }

  // ---------- feed and status ----------
  var moves = 0, illegal = 0, msSum = 0;
  function resetFeed() { feed.innerHTML = ''; moves = 0; illegal = 0; msSum = 0; meter.textContent = ''; chips(); if (stuckNow) { stuckNow = false; setButtons(); } }
  function addFeed(text, cls) {
    var li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls;
    feed.insertBefore(li, feed.firstChild);
    while (feed.children.length > 40) feed.removeChild(feed.lastChild);
  }
  function setSay(t, cls) { say.textContent = t; say.className = 'say' + (cls ? ' ' + cls : ''); }
  function setButtons() {
    bSolve.disabled = !ready || running; bStep.disabled = !ready || running;
    bStop.hidden = !running; bSolve.hidden = running;
    bGuess.hidden = running || !ready || !stuckNow;
    meshSet(running);
  }

  // ---------- weight mesh (register 1206): the model's own weights, lit while it thinks ----------
  // Geometry and link strengths come from the worker (read from the loaded model file). Lit = a move is being
  // worked out (running); rest = idle. Input nodes brighten with how many squares hold that symbol; the digit
  // node the model just wrote flashes. Reduced motion: no travelling wave, a steady lit state instead.
  var meshFig = root.querySelector('.mesh'), meshCv = meshFig && meshFig.querySelector('canvas'), MESH = null,
      meshLit = 0, meshOn = false, meshRaf = 0, meshT0 = 0, outFlash = new Float64Array(9), meshW = 0, meshH = 0, meshDpr = 1;
  function meshInit(mm) {
    if (!meshCv || !mm) return;
    MESH = mm; meshFig.hidden = false; meshSize(); meshDraw(performance.now());
    var cap = meshFig.querySelector('[data-layers]'); // the layer count is read from the loaded model, never typed in
    if (cap && mm.layers) cap.textContent = 'Its real weights, ' + mm.layers + ' layers, lit while it thinks';
    var pe = root.querySelector('[data-params]'); if (pe && mm.params) pe.textContent = Number(mm.params).toLocaleString('en-US');
    meshLayout();
    if (window.ResizeObserver) new ResizeObserver(function () { meshSize(); meshDraw(performance.now()); }).observe(meshCv);
  }
  function meshSize() {
    var r = meshCv.getBoundingClientRect(); meshDpr = Math.min(window.devicePixelRatio || 1, 2);
    meshW = Math.max(1, r.width); meshH = Math.max(1, r.height);
    meshCv.width = Math.round(meshW * meshDpr); meshCv.height = Math.round(meshH * meshDpr);
  }
  function meshSet(on) {
    if (!meshFig) return;
    meshFig.setAttribute('data-state', on ? 'lit' : 'rest');
    if (on === meshOn) return;
    meshOn = on; if (on) meshT0 = performance.now();
    if (!MESH) return;
    if (!meshRaf) meshRaf = requestAnimationFrame(meshTick);
  }
  function meshPulse(digit) { if (digit >= 1 && digit <= 9) { outFlash[digit - 1] = 1; if (MESH && !meshRaf) meshRaf = requestAnimationFrame(meshTick); } }
  var meshLast = 0;
  function meshTick(t) {
    meshRaf = 0;
    var dt = meshLast ? Math.min(100, t - meshLast) : 16; meshLast = t;
    var target = meshOn ? 1 : 0;
    meshLit = reduce ? target : meshLit + (target - meshLit) * Math.min(1, dt / 160);
    if (Math.abs(meshLit - target) < 0.01) meshLit = target;
    var flashing = false;
    for (var i = 0; i < 9; i++) { outFlash[i] = reduce ? 0 : Math.max(0, outFlash[i] - dt / 900); if (outFlash[i] > 0) flashing = true; }
    meshDraw(t);
    if (meshOn && !reduce || meshLit !== target || flashing) meshRaf = requestAnimationFrame(meshTick); else meshLast = 0;
  }
  // Cloud layout (concept look): each layer stays a column, left = board in, right = digit out, but the nodes sit
  // inside an elliptical envelope with a small fixed jitter, so the real network reads as a cloud. Positions are
  // fractions of the canvas; links and strengths are still the model's own.
  var POS = null;
  function meshLayout() {
    var cols = MESH.cols, nC = cols.length, rx = 0.46, ry = 0.46; POS = [];
    function jit(c, k, s) { var h = Math.sin((c + 1) * 127.1 + (k + 1) * 311.7 + s * 74.7) * 43758.5453; return h - Math.floor(h) - 0.5; }
    for (var c = 0; c < nC; c++) {
      var n = cols[c].n, x0 = 0.5 + (c / (nC - 1) - 0.5) * 2 * rx * 0.94, e = (x0 - 0.5) / rx, hy = Math.max(0.14, ry * Math.sqrt(Math.max(0, 1 - e * e))), col = [];
      for (var k = 0; k < n; k++) {
        var f = n === 1 ? 0.5 : k / (n - 1), mid = c > 0 && c < nC - 1;
        col.push([x0 + (mid ? jit(c, k, 1) * 0.07 : 0), 0.5 + (f - 0.5) * 2 * hy * 0.92 + (mid ? jit(c, k, 2) * 0.11 : 0)]);
      }
      POS.push(col);
    }
  }
  function meshDraw(t) {
    if (!MESH) return;
    if (!POS) meshLayout();
    var g = meshCv.getContext('2d'), cols = MESH.cols, nC = cols.length, W = meshW, H = meshH;
    g.setTransform(meshDpr, 0, 0, meshDpr, 0, 0); g.clearRect(0, 0, W, H);
    function X(c, k) { return POS[c][k][0] * W; }
    function Y(c, k) { return POS[c][k][1] * H; }
    // travelling front: one pass across the network every 1.1 s while lit
    var p = reduce ? -99 : ((t - meshT0) / 1100 % 1) * (nC + 3) - 2;
    var count = new Array(10).fill(0); for (var q = 0; q < 81; q++) count[val[q]]++;
    g.lineCap = 'round';
    for (var j = 0; j < nC - 1; j++) {
      var L = MESH.links[j], a = cols[j].n, b = cols[j + 1].n, d = j + 0.5 - p;
      var e = meshLit * (reduce ? 0.75 : 0.3 + 0.7 * Math.exp(-d * d / 3));
      for (var u = 0; u < a; u++) for (var v = 0; v < b; v++) {
        var s = L[u * b + v]; if (s < 0.6) continue;
        var s2 = s * s, al = 0.05 + 0.16 * s2 + e * (0.1 + 0.55 * s2), warm = (u + v + j) % 3 !== 0;
        g.strokeStyle = e > 0.02 ? (warm ? 'rgba(226,128,52,' : 'rgba(69,114,194,') + al.toFixed(3) + ')' : 'rgba(96,88,80,' + al.toFixed(3) + ')';
        g.lineWidth = 0.5 + s2 * (0.5 + 0.8 * e);
        g.beginPath(); g.moveTo(X(j, u), Y(j, u)); g.lineTo(X(j + 1, v), Y(j + 1, v)); g.stroke();
      }
    }
    for (var c = 0; c < nC; c++) {
      var dc = c - p, ec = meshLit * (reduce ? 0.75 : 0.3 + 0.7 * Math.exp(-dc * dc / 3));
      for (var k = 0; k < cols[c].n; k++) {
        var x = X(c, k), y = Y(c, k), glow = ec, edge = cols[c].k === 'in' || cols[c].k === 'out', warmN = (c * 7 + k * 3) % 4 === 0;
        if (cols[c].k === 'in') glow = Math.max(glow * 0.6, meshLit * Math.min(1, count[k] / 12));
        if (cols[c].k === 'out') glow = Math.max(glow, outFlash[k]);
        var rgb = warmN || cols[c].k === 'out' && outFlash[k] > 0.05 ? '239,138,60' : '69,114,194';
        if (glow > 0.05) {
          var R = 3 + 8 * glow, gr = g.createRadialGradient(x, y, 0, x, y, R);
          gr.addColorStop(0, 'rgba(' + rgb + ',' + (0.45 * glow).toFixed(3) + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 6.2832); g.fill();
        }
        g.fillStyle = glow > 0.05 ? 'rgb(' + rgb + ')' : warmN ? 'rgba(226,128,52,.75)' : (c + k) % 3 === 0 ? 'rgba(69,114,194,.8)' : (edge ? '#4f5870' : '#7d8496');
        g.beginPath(); g.arc(x, y, edge ? 2.5 : 1.9, 0, 6.2832); g.fill();
      }
    }
  }

  // ---------- the model ----------
  // force: this run writes the model's best guess even below its own confidence bar (after it said it was stuck)
  var stuckNow = false, force = false;
  var worker = null, ready = false, running = false, seq = 0, waiting = null, timer = 0;
  var sayLoad = 'Loading the model into your browser…';
  var downMsg = ''; // set once loading fails; editing the board must never hide it
  function sayWait() { setSay(downMsg || sayLoad, downMsg ? 'bad' : ''); }
  function fail(msg) {
    ready = false; running = false; setButtons(); clearHeat();
    if (worker) { worker.terminate(); worker = null; }
    root.classList.add('down');
    root.querySelector('.size').textContent = 'not loaded';
    downMsg = 'The model is not available right now: ' + msg + '. Nothing here is replayed or faked, so no moves appear until it loads. Reload the page to try again.';
    sayWait();
  }
  function start() {
    try { worker = new Worker('js/sudoku-worker.js?v=20261206'); } catch (e) { fail('this browser would not start a worker (' + e.message + ')'); return; }
    worker.onerror = function (e) { fail('the model stopped with an error (' + (e.message || 'unknown') + ')'); };
    worker.onmessage = function (ev) {
      var m = ev.data;
      if (m.op === 'ready') {
        ready = true; root.classList.remove('down'); setButtons();
        meshInit(m.mesh);
        root.querySelector('.size').textContent = (m.bytes / 1024).toFixed(0) + ' KB';
        setSay('Model loaded: ' + (m.bytes / 1024).toFixed(0) + ' KB, running in this tab. Press Solve.', 'ok');
      } else if (m.op === 'fail') fail(m.error);
      else if (waiting && m.id === waiting.id) { clearTimeout(timer); var w = waiting; waiting = null; w.cb(m); }
    };
    timer = setTimeout(function () { if (!ready) fail('it took more than 30 seconds to load'); }, 30000);
    worker.postMessage({ op: 'load', runtime: new URL(RUNTIME, location.href).href, model: new URL(MODEL, location.href).href });
  }
  function ask(msg, cb) {
    msg.id = ++seq; waiting = { id: msg.id, cb: cb };
    clearTimeout(timer);
    timer = setTimeout(function () { if (waiting && waiting.id === msg.id) { waiting = null; fail('it did not answer within ' + MOVE_TIMEOUT / 1000 + ' seconds'); } }, MOVE_TIMEOUT);
    worker.postMessage(msg);
  }
  function stop(text) {
    running = false; waiting = null; clearTimeout(timer); clearHeat(); setButtons(); paintAll(); localClashes();
    if (text) setSay(text, '');
  }

  function begin(oneStep, forceRun) {
    if (!ready || running) return;
    force = !!forceRun; stuckNow = false;
    running = true; setButtons(); paintAll(); localClashes(); // keep the visitor's clashing digits marked while the model runs on them
    if (!feed.children.length || !moves) resetFeed();
    setSay('Checking the board first…', ''); // a hard board's check can take a second on a phone; the line should not still say "Press Solve"
    // Partner order (register 1205): no refusal. The starting-board check is read only to tell the visitor
    // what kind of board this is; whatever it says, the model runs (a full board simply has no move to make).
    ask({ op: 'check', board: boardString() }, function (m) {
      if (!running) return;
      if (m.op === 'error') return fail(m.error);
      var res = m.res;
      if (val.indexOf(0) < 0) { stop(''); setSay('The board is full, so there is no square left for the model to write in.', 'warn'); return; }
      if (!res.ok) {
        // the runtime's wording for a capped search ends "so the board is not accepted"; here it is accepted, so that clause goes
        var note = String(res.error).replace(/,? so the board is not accepted\.?$/, '');
        if (!moves) addFeed('board · ' + note, 'note');
        // no answer to be sure of, so waiting for confidence would stop it: it writes its best guess for every square
        force = true;
        setSay('Heads up, ' + note + '. The model runs on it anyway, writing its best guess for every square, and the referee judges each one: watch what it does.', 'warn');
      } else if (force) setSay('Guessing past its bar: the model writes its best guess for each square, however unsure, and the referee judges every one.', 'warn');
      else setSay(oneStep ? 'One move…' : 'Solving. The shading shows how sure the model is about each empty square.', '');
      step(oneStep);
    });
  }
  function step(once) {
    if (!running) return;
    var before = val.slice();
    ask({ op: 'move', board: boardString(), heat: true }, function (m) {
      if (!running) return;
      if (m.op === 'error') return fail(m.error);
      var r = m.res;
      if (m.heat) { grid.classList.add('thinking'); for (var i = 0; i < 81; i++) if (m.heat[i] >= 0) cells[i].style.setProperty('--h', m.heat[i].toFixed(3)); else cells[i].style.removeProperty('--h'); }
      if (r.done) { finish(); return; }
      if (r.stuck && force && r.cell != null) {
        r = { move: 'r' + ((r.cell / 9 | 0) + 1) + 'c' + (r.cell % 9 + 1) + '=' + r.digit, cell: r.cell, digit: r.digit, conf: r.conf, guess: true };
      } else if (r.stuck) {
        addFeed('stuck · ' + r.reason, 'stuck'); stuckNow = true; stop('');
        setSay('The model stopped and said why: ' + r.reason + '. ' + summary() + ' Press Guess anyway to make it write its best guess and keep going.', 'warn'); return;
      }
      setTimeout(function () {
        if (!running) return;
        var why = referee(before, r.cell, r.digit);
        val[r.cell] = r.digit; kind[r.cell] = why ? 'bad' : 'model';
        moves++; msSum += m.ms; if (why) illegal++;
        paint(r.cell); cells[r.cell].classList.add('fresh');
        meshPulse(r.digit);
        (function (c) { setTimeout(function () { c.classList.remove('fresh'); }, 700); })(cells[r.cell]);
        addFeed(r.move.replace('=', ' = ') + ' · ' + Math.round(r.conf * 100) + '% sure · ' + (r.guess ? 'below its bar · ' : '') + (why ? 'illegal: ' + why : 'legal'), why ? 'no' : 'ok');
        chips();
        meter.textContent = moves + ' moves · ' + illegal + ' illegal · ' + Math.round(msSum / moves) + ' ms a move';
        if (val.indexOf(0) < 0) { finish(); return; }
        if (once) { stop(''); setSay('One move made. Step again, or press Solve to let it run.', ''); return; }
        step(false);
      }, PACE);
    });
  }
  function summary() { return moves + ' moves, ' + illegal + ' illegal.'; }
  function finish() {
    stop('');
    var full = val.indexOf(0) < 0;
    setSay(full && !illegal ? 'Solved. ' + summary() + ' Every digit came from the model and passed the referee.'
      : full ? 'Board full, but the referee caught ' + illegal + ' illegal digit' + (illegal === 1 ? '' : 's') + ' (in red). ' + summary()
      : 'The model finished. ' + summary(), full && !illegal ? 'ok' : 'warn');
  }

  bSolve.addEventListener('click', function () { begin(false); });
  bStep.addEventListener('click', function () { begin(true); });
  bGuess.addEventListener('click', function () { begin(false, true); });
  bStop.addEventListener('click', function () { stop('Stopped. Press Solve to carry on from here.'); });
  bDeal.addEventListener('click', deal);
  bClear.addEventListener('click', clearBoard);

  setSay(sayLoad, ''); setButtons(); deal(); setSay(sayLoad, '');
  start();
})();
