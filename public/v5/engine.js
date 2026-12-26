// Dates, goals and scores. Nothing here touches the screen or storage.
// A "day" is a whole number: days since 1 January 1970, on the user's own calendar.

export const T = ['Day', 'Week', 'Month', 'Quarter', 'Half', 'Year'];
export const W = ['day', 'week', 'month', 'quarter', 'half-year', 'year'];
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const num = (y, m, d) => Math.round(Date.UTC(y, m, d) / 864e5);
export const dayOf = (date) => num(date.getFullYear(), date.getMonth(), date.getDate());
export const parts = (day) => { const x = new Date(day * 864e5); return { y: x.getUTCFullYear(), m: x.getUTCMonth(), d: x.getUTCDate() }; };
export const weekday = (day) => (((day + 3) % 7) + 7) % 7; // Monday is 0
export const say = (day, o = { day: 'numeric', month: 'long' }) => new Date(day * 864e5).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });

/** First and last day of the period of kind t that contains this day. */
export function period(t, day) {
  if (t === 0) return [day, day];
  if (t === 1) { const a = day - weekday(day); return [a, a + 6]; }
  const { y, m } = parts(day), size = [0, 0, 1, 3, 6, 12][t], a = Math.floor(m / size) * size;
  return [num(y, a, 1), num(y, a + size, 1) - 1];
}

// A goal keeps every version of its rule, so changing it never rewrites the past.
const indexAt = (g, day) => { let i = -1; g.rules.forEach((r, k) => { if (r.from <= day) i = k; }); return i; };
export const ruleAt = (g, day) => g.rules[Math.max(0, indexAt(g, day))];
const same = (a, b) => a.t === b.t && !!a.amt === !!b.amt && a.unit === b.unit && a.pre === b.pre;
/** The day the goal's current run of the same timeline began. */
export function since(g, day) {
  let i = Math.max(0, indexAt(g, day));
  while (i > 0 && !g.rules[i].fresh && same(g.rules[i - 1], g.rules[i])) i--;
  return g.rules[i].from;
}

export function active(g, day) {
  if (g.rules[0].from > day || (g.ended != null && day >= g.ended)) return false;
  if ((g.gaps || []).some(([a, b]) => day >= a && day < b)) return false;
  const r = ruleAt(g, day);
  return !r.once || day <= period(r.t, r.from)[1];
}
export const finished = (g, today) => g.rules.at(-1).from <= today && !active(g, today);

export const logged = (s, id, day) => s.log[day]?.[id] || 0;
const sum = (s, id, a, b) => { let n = 0; for (let d = a; d <= b; d++) n += logged(s, id, d); return n; };

/** Where a goal stands on a day: what the period asks for, and what was done before today. */
export function progress(s, g, day) {
  const r = ruleAt(g, day), [a, b] = period(r.t, day), from = Math.max(a, since(g, day)), L = b - from + 1;
  let q = r.q;
  if (r.on) { q = 0; for (let d = from; d <= b; d++) if (r.on.includes(weekday(d))) q++; }
  else if (!r.once && from > a) q = r.amt ? Math.ceil(r.q * L / (b - a + 1)) : Math.max(1, Math.round(r.q * L / (b - a + 1)));
  return { r, a, b, from, L, q, before: sum(s, g.id, from, day - 1), today: logged(s, g.id, day) };
}

const pow = (v) => Math.pow(10, Math.floor(Math.log10(Math.max(1, v))));
/** What one tap logs: the last amount you entered, or a sensible share of the target. */
export function usual(s, g, day) {
  const r = ruleAt(g, day);
  if (!r.amt) return 1;
  for (let d = day - 1; d >= Math.max(since(g, day), day - 120); d--) if (logged(s, g.id, d)) return logged(s, g.id, d);
  const [a, b] = period(r.t, day), raw = r.q / (b - a + 1) * 3.5;
  return raw < 1 ? 1 : Math.round(raw / pow(raw)) * pow(raw);
}
export const nudge = (v) => Math.max(1, pow(v) / 10);

