/* Lonemind Web (/web2) · the page (order 20261207-partner-lonemind-web-agent-parity).
   Grown from /web's js/app.js (order 20261206-spider-lonemind-web-codex-byok), which stays untouched and still runs /web.
   A Claude conversation that runs entirely in this tab, on the visitor's own Anthropic key, plus an agent that
   works from plain files in the visitor's own Drive app folder: standing instructions, lessons, a ticket queue
   and a board (parity-core.js, agent.js), kept in step with a local folder if the visitor wants one (sync.js).
   Requests go from this browser straight to api.anthropic.com and to the visitor's Google Drive.
   LoneMind serves the files and nothing else. /web's wire, Codex and SDK modules are used as they are. */
import '../../web/js/wire.js?v=20261206x';
import { setSecret, onWire } from '../../web/js/wire.js?v=20261206x';
import { Anthropic } from '../../web/vendor/anthropic-sdk.mjs?v=20261206x';
import * as Codex from '../../web/js/codex.js?v=20261206x';
import * as G from './google.js?v=20261211a';
import * as C from './parity-core.js?v=20261211a';
import { createAgent } from './agent.js?v=20261211a';
import { createSync, folderSupport } from './sync.js?v=20261211a';

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

const state = {
  key: null,            // the Anthropic key, this tab's memory only
  keyFrom: null,        // 'drive' | 'tab'
  keySavedAt: null,
  who: null,
  messages: [],
  busy: false,
  abort: null,
  view: 'talk',
  openFile: null,       // name of the file shown in the Files pane
  shown: new Set(),     // ticket ids whose delivery is unfolded in the queue
  unfolded: new Set()   // closed tickets opened up in the queue (closed ones show as one line)
};

const ui = {
  gBtn: $('#g-signin'), gOut: $('#g-signout'), who: $('#who'), gNote: $('#g-note'),
  keyIn: $('#key-in'), saveDrive: $('#key-save-drive'), useTab: $('#key-use-tab'),
  keyState: $('#key-state'), keyForget: $('#key-forget'), keyDrop: $('#key-drop'), keyForm: $('#key-form'),
  model: $('#model'), log: $('#log'), q: $('#q'), send: $('#send'), stop: $('#stop'), fresh: $('#fresh'),
  shelf: $('#shelf'), chatNote: $('#chat-note'),
  desk: $('#desk'), agentLine: $('#agent-line'), nOpen: $('#n-open'),
  autoWork: $('#auto-work'), tickets: $('#tickets'), qNote: $('#q-note'), qReload: $('#q-reload'),
  boardLog: $('#board-log'), post: $('#post'), postIn: $('#post-in'), postBtn: $('#post-btn'), boardNote: $('#board-note'),
  files: $('#files'), filesNote: $('#files-note'), setup: $('#files-setup'), pane: $('#file-pane'), paneName: $('#file-name'),
  paneText: $('#file-text'), paneSave: $('#file-save'), paneClose: $('#file-close'), paneNote: $('#file-note'),
  folderOff: $('#folder-off'), folderOn: $('#folder-on'), pick: $('#folder-pick'), drop: $('#folder-drop'), folderNote: $('#folder-note'),
  folderName: $('#folder-name'), folderAt: $('#folder-at'), syncNow: $('#folder-sync'), folderLeave: $('#folder-leave'), syncRows: $('#sync-rows')
};

function setNote(node, text, kind) {
  node.textContent = text || '';
  node.dataset.kind = kind || '';
}
const mask = (k) => k.slice(0, 7) + '…' + k.slice(-4);
const fmtTime = (iso) => { try { return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); } catch (_) { return iso; } };
const fmtClock = (iso) => { try { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' }); } catch (_) { return iso; } };
const fmtBytes = (n) => n < 1024 ? n + ' bytes' : (n / 1024).toFixed(1) + ' KB';

/* ── the agent and the folder sync ───────────────────────────── */
const store = {
  list: () => G.listFiles(),
  read: async (name, fresh) => { const f = await G.readFile(name, { fresh: !!fresh }); return f ? f.text : null; },
  write: (name, text) => G.writeFile(name, text, C.mimeOf(name)),
  remove: (name) => G.removeFile(name)
};
let drawQueued = false;
function redraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; renderAuth(); renderAgent(); });   // renderAuth too: a Google sign-in ends after about an hour, and the button has to come back
}
const agent = createAgent({
  store,
  structured,
  build: async ({ ticket, system, user }) => {
    const messages = [{ role: 'user', content: user }];
    const out = await modelLoop({ messages, system: system(await basePrompt()), who: 'Builder · ' + ticket.id });
    if (out.refused) throw new Error('Claude declined to work this ticket.');
    return { text: out.text };
  },
  event: showEvent,
  changed: redraw,
  wrote: () => sync.soon()
});
const sync = createSync({
  store, tx: agent.tx, changed: redraw,
  pushed: () => { agent.load().catch(() => {}); }
});

