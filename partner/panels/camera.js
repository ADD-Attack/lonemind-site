// Panel: camera. Live video from our own camera, via the partner-only relay.
// No row in panel_data: the browser opens ONE authenticated stream with the signed-in session's access token.
// The relay refuses every request that is not the partner (anonymous, other users, expired, tampered).
// Page and config carry only the relay's web address; never the camera's address, a stream credential, or a service key.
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

// early: optional { token, ctl, res } — a stream request the shell already sent with the stored session's token,
// handed over only after the session check confirmed that same session. Used for the first connect only.
export function mount(body, { sb, cfg, early = null }) {
  const relay = ((cfg.camera || {}).relayUrl || '').replace(/\/$/, '');
  const canvas = h('canvas', { class: 'cam-canvas', width: '640', height: '360', 'aria-label': 'Live camera video' });
  const msg = h('div', { class: 'cam-msg', role: 'status', 'aria-live': 'polite' });
  const badge = h('span', { class: 'cam-badge' });
  const stage = h('div', { class: 'cam-stage', 'data-state': 'connecting' }, canvas, msg);
  const stat = h('span', { class: 'cam-stat' });
  const pauseBtn = h('button', { type: 'button', class: 'ghost' }, 'Pause');
  const fsBtn = h('button', { type: 'button', class: 'ghost' }, 'Full screen');
  const note = h('p', { class: 'cam-note' });
  body.append(h('div', { class: 'cam-bar' }, badge, stat, h('span', { class: 'cam-spacer' }), pauseBtn, fsBtn), stage, note);

  let ctl = null, paused = false, dead = false, attempt = 0, lastPart = 0, lastFrame = 0, shown = 0, fpsN = 0, fpsT = performance.now(), fps = 0;
  let skew = 0, calibrated = false, source = null, retryTimer = null, state = 'connecting';

  function setState(s, text, extra = {}) {
    state = s; stage.dataset.state = s; msg.textContent = text || '';
    badge.textContent = ({ live: 'LIVE', stalled: 'STALLED', offline: 'OFFLINE', connecting: 'CONNECTING', reconnecting: 'RECONNECTING', paused: 'PAUSED', error: 'UNAVAILABLE', ended: 'SIGNED OUT' })[s] || s;
    if (s === 'live' && source === 'camera' && !(cfg.camera && cfg.camera.verified === true)) badge.textContent = 'LIVE · UNVERIFIED';
    badge.className = `cam-badge cam-${s}`;
    if (extra.stat !== undefined) stat.textContent = extra.stat;
  }
  function sourceNote() {
    note.textContent = source === 'synthetic-test'
      ? 'TEST STREAM. This is a synthetic picture from the relay, not the camera. The real camera connection is unverified until our own firmware boots on the camera.'
      : source === 'camera' ? 'Source: the camera, via the relay on our own network, then to this page. Not routed through any Wyze service.' + (cfg.camera && cfg.camera.verified === true ? '' : ' UNVERIFIED: this connection has not yet been confirmed on our own firmware.') : '';
    stage.classList.toggle('cam-test', source === 'synthetic-test');
  }
  const gone = () => dead || !body.isConnected;
  function stop() { dead = true; if (ctl) ctl.abort(); if (early) { early.ctl.abort(); early = null; } clearInterval(tick); clearTimeout(retryTimer); document.removeEventListener('visibilitychange', onVis); }

  async function token() {
    const { data } = await sb.auth.getSession();
    return data && data.session ? data.session.access_token : null;
  }
  // Clock offset between relay and this browser, so latency is real, not skew. It runs ALONGSIDE the stream
  // (it used to run before it: five round trips ahead of the first frame). The latency readout stays empty
  // until it is done and a full second of frames has been counted. A failure here only leaves the readout empty;
  // the stream itself reports auth and connection errors.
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
    if (gone() || paused) return;
    clearTimeout(retryTimer);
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
        if (gone() || my !== ctl) return;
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
      if (gone() || my.signal.aborted && paused) return;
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
    if (state !== 'paused' && ctl && !ctl.signal.aborted && lastPart && Date.now() - lastPart > STALL_MS && ['live', 'stalled', 'offline'].includes(state)) ctl.abort();
    if (ctl && ctl.signal.aborted && !paused && !retryTimer) { /* handled by catch */ }
  }, 1000);
  // an aborted-by-watchdog read lands in catch (not paused): it schedules the reconnect.

  function pause() { paused = true; if (ctl) ctl.abort(); clearTimeout(retryTimer); setState('paused', 'Paused.', { stat: '' }); pauseBtn.textContent = 'Resume'; }
  function resume() { paused = false; attempt = 0; lastFrame = 0; pauseBtn.textContent = 'Pause'; connect(); }
  pauseBtn.addEventListener('click', () => (paused ? resume() : pause()));
  fsBtn.addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else if (stage.requestFullscreen) stage.requestFullscreen(); });
  const onVis = () => { if (document.hidden) { if (!paused) { ctl && ctl.abort(); clearTimeout(retryTimer); setState('paused', 'Paused while this tab is hidden.', { stat: '' }); } } else if (!paused && state === 'paused') { attempt = 0; lastFrame = 0; connect(); } };
  document.addEventListener('visibilitychange', onVis);

  if (!relay) { setState('error', 'The camera relay address is not configured on this page.'); return; }
  connect();
  recordings(body, { sb, relay, token });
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
// encoded count at ~24.5 fps, a rate that drifts minute to minute, so it is never turned into seconds here
// (order 20261206-recap6-dashboard-188s-labels: dividing it by 8 printed "188 s" on a 61 s minute).
const PLAY_FPS = 8;                                   // playback parts per second (RECORDINGS-API: JPEG parts at 8 fps)
const secsOf = (s) => (s.start != null && s.end != null && s.end >= s.start ? (s.end - s.start) / 1000 : null);
const fmtSecs = (x) => `${Math.round(x)} s`;

