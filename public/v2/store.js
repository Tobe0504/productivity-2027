// Saving, all on this device. IndexedDB is the main store and localStorage holds a second copy.
// Every save is numbered. When the two differ, the higher number is the newer one.
//
// Saves and backup files are sealed with AES-GCM: they cannot be read in the browser's storage
// tools, and any edit makes them fail to open, so the untouched copy is used instead. The app runs
// entirely on the user's device, so its key does too. Sealing stops casual changes, not a programmer
// who reads this code. Each save carries what is needed to open it, so losing one copy never locks the other.
import { check, dayOf, empty } from './engine.js';

// These keep the app's first name, One dot. Changing them would lose people's goals.
const KEY = 'one-dot', SPARE = 'one-dot-spare', SPARE_DAY = 'one-dot-spare-day', DAMAGED = 'one-dot-damaged';
const today = () => dayOf(new Date());

/* Sealing ------------------------------------------------------------------ */
// Changing this phrase would lock every save and backup made so far.
const PHRASE = 'dots.save.v2/one-dot-every-day';
const lock = globalThis.crypto?.subtle, bytes = (t) => new TextEncoder().encode(t), keys = new Map();
const to64 = (a) => { let s = ''; for (const b of new Uint8Array(a)) s += String.fromCharCode(b); return btoa(s); };
const from64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const random = (n) => crypto.getRandomValues(new Uint8Array(n));
let salt = null;
function keyFor(s) {
  if (!keys.has(s)) keys.set(s, lock.importKey('raw', bytes(PHRASE), 'HKDF', false, ['deriveKey'])
    .then((k) => lock.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: from64(s), info: bytes('dots') }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])));
  return keys.get(s);
}
const isSealed = (x) => x?.v === 2 && typeof x.box === 'string';
// The number and the day are part of the seal, so they cannot be changed either.
const label = (n, day) => bytes(`dots:${n}:${day}`);
async function seal(data, n, day) {
  if (!lock) return { n, day, data };
  salt ||= to64(random(16));
  const iv = random(12);
  return { v: 2, n, day, salt, iv: to64(iv), box: to64(await lock.encrypt({ name: 'AES-GCM', iv, additionalData: label(n, day) }, await keyFor(salt), bytes(JSON.stringify(data)))) };
}
/** Opens a save. Throws if it was edited or damaged. Unsealed ones are from before sealing, and never carry a streak. */
async function unseal(x) {
  if (isSealed(x)) {
    const text = await lock.decrypt({ name: 'AES-GCM', iv: from64(x.iv), additionalData: label(x.n, x.day) }, await keyFor(x.salt), from64(x.box));
    salt ||= x.salt;
    return { n: x.n, sealed: true, data: check(JSON.parse(new TextDecoder().decode(text))) };
  }
  const data = check(x.data || x);
  return { n: x.n || 0, sealed: false, data: lock ? { ...data, runs: [], shown: 0 } : data };
}
const tryOpen = async (x) => { try { return x ? await unseal(x) : null; } catch { return null; } };

/** For backup files. */
export const pack = async (data) => JSON.stringify(await seal(data, 0, today()));
export const unpack = async (text) => (await unseal(JSON.parse(text))).data;

