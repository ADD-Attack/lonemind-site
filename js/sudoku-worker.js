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
        post({ op: 'ready', bytes: buf.byteLength, tau: M.tau });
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