/* ── 1. Google sign-in ───────────────────────────────────────── */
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
      setNote(ui.gNote, 'No key in your Drive yet. Paste one below and select "Use for this tab only".', '');
    }
    await agent.load();     // the agent reads its files at the start of every signed-in session
  } catch (e) {
    setNote(ui.gNote, e.message, 'bad');
  }
  renderAuth();
  redraw();
});

ui.gOut.addEventListener('click', () => {
  G.signOut();
  state.who = null;
  if (state.keyFrom === 'drive') forgetKey();
  sync.disconnect();
  agent.stop();
  state.openFile = null;
  setNote(ui.gNote, 'Signed out. The key is gone from this tab; it and the agent\'s files stay in your Drive until you remove them.', '');
  renderAuth();
});

/* ── 2. The key ──────────────────────────────────────────────── */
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
  redraw();
}

function forgetKey() {
  state.key = null; state.keyFrom = null;
  setSecret(null);
  setNote(ui.keyState, 'No key in this tab.', '');
  ui.keyForget.hidden = true;
  renderAuth();
  renderChat();
  redraw();
}

ui.keyForm.addEventListener('submit', (e) => {
  e.preventDefault();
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
  if (!window.confirm('Save this key as plain text in your Google Drive app folder? Cancel to keep it out of Drive.')) return;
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

/* ── 4. Model calls ──────────────────────────────────────────── */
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

async function basePrompt() {
  let mods = '';
  try { mods = (await Codex.getRegistry()).modules.map((m) => '- ' + m.id + ': ' + m.summary).join('\n'); } catch (_) {}
  return [
    'You are Claude, talking with someone through Lonemind Web: a page that runs this conversation entirely in their browser, on their own Anthropic API key. LoneMind\'s servers never see the key or the conversation.',
    'You can load LoneMind Codex-of-Weights modules on demand. A module is a small trained network plus its tools; it runs in the user\'s browser. Load one with codex_load_module, then use its tools through codex_call. Load a module only when the conversation needs it.',
    'Modules in the Codex registry:\n' + (mods || '- (registry unavailable)'),
    'Keep replies short and plain. Report tool results honestly, including failures.'
  ].join('\n\n');
}
// The conversation carries whatever standing instructions and lessons were read from Drive. A missing file is simply absent.
async function chatPrompt() {
  const parts = [await basePrompt()];
  const f = agent.S.files;
  if (f[C.AGENTS]?.status === 'ok') parts.push('The person\'s standing instructions for you, from AGENTS.md in their Drive:\n<agents_md>\n' + f[C.AGENTS].text.trim() + '\n</agents_md>');
  if (f[C.LESSONS]?.status === 'ok') parts.push('Lessons from earlier work, from LESSONS.md in their Drive:\n<lessons_md>\n' + f[C.LESSONS].text.trim() + '\n</lessons_md>');
  if (agent.S.loopOn) parts.push('Requests for work are opened as tickets by this page and handled there. In this conversation, just talk.');
  return parts.join('\n\n');
}

function client() {
  return new Anthropic({ apiKey: state.key, dangerouslyAllowBrowser: true, fetch: (...a) => window.fetch(...a), maxRetries: 1 });
}

// One fresh call that must come back as JSON of a given shape (the intake desk and the Judge).
// A fresh call means: its own system text, one user message, no history from this tab.
async function structured({ hat, system, user, schema, effort }) {
  const msg = await client().messages.create({
    model: ui.model.value,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: effort || 'medium', format: { type: 'json_schema', schema } },
    system,
    messages: [{ role: 'user', content: user }]
  }, { signal: state.abort ? state.abort.signal : undefined });
  if (msg.stop_reason === 'refusal') throw new Error('Claude declined the ' + hat + ' call.');
  if (msg.stop_reason === 'max_tokens') throw new Error('The ' + hat + ' reply was cut off before it finished.');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let json;
  try { json = JSON.parse(text); } catch (_) { throw new Error('The ' + hat + ' reply was not the JSON that was asked for.'); }
  return { json, model: msg.model, id: msg.id };
}

function renderChat() {
  const ready = !!state.key && !state.busy;
  ui.send.disabled = !ready;
  ui.q.disabled = !state.key;
  ui.stop.hidden = !state.busy;
  if (!state.key) setNote(ui.chatNote, 'Add your Claude key to start.', '');
  else if (!state.busy) setNote(ui.chatNote, 'Straight from this tab to api.anthropic.com, on your key. Model: ' + ui.model.value + '.', '');
}

function entry(kind, label) {
  const li = el('li', 'turn turn--' + kind);
  const who = el('span', 'label who');
  String(label).split(' · ').forEach((part) => who.append(el('span', null, part)));
  li.append(who);
  const body = el('div', 'body');
  li.append(body);
  ui.log.append(li);
  li.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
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
    const out = await Codex.callTool(inp.module, inp.tool, inp.input, () => {});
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

/* One run of model turns over `messages` (which grows), with the Codex tools. Used by the conversation and by the builder.
   Returns the text of the last message. A failure is thrown with the half-drawn turn attached, for the caller to tidy. */
async function modelLoop({ messages, system, who }) {
  const anthropic = client();
  const signal = state.abort ? state.abort.signal : undefined;
  let jsonRetries = 0, lastBody = null, text = '', refused = false;
  try {
    for (let step = 0; step < 8; step++) {
      const body = entry('claude', who + ' · ' + ui.model.value);
      const p = el('p', 'stream'); body.append(p); lastBody = body;
      setNote(ui.chatNote, who + ' is answering, streamed from api.anthropic.com…', '');
      const stream = anthropic.messages.stream({
        model: ui.model.value,
        max_tokens: 16000,
        thinking: { type: 'adaptive' },
        output_config: { effort: 'medium' },
        system,
        tools: TOOLS,
        tool_choice: { type: 'auto' },
        messages
      }, { signal });
      stream.on('text', (d) => { p.textContent += d; });
      let msg;
      try {
        msg = await stream.finalMessage();
        jsonRetries = 0;
      } catch (err) {
        if (err instanceof Anthropic.APIError || (signal && signal.aborted) || jsonRetries++ >= 2) throw err;
        body.append(el('p', 'label', 'A tool input arrived unreadable or the connection dropped; asking again.'));
        step--; continue;
      }
      if (!p.textContent) p.remove();
      const used = msg.usage ? (msg.usage.input_tokens + ' in / ' + msg.usage.output_tokens + ' out tokens') : '';
      body.append(el('span', 'label meta', msg.model + (used ? ' · ' + used : '') + ' · stop: ' + msg.stop_reason));
      text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');

      if (msg.stop_reason === 'refusal') { body.append(el('p', 'label', 'Claude declined this one.')); messages.push({ role: 'assistant', content: msg.content }); refused = true; break; }
      const calls = msg.content.filter((b) => b.type === 'tool_use');
      if (msg.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: msg.content }); continue; }
      if (!calls.length) { messages.push({ role: 'assistant', content: msg.content }); break; }
      if (msg.stop_reason === 'max_tokens') {
        messages.push({ role: 'assistant', content: msg.content.filter((b) => b.type !== 'tool_use') });
        body.append(el('p', 'label', 'Claude ran out of room mid-tool call; the call was not run.'));
        text = '';
        break;
      }
      messages.push({ role: 'assistant', content: msg.content });
      text = '';   // a message that calls a tool is not the last word
      const results = [];
      for (const c of calls) {
        const tb = entry('tool', 'Tool · ' + c.name + (c.input && c.input.id ? ' (' + c.input.id + ')' : c.input && c.input.tool ? ' (' + c.input.module + '/' + c.input.tool + ')' : ''));
        try {
          const out = await runTool(c, tb);
          results.push({ type: 'tool_result', tool_use_id: c.id, content: JSON.stringify(out) });
        } catch (e) {
          const m = String(e.message || e);
          tb.append(el('p', 'label bad', m));
          results.push({ type: 'tool_result', tool_use_id: c.id, is_error: true, content: m.startsWith('INVALID_JSON') ? JSON.stringify({ INVALID_JSON: JSON.stringify(c.input), error: m }) : m });
        }
      }
      messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    // a turn that never got a word or a reply line is removed, not left as an empty bubble
    if (lastBody && !lastBody.textContent.trim() && !lastBody.querySelector('.meta')) { const li = lastBody.closest('li'); if (li) li.remove(); }
    throw err;
  }
  return { text, refused };
}

function stopText(err) {
  let m = err && err.message || String(err);
  if (state.abort && state.abort.signal.aborted) m = 'You stopped it.';
  else if (err instanceof Anthropic.AuthenticationError) m = 'Anthropic refused the key (401). Check it, or paste a fresh one.';
  else if (err instanceof Anthropic.PermissionDeniedError) m = 'Anthropic says this key may not use that (403).';
  else if (err instanceof Anthropic.RateLimitError) m = 'Rate limited by Anthropic (429). Wait a moment and try again.';
  else if (err instanceof Anthropic.APIError) m = 'Anthropic answered ' + (err.status || '') + ': ' + m;
  return m;
}

// Plain conversation: one user turn, kept in this tab's history. A turn that fails part-way is rolled back whole.
async function converse(text) {
  const startLen = state.messages.length;
  state.messages.push({ role: 'user', content: text });
  try {
    await modelLoop({ messages: state.messages, system: await chatPrompt(), who: 'Claude' });
  } catch (err) {
    const b = entry('error', 'Stopped');
    b.append(el('p', null, stopText(err)));
    state.messages.length = startLen;
    b.append(el('p', 'label', 'This turn was not kept in the conversation; send it again when ready.'));
  }
}

// Everything that uses the model runs through here, one at a time, with one Stop button.
async function busyWhile(fn) {
  if (state.busy) return;
  state.busy = true; state.abort = new AbortController();
  renderChat(); redraw();
  try { await fn(); }
  finally { state.busy = false; state.abort = null; renderChat(); redraw(); }
}
function showStop(err, after) {
  const b = entry('error', 'Stopped');
  b.append(el('p', null, stopText(err)));
  if (after) b.append(el('p', 'label', after));
}

// An ask. With the agent on, the intake desk reads it first: work becomes a ticket, talk stays talk.
async function handleAsk(text) {
  if (!agent.S.loopOn) return converse(text);
  let got;
  try {
    got = await agent.ask(text);
  } catch (err) {
    return showStop(err, agent.S.loopOn ? 'No ticket was opened.' : 'The agent is off, so no ticket was opened.');
  }
  if (got.kind === 'conversation') return converse(text);
  if (!got.auto) {
    entry('step', 'Queue').append(el('p', null, got.id + ' is waiting in the queue. New tickets are not being worked as they open.'));
    return;
  }
  try { await agent.run(got.id); }
  catch (err) { showStop(err, got.id + ' stays in the queue as it is. It can be picked up again there.'); }
}

function showEvent(e) {
  const t = e.ticket;
  if (e.type === 'opened') {
    const b = entry('step', 'Intake · ' + e.model);
    b.append(el('p', null, 'Opened ' + t.id + ': ' + t.title));
    const ol = el('ol', 'bars');
    t.bars.forEach((bar) => ol.append(el('li', null, bar)));
    b.append(ol, el('p', 'label', 'Bars frozen · sha256 ' + t.bars_sha256.slice(0, 12) + ' · written to QUEUE.json in your Drive'));
  } else if (e.type === 'delivered') {
    entry('step', 'Queue').append(el('p', null, t.id + ': delivery ' + e.n + ' written to ' + C.deliveryName(t.id) + ' (' + e.chars + ' characters). Not closed. The Judge has to pass it.'));
  } else if (e.type === 'judging') {
    setNote(ui.chatNote, 'The Judge is grading ' + t.id + ', a fresh call to api.anthropic.com…', '');
  } else if (e.type === 'verdict') {
    const v = e.verdict, pass = v.result === 'pass';
    const b = entry('step', 'Judge · ' + v.model);
    b.append(el('p', pass ? 'ok' : 'bad', t.id + ', delivery ' + v.submission + ': ' + (pass ? 'pass' : 'fail')));
    const ol = el('ol', 'bars');
    v.bars.forEach((r) => { const li = el('li', null, t.bars[r.bar - 1]); li.dataset.met = r.met ? '1' : '0'; li.append(el('small', null, (r.met ? 'Met. ' : 'Not met. ') + r.why)); ol.append(li); });
    b.append(ol);
    b.append(el('p', 'label', 'The Judge was sent the ' + t.bars.length + ' bars and the delivery (' + e.sentChars + ' characters in all), nothing else. ' +
      (pass ? 'Close mark written to QUEUE.json.' : 'Ticket returned, still open.' + (e.lesson ? ' Lesson ' + e.lesson + ' added to LESSONS.md.' : ''))));
  }
}

$('#ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const t = ui.q.value.trim();
  if (!t || !state.key || state.busy) return;
  ui.q.value = '';
  entry('you', 'You').append(el('p', null, t));
  busyWhile(() => handleAsk(t));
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

/* ── 5. The desk: one container, five states ─────────────────── */
const VIEWS = ['talk', 'queue', 'board', 'files', 'folder'];
function setView(name, fromHash) {
  if (!VIEWS.includes(name)) name = 'talk';
  state.view = name;
  document.querySelectorAll('#desk [role="tab"]').forEach((b) => { const on = b.dataset.view === name; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
  document.querySelectorAll('#desk [role="tabpanel"]').forEach((p) => { p.hidden = p.dataset.view !== name; });
  if (!fromHash) history.replaceState(null, '', name === 'talk' ? '#app' : '#' + name);
  if (name === 'board') ui.boardLog.scrollTop = ui.boardLog.scrollHeight;
}
document.querySelectorAll('#desk [role="tab"]').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view));
  b.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = (VIEWS.indexOf(state.view) + (e.key === 'ArrowRight' ? 1 : VIEWS.length - 1)) % VIEWS.length;
    setView(VIEWS[i]);
    $('#desk [role="tab"][data-view="' + VIEWS[i] + '"]').focus();
  });
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (VIEWS.includes(h)) setView(h, true); });
document.querySelectorAll('#desk [data-go]').forEach((b) => b.addEventListener('click', () => setView(b.dataset.go)));

