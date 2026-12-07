/* Lonemind Web · the page (order 20261206-spider-lonemind-web-codex-byok).
   A Claude conversation that runs entirely in this tab, on the visitor's own Anthropic key.
   The key comes from the visitor's own Google Drive (hidden app folder) or is typed for this tab only.
   Requests go from this browser straight to api.anthropic.com. LoneMind serves the files and nothing else. */
import './wire.js?v=20261206x';
import { setSecret, onWire } from './wire.js?v=20261206x';
import { Anthropic } from '../vendor/anthropic-sdk.mjs?v=20261206x';
import * as G from './google.js?v=20261206x';
import * as Codex from './codex.js?v=20261206x';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const state = {
  key: null,            // the Anthropic key, this tab's memory only
  keyFrom: null,        // 'drive' | 'tab'
  keySavedAt: null,
  who: null,
  messages: [],
  busy: false,
  abort: null
};

/* ── 1. Google sign-in ───────────────────────────────────────── */
const ui = {
  gBtn: $('#g-signin'), gOut: $('#g-signout'), who: $('#who'), gNote: $('#g-note'),
  keyIn: $('#key-in'), saveDrive: $('#key-save-drive'), useTab: $('#key-use-tab'),
  keyState: $('#key-state'), keyForget: $('#key-forget'), keyDrop: $('#key-drop'), keyForm: $('#key-form'),
  model: $('#model'), log: $('#log'), q: $('#q'), send: $('#send'), stop: $('#stop'), fresh: $('#fresh'),
  shelf: $('#shelf'), chatNote: $('#chat-note')
};

function setNote(node, text, kind) {
  node.textContent = text || '';
  node.dataset.kind = kind || '';
}

function renderAuth() {
  const has = !!G.clientId();
  document.body.classList.toggle('has-gcid', has);
  ui.gBtn.disabled = !has || G.signedIn();
  ui.gBtn.hidden = G.signedIn();
  ui.gOut.hidden = !G.signedIn();
  ui.who.textContent = G.signedIn() ? 'Signed in as ' + (state.who?.email || 'your Google account') : '';
  ui.saveDrive.disabled = !G.signedIn();
  ui.keyDrop.hidden = !(G.signedIn() && state.keyFrom === 'drive');
  if (!has) setNote(ui.gNote, 'Built, switched off: LoneMind\'s Google sign-in client is not created yet (an owner step). Use a this-tab-only key below.', 'wait');
}

ui.gBtn.addEventListener('click', async () => {
  setNote(ui.gNote, 'Opening Google…');
  try {
    await G.signIn();
    state.who = await G.profile();
    renderAuth();
    setNote(ui.gNote, 'Looking in your Drive\'s app folder for a saved key…');
    const got = await G.readKey();
    if (got) {
      useKey(got.key, 'drive', got.modifiedTime);
      setNote(ui.gNote, 'Key read from your Drive (app folder, saved ' + fmtTime(got.modifiedTime) + ').', 'ok');
    } else {
      setNote(ui.gNote, 'No key in your Drive yet. Paste one below and press "Save to my Drive".', '');
      ui.keyIn.focus();
    }
  } catch (e) {
    setNote(ui.gNote, e.message, 'bad');
  }
  renderAuth();
});

ui.gOut.addEventListener('click', () => {
  G.signOut();
  state.who = null;
  if (state.keyFrom === 'drive') forgetKey();
  setNote(ui.gNote, 'Signed out. The key is gone from this tab; it stays in your Drive until you remove it.', '');
  renderAuth();
});

/* ── 2. The key ──────────────────────────────────────────────── */
const mask = (k) => k.slice(0, 7) + '…' + k.slice(-4);
const fmtTime = (iso) => { try { return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; } };

function checkKeyShape(k) {
  if (!k) return 'Paste a key first.';
  if (!/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(k)) return 'That does not look like an Anthropic API key (they start with "sk-ant-").';
  return null;
}

