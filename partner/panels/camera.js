// Panel: camera. Live video and the camera's SD recordings, as two states of ONE container
// (order 20261208-producer-camera-page-fixes, partner register 1378/1379: an app, not a page to scroll).
// No row in panel_data: the browser opens its own authenticated connections to the partner-only relay
// with the signed-in session's access token. The relay refuses every request that is not the partner.
// Page and config carry only the relay's web address; never the camera's address, a stream credential, or a service key.
// The state lives in the address: #camera (live) or #camera/recordings[/DIR/SEG], so a reload comes back to it.
import { h } from './_dom.js';
export const title = 'Camera';
export const standalone = true;

const STALL_MS = 4000;            // no part of any kind from the relay for this long: treat the connection as broken
const BACKOFF = [1000, 2000, 4000, 8000, 10000];

function cat(buf, b) { const o = new Uint8Array(buf.length + b.length); o.set(buf); o.set(b, buf.length); return o; }
function indexOf(buf, pat, from = 0) {
  outer: for (let i = from; i <= buf.length - pat.length; i++) { for (let j = 0; j < pat.length; j++) if (buf[i + j] !== pat[j]) continue outer; return i; }
  return -1;
}
const CRLF2 = new Uint8Array([13, 10, 13, 10]);
const dec = new TextDecoder();

// Read a multipart/x-mixed-replace stream: parts are `--frame\r\nHeader: v\r\n...\r\n\r\n<Content-Length bytes>\r\n`.
async function* parts(reader) {
  let buf = new Uint8Array(0);
  for (;;) {
    for (;;) {
      const he = indexOf(buf, CRLF2);
      if (he < 0) break;
      const head = dec.decode(buf.subarray(0, he));
      const m = /content-length:\s*(\d+)/i.exec(head);
      if (!m) throw new Error('bad part');
      const n = +m[1], start = he + 4;
      if (n > 4_000_000) throw new Error('part too large');
      if (buf.length < start + n + 2) break;
      const hdr = {};
      for (const ln of head.split('\r\n')) { const k = ln.indexOf(':'); if (k > 0) hdr[ln.slice(0, k).trim().toLowerCase()] = ln.slice(k + 1).trim(); }
      const body = buf.slice(start, start + n);
      buf = buf.slice(start + n + 2);
      yield { hdr, body };
    }
    const { value, done } = await reader.read();
    if (done) return;
    buf = cat(buf, value);
  }
}

// #camera/recordings/20261210/013600.264 -> { mode: 'rec', dir, seg }
function readHash() {
  const p = (location.hash || '').slice(1).split('/');
  return p[0] === 'camera' && p[1] === 'recordings' ? { mode: 'rec', dir: p[2] || null, seg: p[3] || null } : { mode: 'live', dir: null, seg: null };
}
function writeHash(mode, s) {
  const want = '#camera' + (mode === 'rec' ? '/recordings' + (s ? `/${s.dir}/${s.seg}` : '') : '');
  if ((location.hash || '').split('/')[0] === '#camera' && location.hash !== want) history.replaceState(null, '', want);
}