/** How much is owed today. Zero means it can wait. */
export function owed(s, g, day) {
  const p = progress(s, g, day), { r, q, before, L } = p, e = day - p.from + 1;
  if (r.t === 0) return 1;
  if (before >= q) return 0;
  if (r.on) return r.on.includes(weekday(day)) ? 1 : 0;
  if (r.amt) { const gap = q * e / L - before; return day === p.b || gap >= usual(s, g, day) / 2 ? Math.max(gap, 0) : 0; }
  return Math.max(0, Math.floor(q * (e + L * 0.1) / L + 1e-9) - before);
}

/** The goals for one day, and how full its dot is (null when nothing was needed). */
export function dayView(s, day) {
  const due = [], wait = [];
  for (const g of s.goals) if (active(g, day)) (logged(s, g.id, day) > 0 || owed(s, g, day) > 0 ? due : wait).push(g);
  const did = due.filter((g) => logged(s, g.id, day) > 0).length;
  return { due, wait, did, f: due.length ? did / due.length : null };
}

/** Average of the days in a range. Today only counts once it is complete. */
export function score(s, a, b, today, f = (d) => dayView(s, d).f) {
  let n = 0, t = 0;
  for (let d = a; d <= Math.min(b, today); d++) { const v = f(d); if (v === null || (d === today && v < 1)) continue; n++; t += v; }
  return n ? Math.round(t / n * 100) : null;
}

/** One cell for each period on the goal's own timeline. */
export function history(s, g, today) {
  const last = g.ended != null ? Math.min(today, g.ended - 1) : today, r = ruleAt(g, last), room = [14, 14, 12, 8, 6, 4][r.t], cells = [];
  if (g.rules[0].from > today) return [{ kind: 'next', f: 0 }];
  const start = since(g, last);
  let d = r.once ? Math.min(last, period(r.t, r.from)[1]) : last;
  while (d >= start && cells.length < room) {
    const p = progress(s, g, d), f = p.q ? Math.min(1, sum(s, g.id, p.from, p.b) / p.q) : null;
    cells.unshift({ kind: today <= p.b && g.ended == null ? 'now' : 'past', f, a: p.a });
    d = p.a - 1;
    if (r.once) break;
  }
  const ahead = r.once || g.ended != null || r.t === 0 ? 0 : Math.min([0, 13, 12, 4, 2, 1][r.t], room) - cells.length;
  for (let i = 0; i < ahead; i++) cells.push({ kind: 'next', f: 0 });
  return cells;
}

/* Words ------------------------------------------------------------------- */
const figure = (v) => v >= 1e6 ? Math.round(v / 1e4) / 100 + 'm' : v >= 1e4 ? Math.round(v / 100) / 10 + 'k' : (Math.round(v * 10) / 10).toLocaleString('en-GB');
export const fmt = (r, v, bare) => (r.pre || '') + figure(v) + (r.unit && !bare ? ' ' + (v === 1 ? r.unit.replace(/s$/, '') : r.unit) : '');

/** "this week", "in January", "in 2027". */
export function when(r, today) {
  const [a, b] = period(r.t, r.from);
  if (today >= a && today <= b) return r.t === 0 ? 'today' : 'this ' + W[r.t];
  return r.t === 0 ? 'on ' + say(r.from) : r.t === 5 ? 'in ' + parts(r.from).y : r.t === 2 ? 'in ' + say(r.from, { month: 'long' }) : r.t === 1 ? 'the week of ' + say(a) : 'from ' + say(a);
}
export function often(r, today) {
  if (r.on) return r.on.length === 7 ? 'Every day' : r.on.join() === '0,1,2,3,4' ? 'Weekdays' : r.on.length === 1 ? 'Every ' + DAYS[r.on[0]] : r.on.map((d) => DAYS[d].slice(0, 3)).join(', ');
  if (r.t === 0) return r.once ? (r.from === today ? 'Just today' : 'Once ' + when(r, today)) : 'Every day';
  return (r.amt ? fmt(r, r.q) : r.q === 1 ? 'Once' : r.q === 2 ? 'Twice' : r.q + ' times') + (r.once ? ' ' + when(r, today) : ' a ' + W[r.t]);
}