function recordings(body, { sb, relay, token }) {
  const daySel = h('select', { class: 'rec-day', 'aria-label': 'Day' });
  const goIn = h('input', { class: 'rec-go', type: 'text', inputmode: 'numeric', placeholder: 'YYYY-MM-DD', 'aria-label': 'Go to a date (YYYY-MM-DD)', autocomplete: 'off', spellcheck: 'false' });
  const goBtn = h('button', { type: 'button', class: 'ghost' }, 'Open');
  const refBtn = h('button', { type: 'button', class: 'ghost' }, 'Refresh');
  const goErr = h('p', { class: 'rec-inerr', role: 'alert', hidden: '' });
  const listMsg = h('p', { class: 'rec-msg', role: 'status', 'aria-live': 'polite' });
  const list = h('ul', { class: 'rec-list', 'aria-label': 'Recorded minutes' });
  const pCanvas = h('canvas', { class: 'cam-canvas rec-canvas', width: '640', height: '360', 'aria-label': 'Recording playback' });
  const pMsg = h('div', { class: 'cam-msg', role: 'status', 'aria-live': 'polite' }, 'Pick a minute to play it here.');
  const pStage = h('div', { class: 'cam-stage rec-stage', 'data-state': 'idle' }, pCanvas, pMsg);
  const pTitle = h('span', { class: 'rec-ptitle' }, 'Playback');
  const pStat = h('span', { class: 'cam-stat' });
  const stopBtn = h('button', { type: 'button', class: 'ghost', disabled: '' }, 'Stop');
  const autoIn = h('input', { type: 'checkbox', class: 'rec-auto' });
  const meter = h('span', { class: 'fill' });
  body.append(h('section', { class: 'rec', 'aria-labelledby': 'rec-h' },
    h('div', { class: 'rec-head' }, h('h3', { id: 'rec-h' }, 'Recordings'), h('span', { class: 'rec-sub' }, `From the camera's SD card · times in Chicago time`)),
    h('div', { class: 'rec-tools' }, daySel, h('span', { class: 'rec-or' }, 'or'), goIn, goBtn, h('span', { class: 'cam-spacer' }), refBtn),
    goErr,
    h('div', { class: 'rec-body' },
      h('div', { class: 'rec-col' }, listMsg, list),
      h('div', { class: 'rec-player' },
        h('div', { class: 'cam-bar' }, pTitle, pStat, h('span', { class: 'cam-spacer' }), stopBtn),
        pStage,
        h('span', { class: 'meter rec-meter' }, meter),
        h('label', { class: 'rec-autol' }, autoIn, ' Play the next minute when this one ends')))));

  const gone = () => !body.isConnected;
  let days = null;                 // [{dir,...}] from /v1/rec/days, or null when unavailable
  let daysMsg = null;              // why days is null: [text, kind], shown again after an input error
  let view = null;                 // { kind: 'day', key } | { kind: 'dir', dir }
  let segs = [];                   // the minutes on screen, newest first
  let listSeq = 0;
  let pctl = null, cur = null, frame = 0, lastOwnStop = 0;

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
    if (!days.length) { segs = []; renderList(); setListMsg('No recordings on the card yet.'); return; }
    if (keepView && view) { const v = view.kind === 'day' ? 'day:' + view.key : 'dir:' + view.dir; if ([...daySel.options].some((o) => o.value === v)) daySel.value = v; return openView(view); }
    daySel.selectedIndex = 0;
    openView(parseSel(daySel.value));
  }
  const parseSel = (v) => (v.startsWith('day:') ? { kind: 'day', key: v.slice(4) } : { kind: 'dir', dir: v.slice(4) });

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
    segs = shown; renderList();
    const what = v.kind === 'day' ? dayLabel(v.key) : 'this folder';
    if (shown.length) setListMsg(`${shown.length} minute${shown.length === 1 ? '' : 's'} on ${v.kind === 'day' ? what : 'the card, recorded before the clock was set'}. Click one to play it.`);
    else if (codes.length && codes.every((c) => c === 502)) setListMsg(NO_FW, 'nofw');
    else if (codes.some((c) => c !== 200 && c !== 404)) setListMsg(statusText(codes.find((c) => c !== 200 && c !== 404), 'the minutes list'), 'err');
    else setListMsg(`No recordings on ${what}.`);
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
      const btn = h('button', { type: 'button', class: 'rec-seg', 'data-seg': `${s.dir}/${s.seg}` },
        h('span', { class: 'rec-t' }, label),
        s.now ? h('span', { class: 'rec-now' }, 'recording now') : !s.closed ? h('span', { class: 'rec-open' }, 'unfinished') : null,
        h('span', { class: 'rec-d' }, [dur, s.bytes ? mb(s.bytes) : ''].filter(Boolean).join(' · ')));
      if (cur && cur.dir === s.dir && cur.seg === s.seg) btn.setAttribute('aria-current', 'true');
      btn.addEventListener('click', () => play(s));
      list.append(h('li', {}, btn));
    }
    list.scrollTop = top;
  }
  const mark = () => list.querySelectorAll('.rec-seg').forEach((b) => { if (cur && b.dataset.seg === `${cur.dir}/${cur.seg}`) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });

  function setP(state, text, statText) {
    pStage.dataset.state = state; pMsg.textContent = text || '';
    if (statText !== undefined) pStat.textContent = statText;
    stopBtn.disabled = !(state === 'loading' || state === 'playing');
  }
  const whenOf = (s) => (s.t != null ? `${dayLabel(dayKey(new Date(s.t)))}, ${fmtTime.format(new Date(s.t)).toLowerCase()} ${zone(new Date(s.t))}` : `Undated minute ${s.n}`);
  function progress(s) {
    const total = secsOf(s), at = frame / PLAY_FPS;
    meter.style.width = total ? `${Math.min(100, (at / total) * 100)}%` : '0%';
    pStat.textContent = total ? `${fmtSecs(Math.min(at, total))} of ${fmtSecs(total)}` : `${fmtSecs(at)}${s.now ? ' · following the live recording' : ''}`;
  }

  function stopPlay(byUser) {
    if (pctl) { pctl.abort(); pctl = null; lastOwnStop = Date.now(); }
    if (byUser && cur) setP('stopped', `Stopped at frame ${frame}.`);
  }

  async function play(s, tries = 0) {
    stopPlay(false);
    const my = new AbortController(); pctl = my; cur = s; frame = 0; mark();
    pTitle.textContent = whenOf(s); meter.style.width = '0%';
    setP('loading', 'Opening the recording…', '');
    let r;
    try { r = await get(`/v1/rec/play?dir=${encodeURIComponent(s.dir)}&seg=${encodeURIComponent(s.seg)}`, { signal: my.signal, raw: true }); }
    catch { return; }                                                   // aborted by Stop or another click
    if (gone() || my !== pctl) { if (r && r.res) r.res.body.cancel().catch(() => {}); return; }
    if (r.status === 429) {
      // our own previous playback may still be closing on the relay: retry briefly before calling it busy
      if (Date.now() - lastOwnStop < 3000 && tries < 3) { await new Promise((ok) => setTimeout(ok, 700)); if (my === pctl && !gone()) play(s, tries + 1); return; }
      pctl = null; setP('busy', 'Another recording is already playing. Only one plays at a time, so the camera stays free for live view. Stop it (or close the other window playing it), then click the minute again.', '');
      return;
    }
    if (r.status === 400) { pctl = null; setP('error', `The camera relay did not accept this minute (folder ${s.dir}, segment ${s.seg}).`, ''); return; }
    if (r.status !== 200) { pctl = null; setP(r.status === 502 ? 'nofw' : 'error', statText(r.status), ''); return; }
    let ended = null;
    try {
      setP('playing', '', '');
      for await (const p of parts(r.res.body.getReader())) {
        if (gone() || my !== pctl) { my.abort(); return; }
        if (p.hdr['content-type'] === 'image/jpeg') {
          const bmp = await createImageBitmap(new Blob([p.body], { type: 'image/jpeg' }));
          if (my !== pctl) { bmp.close(); return; }
          pCanvas.width = bmp.width; pCanvas.height = bmp.height; pCanvas.getContext('2d').drawImage(bmp, 0, 0); bmp.close();
          frame = +p.hdr['x-frame'] || frame + 1; progress(s);
        } else {
          let j = {}; try { j = JSON.parse(dec.decode(p.body)); } catch {}
          if (j.state === 'ended') ended = +j.frames || 0;
        }
      }
    } catch { if (my !== pctl || my.signal.aborted) return; }
    if (my !== pctl) return;
    pctl = null;
    if (ended === null) { setP('error', `The connection closed after ${frame} frame${frame === 1 ? '' : 's'}, before the end of this minute.`); return; }
    if (ended === 0) { setP('error', 'This minute could not be played: the camera relay sent no pictures for it.', ''); return; }
    meter.style.width = '100%';
    const len = secsOf(s) ?? ended / PLAY_FPS;
    setP('ended', `Finished: ${fmtSecs(len)} played.`, `${fmtSecs(len)} of ${fmtSecs(len)}`);
    if (autoIn.checked) playNext(s);
  }
  async function playNext(s) {
    const later = (list) => list.filter((x) => (s.t != null ? x.t != null && x.t > s.t : x.dir === s.dir && x.n > s.n)).pop();   // segs are newest first
    let nx = later(segs);
    if (!nx && view) { await openView(view, { quiet: true }); nx = later(segs); }
    if (nx && !gone() && !pctl) play(nx);
  }
  const statText = (st) => (st === 502 ? NO_FW + '.' : statusText(st, 'this minute'));

  stopBtn.addEventListener('click', () => stopPlay(true));
  daySel.addEventListener('change', () => { if (daySel.value) { goIn.value = ''; openView(parseSel(daySel.value)); } });
  function go() {
    const raw = goIn.value.trim();
    if (!raw) { goIn.focus(); return; }
    const m = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(raw), k = m && `${m[1]}-${m[2]}-${m[3]}`;
    if (k && realDate(k)) openView({ kind: 'day', key: k }, { typed: raw });
    else openView({ kind: 'dir', dir: raw }, { typed: raw });              // a folder name such as U00a1; the relay judges it
  }
  goBtn.addEventListener('click', go);
  goIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  refBtn.addEventListener('click', () => loadDays(true));
  // Today's list grows by a minute a minute: re-list it every 60 s while it is on screen and nothing is loading.
  const auto = setInterval(() => {
    if (gone()) { clearInterval(auto); stopPlay(false); return; }
    if (!document.hidden && view && view.kind === 'day' && view.key === dayKey(new Date()) && days) openView(view, { quiet: true });
  }, 60000);
  loadDays();
}