/* The two stores ------------------------------------------------------------- */
let n = 0, copied = 0, current = null, changed = false, link = null, badMain = false, badCopy = false;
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
    tx.oncomplete = () => ok({ now: now.result, before: before.result }); tx.onerror = tx.onabort = () => no(tx.error);
  });
}
/** Writes one save, first setting aside the copy from the last day the app was used. */
async function writeMain(save, keepOld = false) {
  const db = await connect();
  return new Promise((ok, no) => {
    const tx = db.transaction('saves', 'readwrite'), all = tx.objectStore('saves'), before = all.get('before'), old = all.get('now');
    old.onsuccess = () => {
      const o = badMain ? null : old.result;
      if (o && o.n > save.n) return; // another tab has saved something newer
      if (lock && before.result && !isSealed(before.result)) all.delete('before');
      if (o && (isSealed(o) || !lock) && (keepOld || o.day !== save.day)) all.put(o, 'before');
      all.put(save, 'now');
    };
    tx.oncomplete = () => { badMain = false; ok(); }; tx.onerror = tx.onabort = () => no(tx.error);
  });
}
function readCopy(key = KEY) { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
function writeCopy(save) {
  if (save.n < copied) return true; // a later tap was written first
  try {
    const old = localStorage.getItem(KEY), day = String(save.day), sealed = old && !badCopy && isSealed(JSON.parse(old));
    if (old && !badCopy && localStorage.getItem(SPARE_DAY) !== day && (sealed || !lock)) { localStorage.setItem(SPARE, old); localStorage.setItem(SPARE_DAY, day); }
    else if (lock && !isSealed(readCopy(SPARE))) { localStorage.removeItem(SPARE); localStorage.removeItem(SPARE_DAY); }
  } catch {}
  try { localStorage.setItem(KEY, JSON.stringify(save)); copied = save.n; badCopy = false; return true; } catch { return false; }
}
async function write(data, at, keepOld) {
  const save = await seal(data, at, today()), copy = writeCopy(save);
  try { await writeMain(save, keepOld); return true; } catch { return copy; }
}

/** Saves. Calls done(true) if at least one copy was written, done(false) if neither could be. */
export function save(data, done = () => {}) { n++; changed = true; current = data; write(data, n).then(done, () => done(false)); }

/** Another tab saved. Gives its data, or null if this tab is already ahead. */
export async function reread() {
  let raw = null; try { raw = readCopy(); } catch {}
  const c = await tryOpen(raw);
  if (!c || lock && !c.sealed || c.n < n) return null;
  n = copied = c.n; current = c.data; return c.data;
}

/**
 * Finds the newest save that opens. If the main store is slow, newer(data) is called should it turn out
 * to be ahead. `settled` resolves once both stores have been compared.
 */
export async function load(newer) {
  let rawCopy = null, rawSpare = null;
  try { rawCopy = readCopy(); } catch { badCopy = true; }
  try { rawSpare = readCopy(SPARE); } catch {}
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), reading = readMain().catch(() => null);
  const main = await Promise.race([reading, wait(rawCopy ? 1000 : 3000)]);
  // Once saves are sealed, an unsealed one was put there by hand.
  const anySealed = [rawCopy, rawSpare, main?.now, main?.before].some(isSealed);
  const open = async (x) => { const s = await tryOpen(x); return s && (s.sealed || !anySealed || !lock) ? s : null; };
  const [now, copy, before, spare] = await Promise.all([main?.now, rawCopy, main?.before, rawSpare].map(open));
  if (main?.now && !now) badMain = true;
  if (rawCopy && !copy) badCopy = true;
  const damaged = badMain || badCopy;
  if (badCopy) try { localStorage.setItem(DAMAGED, localStorage.getItem(KEY)); } catch {}

  const best = now && (!copy || now.n >= copy.n) ? now : copy, older = best ? null : before && (!spare || before.n >= spare.n) ? before : spare;
  const pick = best || older;
  n = pick?.n || 0; current = pick?.data || empty();
  if (pick && (older || !pick.sealed || !now || !copy || now.n !== copy.n)) { n++; write(current, n).catch(() => {}); }

  const settled = main !== undefined ? Promise.resolve() : Promise.race([wait(8000), reading.then(async (m) => {
    const late = await tryOpen(m?.now);
    if (!late || anySealed && !late.sealed) return;
    if (late.n > n && !changed) { n = late.n; current = late.data; newer(late.data); }
    else if (late.n > n) { n = late.n + 1; await write(current, n, true); }
  }).catch(() => {})]);
  return { data: current, settled, trouble: best || !damaged ? '' : older ? 'Your last save could not be read, so this is the copy from the day before.' : 'Your goals could not be read. If you have a backup file, you can import it from here.' };
}