function renderAgent() {
  const A = agent.S;
  // the one line that says whether the agent is on, and if not, exactly why
  ui.desk.dataset.agent = A.loopOn ? 'on' : 'off';
  if (!G.signedIn() && !A.started) setNote(ui.agentLine, 'Agent off. Sign in with Google and the agent reads its instructions, lessons, queue and board from your Drive.', '');
  else if (A.busy) setNote(ui.agentLine, (A.busy.id ? A.busy.id + ': ' : '') + A.busy.step + '…', 'wait');
  else if (A.loading && !A.started) setNote(ui.agentLine, 'Reading the agent\'s files from your Drive…', 'wait');
  else if (A.error) setNote(ui.agentLine, 'Agent off. Drive: ' + A.error, 'bad');
  else if (A.firstRun) setNote(ui.agentLine, 'Agent off. Your Drive has none of the agent\'s files yet. Create them under Files.', 'wait');
  else if (!A.loopOn) setNote(ui.agentLine, 'Agent off. ' + A.off.map((o) => o.text).join(' ') + ' Asks are answered as plain conversation and no tickets are opened. Put the file back under Files.', 'bad');
  else {
    const open = A.views.filter((v) => v.state !== 'closed').length;
    setNote(ui.agentLine, 'Agent on. Read from your Drive at ' + fmtClock(A.readAt) + ': instructions, ' + A.lessons + (A.lessons === 1 ? ' lesson, ' : ' lessons, ') +
      A.views.length + (A.views.length === 1 ? ' ticket' : ' tickets') + ' (' + open + ' open), ' + A.board.length + (A.board.length === 1 ? ' board line.' : ' board lines.'), 'ok');
  }
  const openN = A.views.filter((v) => v.state !== 'closed').length;
  ui.nOpen.textContent = A.queue ? String(openN) : '';
  ui.nOpen.setAttribute('aria-label', openN + ' open');
  ui.nOpen.hidden = !A.queue;
  renderQueue(); renderBoard(); renderFiles(); renderFolder();
}