/** Where the next period of this kind starts. Daily goals start on Monday, or on 1 January in December. */
export function nextStart(t, today) {
  if (t === 0) { const { y, m } = parts(today); return m === 11 ? num(y + 1, 0, 1) : period(1, today)[1] + 1; }
  return period(t, today)[1] + 1;
}

const PER = '(?:a|an|per|each|every|this|next|by|in|in a|in the|over the|by the end of the)';
/** Turns a sentence into a goal. `over` holds anything the user picked by hand. */
export function parse(text, over = {}, today = dayOf(new Date())) {
  const l = text.toLowerCase();
  const times = l.match(/\b(\d+)\s*(?:x|times|days|nights)\b/), word = l.match(/\b(once|twice)\b/);
  const count = times ? +times[1] : word ? (word[1] === 'once' ? 1 : 2) : 0;
  const group = /\bweekdays?\b/.test(l) ? [0, 1, 2, 3, 4] : /\bweekends?\b/.test(l) ? [5, 6] : null;
  const days = group || DAYS.map((d, i) => new RegExp('\\b' + d + 's?\\b', 'i').test(text) ? i : -1).filter((i) => i >= 0);
  const yr = l.match(/\b(?:in|for|by|during)?\s*(20\d\d)\b/);
  let amt = null;
  if (!count && !days.length) {
    const re = /([₦$£€])?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|m)?\b(?:\s*([a-z]+))?/gi; let m;
    while ((m = re.exec(text))) {
      const lead = m[0].match(/^\s*/)[0].length;
      if (/\b(by|at|before)\s*$/i.test(text.slice(0, m.index + lead))) continue;
      const unit = /^(a|an|per|each|every|this|next|by|in|on|over|for|and|am|pm|before)$/i.test(m[4] || '') ? '' : m[4] || '';
      const v = parseFloat(m[2].replace(/,/g, '')) * ({ k: 1e3, m: 1e6 }[(m[3] || '').toLowerCase()] || 1);
      if (!v || (!m[1] && !unit && !(m[3] && v >= 2e4))) continue;
      amt = { q: v, pre: m[1] || '', unit, raw: (unit || !m[4] ? m[0] : m[0].slice(0, m[0].length - m[4].length)).trim() };
      break;
    }
  }
  const said = /\bquarter/.test(l) ? 3 : /\bhalf\b(?! an?\b)|\bsix months\b/.test(l) ? 4 : /\byear|\bannual|\bdecember\b/.test(l) || yr ? 5 : /\bmonth/.test(l) ? 2 : /\bweek(?!day|end)/.test(l) || days.length ? 1
    : /\b(every|each|a|per) (day|night|morning|evening)\b|\bdaily\b|\bnightly\b|\btoday\b/.test(l) ? 0 : null;
  const t = over.t ?? said ?? (count ? 1 : amt && amt.q >= 200 ? 5 : 0), big = t > 0 && amt;
  const on = t !== 1 ? null : over.on !== undefined ? over.on : days.length ? days : null;
  const once = over.once ?? (/\bthis\b|\bnext (week|month|quarter|half|year)\b|\bdecember\b|\btoday\b/.test(l) || !!yr);
  let name = text.replace(/\b\d+\s*(x|times|days|nights)\b|\b(once|twice)\b/gi, ' ')
    .replace(new RegExp('\\b' + PER + '?\\s*\\b(?:half[- ]year|quarter|half(?! an?\\b)|year|month|week|december)\\b|\\b(?:every|each|a|per)\\s+(?:day|night|morning|evening)\\b|\\b(?:daily|nightly|weekly|monthly|yearly|today)\\b', 'gi'), ' ')
    .replace(/\b(?:in|for|by|during)?\s*20\d\d\b/gi, ' ');
  if (big) name = name.replace(amt.raw, ' ');
  if (days.length) name = name.replace(new RegExp('\\b(?:every|each|on|and|at)?\\s*(?:the\\s+)?\\b(?:weekdays?|weekends?|(?:' + DAYS.join('|') + ')s?)\\b,?', 'gi'), ' ');
  name = name.replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '').slice(0, 80);
  const isAmt = t > 0 && !on && (over.amt ?? !!big);
  const [a, b] = period(t, today), late = t > 1 && (b - today + 1) / (b - a + 1) < 0.25;
  const jump = yr && +yr[1] > parts(today).y ? num(+yr[1], 0, 1) : /\bnext (week|month|quarter|half|year)\b/.test(l) || late ? nextStart(t, today) : null;
  return {
    name: name ? name[0].toUpperCase() + name.slice(1) : '', explicit: said !== null || !!count,
    rule: {
      t, on, amt: isAmt, pre: isAmt ? over.pre ?? (big ? amt.pre : '') : '', unit: isAmt ? over.unit ?? (big ? amt.unit : '') : '', once,
      q: t === 0 ? 1 : on ? on.length : over.q ?? (big ? amt.q : t === 1 ? Math.min(7, count || 1) : count || 1),
      from: over.from ?? jump ?? today
    }
  };
}

