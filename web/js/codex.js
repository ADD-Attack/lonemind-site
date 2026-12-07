/* Codex of Weights · module loader (order 20261206-spider-lonemind-web-codex-byok).
   A module is a manifest (codex/<id>/module.json) naming a charter, its tools, and pinned files:
   a runtime, a tool adapter and a weights file, each with a SHA-256. Nothing is fetched until a
   module is asked for. Each file is fetched, hashed in the browser (SubtleCrypto), compared with
   the pin, kept in the Cache API for next time, and only then run, in a Web Worker. */

const CACHE = 'lonemind-codex-v1';
const REGISTRY_URL = new URL('../codex/registry.json', import.meta.url);

const loaded = new Map();   // id -> { manifest, worker, pending, files }
let registry = null;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function getRegistry() {
  if (registry) return registry;
  const r = await fetch(REGISTRY_URL, { cache: 'no-cache' });
  if (!r.ok) throw new Error('could not read the Codex registry (' + r.status + ')');
  registry = await r.json();
  return registry;
}

export function isLoaded(id) { return loaded.has(id); }
export function loadedManifest(id) { return loaded.get(id)?.manifest || null; }

async function fetchPinned(url, pin, onStep) {
  const cache = 'caches' in self ? await caches.open(CACHE) : null;
  const key = new URL(url.href);
  key.searchParams.set('codex-sha256', pin.sha256);   // one cache entry per pinned version
  let res = cache ? await cache.match(key.href) : null;
  let from = 'cache';
  let buf = res ? await res.arrayBuffer() : null;
  let got = buf ? hex(await crypto.subtle.digest('SHA-256', buf)) : null;
  if (got !== pin.sha256) {
    if (cache && res) await cache.delete(key.href);
    from = 'network';
    res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(url.pathname + ' answered ' + res.status);
    buf = await res.arrayBuffer();
    got = hex(await crypto.subtle.digest('SHA-256', buf));
  }
  if (got !== pin.sha256) {
    throw new Error(url.pathname + ' failed its hash check: expected ' + pin.sha256.slice(0, 12) + '…, got ' + got.slice(0, 12) + '…. Not run.');
  }
  if (pin.bytes && buf.byteLength !== pin.bytes) throw new Error(url.pathname + ' has the wrong size. Not run.');
  if (cache && from === 'network') await cache.put(key.href, new Response(buf.slice(0)));
  onStep && onStep({ file: url.pathname, sha256: got, bytes: buf.byteLength, from });
  return buf;
}

export async function loadModule(id, onStep) {
  if (loaded.has(id)) return loaded.get(id).summary;
  const reg = await getRegistry();
  const entry = reg.modules.find((m) => m.id === id);
  if (!entry) throw new Error('no module "' + id + '" in the Codex registry. Known: ' + reg.modules.map((m) => m.id).join(', '));
  const mUrl = new URL(entry.manifest, REGISTRY_URL);
  const mBuf = await fetchPinned(mUrl, { sha256: entry.sha256 }, onStep);
  const manifest = JSON.parse(new TextDecoder().decode(mBuf));
  const base = mUrl;
  const files = [];
  const scripts = [];
  for (const f of [manifest.runtime, manifest.adapter]) {
    const buf = await fetchPinned(new URL(f.url, base), f, (s) => { files.push(s); onStep && onStep(s); });
    scripts.push(URL.createObjectURL(new Blob([buf], { type: 'text/javascript' })));
  }
  const weights = await fetchPinned(new URL(manifest.weights.url, base), manifest.weights, (s) => { files.push(s); onStep && onStep(s); });

  const worker = new Worker(new URL('./codex-worker.js', import.meta.url));
  const pending = new Map();
  const info = await new Promise((resolve, reject) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') resolve(m.info);
      else if (m.type === 'init-error') reject(new Error('module failed to start: ' + m.error));
      else if (pending.has(m.id)) {
        const p = pending.get(m.id);
        if (m.type === 'progress') p.progress && p.progress(m.data);
        else { pending.delete(m.id); m.type === 'result' ? p.resolve(m.data) : p.reject(new Error(m.error)); }
      }
    };
    worker.onerror = (e) => reject(new Error('module worker error: ' + e.message));
    worker.postMessage({ type: 'init', scripts, weights }, [weights]);
  });
  scripts.forEach((u) => URL.revokeObjectURL(u));

  const summary = {
    loaded: true,
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    charter: manifest.charter,
    tools: manifest.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.input_schema })),
    files: files.map((f) => ({ file: f.file, sha256: f.sha256, bytes: f.bytes, verified: true, from: f.from })),
    runtime: info
  };
  loaded.set(id, { manifest, worker, pending, summary, seq: 0 });
  return summary;
}

// A tiny JSON-schema check, enough for module tool inputs: object, required keys, primitive types,
// string pattern/length, and no unknown keys. Returns an error string or null.
export function validate(schema, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return 'input must be an object';
  const props = schema.properties || {};
  for (const k of schema.required || []) if (!(k in input)) return 'missing required field "' + k + '"';
  for (const [k, v] of Object.entries(input)) {
    const p = props[k];
    if (!p) { if (schema.additionalProperties === false) return 'unknown field "' + k + '"'; continue; }
    const t = Array.isArray(v) ? 'array' : typeof v;
    if (p.type === 'integer' ? !Number.isInteger(v) : p.type && p.type !== t) return 'field "' + k + '" must be ' + p.type;
    if (p.type === 'string') {
      if (p.pattern && !new RegExp(p.pattern).test(v)) return 'field "' + k + '" does not match ' + p.pattern;
      if (p.minLength != null && v.length < p.minLength) return 'field "' + k + '" is too short';
      if (p.maxLength != null && v.length > p.maxLength) return 'field "' + k + '" is too long';
    }
  }
  return null;
}

export function callTool(id, tool, input, progress) {
  const mod = loaded.get(id);
  if (!mod) return Promise.reject(new Error('module "' + id + '" is not loaded yet; load it first'));
  const def = mod.manifest.tools.find((t) => t.name === tool);
  if (!def) return Promise.reject(new Error('module "' + id + '" has no tool "' + tool + '". It has: ' + mod.manifest.tools.map((t) => t.name).join(', ')));
  const err = validate(def.input_schema, input);
  if (err) return Promise.reject(new Error('invalid input for ' + tool + ': ' + err));
  const callId = ++mod.seq;
  return new Promise((resolve, reject) => {
    mod.pending.set(callId, { resolve, reject, progress });
    mod.worker.postMessage({ type: 'call', id: callId, tool, input });
  });
}