/* queue */
const STATE_WORD = { open: 'Open', delivered: 'Delivered, waiting for the Judge', returned: 'Returned by the Judge', closed: 'Closed' };
const STATE_TAG = { open: 'tag soft', delivered: 'tag', returned: 'tag bad', closed: 'tag ok' };
function renderQueue() {
  const A = agent.S;
  ui.autoWork.disabled = !A.loopOn || state.busy;
  ui.autoWork.checked = !!(A.queue && A.queue.auto_work);
  ui.qReload.disabled = !G.signedIn() || state.busy;
  ui.tickets.textContent = '';
  if (!A.queue) { setNote(ui.qNote, A.started ? (A.files[C.QUEUE]?.error || 'QUEUE.json is missing from your Drive') + '. There is no queue to show.' : 'The queue is read from your Drive when you sign in.', A.started ? 'bad' : ''); return; }
  if (!A.views.length) { setNote(ui.qNote, 'The queue is empty. Ask for something in Conversation and it becomes a ticket here.', ''); return; }
  setNote(ui.qNote, '', '');
  const order = [...A.views].sort((a, b) => (a.state === 'closed') - (b.state === 'closed') || b.t.id.localeCompare(a.t.id));
  for (const v of order) {
    const t = v.t, li = el('li', 'ticket');
    li.dataset.state = v.state;
    li.dataset.id = t.id;
    const head = el('div', 't-head');
    head.append(el('span', 't-id', t.id), el('strong', null, t.title || '(no title)'), el('span', STATE_TAG[v.state], STATE_WORD[v.state]));
    const folded = v.state === 'closed' && !state.unfolded.has(t.id);
    li.dataset.folded = folded ? '1' : '0';
    if (v.state === 'closed') {
      const tg = el('button', 'thread', folded ? 'Show' : 'Hide'); tg.type = 'button'; tg.dataset.act = 'fold'; tg.setAttribute('aria-expanded', folded ? 'false' : 'true');
      tg.setAttribute('aria-label', (folded ? 'Show ' : 'Hide ') + t.id);
      head.append(tg);
    }
    li.append(head);
    if (folded) { ui.tickets.append(li); continue; }
    li.append(el('p', 't-ask', t.ask || ''));
    const last = t.verdicts[t.verdicts.length - 1];
    const graded = last && last.submission === t.submissions.length && last.bars_sha256 === t.bars_sha256 ? last : null;
    const ol = el('ol', 'bars');
    t.bars.forEach((bar, i) => {
      const b = el('li', null, bar);
      const r = graded && graded.bars.find((x) => x.bar === i + 1);
      if (r) { b.dataset.met = r.met ? '1' : '0'; b.append(el('small', null, (r.met ? 'Met. ' : 'Not met. ') + r.why)); }
      ol.append(b);
    });
    li.append(ol);
    const facts = ['Opened ' + fmtTime(t.opened_at) + ' by ' + (t.opened_by || '?'), v.frozen ? 'bars frozen · sha256 ' + t.bars_sha256.slice(0, 12) : 'bars not frozen'];
    const sub = t.submissions[t.submissions.length - 1];
    if (sub) facts.push('delivery ' + sub.n + ' of ' + C.MAX_SUBMISSIONS + ' by ' + sub.by + ', ' + fmtTime(sub.at));
    if (last) facts.push('Judge: ' + last.result + ' on delivery ' + last.submission + ', ' + fmtTime(last.at) + ', ' + last.model);
    if (v.state === 'closed') facts.push('close mark ' + fmtTime(t.closed.at) + ', after verdict ' + t.closed.verdict);
    li.append(el('p', 'label t-facts', facts.join(' · ')));
    v.flags.forEach((f) => { const p = el('p', 'note', f.text); p.dataset.kind = 'bad'; li.append(p); });
    if (v.spent) { const p = el('p', 'note', 'All ' + C.MAX_SUBMISSIONS + ' deliveries are used and the Judge has not passed one. The ask needs a new ticket.'); p.dataset.kind = 'bad'; li.append(p); }
    const row = el('div', 'row');
    const can = !!state.key && !state.busy && A.loopOn;
    if (v.canWork) { const b = el('button', 'stamp', v.state === 'returned' ? 'Work it again' : 'Work it'); b.type = 'button'; b.disabled = !can; b.dataset.act = 'work'; row.append(b); }
    if (v.canJudge) { const b = el('button', 'stamp', 'Call the Judge'); b.type = 'button'; b.disabled = !can; b.dataset.act = 'judge'; row.append(b); }
    if (v.delivery != null) {
      const open = state.shown.has(t.id);
      const b = el('button', 'thread', open ? 'Hide the delivery' : 'Show the delivery'); b.type = 'button'; b.dataset.act = 'show'; b.setAttribute('aria-expanded', open ? 'true' : 'false'); row.append(b);
    }
    if ((v.canWork || v.canJudge) && !state.key) row.append(el('span', 'label', 'Needs your Claude key.'));
    li.append(row);
    if (v.delivery != null && state.shown.has(t.id)) li.append(el('pre', 'delivery', v.delivery));
    ui.tickets.append(li);
  }
}
ui.tickets.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.closest('.ticket').dataset.id, act = b.dataset.act;
  if (act === 'show') { state.shown.has(id) ? state.shown.delete(id) : state.shown.add(id); return renderQueue(); }
  if (act === 'fold') { state.unfolded.has(id) ? state.unfolded.delete(id) : state.unfolded.add(id); return renderQueue(); }
  setView('talk');
  entry('step', 'Queue').append(el('p', null, act === 'work' ? id + ' picked off the queue.' : 'The Judge is called on ' + id + '.'));
  busyWhile(async () => {
    try { act === 'work' ? await agent.run(id) : await agent.judge(id); }
    catch (err) { showStop(err, id + ' stays in the queue as it is.'); }
  });
});
ui.autoWork.addEventListener('change', async () => {
  try { await agent.setAutoWork(ui.autoWork.checked); } catch (e) { setNote(ui.qNote, 'Drive: ' + e.message, 'bad'); }
});
ui.qReload.addEventListener('click', () => { agent.load().catch(() => {}); });