function useKey(k, from, savedAt) {
  state.key = k; state.keyFrom = from; state.keySavedAt = savedAt || null;
  setNote(ui.keyState,
    from === 'drive'
      ? 'Key ' + mask(k) + ': read back from your Drive (app folder' + (savedAt ? ', saved ' + fmtTime(savedAt) : '') + '). Held in this tab\'s memory while it is open.'
      : 'Key ' + mask(k) + ': this tab only. Not saved anywhere; it is gone when you close or reload the tab.',
    'ok');
  ui.keyForget.hidden = false;
  setSecret(k);
  renderAuth();
  renderChat();
}

function forgetKey() {
  state.key = null; state.keyFrom = null;
  setSecret(null);
  setNote(ui.keyState, 'No key in this tab.', '');
  ui.keyForget.hidden = true;
  renderAuth();
  renderChat();
}

ui.keyForm.addEventListener('submit', (e) => e.preventDefault());
ui.useTab.addEventListener('click', () => {
  const k = ui.keyIn.value.trim();
  const bad = checkKeyShape(k);
  if (bad) return setNote(ui.keyState, bad, 'bad');
  ui.keyIn.value = '';
  useKey(k, 'tab');
});

ui.saveDrive.addEventListener('click', async () => {
  const k = ui.keyIn.value.trim();
  const bad = checkKeyShape(k);
  if (bad) return setNote(ui.keyState, bad, 'bad');
  setNote(ui.keyState, 'Saving to your Drive\'s app folder…');
  setSecret(k);   // arm the wire before the write, so the trip to your Drive is counted too
  try {
    await G.writeKey(k);
    setNote(ui.keyState, 'Saved. Reading it back from Drive…');
    const got = await G.readKey();
    if (!got || got.key !== k) throw new Error('the key read back from Drive does not match what was saved');
    ui.keyIn.value = '';
    useKey(got.key, 'drive', got.modifiedTime);
  } catch (e) {
    setSecret(state.key);
    setNote(ui.keyState, 'Drive: ' + e.message, 'bad');
  }
});

ui.keyForget.addEventListener('click', () => forgetKey());
ui.keyDrop.addEventListener('click', async () => {
  try {
    const gone = await G.deleteKey();
    forgetKey();
    setNote(ui.keyState, gone ? 'Removed the key file from your Drive and from this tab.' : 'There was no key file in your Drive.', 'ok');
  } catch (e) { setNote(ui.keyState, 'Drive: ' + e.message, 'bad'); }
});

/* ── 3. The Codex shelf ──────────────────────────────────────── */
const shelfRows = new Map();
async function renderShelf() {
  try {
    const reg = await Codex.getRegistry();
    ui.shelf.textContent = '';
    reg.modules.forEach((m) => {
      const li = el('li');
      const head = el('div', 'mod-head');
      head.append(el('strong', null, m.name), el('span', 'label', m.id + ' · ' + Math.round(m.bytes / 100) / 10 + ' KB manifest'));
      const p = el('p', null, m.summary);
      const btn = el('button', 'stamp stamp--ghost', 'Load now');
      btn.type = 'button';
      const st = el('p', 'mod-state label', 'Not loaded. Nothing fetched yet.');
      const files = el('ul', 'mod-files');
      btn.addEventListener('click', () => loadModuleUI(m.id, 'button'));
      li.append(head, p, btn, st, files);
      ui.shelf.append(li);
      shelfRows.set(m.id, { btn, st, files });
    });
  } catch (e) {
    ui.shelf.textContent = 'Could not read the Codex registry: ' + e.message;
  }
}

async function loadModuleUI(id, by) {
  const row = shelfRows.get(id);
  if (row) { row.btn.disabled = true; row.st.textContent = 'Loading, checking every file against its pinned SHA-256…'; row.files.textContent = ''; }
  try {
    const s = await Codex.loadModule(id, (f) => {
      if (!row) return;
      const li = el('li');
      li.append(el('span', null, f.file.split('/').pop()), el('span', 'label', (f.bytes / 1024).toFixed(1) + ' KB · sha256 ' + f.sha256.slice(0, 12) + '… ✓ · ' + f.from));
      row.files.append(li);
    });
    if (row) {
      row.st.textContent = 'Loaded ' + (by === 'claude' ? 'by Claude, on demand' : 'by you') + ' · running in a Web Worker in this tab · v' + s.version;
      row.st.dataset.kind = 'ok';
      row.btn.textContent = 'Loaded';
    }
    return s;
  } catch (e) {
    if (row) { row.st.textContent = e.message; row.st.dataset.kind = 'bad'; row.btn.disabled = false; }
    throw e;
  }
}

