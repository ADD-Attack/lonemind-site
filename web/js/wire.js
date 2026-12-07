/* The wire: a live count of where this tab's requests go (order 20261206-spider-lonemind-web-codex-byok).
   Two honest sources, both in the page itself:
   - every fetch() this page makes passes through a wrapper that checks whether the user's key is in
     its headers or body, and records the destination host (the key is compared, never stored or shown);
   - the browser's own Resource Timing list counts everything else the page loads (scripts, styles, fonts).
   Nothing here talks to a server; it only counts. */

const hosts = new Map();   // host -> { requests, keyCarried }
const listeners = new Set();
let secret = null;         // the key currently in this tab's memory, for the comparison only

export function setSecret(k) { secret = k || null; }
export function onWire(fn) { listeners.add(fn); fn(snapshot(), null); }

function bump(host, carried, via) {
  const h = hosts.get(host) || { requests: 0, keyCarried: 0 };
  h.requests++;
  if (carried) h.keyCarried++;
  hosts.set(host, h);
  const snap = snapshot();
  listeners.forEach((fn) => fn(snap, { host, carried, via }));
}

export function snapshot() {
  return [...hosts.entries()].map(([host, v]) => ({ host, ...v }));
}

function carries(init, input) {
  if (!secret) return false;
  try {
    const hs = new Headers((init && init.headers) || (input instanceof Request ? input.headers : undefined));
    for (const [, v] of hs) if (v.includes(secret)) return true;
    const b = init && init.body;
    if (typeof b === 'string' && b.includes(secret)) return true;
    if (input && typeof input === 'string' && input.includes(secret)) return true;
    if (input instanceof URL && input.href.includes(secret)) return true;
  } catch (_) {}
  return false;
}

const seen = new Set();
const realFetch = window.fetch.bind(window);
window.fetch = function (input, init) {
  let url;
  try { url = new URL(input instanceof Request ? input.url : String(input), location.href); } catch (_) { url = null; }
  if (url && /^https?:$/.test(url.protocol)) {
    seen.add(url.href);
    bump(url.host, carries(init, input), 'fetch');
  }
  return realFetch(input, init);
};

// Everything the page loads without fetch(): the page itself, scripts, styles, fonts, images.
function takeEntries(list) {
  list.getEntries().forEach((e) => {
    if (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest') return;   // counted by the wrapper
    let u; try { u = new URL(e.name); } catch (_) { return; }
    if (!/^https?:$/.test(u.protocol) || seen.has(e.name + '#rt')) return;
    seen.add(e.name + '#rt');
    bump(u.host, false, e.initiatorType || 'load');
  });
}
try {
  const nav = performance.getEntriesByType('navigation')[0];
  if (nav) bump(new URL(nav.name).host, false, 'page');
  new PerformanceObserver(takeEntries).observe({ type: 'resource', buffered: true });
} catch (_) {}
