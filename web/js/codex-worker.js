/* Codex module host worker (order 20261206-spider-lonemind-web-codex-byok).
   The page hands this worker the module's files only after their SHA-256 matched module.json.
   Files arrive as blob: URLs made from those verified bytes, so what runs is exactly what was checked. */
'use strict';
var ready = false;
self.onmessage = function (e) {
  var m = e.data;
  try {
    if (m.type === 'init') {
      m.scripts.forEach(function (u) { importScripts(u); });
      if (!self.CodexModule) throw new Error('module did not register CodexModule');
      var info = self.CodexModule.init(m.weights);
      ready = true;
      self.postMessage({ type: 'ready', info: info });
    } else if (m.type === 'call') {
      if (!ready) throw new Error('module is not loaded');
      var out = self.CodexModule.call(m.tool, m.input, function (p) { self.postMessage({ type: 'progress', id: m.id, data: p }); });
      self.postMessage({ type: 'result', id: m.id, data: out });
    }
  } catch (err) {
    self.postMessage({ type: m.type === 'init' ? 'init-error' : 'error', id: m.id, error: String(err && err.message || err) });
  }
};