/* ── 4. The conversation ─────────────────────────────────────── */
const TOOLS = [
  {
    name: 'codex_load_module',
    description: 'Load a LoneMind Codex-of-Weights module into this browser tab. The page fetches the module\'s manifest, runtime and weights, checks each against its pinned SHA-256, and starts it in a Web Worker. Returns the module\'s charter (how to use it) and its tools. Call this before codex_call for a module that is not loaded yet.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: { id: { type: 'string', description: 'Module id from the Codex registry, for example "sudoku".' } },
      required: ['id'],
      additionalProperties: false
    }
  },
  {
    name: 'codex_call',
    description: 'Run one tool of a loaded Codex module, in this browser tab. Use the tool names and input shapes that codex_load_module returned.',
    eager_input_streaming: true,
    input_schema: {
      type: 'object',
      properties: {
        module: { type: 'string', description: 'The module id.' },
        tool: { type: 'string', description: 'The tool name inside that module.' },
        input: { type: 'object', description: 'The tool\'s input, matching its input_schema.' }
      },
      required: ['module', 'tool', 'input'],
      additionalProperties: false
    }
  }
];

async function systemPrompt() {
  let mods = '';
  try { mods = (await Codex.getRegistry()).modules.map((m) => '- ' + m.id + ': ' + m.summary).join('\n'); } catch (_) {}
  return [
    'You are Claude, talking with someone through Lonemind Web: a page that runs this conversation entirely in their browser, on their own Anthropic API key. LoneMind\'s servers never see the key or the conversation.',
    'You can load LoneMind Codex-of-Weights modules on demand. A module is a small trained network plus its tools; it runs in the user\'s browser. Load one with codex_load_module, then use its tools through codex_call. Load a module only when the conversation needs it.',
    'Modules in the Codex registry:\n' + (mods || '- (registry unavailable)'),
    'Keep replies short and plain. Report tool results honestly, including failures.'
  ].join('\n\n');
}

function client() {
  return new Anthropic({ apiKey: state.key, dangerouslyAllowBrowser: true, fetch: (...a) => window.fetch(...a), maxRetries: 1 });
}

function renderChat() {
  const ready = !!state.key && !state.busy;
  ui.send.disabled = !ready;
  ui.q.disabled = !state.key;
  ui.stop.hidden = !state.busy;
  if (!state.key) setNote(ui.chatNote, 'Add your key (step 2) to start.', '');
  else if (!state.busy) setNote(ui.chatNote, 'Straight from this tab to api.anthropic.com, on your key. Model: ' + ui.model.value + '.', '');
}

function entry(kind, label) {
  const li = el('li', 'turn turn--' + kind);
  li.append(el('span', 'label who', label));
  const body = el('div', 'body');
  li.append(body);
  ui.log.append(li);
  li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return body;
}

function boardView(start, fin) {
  const g = el('div', 'board');
  g.setAttribute('role', 'img');
  g.setAttribute('aria-label', 'Sudoku board after the model ran');
  for (let i = 0; i < 81; i++) {
    const given = start && start[i] !== '0' && start[i] !== '.';
    const d = fin[i];
    const c = el('span', given ? 'g' : (d !== '0' && d !== '.' ? 'm' : ''), d === '0' || d === '.' ? '' : d);
    g.append(c);
  }
  return g;
}

