/* Codex module "sudoku" · tool adapter (order 20261206-spider-lonemind-web-codex-byok).
   Runs inside the module's Web Worker, after the runtime (models/sudoku/sudoku.js) has been
   loaded and its SHA-256 checked against module.json. It turns Einstein's runtime API into the
   module's one tool, sudoku_solve. Every digit comes from LoneMindSudoku.move() via play();
   the referee below only judges the finished board and never proposes or corrects a digit. */
(function (root) {
  'use strict';
  var S = root.LoneMindSudoku, M = null;

  function referee(before, after) {
    var b = S.parse(before), a = S.parse(after), givensKept = true, clashes = [], empty = 0, i, k;
    for (i = 0; i < 81; i++) {
      if (b[i] && a[i] !== b[i]) givensKept = false;
      if (!a[i]) empty++;
    }
    var units = [];
    for (k = 0; k < 9; k++) {
      var row = [], col = [], box = [];
      for (i = 0; i < 9; i++) {
        row.push(k * 9 + i); col.push(i * 9 + k);
        box.push((((k / 3) | 0) * 3 + ((i / 3) | 0)) * 9 + (k % 3) * 3 + (i % 3));
      }
      units.push(['row ' + (k + 1), row], ['column ' + (k + 1), col], ['box ' + (k + 1), box]);
    }
    units.forEach(function (u) {
      var seen = {};
      u[1].forEach(function (c) { var d = a[c]; if (d) { if (seen[d]) clashes.push(u[0] + ' has two ' + d + 's'); seen[d] = 1; } });
    });
    return { givens_kept: givensKept, clashes: clashes, empty_cells: empty, solved: givensKept && !clashes.length && !empty };
  }

  root.CodexModule = {
    init: function (weights) {
      M = S.load(weights);
      return { runtime_version: S.version };
    },
    call: function (tool, input, progress) {
      if (tool !== 'sudoku_solve') throw new Error('this module has no tool named ' + tool);
      var board = String(input.board).replace(/\s+/g, '');
      var chk = S.check(board);
      if (!chk.ok) return { result: 'rejected', error: chk.error };
      var t0 = Date.now(), n = 0;
      var r = S.play(M, board, function (res, b) {
        n++;
        if (progress && (n % 3 === 0 || res.stuck)) progress({ board: b, last: res.move || null });
      }, 81);
      var placed = r.moves.filter(function (m) { return m.move; });
      var finalBoard = S.parse(board);
      placed.forEach(function (m) { finalBoard[m.cell] = m.digit; });
      var after = finalBoard.join('');
      var low = placed.reduce(function (lo, m) { return Math.min(lo, m.conf); }, 1);
      var out = {
        result: r.done ? 'done' : r.stuck ? 'stuck' : 'stopped',
        start_board: board.replace(/\./g, '0'),
        final_board: after,
        moves_placed: placed.length,
        lowest_move_confidence: +low.toFixed(4),
        model_ms: Date.now() - t0,
        referee: referee(board, after)
      };
      var last = r.moves[r.moves.length - 1];
      if (r.stuck && last) out.stuck_reason = last.reason;
      return out;
    }
  };
})(self);
