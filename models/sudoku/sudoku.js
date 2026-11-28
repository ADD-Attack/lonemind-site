// LoneMind Sudoku runtime: plain JS, no library, no network. Runs in the visitor's browser or under Node.
// The model (SUDOKU.BIN, LoneMind-trained) picks every move: which empty cell, which digit.
// This file also holds a rules checker (check) used ONLY to accept or reject the visitor's starting board;
// it never proposes, filters or corrects a move. API documented in FORMAT.md.
(function (root) {
  'use strict';
  var MAGIC = 'LMSU', VERSION = 1;

  // ---- deterministic exp (same bits in every IEEE-754 JS engine; Math.exp is engine-specific) ----
  var LN2 = 0.6931471805599453;
  function dexp(x) {
    if (x < -700) return 0;
    if (x > 700) x = 700;
    var k = Math.round(x / LN2), r = x - k * LN2; // |r| <= 0.35
    // Taylor to r^13 (error < 1e-16 relative on |r|<=0.35)
    var t = 1, s = 1;
    for (var i = 1; i <= 13; i++) { t = t * r / i; s += t; }
    // scale by 2^k exactly
    while (k > 0) { var e = k > 1000 ? 1000 : k; s *= Math.pow(2, e); k -= e; }
    while (k < 0) { var e2 = k < -1000 ? -1000 : k; s *= Math.pow(2, e2); k -= e2; }
    return s;
  }

  // ---- geometry ----
  var UNITS = [[], [], []]; // UNITS[t][cell] = 9 cells of its row (t=0), column (t=1), box (t=2)
  (function () {
    for (var i = 0; i < 81; i++) {
      var r = (i / 9) | 0, c = i % 9, br = ((r / 3) | 0) * 3, bc = ((c / 3) | 0) * 3, a = [], b = [], x = [];
      for (var k = 0; k < 9; k++) { a.push(r * 9 + k); b.push(k * 9 + c); x.push((br + ((k / 3) | 0)) * 9 + bc + k % 3); }
      UNITS[0].push(a); UNITS[1].push(b); UNITS[2].push(x);
    }
  })();

  // ---- loading ----
  function load(buf) {
    if (buf && buf.buffer && !(buf instanceof ArrayBuffer)) buf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    var u8 = new Uint8Array(buf), dv = new DataView(buf);
    if (u8.length < 20) throw new Error('model file has the wrong size (' + u8.length + ' bytes, shorter than the 20-byte header)');
    if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== MAGIC) throw new Error('not a LoneMind Sudoku file (bad magic)');
    if (dv.getUint16(4, true) !== VERSION) throw new Error('unsupported file version ' + dv.getUint16(4, true));
    var D = dv.getUint16(6, true), H = dv.getUint16(8, true), L = dv.getUint16(10, true), FF = dv.getUint16(12, true), R = dv.getUint16(14, true);
    var tau = dv.getFloat32(16, true), off = 20;
    if (!D || !H || !L || D % H) throw new Error('model file header is invalid (D=' + D + ', H=' + H + ', L=' + L + ')');
    // size check BEFORE reading any table, so a truncated or padded file gets the stated error, never a RangeError
    var want = 20 + (10 + 9) * (4 + D) + 4 * D + L * (4 * D * (4 + D) + 8 * D + FF * (4 + D) + D * (4 + FF));
    if (u8.length !== want) throw new Error('model file has the wrong size (' + u8.length + ' bytes, expected ' + want + ')');
    function table(rows, cols) {
      var w = new Float64Array(rows * cols);
      for (var r = 0; r < rows; r++) {
        var sc = dv.getFloat32(off, true); off += 4;
        for (var c = 0; c < cols; c++) w[r * cols + c] = dv.getInt8(off + c) * sc;
        off += cols;
      }
      return { w: w, R: rows, C: cols };
    }
    function gains() { var g = new Float64Array(D); for (var i = 0; i < D; i++) { g[i] = dv.getFloat32(off, true); off += 4; } return g; }
    var emb = table(10, D), layers = [];
    for (var l = 0; l < L; l++) {
      var ly = { g1: gains() };
      ly.wq = table(D, D); ly.wk = table(D, D); ly.wv = table(D, D); ly.wo = table(D, D);
      ly.g2 = gains(); ly.f1 = table(FF, D); ly.f2 = table(D, FF);
      layers.push(ly);
    }
    var gf = gains(), out = table(9, D);
    if (off !== buf.byteLength) throw new Error('model file has the wrong size (' + buf.byteLength + ' bytes, expected ' + off + ')');
    var nparam = 10 * D + L * (2 * D + 4 * D * D + 2 * D * FF) + D + 9 * D;
    var m = { D: D, H: H, L: L, FF: FF, R: R, HD: D / H, tau: tau, emb: emb, layers: layers, gf: gf, out: out, params: nparam, bytes: buf.byteLength };
    m.buf = { x: new Float64Array(81 * D), y: new Float64Array(81 * D), q: new Float64Array(81 * D), k: new Float64Array(81 * D),
      v: new Float64Array(81 * D), o: new Float64Array(81 * D), h: new Float64Array(81 * FF), lg: new Float64Array(81 * 9) };
    return m;
  }

  // Y[t,r] = sum_c X[t,c] W[r,c]; four cells at a time share each weight load (2x faster in V8).
  // Each sum runs over c in order 0..C-1 with one accumulator, so the result is the same in every JS engine.
  function mm(X, T, W, Y) {
    var w = W.w, C = W.C, R = W.R, t = 0;
    for (; t + 3 < T; t += 4) {
      var x0 = t * C, x1 = x0 + C, x2 = x1 + C, x3 = x2 + C, y0 = t * R;
      for (var r = 0; r < R; r++) {
        var wo = r * C, a = 0, b = 0, c2 = 0, d = 0;
        for (var c = 0; c < C; c++) { var wv = w[wo + c]; a += X[x0 + c] * wv; b += X[x1 + c] * wv; c2 += X[x2 + c] * wv; d += X[x3 + c] * wv; }
        Y[y0 + r] = a; Y[y0 + R + r] = b; Y[y0 + 2 * R + r] = c2; Y[y0 + 3 * R + r] = d;
      }
    }
    for (; t < T; t++) {
      var xo = t * C;
      for (var r2 = 0; r2 < R; r2++) { var wo2 = r2 * C, s = 0; for (var c3 = 0; c3 < C; c3++) s += X[xo + c3] * w[wo2 + c3]; Y[t * R + r2] = s; }
    }
  }
  function rms(X, g, Y, D) {
    for (var t = 0; t < 81; t++) {
      var o = t * D, s = 0;
      for (var i = 0; i < D; i++) s += X[o + i] * X[o + i];
      var k = 1 / Math.sqrt(s / D + 1e-5);
      for (var j = 0; j < D; j++) Y[o + j] = X[o + j] * k * g[j];
    }
  }

  // forward pass: board (Int array 81, 0 = empty) -> logits [81*9]
  function forward(m, b) {
    var D = m.D, HD = m.HD, H = m.H, per = H / 3, B = m.buf, x = B.x, y = B.y, q = B.q, k = B.k, v = B.v, o = B.o, h = B.h;
    var sc = 1 / Math.sqrt(HD), att = new Float64Array(9);
    for (var t = 0; t < 81; t++) for (var i = 0; i < D; i++) x[t * D + i] = m.emb.w[b[t] * D + i];
    for (var rep = 0; rep < m.R; rep++) for (var l = 0; l < m.L; l++) {
      var ly = m.layers[l];
      rms(x, ly.g1, y, D);
      mm(y, 81, ly.wq, q); mm(y, 81, ly.wk, k); mm(y, 81, ly.wv, v);
      for (var hh = 0; hh < H; hh++) {
        var U = UNITS[(hh / per) | 0], ho = hh * HD;
        for (var t2 = 0; t2 < 81; t2++) {
          var mem = U[t2], qo = t2 * D + ho, mx = -Infinity;
          for (var j = 0; j < 9; j++) {
            var ko = mem[j] * D + ho, s = 0;
            for (var e = 0; e < HD; e++) s += q[qo + e] * k[ko + e];
            s *= sc; att[j] = s; if (s > mx) mx = s;
          }
          var z = 0;
          for (var j2 = 0; j2 < 9; j2++) { att[j2] = dexp(att[j2] - mx); z += att[j2]; }
          for (var e2 = 0; e2 < HD; e2++) {
            var acc = 0;
            for (var j3 = 0; j3 < 9; j3++) acc += att[j3] * v[mem[j3] * D + ho + e2];
            o[qo + e2] = acc / z;
          }
        }
      }
      mm(o, 81, ly.wo, y);
      for (var a = 0; a < 81 * D; a++) x[a] += y[a];
      rms(x, ly.g2, y, D);
      mm(y, 81, ly.f1, h);
      for (var a2 = 0; a2 < h.length; a2++) if (h[a2] < 0) h[a2] = 0;
      mm(h, 81, ly.f2, y);
      for (var a3 = 0; a3 < 81 * D; a3++) x[a3] += y[a3];
    }
    rms(x, m.gf, y, D);
    mm(y, 81, m.out, B.lg);
    return B.lg;
  }

  // ---- board parsing (format only) ----
  function parse(board) {
    var a = [];
    if (typeof board === 'string') {
      var s = board.replace(/\s+/g, '');
      if (s.length !== 81) throw new Error('malformed board: need 81 cells, got ' + s.length);
      for (var i = 0; i < 81; i++) {
        var ch = s.charAt(i);
        if (ch === '.' || ch === '0') a.push(0);
        else if (ch >= '1' && ch <= '9') a.push(ch.charCodeAt(0) - 48);
        else throw new Error('malformed board: cell ' + (i + 1) + ' is "' + ch + '" (use 1-9, or 0 or . for empty)');
      }
    } else if (board && board.length === 81) {
      for (var j = 0; j < 81; j++) {
        var v = board[j];
        if (v !== (v | 0) || v < 0 || v > 9) throw new Error('malformed board: cell ' + (j + 1) + ' is ' + JSON.stringify(v) + ' (use integers 0-9)');
        a.push(v);
      }
    } else throw new Error('malformed board: give an 81-character string or an array of 81 integers');
    return a;
  }
  function rc(i) { return 'r' + (((i / 9) | 0) + 1) + 'c' + (i % 9 + 1); }
  var UNAME = ['row', 'column', 'box'];
  function clash(a) {
    for (var t = 0; t < 3; t++) for (var i = 0; i < 81; i++) {
      if (!a[i]) continue;
      var U = UNITS[t][i];
      for (var j = 0; j < 9; j++) { var c = U[j]; if (c > i && a[c] === a[i]) return 'clash: ' + rc(i) + ' and ' + rc(c) + ' are both ' + a[i] + ' in the same ' + UNAME[t]; }
    }
    return null;
  }

  // ---- starting-board check: accepts or rejects, never returns a move ----
  var NODE_LIMIT = 200000;
  function check(board) {
    var a;
    try { a = parse(board); } catch (e) { return { ok: false, error: e.message }; }
    var c = clash(a); if (c) return { ok: false, error: c };
    var empties = 0; for (var i = 0; i < 81; i++) if (!a[i]) empties++;
    if (empties === 0) return { ok: false, error: 'nothing to do: the board is already full' };
    var rm = [0, 0, 0, 0, 0, 0, 0, 0, 0], cm = rm.slice(), bm = rm.slice(), g = a.slice(), nodes = 0, hit = false;
    function bx(i) { return (((i / 27) | 0) * 3) + (((i % 9) / 3) | 0); }
    for (var k = 0; k < 81; k++) if (g[k]) { var bit = 1 << (g[k] - 1); rm[(k / 9) | 0] |= bit; cm[k % 9] |= bit; bm[bx(k)] |= bit; }
    function pc(x) { var n = 0; while (x) { x &= x - 1; n++; } return n; }
    var UL = []; // 27 units as cell lists
    for (var t = 0; t < 3; t++) for (var u = 0; u < 9; u++) UL.push(UNITS[t][t === 0 ? u * 9 : t === 1 ? u : ((u / 3) | 0) * 27 + (u % 3) * 3]);
    function put(i, d, on) { var b = 1 << (d - 1); g[i] = on ? d : 0; rm[(i / 9) | 0] ^= b; cm[i % 9] ^= b; bm[bx(i)] ^= b; }
    function cand(i) { return 511 & ~(rm[(i / 9) | 0] | cm[i % 9] | bm[bx(i)]); }
    function rec() {
      if (++nodes > NODE_LIMIT) { hit = true; return false; }
      // branch on the empty square with fewest digits, or on the (unit, digit) with fewest places, whichever is smaller
      var best = -1, bc = 10, msk = 0;
      for (var i = 0; i < 81; i++) if (!g[i]) {
        var m = cand(i), n = pc(m);
        if (n < bc) { bc = n; best = i; msk = m; if (n === 0) return false; }
      }
      if (best < 0) return true;
      if (bc > 1) {
        var bu = -1, bd = 0, bcells = null, bn = bc;
        for (var u2 = 0; u2 < 27 && bn > 1; u2++) {
          var cells = UL[u2], have = 0;
          for (var j = 0; j < 9; j++) if (g[cells[j]]) have |= 1 << (g[cells[j]] - 1);
          for (var d = 0; d < 9; d++) if (!(have >> d & 1)) {
            var places = [];
            for (var j2 = 0; j2 < 9; j2++) { var c = cells[j2]; if (!g[c] && (cand(c) >> d & 1)) places.push(c); }
            if (places.length === 0) return false;
            if (places.length < bn) { bn = places.length; bu = u2; bd = d + 1; bcells = places; if (bn === 1) break; }
          }
        }
        if (bu >= 0) {
          for (var k = 0; k < bcells.length; k++) {
            put(bcells[k], bd, true); var ok2 = rec(); put(bcells[k], bd, false);
            if (ok2 || hit) return ok2;
          }
          return false;
        }
      }
      for (var d2 = 0; d2 < 9; d2++) if (msk >> d2 & 1) {
        put(best, d2 + 1, true); var ok = rec(); put(best, d2 + 1, false);
        if (ok || hit) return ok;
      }
      return false;
    }
    var solvable = rec();
    if (hit) return { ok: false, error: 'too hard to check: no answer within ' + NODE_LIMIT + ' search steps, so the board is not accepted' };
    if (!solvable) return { ok: false, error: 'unsolvable: these digits break no rule yet, but no way to fill the rest exists' };
    return { ok: true, empties: empties };
  }

  // ---- one model move ----
  // returns {move:"r3c7=5", cell, row, col, digit, conf} | {stuck:true, reason, conf, cell?, digit?} | {done:true}
  function move(m, board) {
    var a = parse(board), empties = 0;
    for (var i = 0; i < 81; i++) if (!a[i]) empties++;
    if (!empties) return { done: true };
    var lg = forward(m, a), best = -1, bconf = -1, bdig = 0;
    for (var t = 0; t < 81; t++) {
      if (a[t]) continue; // the pen only writes in empty squares
      var o = t * 9, mx = -Infinity, arg = 0;
      for (var d = 0; d < 9; d++) if (lg[o + d] > mx) { mx = lg[o + d]; arg = d; }
      var z = 0; for (var d2 = 0; d2 < 9; d2++) z += dexp(lg[o + d2] - mx);
      var conf = 1 / z;
      if (conf > bconf) { bconf = conf; best = t; bdig = arg + 1; }
    }
    var r = ((best / 9) | 0) + 1, c = best % 9 + 1;
    if (bconf < m.tau) return { stuck: true, reason: 'not sure: best guess ' + 'r' + r + 'c' + c + '=' + bdig + ' at ' + (bconf * 100).toFixed(1) + '% is below the ' + (m.tau * 100).toFixed(0) + '% bar', conf: bconf, cell: best, digit: bdig };
    return { move: 'r' + r + 'c' + c + '=' + bdig, cell: best, row: r, col: c, digit: bdig, conf: bconf };
  }

  // ---- the network's view of the board, for display: 81*9 probabilities (row-major cell, then digit 1..9) ----
  // Same forward pass and same arithmetic as move(); filled squares get all zeros. move() picks the largest entry.
  function scores(m, board) {
    var a = parse(board), lg = forward(m, a), p = new Float64Array(81 * 9);
    for (var t = 0; t < 81; t++) {
      if (a[t]) continue;
      var o = t * 9, mx = -Infinity;
      for (var d = 0; d < 9; d++) if (lg[o + d] > mx) mx = lg[o + d];
      var z = 0; for (var d2 = 0; d2 < 9; d2++) z += dexp(lg[o + d2] - mx);
      for (var d3 = 0; d3 < 9; d3++) p[o + d3] = dexp(lg[o + d3] - mx) / z;
    }
    return p;
  }

  // ---- convenience loop: check, then model moves until done or stuck. onMove(result, boardString) per move ----
  // Illegal moves are NOT blocked here; the caller's checker judges them. maxMoves guards against a runaway loop.
  function play(m, board, onMove, maxMoves) {
    var chk = check(board); if (!chk.ok) return { rejected: true, error: chk.error, moves: [] };
    var a = parse(board), moves = [], lim = maxMoves || 81;
    for (var n = 0; n < lim; n++) {
      var res = move(m, a);
      if (res.done) return { done: true, moves: moves };
      if (res.stuck) { moves.push(res); if (onMove) onMove(res, a.join('')); return { stuck: true, moves: moves }; }
      a[res.cell] = res.digit; moves.push(res);
      if (onMove) onMove(res, a.join(''));
    }
    return { done: a.indexOf(0) < 0, moves: moves };
  }

  var api = { load: load, check: check, move: move, scores: scores, play: play, parse: parse, version: VERSION, _forward: forward, _dexp: dexp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LoneMindSudoku = api;
})(typeof self !== 'undefined' ? self : this);