/* board */
function renderBoard() {
  const A = agent.S, stick = ui.boardLog.scrollHeight - ui.boardLog.scrollTop - ui.boardLog.clientHeight < 40;
  ui.boardLog.textContent = '';
  const ok = A.files[C.BOARD]?.status === 'ok';
  ui.postIn.disabled = ui.postBtn.disabled = !ok || state.busy;
  if (!ok) { setNote(ui.boardNote, A.started ? 'BOARD.md is missing from your Drive. There is no board to show or post to.' : 'The board is read from your Drive when you sign in.', A.started ? 'bad' : ''); return; }
  setNote(ui.boardNote, '', '');
  A.board.forEach((l) => {
    const li = el('li');
    li.dataset.who = l.who;
    const t = el('time', 'label', fmtTime(l.at)); t.dateTime = l.at;
    li.append(t, el('span', 'b-who', l.who), el('span', 'b-ticket', l.ticket === '-' ? '' : l.ticket), el('span', 'b-text', l.text));
    ui.boardLog.append(li);
  });
  if (stick) ui.boardLog.scrollTop = ui.boardLog.scrollHeight;
}
ui.post.addEventListener('submit', async (e) => {
  e.preventDefault();
  const t = ui.postIn.value.trim();
  if (!t) return;
  ui.postIn.value = '';
  try { await agent.post(t); } catch (err) { setNote(ui.boardNote, 'Drive: ' + err.message, 'bad'); }
});

