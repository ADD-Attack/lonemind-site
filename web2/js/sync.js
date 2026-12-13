/* Lonemind Web · two-way sync between the Drive app folder and a folder on this computer
   (order 20261207-partner-lonemind-web-agent-parity).
   Why the page does this itself: the Drive app folder is hidden, and Google's own desktop sync does not copy it.
   So the page copies the agent's files into a folder the user picks, and copies changes back. A Claude CLI
   (or any editor) can then work on the same files. Uses the browser's File System Access API; the folder is
   read and written by this tab only, and only after the user allows it.
   Copied: AGENTS.md, CLAUDE.md, LESSONS.md, QUEUE.json, BOARD.md, delivery-T-*.md. Never copied: the key file.
   The folder also gets .lonemind-sync.json, the record of what both sides held after the last sync. */
import * as C from './parity-core.js?v=20261211a';

const MANIFEST = '.lonemind-sync.json';
const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');

export function folderSupport() {
  const pick = typeof window.showDirectoryPicker === 'function';
  const drop = typeof DataTransferItem !== 'undefined' && 'getAsFileSystemHandle' in DataTransferItem.prototype;
  return { pick, drop, any: pick || drop };
}

/* deps: store (the Drive app folder: list/read/write), tx (the agent's one-at-a-time gate),
         changed () => void, pushed () => void (Drive was changed by a sync: the agent should read again) */
export function createSync(deps) {
  const S = { dir: null, name: '', rows: [], at: null, busy: false, error: null, open: [] };
  let timer = null, seen = '', soonT = null;

  async function folderFiles() {
    const out = new Map();
    for await (const [name, h] of S.dir.entries()) if (h.kind === 'file' && (C.isAgentFile(name) || name === MANIFEST)) out.set(name, h);
    return out;
  }
  const readHandle = async (h) => (await h.getFile()).text();
  async function writeFolder(name, text) {
    const h = await S.dir.getFileHandle(name, { create: true });
    const w = await h.createWritable();
    await w.write(text);
    await w.close();
  }
  async function signature() {
    const parts = [];
    for (const [name, h] of await folderFiles()) {
      if (name === MANIFEST) continue;
      const f = await h.getFile();
      parts.push(name + ':' + f.lastModified + ':' + f.size);
    }
    return parts.sort().join('|');
  }

  async function connect(handle) {
    if (!handle || handle.kind !== 'directory') throw new Error('That is not a folder.');
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') perm = await handle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') throw new Error('The browser was not allowed to save changes to that folder, so nothing was copied.');
    S.dir = handle; S.name = handle.name; S.rows = []; S.open = []; S.error = null;
    deps.changed();
    await syncNow();
    clearInterval(timer);
    timer = setInterval(watch, 3000);
  }
  function disconnect() {
    clearInterval(timer); timer = null;
    S.dir = null; S.name = ''; S.rows = []; S.open = []; S.at = null; S.error = null; seen = '';
    deps.changed();
  }
  // The folder is watched for edits made outside the page (a CLI run, an editor). Drive is not polled.
  async function watch() {
    if (!S.dir || S.busy || document.visibilityState === 'hidden') return;
    try { if ((await signature()) !== seen) await syncNow(); } catch (e) { S.error = e.message || String(e); deps.changed(); }
  }
  function soon() {
    if (!S.dir) return;
    clearTimeout(soonT);
    soonT = setTimeout(() => { syncNow().catch(() => {}); }, 250);
  }

  // One pass over every file either side holds. `choose` settles one open question: { name, keep: 'drive' | 'folder' }.
  async function syncNow(choose) {
    if (!S.dir) throw new Error('No folder is connected.');
    if (S.busy) return S.rows;
    S.busy = true; S.error = null; deps.changed();
    let touchedDrive = false;
    try {
      await deps.tx(async () => {
        const local = await folderFiles();
        let base = {};
        if (local.has(MANIFEST)) { try { base = JSON.parse(await readHandle(local.get(MANIFEST))).files || {}; } catch (_) { base = {}; } }
        const driveNames = new Set((await deps.store.list()).map((f) => f.name).filter(C.isAgentFile));
        const names = [...new Set([...driveNames, ...[...local.keys()].filter((n) => n !== MANIFEST), ...Object.keys(base)])].sort();
        const rows = [], next = {};
        for (const name of names) {
          const dText = driveNames.has(name) ? await deps.store.read(name) : null;
          const fText = local.has(name) ? await readHandle(local.get(name)) : null;
          const dHash = dText == null ? null : await C.sha256(dText);
          const fHash = fText == null ? null : await C.sha256(fText);
          const b = base[name] ?? null;
          let action = C.syncDecision(name, dHash, fHash, b), note = '', keepHash = b;
          if ((action === 'conflict' || action === 'gone-drive' || action === 'gone-folder') && choose && choose.name === name) {
            if (action === 'conflict') {                       // the copy that loses is kept in the folder under another name
              const loser = choose.keep === 'drive' ? fText : dText;
              if (loser != null) await writeFolder(name + '.conflict-' + stamp(), loser);
            }
            action = choose.keep === 'drive' ? 'pull' : 'push';
            if ((action === 'pull' && dText == null) || (action === 'push' && fText == null)) action = 'forget';
          }
          if (action === 'same') { note = 'Same on both sides'; keepHash = dHash; }
          else if (action === 'pull') { await writeFolder(name, dText); note = 'Copied from Drive to the folder'; keepHash = dHash; }
          else if (action === 'push') { await deps.store.write(name, fText, C.mimeOf(name)); touchedDrive = true; note = 'Copied from the folder to Drive'; keepHash = fHash; }
          else if (action === 'merge') {
            const merged = C.mergeAppendOnly(dText, fText, name);
            await deps.store.write(name, merged, C.mimeOf(name)); touchedDrive = true;
            await writeFolder(name, merged);
            note = 'Both sides had new lines; joined'; keepHash = await C.sha256(merged);
          }
          else if (action === 'conflict') note = 'Changed on both sides since the last sync. Nothing copied.';
          else if (action === 'gone-drive') note = 'Removed from Drive; still in the folder. Nothing copied.';
          else if (action === 'gone-folder') note = 'Removed from the folder; still in Drive. Nothing copied.';
          else if (action === 'forget') { note = 'Gone from both sides'; keepHash = null; }
          else continue;
          if (keepHash != null) next[name] = keepHash;
          rows.push({ name, action, note });
        }
        await writeFolder(MANIFEST, JSON.stringify({ format: 'lonemind-sync/1', synced_at: new Date().toISOString(), files: next }, null, 2) + '\n');
        S.rows = rows;
        S.open = rows.filter((r) => r.action === 'conflict' || r.action === 'gone-drive' || r.action === 'gone-folder');
        S.at = new Date().toISOString();
        seen = await signature();
      });
    } catch (e) {
      S.error = e.message || String(e);
      throw e;
    } finally {
      S.busy = false; deps.changed();
    }
    if (touchedDrive) deps.pushed();
    return S.rows;
  }

  return { S, connect, disconnect, syncNow, soon };
}