/** What the user can expect, in one or two short sentences. */
export function plan(r, today) {
  const start = r.from > today ? ' Starts ' + say(r.from, parts(r.from).y === parts(today).y ? undefined : { day: 'numeric', month: 'long', year: 'numeric' }) + '.' : '';
  if (r.t === 0) return (r.once ? 'You will see it that day, then it is gone.' : 'You will see it every day.') + start;
  if (r.on) return 'You will only see it on ' + (r.on.length === 1 ? DAYS[r.on[0]] + 's' : 'those days') + '.' + start;
  const [a, b] = period(r.t, r.from), L = r.once ? b - r.from + 1 : b - a + 1, week = r.q / L * 7;
  if (r.amt) return (r.t === 1 ? '' : 'That is about ' + (week >= 1 ? fmt(r, week >= 20 ? Math.round(week) : week) + ' a week. ' : 'one every ' + Math.round(L / r.q) + ' days. ')) + 'You will only see it on days you are behind.' + start;
  return (r.q === 1 ? 'Do it any time. You will only see it near the end of the ' + W[r.t] + ', if it is still waiting.' : 'Any days you like. You will only see it when waiting would put you behind.') + start;
}

/* Streaks ------------------------------------------------------------------
   A day counts the first time Dots is opened on it. Days are kept as runs: [first, last]. */