// early: optional { token, ctl, res } — a stream request the shell already sent with the stored session's token,
// handed over only after the session check confirmed that same session. Used for the first connect only.
export function mount(body, { sb, cfg, early = null }) {
  const relay = ((cfg.camera || {}).relayUrl || '').replace(/\/$/, '');
  const start = readHash();
  let mode = start.mode;

  const liveBtn = h('button', { type: 'button', class: 'cam-mode' }, 'Live');
  const recBtn = h('button', { type: 'button', class: 'cam-mode' }, 'Recordings');
  const canvas = h('canvas', { class: 'cam-canvas cam-live-canvas', width: '640', height: '360', 'aria-label': 'Live camera video' });
  const recCanvas = h('canvas', { class: 'cam-canvas rec-canvas', width: '640', height: '360', 'aria-label': 'Recording playback' });
  const msg = h('div', { class: 'cam-msg cam-live-msg', role: 'status', 'aria-live': 'polite' });
  const pMsg = h('div', { class: 'cam-msg rec-msg-stage', role: 'status', 'aria-live': 'polite' });
  const badge = h('span', { class: 'cam-badge' });
  const stage = h('div', { class: 'cam-stage', 'data-state': 'connecting' }, canvas, recCanvas, msg, pMsg);
  const stat = h('span', { class: 'cam-stat' });
  const pTitle = h('span', { class: 'rec-ptitle' });
  const pauseBtn = h('button', { type: 'button', class: 'ghost cam-live-only' }, 'Pause');
  const fsBtn = h('button', { type: 'button', class: 'ghost' }, 'Full screen');
  const note = h('p', { class: 'cam-note cam-live-only' });
  const transport = h('div', { class: 'rec-transport rec-only' });
  const evRow = h('div', { class: 'rec-evs rec-only', 'aria-live': 'polite' });
  const view = h('div', { class: 'cam-view' }, stage, transport, evRow);
  const rail = h('div', { class: 'rec-rail rec-only' });
  const root = h('div', { class: 'cam', 'data-mode': mode },
    h('div', { class: 'cam-bar' },
      h('div', { class: 'cam-modes', role: 'group', 'aria-label': 'Camera view' }, liveBtn, recBtn),
      h('span', { class: 'cam-live-only cam-info' }, badge, stat), h('span', { class: 'rec-only cam-info' }, pTitle),
      h('span', { class: 'cam-spacer' }), pauseBtn, fsBtn),
    h('div', { class: 'cam-main' }, view, rail),
    note);
  body.append(root);

  let ctl = null, paused = false, dead = false, attempt = 0, lastPart = 0, lastFrame = 0, shown = 0, fpsN = 0, fpsT = performance.now(), fps = 0;
  let skew = 0, calibrated = false, source = null, retryTimer = null, state = 'connecting';

  function setState(s, text, extra = {}) {
    state = s; stage.dataset.state = s; msg.textContent = text || '';
    badge.textContent = ({ live: 'LIVE', stalled: 'STALLED', offline: 'OFFLINE', connecting: 'CONNECTING', reconnecting: 'RECONNECTING', paused: 'PAUSED', error: 'UNAVAILABLE', ended: 'SIGNED OUT' })[s] || s;
    if (s === 'live' && source === 'camera' && !(cfg.camera && cfg.camera.verified === true)) badge.textContent = 'LIVE · UNVERIFIED';
    badge.className = `cam-badge cam-${s}`;
    if (extra.stat !== undefined) stat.textContent = extra.stat;
  }
  // Only a test stream or an unverified camera gets a line here; a verified camera needs no caption.
  function sourceNote() {
    note.textContent = source === 'synthetic-test'
      ? 'TEST STREAM. This is a synthetic picture from the relay, not the camera.'
      : source === 'camera' && !(cfg.camera && cfg.camera.verified === true) ? 'UNVERIFIED: this connection has not yet been confirmed on our own firmware.' : '';
    stage.classList.toggle('cam-test', source === 'synthetic-test');
  }
  const gone = () => dead || !body.isConnected;
  function stop() { dead = true; if (ctl) ctl.abort(); if (early) { early.ctl.abort(); early = null; } clearInterval(tick); clearTimeout(retryTimer); document.removeEventListener('visibilitychange', onVis); }

  async function token() {
    const { data } = await sb.auth.getSession();
    return data && data.session ? data.session.access_token : null;
  }
  // Clock offset between relay and this browser, so latency is real, not skew. It runs ALONGSIDE the stream.
  // The latency readout stays empty until it is done and a full second of frames has been counted.
  async function calibrate(tok, my) {
    let best = null;
    for (let i = 0; i < 5; i++) {         // keep the sample with the smallest round trip: its midpoint is the best estimate
      if (gone() || my !== ctl) return;
      const t0 = Date.now();
      const r = await fetch(`${relay}/v1/status`, { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store', signal: my.signal });
      const t1 = Date.now();
      if (!r.ok) return;
      const j = await r.json();
      if (!best || t1 - t0 < best.rtt) best = { rtt: t1 - t0, skew: j.server_time_ms - (t0 + t1) / 2, source: j.source };
    }
    if (gone() || my !== ctl) return;
    skew = best.skew; calibrated = true;
    if (!source) { source = best.source; sourceNote(); }
  }

  async function connect() {
    if (gone() || paused || mode !== 'live') return;
    clearTimeout(retryTimer); retryTimer = null;
    ctl = new AbortController(); let my = ctl;
    setState(attempt ? 'reconnecting' : 'connecting', attempt ? `Connection lost. Reconnecting (attempt ${attempt})…` : 'Connecting to the camera relay…');
    try {
      const tok = await token();
      if (!tok) { setState('ended', 'Signed out.'); return; }
      const pre = early; early = null;                   // the shell's early request: first connect only, same token only
      if (pre && pre.token !== tok) pre.ctl.abort();
      const use = pre && pre.token === tok && !pre.ctl.signal.aborted;
      if (use) { ctl = pre.ctl; my = ctl; }
      calibrated = false; let calStarted = false;
      const res = await (use ? pre.res : fetch(`${relay}/v1/stream`, { headers: { Authorization: `Bearer ${tok}` }, signal: my.signal, cache: 'no-store' }));
      if (res.status === 401) throw Object.assign(new Error('auth'), { auth: true });
      if (!res.ok) throw new Error('stream ' + res.status);
      source = res.headers.get('X-Source') || source; sourceNote();
      lastPart = Date.now(); attempt = 0;
      for await (const p of parts(res.body.getReader())) {
        if (gone() || my !== ctl || mode !== 'live') { my.abort(); return; }
        lastPart = Date.now();
        if (p.hdr['content-type'] === 'image/jpeg') {
          const bmp = await createImageBitmap(new Blob([p.body], { type: 'image/jpeg' }));
          canvas.width = bmp.width; canvas.height = bmp.height; canvas.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
          const ts = +p.hdr['x-ts'], lat = Math.max(0, Date.now() + skew - ts);
          lastFrame = Date.now(); shown = ts; fpsN++;
          if (!calStarted) { calStarted = true; calibrate(tok, my).catch(() => {}); }   // after the first frame: never ahead of it
          // a held frame sent while the relay is stalled carries X-State: stalled; never show LIVE for it
          const fst = p.hdr['x-state'] || 'live';
          if (fst !== 'live') { const age = +p.hdr['x-age-ms'] || 0; if (state !== 'stalled') setState('stalled', `No new picture for ${Math.round(age / 1000)} s. The last frame is shown; waiting for the camera…`, { stat: '' }); }
          else if (state !== 'live') setState('live', '');
          const now = performance.now(); if (now - fpsT >= 1000) { fps = fpsN * 1000 / (now - fpsT); fpsN = 0; fpsT = now; }
          if (state === 'live') stat.textContent = calibrated && fps > 0 ? `latency ${Math.round(lat)} ms · ${fps.toFixed(1)} fps` : '';
          if (calibrated) stage.dataset.lat = String(Math.round(lat));
        } else {
          const j = JSON.parse(dec.decode(p.body));
          if (j.state === 'offline') setState('offline', 'The camera is offline. Waiting for it to come back…', { stat: '' });
          else if (j.state === 'stalled') setState('stalled', `No new picture for ${Math.round((j.age_ms || 0) / 1000)} s. The last frame is shown; waiting for the camera…`, { stat: '' });
        }
      }
      throw new Error('ended');
    } catch (e) {
      if (gone() || mode !== 'live' || (my.signal.aborted && paused)) return;
      if (e && e.auth) {                                     // token rejected: refresh once, else the session is over
        const { data, error } = await sb.auth.refreshSession();
        if (error || !data.session) { setState('ended', 'Your session ended. Sign in again to watch.'); return; }
      }
      const failedFast = !lastFrame && attempt >= 2;
      attempt++;
      const wait = BACKOFF[Math.min(attempt - 1, BACKOFF.length - 1)];
      setState(failedFast ? 'error' : 'reconnecting', failedFast ? `Can't reach the camera relay. Retrying in ${Math.round(wait / 1000)} s… (This device must be on the Tailscale network, and the browser must allow local network access for this site.)` : `Connection lost. Reconnecting in ${Math.round(wait / 1000)} s…`, { stat: '' });
      retryTimer = setTimeout(connect, wait);
    }
  }

  const tick = setInterval(() => {                           // watchdog: a stream that went silent is a dead connection
    if (gone()) { stop(); return; }
    if (mode === 'live' && state !== 'paused' && ctl && !ctl.signal.aborted && lastPart && Date.now() - lastPart > STALL_MS && ['live', 'stalled', 'offline'].includes(state)) ctl.abort();
  }, 1000);

  // The live stream stops (its connection closes) whenever Recordings is on screen, and starts again on Live.
  function liveOff() { if (ctl) ctl.abort(); if (early) { early.ctl.abort(); early = null; } clearTimeout(retryTimer); retryTimer = null; lastFrame = 0; }
  function pause() { paused = true; liveOff(); setState('paused', 'Paused.', { stat: '' }); pauseBtn.textContent = 'Resume'; }
  function resume() { paused = false; attempt = 0; lastFrame = 0; pauseBtn.textContent = 'Pause'; connect(); }
  pauseBtn.addEventListener('click', () => (paused ? resume() : pause()));
  fsBtn.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (view.requestFullscreen) view.requestFullscreen(); });
  const onVis = () => {
    if (mode !== 'live') return;
    if (document.hidden) { if (!paused) { liveOff(); setState('paused', 'Paused while this tab is hidden.', { stat: '' }); } }
    else if (!paused && state === 'paused') { attempt = 0; lastFrame = 0; connect(); }
  };
  document.addEventListener('visibilitychange', onVis);

  if (!relay) { setState('error', 'The camera relay address is not configured on this page.'); return; }
  const rec = recordings({ sb, relay, token, gone, stage, recCanvas, pMsg, pTitle, transport, evRow, rail, fsTarget: view, start });

  function setMode(m) {
    mode = m; root.dataset.mode = m;
    liveBtn.setAttribute('aria-pressed', String(m === 'live')); recBtn.setAttribute('aria-pressed', String(m === 'rec'));
    if (m === 'rec') { liveOff(); if (!paused) setState('paused', '', { stat: '' }); rec.enter(); }
    else { rec.leave(); writeHash('live'); if (!paused) { attempt = 0; connect(); } }
  }
  liveBtn.addEventListener('click', () => { if (mode !== 'live') setMode('live'); });
  recBtn.addEventListener('click', () => { if (mode !== 'rec') setMode('rec'); });
  setMode(mode);
}

