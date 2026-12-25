// Saving, all on this device. IndexedDB is the main store. localStorage holds a second copy,
// written at the same instant as a tap, so closing the app straight away loses nothing.
// Every save is numbered. When the two differ, the higher number is the newer one.
import { check, dayOf, empty } from './engine.js';

// These keep the app's first name, One dot. Changing them would lose people's goals.
const KEY = 'one-dot', SPARE = 'one-dot-spare', SPARE_DAY = 'one-dot-spare-day', DAMAGED = 'one-dot-damaged';
const today = () => dayOf(new Date());
let n = 0, changed = false, link = null;

function connect() {
  link ||= new Promise((ok, no) => {
    const r = indexedDB.open('dots', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('saves');
    r.onerror = () => no(r.error);
    r.onsuccess = () => { const db = r.result; db.onclose = () => { link = null; }; db.onversionchange = () => { db.close(); link = null; }; ok(db); };
  }).catch((e) => { link = null; throw e; });
  return link;
}
async function readMain() {
  const db = await connect();
  return new Promise((ok, no) => {
    const tx = db.transaction('saves'), all = tx.objectStore('saves'), now = all.get('now'), before = all.get('before');
    tx.oncomplete = () => ok({ now: good(now.result), before: good(before.result) }); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
/** Writes one save, first setting aside the copy from the last day the app was used. */
async function writeMain(save, keepOld = false) {
  const db = await connect();
  return new Promise((ok, no) => {
    const tx = db.transaction('saves', 'readwrite'), all = tx.objectStore('saves'), old = all.get('now');
    old.onsuccess = () => {
      const o = old.result;
      if (o && o.n > save.n) return; // another tab has saved something newer
      if (good(o) && (keepOld || o.day !== save.day)) all.put(o, 'before');
      all.put(save, 'now');
    };
    tx.oncomplete = () => ok(); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
function good(x) { try { return x ? { n: x.n || 0, data: check(x.data) } : null; } catch { return null; } }
function readCopy(key = KEY) { const raw = localStorage.getItem(key); if (!raw) return null; const x = JSON.parse(raw); return { n: x.n || 0, data: check(x) }; }
function writeCopy(data) {
  try {
    const old = localStorage.getItem(KEY), day = String(today());
    if (old && localStorage.getItem(SPARE_DAY) !== day) { check(JSON.parse(old)); localStorage.setItem(SPARE, old); localStorage.setItem(SPARE_DAY, day); }
  } catch {}
  try { localStorage.setItem(KEY, JSON.stringify({ ...data, n })); return true; } catch { return false; }
}

/** Saves now. Calls done(true) if at least one copy was written, done(false) if neither could be. */
export function save(data, done = () => {}) {
  n++; changed = true;
  const copied = writeCopy(data);
  writeMain({ n, day: today(), data }).then(() => done(true), () => done(copied));
}

/** Another tab saved. */
export function reread() { try { const c = readCopy(); if (c) { n = c.n; return c.data; } } catch {} return null; }

/** Finds the newest good save. newer(data) is called if the main store turns out to be ahead after the app has opened. */
export async function load(newer) {
  let copy = null, damaged = false;
  try { copy = readCopy(); } catch { damaged = true; try { localStorage.setItem(DAMAGED, localStorage.getItem(KEY)); } catch {} }
  const main = readMain();
  const settle = (m) => {
    if (m.now && m.now.n > n) {
      if (!changed) { n = m.now.n; writeCopy(m.now.data); return m.now.data; }
      n = m.now.n + 1; const c = readCopy(); if (c) { writeCopy(c.data); writeMain({ n, day: today(), data: c.data }, true).catch(() => {}); }
    } else if (copy && (!m.now || m.now.n < copy.n) && !changed) writeMain({ n, day: today(), data: copy.data }).catch(() => {});
    return null;
  };
  if (copy?.data.goals.length) { // open at once, then compare
    n = copy.n;
    main.then((m) => { const d = settle(m); if (d) newer(d); }).catch(() => {});
    return { data: copy.data };
  }
  const m = await Promise.race([main.catch(() => null), new Promise((r) => setTimeout(r, 3000, null))]);
  if (m?.now) { n = copy ? copy.n : -1; return { data: settle(m) ?? copy.data }; }
  if (!m) main.then((late) => { const d = settle(late); if (d) newer(d); }).catch(() => {});
  if (copy) { n = copy.n; return { data: copy.data }; }
  let spare = m?.before || null;
  try { const s = readCopy(SPARE); if (s && (!spare || s.n >= spare.n)) spare = s; } catch {}
  if (spare) { n = spare.n; return { data: spare.data, trouble: damaged ? 'Your last save could not be read, so this is the copy from the day before.' : '' }; }
  return { data: empty(), trouble: damaged ? 'Your goals could not be read. If you have a backup file, you can import it from here.' : '' };
}