/* files */
const pane = { name: null, loaded: '' };
function renderFiles() {
  const A = agent.S;
  ui.files.textContent = '';
  ui.setup.hidden = !(A.started && A.firstRun);
  if (!A.started) { setNote(ui.filesNote, A.loading ? 'Reading your Drive\'s app folder…' : 'Sign in with Google to give the agent its files. They are kept in your Drive\'s hidden app folder as plain text.', ''); ui.pane.hidden = true; return; }
  setNote(ui.filesNote, A.firstRun ? 'Your Drive\'s app folder has none of the agent\'s files yet.' : '', '');
  for (const name of C.REQUIRED) {
    const f = A.files[name], li = el('li', 'file');
    li.dataset.name = name; li.dataset.status = f.status;
    const head = el('div', 'f-head');
    head.append(el('strong', null, name), el('span', 'label', C.WHAT[name]));
    li.append(head);
    const st = el('p', 'f-state');
    if (f.status === 'ok') { st.textContent = 'Read at ' + fmtClock(A.readAt) + ' · ' + fmtBytes(f.bytes) + ' · saved ' + fmtTime(f.modified); st.dataset.kind = 'ok'; }
    else if (f.status === 'missing') { st.textContent = 'Missing from your Drive: ' + C.LOSS[name] + '.'; st.dataset.kind = 'bad'; }
    else { st.textContent = f.error + ': ' + C.LOSS[name] + '.'; st.dataset.kind = 'bad'; }
    li.append(st);
    const row = el('div', 'row');
    const btn = (label, act, cls) => { const b = el('button', cls || 'thread', label); b.type = 'button'; b.dataset.act = act; b.disabled = state.busy; row.append(b); return b; };
    if (f.status !== 'missing') btn(state.openFile === name ? 'Close' : 'Open', 'open');
    if (f.status === 'missing' && !A.firstRun) btn('Put a starter ' + name + ' back', 'restore', 'stamp stamp--ghost');
    if (f.status !== 'missing') btn('Remove from my Drive', 'remove');
    li.append(row);
    ui.files.append(li);
  }
  const of = state.openFile && A.files[state.openFile];
  if (!of || of.status === 'missing') { state.openFile = null; ui.pane.hidden = true; return; }
  ui.pane.hidden = false;
  const editable = state.openFile === C.AGENTS || state.openFile === C.LESSONS;
  ui.paneName.textContent = state.openFile;
  // an edit in progress is never overwritten by a re-read; a file that is only shown always follows Drive
  if (pane.name !== state.openFile || !editable || ui.paneText.value === pane.loaded) ui.paneText.value = of.text;
  pane.name = state.openFile;
  pane.loaded = of.text;
  ui.paneText.readOnly = !editable;
  ui.paneSave.hidden = !editable;
  ui.paneSave.disabled = state.busy;
}
let armed = null;
ui.files.addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const name = b.closest('.file').dataset.name, act = b.dataset.act;
  try {
    if (act === 'open') { state.openFile = state.openFile === name ? null : name; setNote(ui.paneNote, '', ''); pane.name = null; return renderFiles(); }
    if (act === 'restore') return await agent.restore(name);
    if (act === 'remove') {
      if (armed !== name) {      // two presses: the first only asks
        armed = name; b.textContent = 'Press again to remove ' + name + ' from your Drive'; b.classList.add('armed');
        setTimeout(() => { if (armed === name) { armed = null; renderFiles(); } }, 6000);
        return;
      }
      armed = null;
      if (state.openFile === name) state.openFile = null;
      await agent.remove(name);
    }
  } catch (err) { setNote(ui.filesNote, 'Drive: ' + err.message, 'bad'); }
});
ui.setup.addEventListener('click', async () => {
  ui.setup.disabled = true;
  try { await agent.setup(); } catch (err) { setNote(ui.filesNote, 'Drive: ' + err.message, 'bad'); }
  ui.setup.disabled = false;
});
ui.paneSave.addEventListener('click', async () => {
  const name = state.openFile;
  if (!name) return;
  setNote(ui.paneNote, 'Saving ' + name + ' to your Drive…', '');
  try { await agent.save(name, ui.paneText.value); setNote(ui.paneNote, name + ' saved to your Drive. The agent reads it from the next ask on.', 'ok'); }
  catch (err) { setNote(ui.paneNote, 'Drive: ' + err.message, 'bad'); }
});
ui.paneClose.addEventListener('click', () => { state.openFile = null; renderFiles(); });