// ---------------------------------------------------------------- recordings (the camera's SD card, via the relay)
// Contract: workspace-toolsmith/tickets/20261206-partner-wyze-continuous-sd-dashboard/RECORDINGS-API.md
// GET /v1/rec/days, /v1/rec/list?dir=, /v1/rec/play?dir=&seg= (same Bearer token and CORS as /v1/stream).
// Folders are UTC days (YYYYMMDD) or Uxxxx (clock not set). Times are shown in the partner's time zone.
const TZ = 'America/Chicago';
const NO_FW = 'Recordings not available yet (camera firmware not updated)';
const REACH = "Can't reach the camera relay. (This device must be on the Tailscale network, and the browser must allow local network access for this site.)";
const fmtKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtDay = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', month: 'short', day: 'numeric' });
const fmtTime = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit', second: '2-digit' });
const fmtHour = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric' });
const fmtZone = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'short' });
const dayKey = (t) => fmtKey.format(t);                                     // "2026-12-06" in Chicago
const zone = (t) => (fmtZone.formatToParts(t).find((p) => p.type === 'timeZoneName') || {}).value || '';
const compact = (k) => k.replace(/-/g, '');                                 // "2026-12-06" -> "20261206"
const expand = (d) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;
function shiftDay(k, n) { const t = Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10) + n); return new Date(t).toISOString().slice(0, 10); }
function realDate(k) { const t = Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)); return !isNaN(t) && new Date(t).toISOString().slice(0, 10) === k; }
const dayLabel = (k) => fmtDay.format(new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10), 18)));   // 18:00 UTC is always the same Chicago day
const mb = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} kB`);
// A minute's length is its own clock: CLOSE utc_end minus OPEN utc (start/end in the list). `frames` is the camera's
// encoded count; it is never turned into seconds at an assumed rate (order 20261206-recap6-dashboard-188s-labels).
const secsOf = (s) => (s.start != null && s.end != null && s.end >= s.start ? (s.end - s.start) / 1000 : null);
const fmtSecs = (x) => `${Math.round(x)} s`;
const clock = (x) => { x = Math.max(0, Math.round(x)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };

// Playback. The relay sends a minute as JPEG parts at PLAY_FPS, at the camera's own pace (real time), from its first
// frame. Every part is kept as it arrives, so the seek bar moves anywhere inside what has arrived at once, and a seek
// past it lands when the minute reaches that point. When the relay sends X-Pts-Ms on its parts it also honours
// &t=<s> (start a minute part-way); the player then reopens the minute at the asked-for time instead of waiting.
const PLAY_FPS = 8;
const CAM_FPS = 25;               // the camera plays a segment back at 25 fps (firmware playback.c FPS)
const SEG_S = 60;                 // the camera starts a new segment every 60 s (lmcamd -S default)
// Motion, found in the browser from the minute's own frames. Each part is shrunk to a 64x36 grey thumbnail cut into
// an 8x6 grid of cells; a cell MOVED when at least CELL_SHARE of its pixels changed brightness by more than DIFF since
// the part before. Something moving changes a patch of pixels, so one moved cell is enough; lamp flicker and sensor
// noise change scattered pixels and move no cell (measured on the camera's own lamp-lit and static minutes, order
// 20261208-producer-camera-page-fixes). LIGHT_CELLS or more cells at once is the light
// (a lamp going on or off), and the LIGHT_SETTLE_S after it is the camera's exposure catching up, not motion.
// Parts closer than MERGE_S join into one event. Events the relay itself reports (/v1/rec/events) replace these.
const DIFF = 25, CELL_SHARE = 0.4, LIGHT_CELLS = 24, LIGHT_SETTLE_S = 2, MERGE_S = 3;

function recordings({ sb, relay, token, gone, stage, recCanvas, pMsg, pTitle, transport, evRow, rail, fsTarget, start }) {
  const daySel = h('select', { class: 'rec-day', 'aria-label': 'Day' });
  const goIn = h('input', { class: 'rec-go', type: 'text', inputmode: 'numeric', placeholder: 'YYYY-MM-DD', 'aria-label': 'Go to a date (YYYY-MM-DD)', autocomplete: 'off', spellcheck: 'false' });
  const goBtn = h('button', { type: 'button', class: 'ghost' }, 'Open');
  const refBtn = h('button', { type: 'button', class: 'ghost' }, 'Refresh');
  const goErr = h('p', { class: 'rec-inerr', role: 'alert', hidden: '' });
  const listMsg = h('p', { class: 'rec-msg', role: 'status', 'aria-live': 'polite' });
  const list = h('ul', { class: 'rec-list', 'aria-label': 'Recorded minutes' });
  const autoIn = h('input', { type: 'checkbox', class: 'rec-auto' }); autoIn.checked = true;
  rail.append(h('div', { class: 'rec-tools' }, daySel, goIn, goBtn, refBtn), goErr, listMsg, list,
    h('label', { class: 'rec-autol' }, autoIn, ' Play on into the next minute'));

  // transport: play/pause, back/forward 10 s, the seek bar (buffered, played, events), time
  const playBtn = h('button', { type: 'button', class: 'rec-play', 'aria-label': 'Play' });
  const backBtn = h('button', { type: 'button', class: 'ghost rec-skip', 'aria-label': 'Back 10 seconds' }, '−10 s');
  const fwdBtn = h('button', { type: 'button', class: 'ghost rec-skip', 'aria-label': 'Forward 10 seconds' }, '+10 s');
  const bufEl = h('span', { class: 'rec-seek-buf' });
  const playedEl = h('span', { class: 'rec-seek-played' });
  const marks = h('span', { class: 'rec-seek-marks' });
  const thumb = h('span', { class: 'rec-seek-thumb' });
  const tip = h('span', { class: 'rec-seek-tip', hidden: '' });
  const seekEl = h('div', { class: 'rec-seek', role: 'slider', tabindex: '0', 'aria-label': 'Seek', 'aria-valuemin': '0', 'aria-valuemax': '0', 'aria-valuenow': '0' },
    h('span', { class: 'rec-seek-track' }, bufEl, playedEl, marks), thumb, tip);
  const timeEl = h('span', { class: 'rec-time' }, '0:00 / 0:00');
  transport.append(playBtn, backBtn, fwdBtn, seekEl, timeEl);

  let days = null;                 // [{dir,...}] from /v1/rec/days, or null when unavailable
  let daysMsg = null;              // why days is null: [text, kind], shown again after an input error
  let view = null;                 // { kind: 'day', key } | { kind: 'dir', dir }
  let segs = [];                   // the minutes on screen, newest first
  let listSeq = 0;
  let active = false;              // Recordings is the container's state
  let entered = false;             // the list has been loaded once
  let pending = start.mode === 'rec' && start.dir && start.seg ? { dir: start.dir, seg: start.seg } : null;   // a reload's minute
  let relaySeek = false;           // the relay sends X-Pts-Ms (and honours &t=)
  const relayEv = new Map();       // dir -> [{start, end, kind}] from /v1/rec/events, or null when the relay has none
  const found = new Map();         // "dir/seg" -> events found in the browser for a minute that has been read through
  let m = null;                    // the open minute (see open())
  let lastOwnStop = 0;

  // One authenticated GET. Returns { status, json?, res? }; status 0 means the relay could not be reached.
  async function get(path, { signal, raw = false } = {}) {
    for (let i = 0; i < 2; i++) {
      const tok = await token();
      if (!tok) return { status: 401 };
      let res;
      try { res = await fetch(relay + path, { headers: { Authorization: `Bearer ${tok}` }, cache: 'no-store', signal }); }
      catch (e) { if (signal && signal.aborted) throw e; return { status: 0 }; }
      if (res.status === 401 && i === 0) { const { data, error } = await sb.auth.refreshSession(); if (error || !data.session) return { status: 401 }; continue; }
      if (raw && res.ok) return { status: res.status, res };
      let json = null; try { json = await res.json(); } catch {}
      return { status: res.status, json };
    }
    return { status: 401 };
  }
  const statusText = (st, what) => st === 502 ? NO_FW
    : st === 0 ? REACH
    : st === 401 ? 'Your session ended. Sign in again to see recordings.'
    : st === 503 ? 'Recordings are not set up on the camera relay.'
    : `The camera relay answered ${st} for ${what}. Try Refresh.`;
  function setListMsg(text, kind = '') { listMsg.textContent = text; listMsg.className = `rec-msg${kind ? ' rec-' + kind : ''}`; }

  function fillDays() {
    daySel.textContent = '';
    if (!days) { daySel.append(h('option', { value: '' }, 'No days')); daySel.disabled = true; return; }
    const keys = new Set(), und = [];
    for (const d of days) {
      if (/^\d{8}$/.test(d.dir)) { const k = expand(d.dir); keys.add(k); keys.add(shiftDay(k, -1)); }   // a UTC folder spans two Chicago days
      else und.push(d.dir);
    }
    const today = dayKey(new Date());
    const ks = [...keys].filter((k) => k <= today).sort().reverse();
    for (const k of ks) daySel.append(h('option', { value: 'day:' + k }, dayLabel(k) + (k === today ? ' (today)' : '')));
    und.forEach((d, i) => daySel.append(h('option', { value: 'dir:' + d }, 'Undated (camera clock not set)' + (und.length > 1 ? ` · ${i + 1}` : ''))));
    daySel.disabled = !daySel.options.length;
    if (!daySel.options.length) daySel.append(h('option', { value: '' }, 'No days'));
  }

  // The Chicago day (or undated folder) a minute from the address belongs to.
  function viewOf(p) {
    if (!/^\d{8}$/.test(p.dir)) return { kind: 'dir', dir: p.dir };
    const t = Date.UTC(+p.dir.slice(0, 4), +p.dir.slice(4, 6) - 1, +p.dir.slice(6, 8), +p.seg.slice(0, 2), +p.seg.slice(2, 4), +p.seg.slice(4, 6));
    return isNaN(t) ? { kind: 'dir', dir: p.dir } : { kind: 'day', key: dayKey(new Date(t)) };
  }

  async function loadDays(keepView = false) {
    setListMsg('Loading recordings…');
    const r = await get('/v1/rec/days');
    if (gone()) return;
    if (r.status !== 200 || !r.json || !Array.isArray(r.json.days)) {
      days = null; fillDays(); segs = []; renderList();
      daysMsg = [statusText(r.status, 'the list of days'), r.status === 502 ? 'nofw' : 'err']; setListMsg(...daysMsg);
      return;
    }
    days = r.json.days; daysMsg = null; fillDays();
    if (keepView) relayEv.clear();
    if (!days.length) { segs = []; renderList(); setListMsg('No recordings on the card yet.'); return; }
    let v = keepView && view ? view : pending ? viewOf(pending) : null;
    if (v) { const val = v.kind === 'day' ? 'day:' + v.key : 'dir:' + v.dir; if ([...daySel.options].some((o) => o.value === val)) daySel.value = val; return openView(v); }
    daySel.selectedIndex = 0;
    openView(parseSel(daySel.value));
  }
  const parseSel = (v) => (v.startsWith('day:') ? { kind: 'day', key: v.slice(4) } : { kind: 'dir', dir: v.slice(4) });

  // What the relay can do beyond the recordings contract: /v1/status carries rec_caps {seek, events} when it can.
  // Without them the page finds motion itself in each minute it reads (found), and seeks inside what has arrived.
  let caps = null;
  async function loadCaps() {
    if (caps) return caps;
    const r = await get('/v1/status');
    caps = (r.status === 200 && r.json && r.json.rec_caps) || {};
    if (caps.seek) relaySeek = true;
    return caps;
  }
  async function loadRelayEvents(dirs) {
    if (!(await loadCaps()).events) return;
    for (const d of dirs) {
      if (relayEv.has(d)) continue;
      const r = await get(`/v1/rec/events?dir=${encodeURIComponent(d)}`);
      if (gone()) return;
      relayEv.set(d, r.status === 200 && r.json && Array.isArray(r.json.events)
        ? r.json.events.map((e) => ({ start: Date.parse(e.start), end: Date.parse(e.end || e.start), kind: e.kind || 'motion', score: e.score })).filter((e) => !isNaN(e.start))
        : null);
    }
  }
  // Clock seconds per playback second for a minute (end - start over frames at the camera's playback rate).
  const kOf = (s) => (secsOf(s) && s.closed && s.frames ? secsOf(s) / (s.frames / CAM_FPS) : 1);
  function eventsOf(s) {                                   // events inside minute s, in its playback seconds: [{at, len, kind, src}]
    const R = relayEv.get(s.dir);
    if (R && s.start != null) {
      const endMs = s.end ?? s.start + 60000, k = kOf(s);
      return R.filter((e) => e.end >= s.start && e.start <= endMs)
        .map((e) => ({ at: Math.max(0, (e.start - s.start) / 1000 / k), len: Math.max(0.5, (e.end - e.start) / 1000 / k), kind: e.kind, src: 'relay' }));
    }
    if (m && m.s.dir === s.dir && m.s.seg === s.seg) return m.events;
    return found.get(`${s.dir}/${s.seg}`) || null;
  }

  // Load the minutes for a Chicago day (from the one or two UTC folders it spans) or for one folder.
  async function openView(v, { typed = null, quiet = false } = {}) {
    view = v; const my = ++listSeq;
    goErr.hidden = true; goIn.removeAttribute('aria-invalid');
    if (!quiet) { setListMsg('Loading…'); segs = []; renderList(); }
    const dirs = v.kind === 'dir' ? [v.dir]
      : [compact(v.key), compact(shiftDay(v.key, 1))].filter((d) => typed || !days || days.some((x) => x.dir === d));
    const got = [], codes = [];
    for (const d of dirs) {                                   // one listing at a time: the camera serves two connections
      const r = await get(`/v1/rec/list?dir=${encodeURIComponent(d)}`);
      if (gone() || my !== listSeq) return;
      codes.push(r.status);
      if (r.status === 200 && r.json && Array.isArray(r.json.segments)) got.push(r.json);
      else if (r.status === 400) {
        goErr.textContent = `The camera relay did not accept “${typed ?? d}” as a day. Type a date as YYYY-MM-DD (for example ${dayKey(new Date())})${days && days.length ? ', or pick a day from the list' : ''}.`;
        goErr.hidden = false; goIn.setAttribute('aria-invalid', 'true');
        segs = []; renderList(); if (!days && daysMsg) setListMsg(...daysMsg); else setListMsg(''); return;
      }
    }
    const all = [];
    const newestDir = days && days.length ? days.map((x) => x.dir).filter((d) => /^\d{8}$/.test(d)).sort().pop() : null;
    for (const L of got) {
      const dated = /^\d{8}$/.test(L.dir);
      L.segments.forEach((s, i) => {
        let t = dated ? Date.parse(s.start || '') : NaN;
        if (dated && isNaN(t)) t = Date.UTC(+L.dir.slice(0, 4), +L.dir.slice(4, 6) - 1, +L.dir.slice(6, 8), +s.seg.slice(0, 2), +s.seg.slice(2, 4), +s.seg.slice(4, 6));
        const last = i === L.segments.length - 1;
        const fresh = dated ? (L.dir === newestDir || !days) && s.mtime && Math.abs(Date.now() / 1000 - s.mtime) < 600 : true;
        all.push({ dir: L.dir, seg: s.seg, t: dated ? t : null, n: i + 1, bytes: s.bytes || 0, frames: s.frames, start: Date.parse(s.start || '') || null, end: Date.parse(s.end || '') || null,
          closed: !!s.closed, now: !s.closed && last && fresh });
      });
    }
    let shown = v.kind === 'day' ? all.filter((s) => s.t != null && dayKey(new Date(s.t)) === v.key) : all;
    if (shown.some((s) => s.now && s.t != null)) shown.forEach((s) => { if (s.t == null) s.now = false; });   // a dated recording wins
    shown.sort((a, b) => (a.t != null && b.t != null ? b.t - a.t : b.n - a.n));
    if (m) { const same = shown.find((s) => s.dir === m.s.dir && s.seg === m.s.seg); if (same) refreshMinute(same); }
    segs = shown; renderList();
    const what = v.kind === 'day' ? dayLabel(v.key) : 'this folder';
    if (shown.length) setListMsg(`${shown.length} minute${shown.length === 1 ? '' : 's'} on ${v.kind === 'day' ? what : 'the card, recorded before the clock was set'}.`);
    else if (codes.length && codes.every((c) => c === 502)) setListMsg(NO_FW, 'nofw');
    else if (codes.some((c) => c !== 200 && c !== 404)) setListMsg(statusText(codes.find((c) => c !== 200 && c !== 404), 'the minutes list'), 'err');
    else setListMsg(`No recordings on ${what}.`);
    await loadRelayEvents(got.map((L) => L.dir));
    if (gone() || my !== listSeq) return;
    renderList(); if (m) drawEvents();
    if (pending) {                                            // a reload in Recordings: reopen the same minute
      const p = pending; pending = null;
      const s = segs.find((x) => x.dir === p.dir && x.seg === p.seg);
      if (s) { open(s); return; }
    }
    if (!m && active) { const s = segs.find((x) => x.closed) || segs[0]; if (s) open(s); }   // first visit: the latest finished minute
  }

  function renderList() {
    const top = list.scrollTop;
    list.textContent = '';
    let hour = null;
    for (const s of segs) {
      if (s.t != null) {
        const hk = fmtHour.format(new Date(s.t));
        if (hk !== hour) { hour = hk; list.append(h('li', { class: 'rec-hour', 'aria-hidden': 'true' }, hk)); }
      }
      const dur = secsOf(s) != null ? fmtSecs(secsOf(s)) : '';
      const label = s.t != null ? fmtTime.format(new Date(s.t)).toLowerCase() : `Minute ${s.n} · ${s.seg.replace('.264', '')}`;
      const ev = eventsOf(s);
      const kinds = ev && ev.length ? [...new Set(ev.map((e) => e.kind))] : [];
      const btn = h('button', { type: 'button', class: 'rec-seg', 'data-seg': `${s.dir}/${s.seg}` },
        h('span', { class: 'rec-t' }, label),
        s.now ? h('span', { class: 'rec-now' }, 'recording now') : !s.closed ? h('span', { class: 'rec-open' }, 'unfinished') : null,
        ...kinds.map((k) => h('span', { class: `rec-evtag rec-ev-${k}` }, k)),
        h('span', { class: 'rec-d' }, [dur, s.bytes ? mb(s.bytes) : ''].filter(Boolean).join(' · ')));
      if (m && m.s.dir === s.dir && m.s.seg === s.seg) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', () => open(s));
      list.append(h('li', {}, btn));
    }
    list.scrollTop = top;
  }
  const mark = () => list.querySelectorAll('.rec-seg').forEach((b) => { if (m && b.dataset.seg === `${m.s.dir}/${m.s.seg}`) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  const whenOf = (s) => (s.t != null ? `${dayLabel(dayKey(new Date(s.t)))}, ${fmtTime.format(new Date(s.t)).toLowerCase()} ${zone(new Date(s.t))}` : `Undated minute ${s.n}`);

  // ---------------------------------------------------------------- the player
  // m = { s, frames: [Blob], net, ctl, from, at, end, pos, playing, ... }. Positions are seconds of the minute's own
  // playback (part i sits at i / PLAY_FPS); `k` scales them to the minute's clock (end - start) for display.
  function open(s, { at = 0, play = true } = {}) {
    stopNet();
    const wall = secsOf(s), playLen = s.closed && s.frames ? s.frames / CAM_FPS : null;
    m = { s, frames: [], score: [], events: [], net: 'idle', ctl: null, from: 0, at: -1, end: null, playLen,
      k: wall && playLen ? wall / playLen : 1, pos: Math.max(0, at), playing: play && active, shown: -1, want: null, drawSeq: 0, ended: false,
      prevL: null, prevI: -1, scanned: false, err: null };
    pTitle.textContent = whenOf(s); mark(); if (active) writeHash('rec', s);
    recCanvas.getContext('2d').clearRect(0, 0, recCanvas.width, recCanvas.height);
    drawEvents(); paint();
    openNet(0);
    lastNow = 0; schedule();
  }
  // Seconds the minute lasts in playback time, as far as is known now.
  function total() {
    if (!m) return 0;
    if (m.end != null) return m.end / PLAY_FPS;
    if (m.playLen) return m.playLen;
    const s = m.s, got = (m.at + 1) / PLAY_FPS;
    if (!s.closed && s.start) return Math.max(got, Math.min(SEG_S, (Date.now() - s.start) / 1000));   // still being written: grows to one segment
    return Math.max(got, secsOf(s) || 0);
  }
  const has = (i) => !!(m && m.frames[i]);
  // The end of the run of parts that contains part i (exclusive), in seconds; i itself when it has not arrived.
  function runEnd(i) { let j = i; while (has(j)) j++; return j / PLAY_FPS; }

  function stopNet() { if (m && m.ctl) { m.ctl.abort(); m.ctl = null; lastOwnStop = Date.now(); } }
  async function openNet(fromS, tries = 0) {
    const mm = m; if (!mm) return;
    if (mm.ctl) { mm.ctl.abort(); lastOwnStop = Date.now(); }
    const my = new AbortController(); mm.ctl = my; mm.net = 'loading'; mm.err = null;
    mm.from = relaySeek && fromS > 0 ? Math.floor(fromS * PLAY_FPS) : 0;
    const q = `/v1/rec/play?dir=${encodeURIComponent(mm.s.dir)}&seg=${encodeURIComponent(mm.s.seg)}` + (mm.from ? `&t=${(mm.from / PLAY_FPS).toFixed(3)}` : '');
    paint();
    let r;
    try { r = await get(q, { signal: my.signal, raw: true }); }
    catch { return; }                                                   // aborted: another minute, a seek, or leaving
    if (gone() || my !== mm.ctl || mm !== m) { if (r && r.res) r.res.body.cancel().catch(() => {}); return; }
    if (r.status === 429) {
      // our own previous playback may still be closing on the relay: retry briefly before calling it busy
      if (Date.now() - lastOwnStop < 3000 && tries < 3) { await new Promise((ok) => setTimeout(ok, 700)); if (my === mm.ctl && mm === m && !gone()) openNet(fromS, tries + 1); return; }
      mm.ctl = null; mm.net = 'busy'; mm.err = 'Another recording is already playing in another window. Only one plays at a time, so the camera stays free for live view. Close it there, then pick the minute again.'; paint(); return;
    }
    if (r.status !== 200) {
      mm.ctl = null; mm.net = 'error';
      mm.err = r.status === 400 ? `The camera relay did not accept this minute (folder ${mm.s.dir}, segment ${mm.s.seg}).` : r.status === 502 ? NO_FW + '.' : statusText(r.status, 'this minute');
      paint(); return;
    }
    mm.net = 'streaming'; paint();
    let ended = null, n = 0;
    try {
      for await (const p of parts(r.res.body.getReader())) {
        if (gone() || my !== mm.ctl || mm !== m) { my.abort(); return; }
        if (p.hdr['content-type'] === 'image/jpeg') {
          n++;
          let i;
          if (p.hdr['x-pts-ms'] != null) { relaySeek = true; i = Math.round(+p.hdr['x-pts-ms'] * PLAY_FPS / 1000); }
          else i = mm.from + ((+p.hdr['x-frame'] || n) - 1);
          const blob = new Blob([p.body], { type: 'image/jpeg' });
          if (!mm.frames[i]) mm.frames[i] = blob;
          mm.at = Math.max(mm.at, i);
          sense(mm, i, blob); schedule();
        } else {
          let j = {}; try { j = JSON.parse(dec.decode(p.body)); } catch {}
          if (j.state === 'ended') ended = mm.from + (+j.frames || 0);
        }
      }
    } catch { if (my !== mm.ctl || my.signal.aborted) return; }
    if (my !== mm.ctl || mm !== m) return;
    mm.ctl = null;
    if (ended === null) { mm.net = 'cut'; mm.err = `The connection closed at ${clock(runEnd(mm.from))}, before the end of this minute.`; paint(); return; }
    if (ended === 0 && !mm.frames.length) { mm.net = 'error'; mm.err = 'This minute could not be played: the camera relay sent no pictures for it.'; paint(); return; }
    mm.net = 'done'; mm.end = Math.max(ended, mm.at + 1);
    paint();
    if (mm.from === 0) senseQ.then(() => {               // every part has been compared: the minute's events are final
      mm.scanned = true; found.set(`${mm.s.dir}/${mm.s.seg}`, mm.events);
      if (mm === m && !gone()) { renderList(); drawEvents(); }
    });
  }

  // Motion in the browser: compare each part with the one before it on a small grey thumbnail.
  const small = document.createElement('canvas'); small.width = 64; small.height = 36;
  const sctx = small.getContext('2d', { willReadFrequently: true });
  let senseQ = Promise.resolve();
  function sense(mm, i, blob) {
    senseQ = senseQ.then(async () => {
      if (mm !== m) return;
      let bmp; try { bmp = await createImageBitmap(blob, { resizeWidth: 64, resizeHeight: 36, resizeQuality: 'high' }); } catch { return; }
      sctx.drawImage(bmp, 0, 0, 64, 36); bmp.close();
      const d = sctx.getImageData(0, 0, 64, 36).data, L = new Uint8Array(64 * 36);
      for (let p = 0, q = 0; q < L.length; p += 4, q++) L[q] = (d[p] * 77 + d[p + 1] * 150 + d[p + 2] * 29) >> 8;
      if (mm.prevL && mm.prevI === i - 1) {
        let cells = 0;
        for (let cy = 0; cy < 6; cy++) for (let cx = 0; cx < 8; cx++) {
          let c = 0;
          for (let y = cy * 6; y < cy * 6 + 6; y++) for (let x = cx * 8; x < cx * 8 + 8; x++) if (Math.abs(L[y * 64 + x] - mm.prevL[y * 64 + x]) > DIFF) c++;
          if (c >= CELL_SHARE * 48) cells++;
        }
        mm.score[i] = cells;
        if (cells > 0) { mm.events = group(mm.score); if (!relayEv.get(mm.s.dir)) drawEvents(); }
      }
      mm.prevL = L; mm.prevI = i;
    });
  }
  function group(score) {
    const ev = [], last = {}; let lightAt = -1e9;
    for (let i = 0; i < score.length; i++) {
      if (!(score[i] > 0)) continue;
      const at = (i - 1) / PLAY_FPS;
      if (score[i] >= LIGHT_CELLS) lightAt = at;
      const kind = at - lightAt <= LIGHT_SETTLE_S ? 'light' : 'motion', e = last[kind];
      if (e && at - (e.at + e.len) <= MERGE_S) e.len = Math.max(e.len, i / PLAY_FPS - e.at);
      else ev.push(last[kind] = { at: Math.max(0, at), len: 1 / PLAY_FPS, kind, src: 'page' });
    }
    return ev.sort((a, b) => a.at - b.at);
  }

  function drawEvents() {
    marks.textContent = ''; evRow.textContent = '';
    if (!m) return;
    const ev = eventsOf(m.s) || [], T = total();
    const relayHas = !!relayEv.get(m.s.dir);
    for (const e of ev) {
      if (T > 0) marks.append(h('span', { class: `rec-mark rec-ev-${e.kind}`, 'data-src': e.src, style: `left:${Math.min(100, (e.at / T) * 100)}%;width:${Math.max(0.8, (e.len / T) * 100)}%` }));
      const t = m.s.start != null ? fmtTime.format(new Date(m.s.start + e.at * m.k * 1000)).toLowerCase() : clock(e.at * m.k);
      const b = h('button', { type: 'button', class: `rec-ev rec-ev-${e.kind}`, 'data-src': e.src }, h('span', { class: 'rec-ev-k' }, e.kind), h('span', { class: 'rec-ev-t' }, t));
      b.addEventListener('click', () => { seek(Math.max(0, e.at - 1)); m.playing = true; lastNow = 0; paint(); schedule(); });
      evRow.append(b);
    }
    if (!ev.length && (relayHas || m.scanned)) evRow.append(h('span', { class: 'rec-ev-none' }, 'Nothing moved in this minute.'));
  }

  function refreshMinute(s) {                              // the list was re-read: a growing minute may have closed
    if (!m || m.s === s) return;
    const was = m.s; m.s = s;
    if (!was.closed && s.closed && s.frames) { m.playLen = s.frames / CAM_FPS; const wall = secsOf(s); m.k = wall && m.playLen ? wall / m.playLen : 1; }
  }

  // Seek to t seconds (playback time). Inside what has arrived: at once. Past it: the relay restarts the minute at t
  // when it can; otherwise the player waits there and lands when the minute reaches it.
  function seek(t) {
    if (!m) return;
    const T = total();
    t = Math.max(0, Math.min(t, T));
    const done = m.end != null;
    if (done && t >= T - 1 / PLAY_FPS) t = Math.max(0, T - 1 / PLAY_FPS);     // past the end: the last picture
    m.pos = t; m.ended = false;
    const i = Math.floor(t * PLAY_FPS);
    if (!has(i) && m.net !== 'busy') {
      const streaming = m.ctl && (m.net === 'streaming' || m.net === 'loading');
      const ahead = streaming && i >= m.from && i <= m.at + 2 * PLAY_FPS;   // the stream gets there in under 2 s anyway
      if (relaySeek && !ahead) openNet(t);
      else if (!streaming) openNet(relaySeek ? t : 0);
    }
    paint();
  }

  // The display clock: moves the playhead in real time while playing and shows the part under it.
  let raf = 0, lastNow = 0;
  function loop(now) {
    raf = 0;
    if (gone()) { stopNet(); return; }
    if (!active || !m) return;
    const dt = lastNow ? Math.min(0.25, (now - lastNow) / 1000) : 0; lastNow = now;
    if (m.playing && !m.ended) {
      const i = Math.floor(m.pos * PLAY_FPS);
      const T = total();
      if (m.end != null && m.pos >= T - 1 / PLAY_FPS - 1e-6) {
        m.ended = true; m.playing = false; m.pos = Math.max(0, T - 1 / PLAY_FPS);
        if (autoIn.checked) { const nx = nextOf(m.s); if (nx) { open(nx); return schedule(); } }
      } else if (has(i)) {
        const np = m.pos + dt;
        m.pos = has(Math.floor(np * PLAY_FPS)) || (m.end != null && np * PLAY_FPS >= m.end) ? np : Math.max(m.pos, runEnd(i) - 1e-3);
      }
    }
    paint();
    schedule();
  }
  const schedule = () => { if (!raf && active && !gone()) raf = requestAnimationFrame(loop); };

  // Show the part under the playhead (or the nearest one before it) and update every control.
  function paint() {
    if (!m) { playBtn.disabled = true; stage.dataset.rstate = 'idle'; pMsg.textContent = active ? 'Pick a minute to play it here.' : ''; return; }
    const T = total(), i = Math.floor(m.pos * PLAY_FPS);
    let j = i; while (j >= 0 && !has(j)) j--;
    const here = has(i);
    if (j >= 0 && j !== m.shown) {
      const seq = ++m.drawSeq, blob = m.frames[j], mm = m; m.shown = j;
      createImageBitmap(blob).then((bmp) => {
        if (mm !== m || seq !== mm.drawSeq) { bmp.close(); return; }
        recCanvas.width = bmp.width; recCanvas.height = bmp.height; recCanvas.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
      }, () => {});
    }
    // state + message on the picture
    let rs, text = '';
    if (m.net === 'busy' || m.net === 'error') { rs = m.net; text = m.err; }
    else if (m.ended) { rs = 'ended'; }
    else if (here) { rs = m.playing ? 'playing' : 'paused'; }
    else if (m.net === 'cut' && !m.ctl) { rs = 'error'; text = m.err; }
    else if (j < 0 || i - j > 2) {
      rs = 'waiting';
      const gap = (i - Math.max(m.at, m.from - 1)) / PLAY_FPS;
      text = m.at < 0 ? 'Opening the recording…' : gap > 1.5 ? `Going to ${clock(m.pos * m.k)} · ${Math.ceil(gap)} s` : '';
    } else rs = m.playing ? 'playing' : 'paused';
    stage.dataset.rstate = rs; pMsg.textContent = text;
    // controls
    playBtn.disabled = m.net === 'busy' || m.net === 'error';
    const playing = m.playing && !m.ended;
    playBtn.dataset.on = playing ? '1' : ''; playBtn.setAttribute('aria-label', playing ? 'Pause' : m.ended ? 'Play again' : 'Play');
    const Tw = T * m.k, pw = Math.min(m.pos, T) * m.k;
    timeEl.textContent = `${clock(pw)} / ${clock(Tw)}${!m.s.closed && m.end == null ? ' +' : ''}`;
    seekEl.setAttribute('aria-valuemax', String(Math.round(Tw))); seekEl.setAttribute('aria-valuenow', String(Math.round(pw)));
    seekEl.setAttribute('aria-valuetext', `${clock(pw)} of ${clock(Tw)}`);
    const pct = T > 0 ? Math.min(100, (m.pos / T) * 100) : 0;
    playedEl.style.width = `${pct}%`; thumb.style.left = `${pct}%`;
    // buffered: the runs of parts that have arrived
    if (T > 0) {
      let html = []; let a = -1;
      const N = Math.max(m.at + 2, 0);
      for (let q = 0; q <= N; q++) {
        if (has(q) && a < 0) a = q;
        else if (!has(q) && a >= 0) { html.push([a, q]); a = -1; }
      }
      if (bufEl.childElementCount !== html.length) { bufEl.textContent = ''; html.forEach(() => bufEl.append(h('span', {}))); }
      html.forEach(([x, y], n) => { const e = bufEl.children[n]; e.style.left = `${(x / PLAY_FPS / T) * 100}%`; e.style.width = `${Math.min(100, ((y - x) / PLAY_FPS / T) * 100)}%`; });
    }
    if (ev_T !== T && T > 0) { ev_T = T; drawEventsMarksOnly(); }
  }
  let ev_T = 0;
  function drawEventsMarksOnly() {
    if (!m) return;
    const T = total(); marks.textContent = '';
    for (const e of eventsOf(m.s) || []) marks.append(h('span', { class: `rec-mark rec-ev-${e.kind}`, 'data-src': e.src, style: `left:${Math.min(100, (e.at / T) * 100)}%;width:${Math.max(0.8, (e.len / T) * 100)}%` }));
  }

  function nextOf(s) { return segs.filter((x) => (s.t != null ? x.t != null && x.t > s.t : x.dir === s.dir && x.n > s.n)).pop() || null; }   // segs are newest first

  function togglePlay() {
    if (!m) return;
    if (m.ended) { seek(0); m.playing = true; }
    else m.playing = !m.playing;
    if (m.playing && m.net !== 'streaming' && m.net !== 'loading' && m.net !== 'done' && !has(Math.floor(m.pos * PLAY_FPS))) openNet(m.pos);
    lastNow = 0; paint(); schedule();
  }
  playBtn.addEventListener('click', togglePlay);
  backBtn.addEventListener('click', () => { if (m) { seek(m.pos - 10 / m.k); schedule(); } });
  fwdBtn.addEventListener('click', () => { if (m) { seek(m.pos + 10 / m.k); schedule(); } });

  // Seek bar: click or drag anywhere; while dragging, the picture follows wherever parts have arrived.
  let drag = false, wasPlaying = false;
  const tAt = (x) => { const r = seekEl.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)) * total(); };
  function hover(e) {
    if (!m) return;
    const t = tAt(e.clientX), r = seekEl.getBoundingClientRect();
    tip.hidden = false; tip.textContent = clock(t * m.k); tip.style.left = `${Math.max(0, Math.min(r.width, e.clientX - r.left))}px`;
  }
  seekEl.addEventListener('pointerdown', (e) => {
    if (!m || e.button > 0) return;
    drag = true; wasPlaying = m.playing; m.playing = false; seekEl.setPointerCapture(e.pointerId);
    m.pos = tAt(e.clientX); m.ended = false; paint(); hover(e);
  });
  seekEl.addEventListener('pointermove', (e) => { hover(e); if (drag && m) { m.pos = tAt(e.clientX); paint(); } });
  const endDrag = (e) => { if (!drag || !m) return; drag = false; seek(tAt(e.clientX)); m.playing = wasPlaying; lastNow = 0; paint(); schedule(); };
  seekEl.addEventListener('pointerup', endDrag);
  seekEl.addEventListener('pointercancel', () => { drag = false; });
  seekEl.addEventListener('pointerleave', () => { if (!drag) tip.hidden = true; });
  seekEl.addEventListener('keydown', (e) => {
    if (!m) return;
    const step = { ArrowLeft: -5, ArrowRight: 5, PageDown: -10, PageUp: 10 }[e.key];
    if (step != null) { e.preventDefault(); seek(m.pos + step / m.k); schedule(); }
    else if (e.key === 'Home') { e.preventDefault(); seek(0); schedule(); }
    else if (e.key === 'End') { e.preventDefault(); seek(total()); schedule(); }
  });
  // Space / k play-pause while the player has focus (not while typing a date).
  fsTarget.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'k') && !/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName)) { e.preventDefault(); togglePlay(); }
  });
  stage.addEventListener('click', () => { if (active && m) togglePlay(); });

  daySel.addEventListener('change', () => { if (daySel.value) { goIn.value = ''; openView(parseSel(daySel.value)); } });
  function go() {
    const raw = goIn.value.trim();
    if (!raw) { goIn.focus(); return; }
    const mm = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw), k = mm && `${mm[1]}-${mm[2]}-${mm[3]}`;
    if (k && realDate(k)) openView({ kind: 'day', key: k }, { typed: raw });
    else openView({ kind: 'dir', dir: raw }, { typed: raw });              // a folder name such as U00a1; the relay judges it
  }
  goBtn.addEventListener('click', go);
  goIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  refBtn.addEventListener('click', () => loadDays(true));
  // Today's list grows by a minute a minute: re-list it every 60 s while Recordings is on screen.
  const auto = setInterval(() => {
    if (gone()) { clearInterval(auto); stopNet(); return; }
    if (active && !document.hidden && view && view.kind === 'day' && view.key === dayKey(new Date()) && days) openView(view, { quiet: true });
  }, 60000);

  return {
    // Entering keeps the minute and its parts; leaving pauses it (its parts keep arriving in the background).
    enter() {
      active = true; writeHash('rec', m && m.s);
      if (!entered) { entered = true; loadDays(); }
      else if (m && !m.ctl && m.net !== 'done' && m.net !== 'busy') openNet(relaySeek ? m.pos : 0);
      lastNow = 0; paint(); schedule();
    },
    leave() { active = false; if (m) m.playing = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } },
  };
}
