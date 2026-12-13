/* Lonemind Web (/web2) · Google sign-in and the user's own Drive app folder
   (order 20261207-partner-lonemind-web-agent-parity; grown from /web's js/google.js, which is left untouched).
   Sign-in: Google Identity Services token client (popup). No client secret, no LoneMind server.
   Storage: the Drive "appDataFolder", a hidden folder inside the signed-in user's own Drive that only this
   app can see. Scope drive.appdata cannot see any other file. Two kinds of file live there:
     - lonemind-web-keys.json, the Claude key (unchanged from /web);
     - the agent's files: plain markdown and JSON, read and written by name (see parity-core.js).
   Scopes: identity (openid email) + drive.appdata, nothing else, include_granted_scopes off: the partner's
   minimal-scope ruling (register 1405, order 20261208-partner-google-signin-minimal-scopes).
   The access token and the key live in this tab's memory only; nothing is written to localStorage. */

const SCOPES = 'openid email https://www.googleapis.com/auth/drive.appdata';
const FILE = 'lonemind-web-keys.json';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

let token = null;        // { access_token, expires_at }
let tokenClient = null;
const ids = new Map();   // file name -> Drive file id, as last seen
// file name -> { id, modifiedTime, text }: the text as last read or written here. An entry is dropped as soon as a listing
// shows a different id or modified time for that name, so a change made anywhere else is always read again.
const kept = new Map();
const listed = new Map();   // file name -> modifiedTime, from the last listing or write

export function clientId() { return (window.LM_WEB && window.LM_WEB.GOOGLE_CLIENT_ID) || ''; }
export function signedIn() { return !!token && Date.now() < token.expires_at; }

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('could not load Google sign-in (accounts.google.com). Check a blocker or the network.'));
    document.head.appendChild(s);
  });
}

export async function signIn() {
  const id = clientId();
  if (!id) throw new Error('Google sign-in has no client ID yet (an owner step). Use the this-tab-only key for now.');
  await loadGis();
  return new Promise((resolve, reject) => {
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: id,
      scope: SCOPES,
      include_granted_scopes: false,
      callback: (r) => {
        if (r.error) return reject(new Error('Google sign-in: ' + (r.error_description || r.error)));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.appdata')) {
          return reject(new Error('Google sign-in finished without Drive app-folder access, so nothing can be stored. Sign in again and allow it.'));
        }
        token = { access_token: r.access_token, expires_at: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 };
        ids.clear(); kept.clear(); listed.clear();
        resolve();
      },
      error_callback: (e) => reject(new Error('Google sign-in closed: ' + (e && (e.message || e.type) || 'cancelled')))
    });
    tokenClient.requestAccessToken({ prompt: '' });
  });
}

export function signOut() {
  if (token && window.google?.accounts?.oauth2) google.accounts.oauth2.revoke(token.access_token, () => {});
  token = null;
  ids.clear(); kept.clear(); listed.clear();
}

async function g(url, opts = {}) {
  if (!signedIn()) throw new Error('not signed in to Google (the sign-in lasts about an hour; sign in again)');
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token.access_token, ...(opts.headers || {}) } });
  if (!r.ok) {
    let msg = r.status + '';
    try { const j = await r.json(); msg += ' ' + (j.error?.message || ''); } catch (_) {}
    const err = new Error('Google answered ' + msg.trim());
    err.status = r.status;
    throw err;
  }
  return r;
}

export async function profile() {
  const r = await g('https://www.googleapis.com/oauth2/v3/userinfo');
  const j = await r.json();
  return { email: j.email || '' };  // openid + email only: no name or photo is asked for
}