/* folder */
const SUPPORT = folderSupport();
function renderFolder() {
  const A = agent.S, F = sync.S;
  ui.folderOff.hidden = !!F.dir;
  ui.folderOn.hidden = !F.dir;
  if (!F.dir) {
    const ready = A.started && !A.firstRun;
    ui.pick.hidden = !SUPPORT.pick;
    ui.pick.disabled = !ready;
    ui.drop.hidden = !SUPPORT.drop;
    ui.drop.dataset.ready = ready ? '1' : '0';
    if (!SUPPORT.any) setNote(ui.folderNote, 'This browser cannot open a folder on your computer. Chrome and Edge on a computer can.', 'wait');
    else if (!ready) setNote(ui.folderNote, A.started ? 'Create the agent\'s files under Files first.' : 'Sign in with Google first. The folder is a copy of the agent\'s files in your Drive.', '');
    else if (F.error) setNote(ui.folderNote, F.error, 'bad');
    else setNote(ui.folderNote, '', '');
    return;
  }
  ui.folderName.textContent = F.name;
  ui.folderAt.textContent = F.busy ? 'Syncing…' : F.at ? 'Last sync ' + fmtClock(F.at) : '';
  ui.syncNow.disabled = F.busy;
  ui.syncRows.textContent = '';
  if (F.error) { const li = el('li'); const p = el('p', 'note', F.error); p.dataset.kind = 'bad'; li.append(p); ui.syncRows.append(li); }
  F.rows.forEach((r) => {
    const li = el('li');
    li.dataset.action = r.action; li.dataset.name = r.name;
    li.append(el('strong', null, r.name), el('span', 's-note', r.note));
    const asks = [];
    if (r.action === 'conflict') asks.push(['Keep Drive\'s copy', 'drive'], ['Keep the folder\'s copy', 'folder']);
    if (r.action === 'gone-drive') asks.push(['Put it back in Drive', 'folder']);
    if (r.action === 'gone-folder') asks.push(['Put it back in the folder', 'drive']);
    if (asks.length) {
      const row = el('span', 'row');
      asks.forEach(([label, keep]) => { const b = el('button', 'stamp stamp--ghost', label); b.type = 'button'; b.dataset.keep = keep; b.disabled = F.busy; row.append(b); });
      li.append(row);
    }
    ui.syncRows.append(li);
  });
}
async function useFolder(handlePromise) {
  setNote(ui.folderNote, 'Opening the folder…', '');
  try { await sync.connect(await handlePromise); }
  catch (err) { if (err && err.name === 'AbortError') setNote(ui.folderNote, '', ''); else { sync.S.error = err.message || String(err); redraw(); } }
}
ui.pick.addEventListener('click', () => useFolder(window.showDirectoryPicker({ id: 'lonemind-agent', mode: 'readwrite' })));
ui.drop.addEventListener('dragover', (e) => { e.preventDefault(); ui.drop.dataset.over = '1'; });
ui.drop.addEventListener('dragleave', () => { ui.drop.dataset.over = '0'; });
ui.drop.addEventListener('drop', (e) => {
  e.preventDefault();
  ui.drop.dataset.over = '0';
  if (ui.drop.dataset.ready !== '1') return;
  const item = [...e.dataTransfer.items].find((i) => i.kind === 'file');
  if (!item) return;
  useFolder(item.getAsFileSystemHandle());      // must be asked for inside the drop event itself
});
// a folder dropped beside the drop zone must not make the browser leave the page (and lose the session)
window.addEventListener('dragover', (e) => { if (!e.defaultPrevented) e.preventDefault(); });
window.addEventListener('drop', (e) => { if (!e.defaultPrevented) e.preventDefault(); });
ui.syncNow.addEventListener('click', () => { sync.syncNow().catch(() => {}); });
ui.folderLeave.addEventListener('click', () => sync.disconnect());
ui.syncRows.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-keep]');
  if (!b) return;
  sync.syncNow({ name: b.closest('li').dataset.name, keep: b.dataset.keep }).catch(() => {});
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && sync.S.dir) sync.soon(); });

/* ── 6. The wire plate ───────────────────────────────────────── */
const reduced = () => (window.Loom && Loom.reduced()) || matchMedia('(prefers-reduced-motion: reduce)').matches;
function lane(host) {
  if (host === 'api.anthropic.com') return 'anthropic';
  if (/(^|\.)googleapis\.com$|(^|\.)google\.com$|gstatic\.com$/.test(host)) return 'google';
  if (host === location.host) return 'lonemind';
  return 'other';
}
onWire((snap, ev) => {
  $('#host-log').textContent = snap.map(h => [h.host, h.requests, h.keyCarried].join('  ')).join('\n');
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
setView(VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'talk', true);
renderAgent();
if (window.Loom) Loom.field(document.querySelector('.loom-bg'), { color: '26,24,20', accent: '58,95,168', density: .6 });
