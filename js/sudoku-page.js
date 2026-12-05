/* LoneMind home puzzle: page side (ticket 20261127-spider-lonemind-puzzle).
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
      bStop = root.querySelector('[data-act=stop]'), meter = root.querySelector('.meter');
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
  function paintAll() { for (var i = 0; i < 81; i++) paint(i); }
  function clearHeat() { for (var i = 0; i < 81; i++) cells[i].style.removeProperty('--h'); grid.classList.remove('thinking'); }

  grid.addEventListener('input', function (e) {
    var i = +e.target.dataset.i, ch = (e.target.value || '').replace(/[^1-9]/g, '').slice(-1);
    if (running) stop('Stopped: you changed the board.');
    if (kind[i] === 'model' || kind[i] === 'bad') clearModelDigits();
    val[i] = ch ? +ch : 0; kind[i] = ch ? 'given' : '';
    paint(i); localClashes(); resetFeed();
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
  function resetFeed() { feed.innerHTML = ''; moves = 0; illegal = 0; msSum = 0; meter.textContent = ''; }
  function addFeed(text, cls) {
    var li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls;
    feed.insertBefore(li, feed.firstChild);
    while (feed.children.length > 40) feed.removeChild(feed.lastChild);
  }
  function setSay(t, cls) { say.textContent = t; say.className = 'say' + (cls ? ' ' + cls : ''); }
  function setButtons() {
    bSolve.disabled = !ready || running; bStep.disabled = !ready || running;
    bStop.hidden = !running; bSolve.hidden = running;
  }

  // ---------- the model ----------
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
    try { worker = new Worker('js/sudoku-worker.js'); } catch (e) { fail('this browser would not start a worker (' + e.message + ')'); return; }
    worker.onerror = function (e) { fail('the model stopped with an error (' + (e.message || 'unknown') + ')'); };
    worker.onmessage = function (ev) {
      var m = ev.data;
      if (m.op === 'ready') {
        ready = true; root.classList.remove('down'); setButtons();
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
    running = false; waiting = null; clearTimeout(timer); clearHeat(); setButtons(); paintAll();
    if (text) setSay(text, '');
  }

  function begin(oneStep) {
    if (!ready || running) return;
    running = true; setButtons(); paintAll();
    if (!feed.children.length || !moves) resetFeed();
    ask({ op: 'check', board: boardString() }, function (m) {
      if (!running) return;
      if (m.op === 'error') return fail(m.error);
      if (!m.res.ok) { stop(''); setSay('The model will not start on this board: ' + m.res.error + '.', 'bad'); return; }
      setSay(oneStep ? 'One move…' : 'Solving. The shading shows how sure the model is about each empty square.', '');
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
      if (r.stuck) {
        addFeed('stuck · ' + r.reason, 'stuck'); stop('');
        setSay('The model stopped and said why: ' + r.reason + '. ' + summary(), 'warn'); return;
      }
      setTimeout(function () {
        if (!running) return;
        var why = referee(before, r.cell, r.digit);
        val[r.cell] = r.digit; kind[r.cell] = why ? 'bad' : 'model';
        moves++; msSum += m.ms; if (why) illegal++;
        paint(r.cell); cells[r.cell].classList.add('fresh');
        (function (c) { setTimeout(function () { c.classList.remove('fresh'); }, 700); })(cells[r.cell]);
        addFeed(r.move.replace('=', ' = ') + ' · ' + Math.round(r.conf * 100) + '% sure · ' + (why ? 'illegal: ' + why : 'legal'), why ? 'no' : 'ok');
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
  bStop.addEventListener('click', function () { stop('Stopped. Press Solve to carry on from here.'); });
  bDeal.addEventListener('click', deal);
  bClear.addEventListener('click', clearBoard);

  setSay(sayLoad, ''); setButtons(); deal(); setSay(sayLoad, '');
  start();
})();
