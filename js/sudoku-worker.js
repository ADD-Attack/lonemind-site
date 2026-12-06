/* LoneMind home puzzle: the model runs here, off the page thread (ticket 20261127-spider-lonemind-puzzle).
   Loads Einstein's runtime (models/sudoku/sudoku.js) and model file (models/sudoku/sudoku.bin).
   Every digit this worker reports comes from LoneMindSudoku.move(); nothing is scripted or replayed. */
'use strict';
var S = null, M = null;
function post(o) { self.postMessage(o); }

// Model confidence for every empty square (softmax top-1), used to shade the board while the model thinks.
// Uses the runtime's public scores() (display only); if the runtime does not expose it, the page just skips the shading.
function heat(board) {
  if (!S.scores) return null;
  var sc = S.scores(M, board), a = S.parse(board), out = new Array(81);
  for (var t = 0; t < 81; t++) {
    if (a[t]) { out[t] = -1; continue; }
    var mx = 0; for (var d = 0; d < 9; d++) if (sc[t * 9 + d] > mx) mx = sc[t * 9 + d];
    out[t] = mx;
  }
  return out;
}

// The weight mesh drawn beside the board (ticket 20261206-spider-lonemind-ai-page-bundle, register 1206).
// Read from the loaded model's own weight tables, nothing invented: the path a board takes through the network,
// as columns of nodes (each node a bundle of neurons) and the links between them (mean |weight| of the bundle pair).
// Path: 10 board symbols -> embedding -> per layer: attention (value then output projection, Wo.Wv),
// feed-forward up (f1), feed-forward down (f2) -> 9 digits. Each link set is stretched from its weakest bundle (0) to its strongest (1).
function mesh(m) {
  var G = 7;
  function groups(n, k) { var g = []; for (var i = 0; i < k; i++) g.push([Math.round(i * n / k), Math.round((i + 1) * n / k)]); return g; }
  function ident(n) { var g = []; for (var i = 0; i < n; i++) g.push([i, i + 1]); return g; }
  // W is rows x cols with y = W x: rows are the receiving side, cols the sending side
  function bundle(w, rows, cols, gin, gout) {
    var out = [], mx = 0, mn = Infinity;
    for (var a = 0; a < gin.length; a++) for (var b = 0; b < gout.length; b++) {
      var s = 0, n = 0;
      for (var r = gout[b][0]; r < gout[b][1]; r++) for (var c = gin[a][0]; c < gin[a][1]; c++) { s += Math.abs(w[r * cols + c]); n++; }
      s /= n; out.push(s); if (s > mx) mx = s; if (s < mn) mn = s;
    }
    // stretched between this link set's weakest (0) and strongest (1) bundle, so the differences show
    for (var i = 0; i < out.length; i++) out[i] = +((out[i] - mn) / ((mx - mn) || 1)).toFixed(3);
    return out;
  }
  var D = m.D, FF = m.FF, gD = groups(D, G), gF = groups(FF, G), cols = [], links = [];
  cols.push({ n: 10, k: 'in' }, { n: G, k: 'd' });
  // embedding table is 10 x D (row = symbol): sending side is the symbol, receiving side the D bundle
  var embT = new Float64Array(D * 10);
  for (var s0 = 0; s0 < 10; s0++) for (var i0 = 0; i0 < D; i0++) embT[i0 * 10 + s0] = m.emb.w[s0 * D + i0];
  links.push(bundle(embT, D, 10, ident(10), gD));
  for (var l = 0; l < m.L; l++) {
    var ly = m.layers[l], P = new Float64Array(D * D);
    for (var r = 0; r < D; r++) for (var k = 0; k < D; k++) {
      var wo = ly.wo.w[r * D + k]; if (!wo) continue;
      for (var c = 0; c < D; c++) P[r * D + c] += wo * ly.wv.w[k * D + c];
    }
    cols.push({ n: G, k: 'a' }); links.push(bundle(P, D, D, gD, gD));
    cols.push({ n: G, k: 'f' }); links.push(bundle(ly.f1.w, FF, D, gD, gF));
    cols.push({ n: G, k: 'd' }); links.push(bundle(ly.f2.w, D, FF, gF, gD));
  }
  cols.push({ n: 9, k: 'out' }); links.push(bundle(m.out.w, 9, D, gD, ident(9)));
  return { cols: cols, links: links, layers: m.L, params: m.params };
}

self.onmessage = function (ev) {
  var q = ev.data || {};
  try {
    if (q.op === 'load') {
      importScripts(q.runtime);
      S = self.LoneMindSudoku;
      if (!S) throw new Error('the runtime file loaded but did not define LoneMindSudoku');
      fetch(q.model, { cache: 'no-cache' }).then(function (r) {
        if (!r.ok) throw new Error('model file answered HTTP ' + r.status);
        return r.arrayBuffer();
      }).then(function (buf) {
        M = S.load(buf);
        var mm = null; try { mm = mesh(M); } catch (e) { mm = null; } // the mesh is display only; the model runs without it
        post({ op: 'ready', bytes: buf.byteLength, tau: M.tau, mesh: mm });
      }).catch(function (e) { post({ op: 'fail', error: String(e && e.message || e) }); });
    } else if (q.op === 'check') {
      post({ op: 'checked', id: q.id, res: S.check(q.board) });
    } else if (q.op === 'move') {
      var t0 = performance.now();
      var res = S.move(M, q.board);
      var ms = performance.now() - t0;
      post({ op: 'moved', id: q.id, res: res, ms: ms, heat: q.heat ? heat(q.board) : null });
    }
  } catch (e) {
    post({ op: q.op === 'load' ? 'fail' : 'error', id: q.id, error: String(e && e.message || e) });
  }
};