async function runTool(block, body) {
  const inp = block.input || {};
  if (block.name === 'codex_load_module') {
    if (typeof inp.id !== 'string' || !inp.id) throw new Error('INVALID_JSON: id must be a non-empty string');
    body.append(el('p', 'label', 'Loading module "' + inp.id + '" into this tab…'));
    const s = await loadModuleUI(inp.id, 'claude');
    body.append(el('p', null, 'Loaded ' + s.name + ' v' + s.version + '. ' + s.files.length + ' files, each matched its pinned SHA-256.'));
    return s;
  }
  if (block.name === 'codex_call') {
    if (typeof inp.module !== 'string' || typeof inp.tool !== 'string' || !inp.input || typeof inp.input !== 'object') {
      throw new Error('INVALID_JSON: codex_call needs module (string), tool (string) and input (object)');
    }
    const live = el('p', 'label', 'Running ' + inp.module + '/' + inp.tool + ' in a Web Worker…');
    body.append(live);
    let lastBoard = null;
    const out = await Codex.callTool(inp.module, inp.tool, inp.input, (p) => { if (p.board) lastBoard = p.board; });
    live.textContent = inp.module + '/' + inp.tool + ' finished in the browser.';
    if (out && out.final_board) {
      body.append(boardView(out.start_board, out.final_board));
      const r = out.referee || {};
      body.append(el('p', 'label', 'Model: ' + out.result + ', ' + out.moves_placed + ' digits placed in ' + out.model_ms + ' ms. Referee: ' +
        (r.solved ? 'solved, givens kept, no clashes.' : (r.clashes && r.clashes.length ? r.clashes.length + ' clash(es). ' : '') + (r.empty_cells ? r.empty_cells + ' empty cells left.' : ''))));
    } else if (out && out.error) {
      body.append(el('p', 'label', 'Rejected: ' + out.error));
    }
    return out;
  }
  throw new Error('unknown tool ' + block.name);
}

async function converse(text) {
  state.busy = true; renderChat();
  const ac = new AbortController(); state.abort = ac;
  const startLen = state.messages.length;
  state.messages.push({ role: 'user', content: text });
  const anthropic = client();
  const system = await systemPrompt();
  let jsonRetries = 0, lastBody = null;
  try {
    for (let step = 0; step < 8; step++) {
      const body = entry('claude', 'Claude · ' + ui.model.value);
      const p = el('p', 'stream'); body.append(p); lastBody = body;
      setNote(ui.chatNote, 'Claude is answering, streamed from api.anthropic.com…', '');
      const stream = anthropic.messages.stream({
        model: ui.model.value,
        max_tokens: 16000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        system,
        tools: TOOLS,
        tool_choice: { type: 'auto' },
        messages: state.messages
      }, { signal: ac.signal });
      stream.on('text', (d) => { p.textContent += d; });
      let msg;
      try {
        msg = await stream.finalMessage();
        jsonRetries = 0;
      } catch (err) {
        if (err instanceof Anthropic.APIError || ac.signal.aborted || jsonRetries++ >= 2) throw err;
        body.append(el('p', 'label', 'A tool input arrived unreadable or the connection dropped; asking again.'));
        step--; continue;
      }
      if (!p.textContent) p.remove();
      const used = msg.usage ? (msg.usage.input_tokens + ' in / ' + msg.usage.output_tokens + ' out tokens') : '';
      body.append(el('span', 'label meta', msg.model + (used ? ' · ' + used : '') + ' · stop: ' + msg.stop_reason));

      if (msg.stop_reason === 'refusal') { body.append(el('p', 'label', 'Claude declined this one.')); state.messages.push({ role: 'assistant', content: msg.content }); break; }
      const calls = msg.content.filter((b) => b.type === 'tool_use');
      if (msg.stop_reason === 'pause_turn') { state.messages.push({ role: 'assistant', content: msg.content }); continue; }
      if (!calls.length) { state.messages.push({ role: 'assistant', content: msg.content }); break; }
      if (msg.stop_reason === 'max_tokens') {
        state.messages.push({ role: 'assistant', content: msg.content.filter((b) => b.type !== 'tool_use') });
        body.append(el('p', 'label', 'Claude ran out of room mid-tool call; the call was not run.'));
        break;
      }
      state.messages.push({ role: 'assistant', content: msg.content });
      const results = [];
      for (const c of calls) {
        const tb = entry('tool', 'Tool · ' + c.name + (c.input && c.input.id ? ' (' + c.input.id + ')' : c.input && c.input.tool ? ' (' + c.input.module + '/' + c.input.tool + ')' : ''));
        try {
          const out = await runTool(c, tb);
          results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out) });
        } catch (e) {
          const m = String(e.message || e);
          tb.append(el('p', 'label bad', m));
          results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: m.startsWith('INVALID_JSON') ? JSON.stringify({ INVALID_JSON: JSON.stringify(c.input) , error: m }) : m });
        }
      }
      state.messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    // a Claude turn that never got a word or a reply line is removed, not left as an empty bubble
    if (lastBody && !lastBody.textContent.trim() && !lastBody.querySelector('.meta')) { const li = lastBody.closest('li'); if (li) li.remove(); }
    const b = entry('error', 'Stopped');
    let m = err && err.message || String(err);
    if (ac.signal.aborted) m = 'You stopped it.';
    else if (err instanceof Anthropic.AuthenticationError) m = 'Anthropic refused the key (401). Check it, or paste a fresh one.';
    else if (err instanceof Anthropic.PermissionDeniedError) m = 'Anthropic says this key may not use that (403).';
    else if (err instanceof Anthropic.RateLimitError) m = 'Rate limited by Anthropic (429). Wait a moment and try again.';
    else if (err instanceof Anthropic.APIError) m = 'Anthropic answered ' + (err.status || '') + ': ' + m;
    b.append(el('p', null, m));
    // keep history valid: a turn that failed part-way is rolled back whole (its text stays on screen)
    state.messages.length = startLen;
    b.append(el('p', 'label', 'This turn was not kept in the conversation; send it again when ready.'));
  } finally {
    state.busy = false; state.abort = null; renderChat();
  }
}

