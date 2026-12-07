/* Google sign-in and the key file in the user's own Drive (order 20261206-spider-lonemind-web-codex-byok).
   Sign-in: Google Identity Services token client (popup). No client secret, no LoneMind server.
   Storage: one file, lonemind-web-keys.json, in the Drive "appDataFolder": a hidden folder that only
   this app can see, inside the signed-in user's own Drive. Scope drive.appdata cannot see any other file.
   The access token and the key live in this tab's memory only; nothing is written to localStorage. */

const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const FILE = 'lonemind-web-keys.json';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

let token = null;        // { access_token, expires_at }
let tokenClient = null;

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
      callback: (r) => {
        if (r.error) return reject(new Error('Google sign-in: ' + (r.error_description || r.error)));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/drive.appdata')) {
          return reject(new Error('Google sign-in finished without Drive app-folder access, so the key cannot be stored. Sign in again and allow it.'));
        }
        token = { access_token: r.access_token, expires_at: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 };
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
}

async function g(url, opts = {}) {
  if (!signedIn()) throw new Error('not signed in to Google');
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + token.access_token, ...(opts.headers || {}) } });
  if (!r.ok) {
    let msg = r.status + '';
    try { const j = await r.json(); msg += ' ' + (j.error?.message || ''); } catch (_) {}
    throw new Error('Google answered ' + msg.trim());
  }
  return r;
}

export async function profile() {
  const r = await g('https://www.googleapis.com/oauth2/v3/userinfo');
  const j = await r.json();
  return { email: j.email || '', name: j.name || '', picture: j.picture || '' };
}

async function findFile() {
  const q = encodeURIComponent("name='" + FILE + "' and trashed=false");
  const r = await g(DRIVE + '/files?spaces=appDataFolder&q=' + q + '&fields=files(id,name,modifiedTime)&pageSize=10');
  const j = await r.json();
  return (j.files || [])[0] || null;
}

// Read the key back from Drive. Returns { key, modifiedTime, fileId } or null when there is no file.
export async function readKey() {
  const f = await findFile();
  if (!f) return null;
  const r = await g(DRIVE + '/files/' + encodeURIComponent(f.id) + '?alt=media');
  const j = await r.json();
  if (!j || typeof j.anthropic_api_key !== 'string') throw new Error('the key file in your Drive is not in the expected shape');
  return { key: j.anthropic_api_key, modifiedTime: f.modifiedTime, fileId: f.id };
}

// Write the key to the app folder (create or replace the one file).
export async function writeKey(key) {
  const body = JSON.stringify({ app: 'lonemind-web', anthropic_api_key: key, saved_at: new Date().toISOString() });
  const f = await findFile();
  if (f) {
    await g(UPLOAD + '/files/' + encodeURIComponent(f.id) + '?uploadType=media', {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body
    });
    return f.id;
  }
  const boundary = 'lmweb' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' });
  const multipart =
    '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + meta + '\r\n' +
    '--' + boundary + '\r\nContent-Type: application/json\r\n\r\n' + body + '\r\n' +
    '--' + boundary + '--';
  const r = await g(UPLOAD + '/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: multipart
  });
  return (await r.json()).id;
}

export async function deleteKey() {
  const f = await findFile();
  if (!f) return false;
  await g(DRIVE + '/files/' + encodeURIComponent(f.id), { method: 'DELETE' });
  return true;
}
