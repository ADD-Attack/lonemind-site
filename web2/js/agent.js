/* Lonemind Web · the agent that works from the Drive app folder (order 20261207-partner-lonemind-web-agent-parity).
   One agent, three hats, each a fresh model call:
     intake   reads one ask and writes a ticket with frozen pass/fail bars into QUEUE.json;
     builder  works one ticket and writes delivery-<id>.md;
     Judge    is sent the bars and the delivery, nothing else, and grades.
   A ticket closes only when this code writes the close mark after a passing verdict. No model writes it.
   All state is the plain files described in parity-core.js. This module holds a read copy and nothing more.

   deps:
     store      { list(), read(name, fresh) -> text|null, write(name, text), remove(name) }   the Drive app folder;
                read(name, true) asks Drive for the file's current state, read(name) may reuse a text the last listing vouches for
     structured ({ hat, system, user, schema, effort }) -> { json, model, id }         one fresh call, JSON back
     build      ({ ticket, system(base) -> string, user }) -> { text }                 the builder's turn(s); last message back
     event      (e) => void    things worth showing in the conversation
     changed    () => void     the read copy changed; redraw
     wrote      () => void     a file was written (the folder sync listens) */
import * as C from './parity-core.js?v=20261211a';

export function createAgent(deps) {
  const S = {
    started: false, loading: false, readAt: null, error: null,
    files: {},            // name -> { status: 'ok' | 'missing' | 'bad', text, bytes, modified, error }
    firstRun: false, loopOn: false, off: [],
    queue: null, deliveries: {}, views: [], board: [], lessons: 0,
    busy: null            // { id, step } while a ticket step runs
  };
  const now = () => new Date().toISOString();

  // File operations run one at a time, so a sync and a ticket step never interleave their writes.
  let chain = Promise.resolve();
  function tx(fn) { const p = chain.then(fn); chain = p.catch(() => {}); return p; }

  async function readAll() {
    const listing = await deps.store.list();
    const byName = new Map();
    listing.forEach((f) => { if (!byName.has(f.name)) byName.set(f.name, f); });   // newest copy of a name
    const files = {};
    await Promise.all(C.REQUIRED.map(async (name) => {
      const meta = byName.get(name);
      const text = meta ? await deps.store.read(name) : null;
      files[name] = text == null ? { status: 'missing' } : { status: 'ok', text, bytes: new TextEncoder().encode(text).length, modified: meta.modifiedTime };
    }));
    let queue = null;
    if (files[C.QUEUE].status === 'ok') {
      const p = C.parseQueue(files[C.QUEUE].text);
      if (p.error) { files[C.QUEUE].status = 'bad'; files[C.QUEUE].error = p.error; } else queue = p.queue;
    }
    if (files[C.AGENTS].status === 'ok' && !files[C.AGENTS].text.trim()) { files[C.AGENTS].status = 'bad'; files[C.AGENTS].error = 'AGENTS.md is empty'; }
    const deliveries = {};
    await Promise.all([...byName.values()].filter((f) => C.isDelivery(f.name)).map(async (f) => {
      const text = await deps.store.read(f.name);
      if (text != null) deliveries[f.name.slice(9, 15)] = text;
    }));
    return { files, queue, deliveries };
  }

  async function apply({ files, queue, deliveries }) {
    S.files = files; S.queue = queue; S.deliveries = deliveries;
    const gone = C.REQUIRED.filter((n) => files[n].status !== 'ok');
    S.firstRun = gone.length === C.REQUIRED.length && C.REQUIRED.every((n) => files[n].status === 'missing');
    S.off = gone.map((n) => ({ name: n, status: files[n].status, text: files[n].status === 'missing' ? n + ' is missing from your Drive: ' + C.LOSS[n] + '.' : files[n].error + ': ' + C.LOSS[n] + '.' }));
    S.loopOn = gone.length === 0;
    S.board = files[C.BOARD].status === 'ok' ? C.parseBoard(files[C.BOARD].text) : [];
    S.lessons = files[C.LESSONS].status === 'ok' ? C.countLessons(files[C.LESSONS].text) : 0;
    S.views = [];
    if (queue) for (const t of queue.tickets) S.views.push({ t, delivery: deliveries[t.id] ?? null, ...(await C.ticketState(t, deliveries[t.id] ?? null)) });
    S.readAt = now();
  }

  // Read the files. Tickets that arrived without frozen bars (opened by another front end) are frozen here, once.
  async function load() {
    S.loading = true; deps.changed();
    try {
      await tx(async () => {
        let got = await readAll();
        const raw = got.queue ? got.queue.tickets.filter((t) => typeof t.bars_sha256 !== 'string' || t.bars_sha256.length !== 64) : [];
        if (raw.length && got.files[C.BOARD].status === 'ok') {
          let board = got.files[C.BOARD].text;
          for (const t of raw) {
            t.bars_sha256 = await C.barsHash(t.bars);
            board = C.appendBoard(board, C.boardLine(now(), 'queue', t.id, 'Bars frozen on arrival (opened by ' + (t.opened_by || 'another front end') + '): sha256 ' + t.bars_sha256.slice(0, 12) + '.'));
          }
          await deps.store.write(C.QUEUE, C.serializeQueue(got.queue));
          await deps.store.write(C.BOARD, board);
          deps.wrote();
          got = await readAll();
        }
        await apply(got);
      });
      S.started = true; S.error = null;
    } catch (e) {
      S.error = e.message || String(e);
      throw e;
    } finally { S.loading = false; deps.changed(); }
  }

  function stop() {
    S.started = false; S.files = {}; S.queue = null; S.deliveries = {}; S.views = []; S.board = [];
    S.loopOn = false; S.off = []; S.firstRun = false; S.readAt = null; S.error = null; S.busy = null;
    deps.changed();
  }

  /* ── writes ──────────────────────────────────────────────────── */
  async function put(name, text) { await deps.store.write(name, text); deps.wrote(); }

  // Read QUEUE.json fresh, change it, write it back: one step, so a change made elsewhere is never overwritten blind.
  function txQueue(change) {
    return tx(async () => {
      const text = await deps.store.read(C.QUEUE, true);
      if (text == null) throw new Error('QUEUE.json is missing from your Drive');
      const p = C.parseQueue(text);
      if (p.error) throw new Error(p.error);
      const out = await change(p.queue);
      await put(C.QUEUE, C.serializeQueue(p.queue));
      return out;
    });
  }
  function txAppend(name, grow) {
    return tx(async () => {
      const text = await deps.store.read(name, true);
      if (text == null) throw new Error(name + ' is missing from your Drive');
      const out = grow(text);
      await put(name, typeof out === 'string' ? out : out.text);
      return out;
    });
  }
  const board = (who, ticket, text) => txAppend(C.BOARD, (b) => C.appendBoard(b, C.boardLine(now(), who, ticket, text)));

  async function setup() {
    const starters = C.starterFiles(now());
    await tx(async () => {
      const have = new Set((await deps.store.list()).map((f) => f.name));
      for (const name of [...C.REQUIRED, C.POINTER]) if (!have.has(name)) await put(name, starters[name]);
    });
    await load();
  }
  async function restore(name) {
    const starters = C.starterFiles(now());
    if (!(name in starters)) throw new Error('no starter for ' + name);
    await tx(() => put(name, starters[name]));
    await load();
  }
  async function remove(name) {
    await tx(async () => { await deps.store.remove(name); deps.wrote(); });
    await load();
  }
  async function save(name, text) {
    if (name !== C.AGENTS && name !== C.LESSONS) throw new Error(name + ' is not edited by hand here');
    await tx(() => put(name, text));
    await load();
  }
  async function post(text) {
    if (!String(text).trim()) return;
    await board('you', '-', text);
    await load();
  }
  async function setAutoWork(on) {
    await txQueue((q) => { q.auto_work = !!on; });
    await load();
  }

  /* ── the loop ────────────────────────────────────────────────── */
  const view = (id) => S.views.find((v) => v.t.id === id) || null;
  function need(id) {
    const v = view(id);
    if (!v) throw new Error('there is no ticket ' + id + ' in the queue');
    return v;
  }
  function loopOrThrow() {
    if (!S.loopOn) throw new Error(S.off.length ? S.off.map((o) => o.text).join(' ') : 'the agent\'s files are not loaded');
  }
  function step(id, text) { S.busy = { id, step: text }; deps.changed(); }

  // Ask -> ticket. Returns { kind: 'conversation' } or { kind: 'ticket', id }.
  async function ask(text) {
    await load();
    loopOrThrow();
    step(null, 'Intake is reading the ask');
    try {
      const r = await deps.structured({ hat: 'intake', effort: 'medium', schema: C.INTAKE_SCHEMA, user: text,
        system: C.intakeSystem(S.files[C.AGENTS].text, S.files[C.LESSONS].text) });
      const c = C.checkIntake(r.json);
      if (c.error) throw new Error('Intake could not write a ticket: ' + c.error + '.');
      if (c.kind === 'conversation') return { kind: 'conversation', reason: c.reason };
      const hash = await C.barsHash(c.bars);
      const t = await txQueue((q) => C.newTicket(q, { title: c.title, ask: text, bars: c.bars, by: 'web', iso: now(), hash }));
      await board('intake', t.id, 'Opened "' + t.title + '" with ' + t.bars.length + ' bars, frozen: sha256 ' + hash.slice(0, 12) + '.');
      await load();
      deps.event({ type: 'opened', ticket: t, model: r.model });
      return { kind: 'ticket', id: t.id, auto: S.queue.auto_work };
    } finally { S.busy = null; deps.changed(); }
  }

  // Work -> delivery. The builder's last message is written to the delivery file; the ticket becomes "delivered", not closed.
  async function work(id) {
    await load();
    loopOrThrow();
    const v = need(id);
    if (!v.canWork) throw new Error(v.spent ? id + ' has used its ' + C.MAX_SUBMISSIONS + ' deliveries.' : id + ' is not open for work (' + v.state + ').' + v.flags.map((f) => ' ' + f.text).join(''));
    const t = v.t, n = t.submissions.length + 1;
    step(id, 'Builder is working delivery ' + n + ' of ' + C.MAX_SUBMISSIONS);
    try {
      await board('builder', id, 'Started delivery ' + n + ' of ' + C.MAX_SUBMISSIONS + '.');
      deps.event({ type: 'building', ticket: t, n });
      const agents = S.files[C.AGENTS].text, lessons = S.files[C.LESSONS].text;
      const out = await deps.build({ ticket: t, user: C.builderMessage(t), system: (base) => C.builderSystem(base, t, agents, lessons) });
      const delivery = String(out.text || '').trim();
      if (!delivery) throw new Error('the builder ended without a delivery');
      const hash = await C.sha256(delivery);
      await tx(() => put(C.deliveryName(id), delivery));
      await txQueue((q) => {
        const cur = C.ticketById(q, id);
        if (!cur) throw new Error(id + ' left the queue while it was being worked');
        C.addSubmission(cur, { iso: now(), by: 'web', deliveryHash: hash });
      });
      await board('builder', id, 'Delivered: delivery ' + n + ', ' + delivery.length + ' characters, in ' + C.deliveryName(id) + '. Not closed: waiting for the Judge.');
      await load();
      deps.event({ type: 'delivered', ticket: need(id).t, n, chars: delivery.length });
    } finally { S.busy = null; deps.changed(); }
  }

  // Delivery -> verdict -> (on a pass only) the close mark.
  async function judge(id) {
    await load();
    loopOrThrow();
    const v = need(id);
    if (!v.canJudge) throw new Error(id + ' cannot be judged (' + v.state + ').' + v.flags.map((f) => ' ' + f.text).join(''));
    const t = v.t, delivery = v.delivery, sentBars = t.bars_sha256, sentDelivery = v.deliveryHash;
    step(id, 'The Judge is grading delivery ' + t.submissions.length);
    try {
      const sent = C.judgeMessage(t, delivery);
      deps.event({ type: 'judging', ticket: t, chars: delivery.length });
      const r = await deps.structured({ hat: 'judge', effort: 'high', schema: C.JUDGE_SCHEMA, system: C.JUDGE_SYSTEM, user: sent });
      const checked = C.checkVerdict(r.json, t.bars.length);
      if (checked.error) throw new Error('The Judge\'s reply could not be used: ' + checked.error + '. The ticket stays open.');
      let verdict = null, lesson = null;
      await tx(async () => {
        // The verdict counts only for the bars and the delivery the Judge was sent. Read both again before recording it.
        const qText = await deps.store.read(C.QUEUE, true);
        const p = qText == null ? { error: 'QUEUE.json is missing from your Drive' } : C.parseQueue(qText);
        if (p.error) throw new Error(p.error);
        const cur = C.ticketById(p.queue, id);
        if (!cur) throw new Error(id + ' left the queue while the Judge was reading');
        const dNow = await deps.store.read(C.deliveryName(id), true);
        if (cur.bars_sha256 !== sentBars || (await C.barsHash(cur.bars)) !== sentBars) throw new Error('The bars of ' + id + ' changed while the Judge was reading. No verdict recorded.');
        if (dNow == null || (await C.sha256(dNow)) !== sentDelivery) throw new Error('The delivery of ' + id + ' changed while the Judge was reading. No verdict recorded.');
        verdict = C.recordVerdict(cur, { iso: now(), model: r.model, checked, barsSha: sentBars, deliveryHash: sentDelivery, requestId: r.id });
        await put(C.QUEUE, C.serializeQueue(p.queue));
      });
      const missed = verdict.bars.filter((b) => !b.met).map((b) => b.bar);
      await board('judge', id, verdict.result === 'pass'
        ? 'Pass on delivery ' + verdict.submission + ': ' + (t.bars.length === 1 ? 'its one bar is met' : 'all ' + t.bars.length + ' bars met') + '. Close mark written.'
        : 'Fail on delivery ' + verdict.submission + ': bar' + (missed.length > 1 ? 's ' : ' ') + missed.join(', ') + ' not met. Ticket returned, still open.');
      if (verdict.result === 'fail') {
        lesson = await txAppend(C.LESSONS, (l) => C.appendLesson(l, { iso: now(), ticket: id, tags: 'judge-fail', text: C.lessonFromVerdict(t, verdict) }));
        await board('queue', id, 'Lesson ' + lesson.id + ' added from the Judge\'s findings.');
      }
      await load();
      deps.event({ type: 'verdict', ticket: need(id).t, verdict, lesson: lesson && lesson.id, sentChars: sent.length });
      return verdict;
    } finally { S.busy = null; deps.changed(); }
  }

  // Work a ticket until it passes, is returned with deliveries left and auto-work off, or has used its deliveries.
  async function run(id) {
    for (;;) {
      await work(id);
      const v = await judge(id);
      if (v.result === 'pass') return v;
      const cur = need(id);
      if (!S.queue.auto_work || !cur.canWork) return v;
    }
  }

  return { S, tx, load, stop, setup, restore, remove, save, post, setAutoWork, ask, work, judge, run, view };
}