/* ── files in the app folder, by name ──────────────────────────── */
// Every file in the app folder: [{ id, name, modifiedTime, size }], newest first.
export async function listFiles() {
  const out = [];
  let page = '';
  do {
    const r = await g(DRIVE + '/files?spaces=appDataFolder&orderBy=modifiedTime%20desc&fields=nextPageToken,files(id,name,modifiedTime,size)&pageSize=200' + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
    const j = await r.json();
    (j.files || []).forEach((f) => out.push({ id: f.id, name: f.name, modifiedTime: f.modifiedTime, size: Number(f.size) || 0 }));
    page = j.nextPageToken || '';
  } while (page);
  ids.clear(); listed.clear();
  for (let i = out.length - 1; i >= 0; i--) { ids.set(out[i].name, out[i].id); listed.set(out[i].name, out[i].modifiedTime); }   // newest copy of a name wins
  for (const [name, k] of kept) if (ids.get(name) !== k.id || listed.get(name) !== k.modifiedTime) kept.delete(name);
  return out;
}

async function findByName(name) {
  const q = encodeURIComponent("name='" + name.replace(/['\\]/g, '\\$&') + "' and trashed=false");
  const r = await g(DRIVE + '/files?spaces=appDataFolder&orderBy=modifiedTime%20desc&q=' + q + '&fields=files(id,name,modifiedTime)&pageSize=10');
  const j = await r.json();
  const f = (j.files || [])[0] || null;
  if (f) { ids.set(name, f.id); listed.set(name, f.modifiedTime); } else { ids.delete(name); listed.delete(name); }
  const k = kept.get(name);
  if (k && (!f || f.id !== k.id || f.modifiedTime !== k.modifiedTime)) kept.delete(name);
  return f;
}

// Read one file's text. Returns { text, id } or null when there is no such file.
// By default a text already held here is reused while the last listing still shows the same id and modified time.
// fresh: true always asks Drive for the file's current state first; used before every change to a file.
export async function readFile(name, { fresh = false } = {}) {
  if (!fresh) { const k = kept.get(name); if (k) return { text: k.text, id: k.id }; }
  let id = ids.get(name);
  if (fresh || !id || !listed.has(name)) { const f = await findByName(name); if (!f) return null; id = f.id; }
  const k = kept.get(name);
  if (k && k.id === id) return { text: k.text, id };          // findByName just confirmed it has not changed
  try {
    const r = await g(DRIVE + '/files/' + encodeURIComponent(id) + '?alt=media');
    const text = await r.text();
    kept.set(name, { id, modifiedTime: listed.get(name), text });
    return { text, id };
  } catch (e) {
    if (e.status !== 404) throw e;
    ids.delete(name); listed.delete(name); kept.delete(name);   // the file went away since it was last seen
    return null;
  }
}

// Create or replace one file by name.
export async function writeFile(name, text, mime) {
  const type = mime || 'text/plain';
  const done = async (r) => { const j = await r.json(); ids.set(name, j.id); listed.set(name, j.modifiedTime); kept.set(name, { id: j.id, modifiedTime: j.modifiedTime, text }); return j.id; };
  const known = ids.get(name) || (await findByName(name))?.id;
  if (known) {
    try {
      return await done(await g(UPLOAD + '/files/' + encodeURIComponent(known) + '?uploadType=media&fields=id,modifiedTime', {
        method: 'PATCH', headers: { 'Content-Type': type }, body: text
      }));
    } catch (e) {
      if (e.status !== 404) throw e;
      ids.delete(name); listed.delete(name); kept.delete(name);   // it was removed meanwhile: create it again below
    }
  }
  const boundary = 'lmweb' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name, parents: ['appDataFolder'], mimeType: type });
  const multipart =
    '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n' +
    '--' + boundary + '\r\nContent-Type: ' + type + '\r\n\r\n' + text + '\r\n' +
    '--' + boundary + '--';
  return done(await g(UPLOAD + '/files?uploadType=multipart&fields=id,modifiedTime', {
    method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multipart
  }));
}

export async function removeFile(name) {
  const f = await findByName(name);
  ids.delete(name); listed.delete(name); kept.delete(name);
  if (!f) return false;
  await g(DRIVE + '/files/' + encodeURIComponent(f.id), { method: 'DELETE' });
  return true;
}

/* ── the key file (same shape and calls as /web) ───────────────── */
// Read the key back from Drive. Returns { key, modifiedTime, fileId } or null when there is no file.
export async function readKey() {
  const f = await findByName(FILE);
  if (!f) return null;
  const r = await g(DRIVE + '/files/' + encodeURIComponent(f.id) + '?alt=media');
  const j = await r.json();
  if (!j || typeof j.anthropic_api_key !== 'string') throw new Error('the key file in your Drive is not in the expected shape');
  return { key: j.anthropic_api_key, modifiedTime: f.modifiedTime, fileId: f.id };
}

// Write the key to the app folder (create or replace the one file).
export async function writeKey(key) {
  const body = JSON.stringify({ app: 'lonemind-web', anthropic_api_key: key, saved_at: new Date().toISOString() });
  return writeFile(FILE, body, 'application/json');
}

export function deleteKey() { return removeFile(FILE); }