$('#ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = ui.q.value.trim();
  if (!t || !state.key || state.busy) return;
  ui.q.value = '';
  const b = entry('you', 'You');
  b.append(el('p', null, t));
  converse(t);
});
ui.q.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ask').requestSubmit(); }
});
ui.stop.addEventListener('click', () => state.abort && state.abort.abort());
ui.fresh.addEventListener('click', () => { if (state.busy) return; state.messages = []; ui.log.textContent = ''; renderChat(); });
ui.model.addEventListener('change', renderChat);
document.querySelectorAll('[data-ask]').forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  ui.q.value = a.dataset.ask;
  ui.q.focus();
}));

/* ── 5. The wire plate ───────────────────────────────────────── */
const reduced = () => (window.Loom && Loom.reduced()) || matchMedia('(prefers-reduced-motion: reduce)').matches;
function lane(host) {
  if (host === 'api.anthropic.com') return 'anthropic';
  if (/(^|\.)googleapis\.com$|(^|\.)google\.com$|gstatic\.com$/.test(host)) return 'google';
  if (host === location.host) return 'lonemind';
  return 'other';
}
onWire((snap, ev) => {
  const tot = { anthropic: [0, 0], google: [0, 0], lonemind: [0, 0], other: [0, 0] };
  snap.forEach((h) => { const l = lane(h.host); tot[l][0] += h.requests; tot[l][1] += h.keyCarried; });
  for (const [l, [n, k]] of Object.entries(tot)) {
    document.querySelectorAll('[data-wire-count="' + l + '"]').forEach((c) => { c.textContent = n + (n === 1 ? ' request' : ' requests'); });
    document.querySelectorAll('[data-wire-key="' + l + '"]').forEach((kk) => { kk.textContent = 'key sent ' + k + '×'; kk.dataset.on = k ? '1' : '0'; });
  }
  document.querySelectorAll('[data-wire-host="lonemind"]').forEach((lh) => { lh.textContent = location.host; });
  if (ev && !reduced()) pulse(lane(ev.host), ev.carried);
});
function pulse(l, carried) {
  const path = document.querySelector('#wire [data-lane="' + l + '"]');
  const dot = document.querySelector('#wire-dots');
  if (!path || !dot || !path.getTotalLength) return;
  const len = path.getTotalLength();
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('r', carried ? 5 : 3);
  c.setAttribute('class', carried ? 'dot dot--key' : 'dot');
  dot.append(c);
  const t0 = performance.now(), dur = 900;
  (function step(now) {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    const pt = path.getPointAtLength(e * len);
    c.setAttribute('cx', pt.x); c.setAttribute('cy', pt.y);
    c.style.opacity = String(1 - Math.max(0, k - 0.8) * 5);
    if (k < 1) requestAnimationFrame(step); else c.remove();
  })(t0);
}

/* ── boot ────────────────────────────────────────────────────── */
renderAuth();
renderChat();
renderShelf();
if (window.Loom) Loom.field(document.querySelector('.loom-bg'), { color: '26,24,20', accent: '58,95,168', density: .6 });