export const LANDMARKS = [7, 14, 30, 50, 100, 150, 200, 250, 300, 365];
/** The next landmark after n days. Past a year, every full year is one. */
export const nextLandmark = (n) => LANDMARKS.find((x) => x > n) || (Math.floor(n / 365) + 1) * 365;
/** The latest landmark reached by n days, or 0. */
export const landmark = (n) => n >= 365 ? Math.floor(n / 365) * 365 : Math.max(0, ...LANDMARKS.filter((x) => x <= n));
/** Puts runs in order and joins those that touch. */
export function join(runs) {
  const out = [];
  for (const [a, b] of [...runs].sort((x, y) => x[0] - y[0])) { const last = out.at(-1); if (last && a <= last[1] + 1) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out;
}
export const opened = (s, day) => s.runs.some(([a, b]) => day >= a && day <= b);
/** Records that Dots was opened today. A new streak starts with no landmarks shown. */
export function openDay(s, today) {
  return opened(s, today) ? s : { ...s, runs: join([...s.runs, [today, today]]), shown: opened(s, today - 1) ? s.shown : 0 };
}
export function streak(s, today) {
  const run = s.runs.find(([a, b]) => today >= a && today <= b + 1), n = run ? Math.min(run[1], today) - run[0] + 1 : 0;
  return { n, next: nextLandmark(n), best: Math.max(n, ...s.runs.map(([a, b]) => Math.min(b, today) - a + 1)) };
}
/** Brings in a backup, keeping the days this device was opened too. */
export const bringIn = (mine, file) => ({ ...file, runs: join([...mine.runs, ...file.runs]), shown: Math.max(mine.shown, file.shown) });

/* Habits to stay away from --------------------------------------------------
   Each starts as a full dot. A day away makes it one day smaller, a slip makes it one day bigger, and it is
   gone when nothing is left. A day can only be judged once it is over, so the question is about days before today. */
export const LOOK_BACK = 7;
/** p: how many days smaller the dot is. away: every day stayed away. left: days until it is gone. */
export function standing(h) {
  let p = 0, away = 0;
  for (const d of Object.keys(h.marks).map(Number).sort((a, b) => a - b)) if (h.marks[d]) { away++; p = Math.min(h.target, p + 1); } else p = Math.max(0, p - 1);
  return { p, away, left: h.target - p };
}
export const gone = (h) => h.ended == null && standing(h).left === 0;
/** Days still to be asked about, oldest first. After a long absence only the last week is asked; older days count neither way. */
export function unanswered(h, today) {
  const out = []; if (h.ended != null || gone(h)) return out;
  for (let d = Math.max(h.start, today - LOOK_BACK); d < today; d++) if (!(d in h.marks)) out.push(d);
  return out;
}
/** Every question waiting, by day and then by habit. */
export const questions = (s, today) => s.habits.flatMap((h) => unanswered(h, today).map((day) => ({ h, day }))).sort((a, b) => a.day - b.day);

const swapHabit = (s, id, fn) => ({ ...s, habits: s.habits.map((h) => h.id === id ? fn(h) : h) });
export const addHabit = (s, { what, name, target, start }) => ({ ...s, next: s.next + 1, habits: [...s.habits, { id: s.next, what, name, target, start, marks: {}, ended: null }] });
export const changeHabit = (s, id, more) => swapHabit(s, id, (h) => ({ ...h, ...more }));
/** Records a day: true for stayed away, false for a slip, null to be asked again. */
export const answer = (s, id, day, away) => swapHabit(s, id, (h) => { const { [day]: _, ...marks } = h.marks; return { ...h, marks: away === null ? marks : { ...marks, [day]: away ? 1 : 0 } }; });
export const dropHabit = (s, id) => ({ ...s, habits: s.habits.filter((h) => h.id !== id) });

/* Saved data -------------------------------------------------------------- */
export const empty = () => ({ v: 1, next: 1, goals: [], habits: [], log: {}, backedUp: null, runs: [], shown: 0 });
const int = (x) => Number.isInteger(x);
/** Checks data from storage or a backup file. Throws if it is not ours. */
export function check(x) {
  const bad = () => { throw new Error('This is not a Dots backup.'); };
  if (!x || x.v !== 1 || !Array.isArray(x.goals) || !x.log || typeof x.log !== 'object' || Array.isArray(x.log)) bad();
  const ids = new Set();
  const goals = x.goals.map((g) => {
    if (!g || !int(g.id) || ids.has(g.id) || typeof g.name !== 'string' || !Array.isArray(g.rules) || !g.rules.length) bad();
    ids.add(g.id);
    const rules = g.rules.map((r) => {
      if (!r || !int(r.from) || !int(r.t) || r.t < 0 || r.t > 5 || !(r.q > 0) || !Number.isFinite(r.q)) bad();
      const on = Array.isArray(r.on) && r.on.length && r.on.every((d) => int(d) && d >= 0 && d < 7) ? r.on : null;
      return { from: r.from, t: r.t, q: r.q, on, amt: !!r.amt, pre: String(r.pre || '').slice(0, 3), unit: String(r.unit || '').slice(0, 20), once: !!r.once, ...(r.fresh ? { fresh: true } : {}) };
    }).sort((a, b) => a.from - b.from);
    const gaps = (Array.isArray(g.gaps) ? g.gaps : []).filter((p) => Array.isArray(p) && int(p[0]) && int(p[1]));
    return { id: g.id, name: g.name.slice(0, 80), rules, ended: int(g.ended) ? g.ended : null, gaps, ...(typeof g.icon === 'string' && /^[a-z]{1,12}$/.test(g.icon) ? { icon: g.icon } : {}) };
  });
  const goalIds = new Set(ids);
  // Backups from before habits have none.
  const habits = (Array.isArray(x.habits) ? x.habits : []).map((h) => {
    if (!h || !int(h.id) || ids.has(h.id) || typeof h.what !== 'string' || typeof h.name !== 'string' || !int(h.start) || !int(h.target) || h.target < 1 || h.target > 9999) bad();
    ids.add(h.id);
    const marks = Object.fromEntries(Object.entries(h.marks || {}).filter(([d, v]) => /^\d+$/.test(d) && (v === 0 || v === 1)));
    return { id: h.id, what: h.what.slice(0, 40), name: h.name.slice(0, 40), target: h.target, start: h.start, marks, ended: int(h.ended) ? h.ended : null };
  });
  const log = {};
  for (const [d, row] of Object.entries(x.log)) {
    if (!/^\d+$/.test(d) || !row || typeof row !== 'object') bad();
    const keep = Object.entries(row).filter(([id, v]) => goalIds.has(+id) && Number.isFinite(v) && v > 0);
    if (keep.length) log[d] = Object.fromEntries(keep);
  }
  return { v: 1, next: Math.max(int(x.next) ? x.next : 1, 1 + Math.max(0, ...ids)), goals, habits, log, backedUp: int(x.backedUp) ? x.backedUp : null,
    runs: join((Array.isArray(x.runs) ? x.runs : []).filter((r) => Array.isArray(r) && int(r[0]) && int(r[1]) && r[0] <= r[1])), shown: int(x.shown) && x.shown > 0 ? x.shown : 0 };
}

/* Changes. Each returns a new state. ---------------------------------------- */
const swap = (s, id, fn) => ({ ...s, goals: s.goals.map((g) => g.id === id ? fn(g) : g) });
export function setLog(s, id, day, v) {
  const row = { ...s.log[day] }; v = Math.round(v * 100) / 100;
  if (v > 0 && Number.isFinite(v)) row[id] = v; else delete row[id];
  const log = { ...s.log, [day]: row }; if (!Object.keys(row).length) delete log[day];
  return { ...s, log };
}
export const addGoal = (s, name, rule) => ({ ...s, next: s.next + 1, goals: [...s.goals, { id: s.next, name, rules: [rule], ended: null, gaps: [] }] });
export function changeGoal(s, id, name, rule, today) {
  return swap(s, id, (g) => {
    if (g.rules[0].from > today) return { ...g, name, rules: [rule] };
    const last = g.rules.at(-1), next = { ...rule, from: today };
    const equal = same(last, next) && last.q === next.q && last.once === next.once && String(last.on) === String(next.on);
    if (equal) return { ...g, name };
    if (last.from === today) return { ...g, name, rules: [...g.rules.slice(0, -1), last.fresh ? { ...next, fresh: true } : next] };
    return { ...g, name, rules: [...g.rules, next] };
  });
}
export function stopGoal(s, id, today) {
  const g = s.goals.find((x) => x.id === id);
  return g.rules[0].from > today ? dropGoal(s, id) : swap(s, id, (x) => ({ ...x, ended: logged(s, id, today) ? today + 1 : today }));
}
/** Sets the icon someone chose. Null goes back to one picked from the goal's words. */
export const setIcon = (s, id, icon) => swap(s, id, ({ icon: _, ...g }) => icon ? { ...g, icon } : g);
export const restartGoal = (s, id, today) => swap(s, id, (g) => {
  const { fresh, ...last } = g.rules.at(-1), from = today;
  const gaps = g.ended != null && g.ended < from ? [...g.gaps, [g.ended, from]] : g.gaps;
  // Stopped and restarted on the same day: nothing to remember.
  if (g.ended != null && g.ended >= from) return { ...g, ended: null };
  return { ...g, ended: null, gaps, rules: [...g.rules.filter((r) => r.from < from), { ...last, from, fresh: true }] };
});
export function dropGoal(s, id) {
  const log = {};
  for (const [d, row] of Object.entries(s.log)) { const { [id]: _, ...rest } = row; if (Object.keys(rest).length) log[d] = rest; }
  return { ...s, log, goals: s.goals.filter((g) => g.id !== id) };
}
