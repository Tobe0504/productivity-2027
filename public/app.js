import * as E from './engine.js';
import * as store from './store.js';

let trouble = '';
// The daily reminder belongs to this phone, so it stays out of the goals and their backups.
const REMIND = 'one-dot-remind', WELCOMED = 'one-dot-welcomed';
const remind = () => { try { return localStorage.getItem(REMIND); } catch { return 'no'; } };
const setRemind = (v) => { try { localStorage.setItem(REMIND, v); } catch {} };

let data = E.empty(), cache = new Map(), ready = false;
let today = E.dayOf(new Date());
let ui = history.state?.view ? history.state : { view: 'today' };
const adopt = (s) => { data = s; cache = new Map(); };
const FULL = 'This device is not letting the app save. Free up some space, or leave private browsing.';
const save = (s) => { adopt(s); store.save(s, (ok) => { const was = trouble; if (!ok) trouble = FULL; else if (trouble === FULL) trouble = ''; if (trouble !== was) draw(); }); };
const welcomed = () => { try { return localStorage.getItem(WELCOMED) === '1'; } catch { return ui.met === true; } };
const fill = (d) => { if (!cache.has(d)) cache.set(d, E.dayView(data, d).f); return cache.get(d); };

/* Moving around, with the phone's own back gesture --------------------------- */
function go(view, more = {}) { ui = { view, ...more }; history.pushState(ui, ''); draw(); scrollTo(0, 0); }
function set(more) { ui = { ...ui, ...more }; history.replaceState(ui, ''); draw(); }
const goal = (id) => data.goals.find((g) => g.id === id);

/* Screens ----------------------------------------------------------------- */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const icon = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const PLUS = icon('M12 5v14M5 12h14'), LESS = icon('M5 12h14');
const quiet = (text, act, more = '') => `<button class="quiet" data-act="${act}" ${more}>${text}</button>`;
const nav = (left, act) => `<nav class="nav"><button data-act="${act}">${left}</button><button class="plus" data-act="new" aria-label="Add a goal">${PLUS}</button><button data-act="year">Year</button></nav>`;
const LONG = { weekday: 'long', day: 'numeric', month: 'long' };
const alert = () => trouble ? `<div class="note" role="alert">${esc(trouble)}</div>` : '';

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function row(g, day) {
  const p = E.progress(data, g, day), { r } = p, all = p.before + p.today, span = E.W[r.t], owe = E.owed(data, g, day), now = day === today;
  const note = r.t === 0 ? '' : r.amt ? (p.today ? `${E.fmt(r, all, true)} of ${E.fmt(r, p.q)}` : all >= p.q ? `All ${E.fmt(r, p.q)} done` : owe ? `${E.fmt(r, Math.ceil(owe))} to catch up` : `On pace for ${E.fmt(r, p.q)}`)
    : all >= p.q ? `Done for ${now ? 'this' : 'that'} ${span}` : r.on || p.q > 1 ? `${all} of ${p.q} ${now ? 'this' : 'that'} ${span}` : `By ${E.say(p.b)}`;
  if (r.amt && p.today) return `<div class="row counted"><button class="step" data-act="less" data-id="${g.id}" aria-label="Less">${LESS}</button><div class="stack"><div class="amount"><button class="goal" aria-pressed="true" data-act="tap" data-id="${g.id}">${esc(g.name)}</button>${esc(r.pre)}<input data-in="amount" data-id="${g.id}" inputmode="decimal" autocomplete="off" aria-label="${esc(g.name)}${r.unit ? ', ' + esc(r.unit) : ''}" style="width:${String(p.today).length + 2}ch" value="${p.today}">&nbsp;${esc(r.unit)}</div><span class="soft">${esc(note)}</span></div><button class="step" data-act="more" data-id="${g.id}" aria-label="More">${PLUS}</button></div>`;
  return `<div class="row"><button class="goal" aria-pressed="${p.today > 0}" data-act="tap" data-id="${g.id}">${esc(g.name)}${note ? `<span>${esc(note)}</span>` : ''}</button></div>`;
}

function todayScreen() {
  const day = ui.day ?? today, v = E.dayView(data, day), now = day === today;
  const full = (g) => { const p = E.progress(data, g, day); return p.before + p.today >= p.q; };
  const open = v.wait.filter((g) => !full(g)), rest = [...open, ...v.wait.filter(full)], showWait = ui.wait && rest.length > 0;
  const next = data.goals.filter((g) => g.rules[0].from > day).sort((a, b) => a.rules[0].from - b.rules[0].from)[0];
  const size = v.f === null ? (v.wait.length ? 1 : 0.05) : v.f ? 0.2 + 0.8 * v.f : 0.07;
  const words = v.due.length ? `${v.did} of ${v.due.length} done` : v.wait.length ? 'Nothing needed' : next ? 'Not started yet' : 'No goals on this day';
  const list = showWait ? rest : v.due;
  const first = data.goals.length ? Math.min(...data.goals.map((g) => g.rules[0].from)) : today;
  return `<section class="screen fixed" data-key="today">${alert()}
<h1 class="head">${E.say(day, LONG)}</h1><div class="grow"></div>
<div class="sky" role="img" aria-label="${words}"><div class="dot" style="transform:scale(${size.toFixed(3)})"></div></div>
${list.length ? `<div class="list">${list.map((g) => row(g, day)).join('')}</div>` : `<p class="title" style="margin-bottom:8px">${v.wait.length ? `Nothing needed ${now ? 'today' : 'that day'}` : next ? 'Not started yet' : 'No goals on this day'}</p>${!v.wait.length && next ? `<p class="soft" style="margin-bottom:16px">${esc(next.name)} starts ${E.say(next.rules[0].from)}</p>` : ''}`}
${rest.length ? quiet(showWait ? (now ? 'Back to today' : 'Back to that day') : open.length ? `${open.length} can wait` : `${rest.length} already done`, 'wait') : ''}
${first < today || !now ? `<div class="days" role="group" aria-label="Last seven days">${Array.from({ length: 7 }, (_, i) => { const d = today - 6 + i, f = fill(d), w = f === null ? 4 : 5 + f * 13; return `<button data-act="day" data-day="${d}" aria-label="${E.say(d, LONG)}" aria-current="${d === day ? 'date' : 'false'}"><i style="width:${w}px;height:${w}px;background:${d === day ? '#1a1a1a' : f ? 'var(--dot)' : f === null ? '#d3d3d0' : '#8c8c8c'}"></i></button>`; }).join('')}</div>` : ''}
${now ? (fill(today - 1) === 0 ? quiet('Yesterday is empty. Fill it in', 'day', `data-day="${today - 1}"`) : '') : quiet('Go to today', 'today')}
<div class="grow"></div>${nav('Goals', 'goals')}</section>`;
}

function welcomeScreen() {
  const facts = [['Only on this device', 'Your goals are saved here and nowhere else. No account, no tracking, and we never see them.'],
    ['Yours to move', 'Export your goals to a file, then import it on another phone or computer.'],
    ['Yours to look after', 'Deleting the app or clearing your browser’s data erases your goals, so export a backup now and then.']];
  return `<section class="screen" data-key="welcome">${alert()}<div class="grow"></div><div class="mark" aria-hidden="true"></div>
<h1 class="title">Your goals stay with you</h1>
<dl class="facts">${facts.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl><div class="grow"></div>
<button class="wide" data-act="start">Get started</button>${quiet('Import a backup', 'import')}</section>`;
}

const IDEAS = ['Run 3 times a week', 'Read 15 pages every day', 'Save ₦1.5m this year', 'Call mum every Sunday', 'See the dentist this half'];
const parsed = () => E.parse(ui.draft || '', ui.over || {}, today);
function newScreen() {
  const draft = ui.draft || '', editing = ui.edit != null, { name, rule: r } = parsed(), blank = !draft.trim();
  const g = editing ? goal(ui.edit) : null, begun = g && g.rules[0].from <= today;
  const ahead = r.from > today ? r.from : E.nextStart(r.t, today), at = ahead - today < 7 && E.parts(ahead).y === E.parts(today).y ? E.say(ahead, { weekday: 'long' }) : E.say(ahead);
  const press = (on) => `aria-pressed="${on}"`;
  return `<section class="screen" data-key="new">${alert()}
<h1 class="head">${editing ? 'Change goal' : data.goals.length ? 'New goal' : 'What do you want to keep doing?'}</h1>
<input class="type${draft.length > 32 ? ' long' : ''}" data-in="draft" aria-label="Your goal" placeholder="Type a goal" value="${esc(draft)}" maxlength="120" autocomplete="off" autocapitalize="sentences" enterkeyhint="done">
${blank ? `<p class="soft">Say how often, if you know.</p>
${!data.goals.length && isApple && !installed() ? `<div class="note" style="margin-top:12px">Add this to your Home Screen before you start: tap Share (it may be under •••), then Add to Home Screen. Safari can clear a website’s data after a week without a visit.</div>` : ''}
<p class="soft" style="margin:14px 0 0">Or start from one of these</p>${IDEAS.map((t) => `<button class="idea" data-act="idea" data-text="${esc(t)}">${esc(t)}</button>`).join('')}<div class="grow"></div>`
: `<div class="times" role="group" aria-label="Timeline">${E.T.map((t, i) => `<button data-act="time" data-t="${i}" ${press(i === r.t)}><b><i style="width:${[6, 10, 14, 19, 24, 29][i]}px;height:${[6, 10, 14, 19, 24, 29][i]}px"></i></b>${t}</button>`).join('')}</div>
<div class="quota">${r.t ? `<button class="step" data-act="fewer" aria-label="Less">${LESS}</button>` : ''}<p>${esc(E.often(r, today))}</p>${r.t ? `<button class="step" data-act="extra" aria-label="More">${PLUS}</button>` : ''}</div>
<div class="pick" role="group" aria-label="Repeat"><button data-act="once" data-v="" ${press(!r.once)}>Repeats</button><button data-act="once" data-v="1" ${press(r.once)}>Just once</button></div>
${begun ? '' : `<div class="pick" role="group" aria-label="Start"><button data-act="from" data-d="${today}" ${press(r.from <= today)}>Start now</button><button data-act="from" data-d="${ahead}" ${press(r.from > today)}>Start ${at}</button></div>`}
<p class="plan">${esc(E.plan(r, today))}</p>
<button class="wide" data-act="keep" ${name ? '' : 'disabled'}>${editing ? 'Save' : 'Add goal'}</button><div class="grow"></div>`}
<div class="pick">${data.goals.length ? quiet('Cancel', 'back') : quiet('Import a backup', 'backup')}${editing ? quiet('Stop this goal', 'stop') : ''}</div></section>`;
}

const dots = (cells) => { let out = ''; cells.forEach((c, i) => { const x = 11 + i * 24.6, r = 2 + c.f * 8, now = c.kind === 'now';
  if (now) out += `<circle cx="${x}" cy="15" r="10" fill="#ffe0d1"/>`;
  if (c.kind === 'next' || c.f === null) out += `<circle cx="${x}" cy="15" r="1.5" fill="#d3d3d0"/>`; else if (c.f || !now) out += `<circle cx="${x}" cy="15" r="${c.f ? r : 1.5}" fill="${c.f ? 'var(--dot)' : '#8c8c8c'}"/>`; });
  return `<svg viewBox="0 0 342 30" aria-hidden="true">${out}</svg>`; };
/** The latest seven periods, small enough to sit beside the name. */
const recent = (cells) => { const at = cells.findIndex((c) => c.kind === 'now'), end = at < 0 ? cells.length : at + 1, last = cells.slice(Math.max(0, end - 7), end);
  return `<svg viewBox="0 0 91 13" aria-hidden="true">${last.map((c, i) => { const x = 6.5 + (7 - last.length + i) * 13, now = c.kind === 'now';
    return (now ? `<circle cx="${x}" cy="6.5" r="5.5" fill="#ffe0d1"/>` : '') + (c.f ? `<circle cx="${x}" cy="6.5" r="${1.5 + c.f * 4}" fill="var(--dot)"/>` : now ? '' : `<circle cx="${x}" cy="6.5" r="1.5" fill="${c.f === null ? '#d3d3d0' : '#8c8c8c'}"/>`); }).join('')}</svg>`; };
function goalsScreen() {
  const old = data.goals.filter((g) => E.finished(g, today)), live = data.goals.filter((g) => !old.includes(g)).sort((a, b) => a.rules.at(-1).t - b.rules.at(-1).t);
  const item = (g, act, cls = '') => { const r = E.ruleAt(g, g.rules[0].from > today ? g.rules[0].from : today), how = act === 'old' ? 'Finished' : r.from > today && !r.once ? `${E.often(r, today)}, from ${E.say(r.from)}` : E.often(r, today);
    return `<button class="item ${cls}" data-act="${act}" data-id="${g.id}"><span><strong>${esc(g.name)}</strong><em>${esc(how)}</em></span>${g.rules[0].from > today ? '' : recent(E.history(data, g, today))}</button>`; };
  const kept = data.backedUp === null ? 'Not backed up yet' : `Backed up ${today === data.backedUp ? 'today' : E.say(data.backedUp)}`;
  return `<section class="screen fixed" data-key="goals">${alert()}<h1 class="head">Goals</h1><div class="scroll">${live.map((g) => item(g, 'edit')).join('') || '<p class="soft" style="margin-top:30px">No goals right now.</p>'}
${old.length ? `<h2 class="sub">Finished</h2>${old.map((g) => item(g, 'old', 'old')).join('')}` : ''}<div class="links">${quiet(/^\d/.test(remind() || '') ? `Reminder at ${remind()}` : 'Daily reminder', 'daily')}${quiet(kept, 'backup')}</div></div>${nav('Today', 'today')}</section>`;
}
function oldScreen() {
  const g = goal(ui.id); if (!g) return goalsScreen();
  return `<section class="screen" data-key="old"><h1 class="head">Finished goal</h1><div class="grow"></div><p class="title">${esc(g.name)}</p><div style="width:100%;margin:18px 0">${dots(E.history(data, g, today))}</div><p class="text">Its days still count in your year.</p><div class="grow"></div>
<button class="wide" data-act="again">Start it again</button>${quiet(ui.sure ? 'Tap again to delete it and its history' : 'Delete it', 'drop')}${quiet('Back', 'back')}</section>`;
}

const LABEL = ['', 'Week', 'Month', 'Quarter', 'Half', 'Year'];
function yearScreen() {
  const y = ui.y ?? E.parts(today).y, now = y === E.parts(today).y, firstYear = data.goals.length ? Math.min(...data.goals.map((g) => E.parts(g.rules[0].from).y)) : y;
  const bar = [1, 2, 3, 4, 5].map((t) => { const [a, b] = E.period(t, now ? today : E.num(y, 11, 31)), n = E.score(data, a, b, today, fill); return `<div><strong>${n === null ? '–' : n + '%'}</strong>${LABEL[t]}</div>`; });
  const months = Array.from({ length: 12 }, (_, m) => { const a = E.num(y, m, 1), b = E.num(y, m + 1, 1) - 1; let c = '';
    for (let d = a; d <= b; d++) { const f = d > today ? null : fill(d); c += `<circle cx="${6 + (d - a) * 11}" cy="7" r="${f ? 1.1 + f * 4.2 : 1}" fill="${f ? 'var(--dot)' : f === 0 ? '#8c8c8c' : '#d3d3d0'}"/>`; }
    return `<button data-act="month" data-day="${a}" aria-label="${E.say(a, { month: 'long' })}" ${a > today ? 'disabled' : ''}><svg viewBox="0 0 342 14" aria-hidden="true">${c}</svg></button>`; });
  return `<section class="screen" data-key="year"><div class="head">${y > firstYear ? quiet(y - 1, 'years', `data-y="${y - 1}"`) : ''}<h1>${y}</h1>${now ? '' : quiet(y + 1, 'years', `data-y="${y + 1}"`)}</div>
${now ? `<div class="scores" aria-label="How much you kept">${bar.join('')}</div>` : ''}<div class="months">${months.join('')}</div><div class="grow"></div>${nav('Today', 'today').replace('data-act="year">Year', 'data-act="goals">Goals')}</section>`;
}
function monthScreen() {
  const [a, b] = E.period(2, ui.day), lead = E.weekday(a);
  const cell = (d) => { const f = d > today ? null : fill(d), w = f === null ? 4 : 5 + f * 17; return `<button data-act="day" data-day="${d}" aria-label="${E.say(d, LONG)}${f === null ? '' : ', ' + Math.round(f * 100) + '%'}" ${d > today ? 'disabled' : ''}><b><i style="width:${w}px;height:${w}px;background:${f ? 'var(--dot)' : f === 0 ? '#8c8c8c' : '#d3d3d0'}"></i></b>${d - a + 1}</button>`; };
  const n = E.score(data, a, b, today, fill);
  return `<section class="screen" data-key="month"><h1 class="head">${E.say(a, { month: 'long', year: 'numeric' })}</h1><p class="title">${n === null ? 'Nothing to count yet' : `You kept ${n}%`}</p><p class="text" style="margin:4px 0 12px">Tap a day to see it or fix it.</p><div class="cal">${'<span></span>'.repeat(lead)}${Array.from({ length: b - a + 1 }, (_, i) => cell(a + i)).join('')}</div><div class="grow"></div>${quiet('Back', 'back')}</section>`;
}
function dailyScreen() {
  const set = remind(), had = /^\d/.test(set || ''), at = ui.at || (had ? set : '21:00');
  const tips = [
    isApple ? 'For something louder, set a repeating alarm in the Clock app.' : 'For something louder, set a repeating alarm in your clock app.',
    'Do it right after something you never skip, like brushing your teeth.',
    installed() ? 'Keep the Dots icon on your first Home Screen.' : 'Add Dots to your Home Screen, so it is always in sight.',
    'Missed a day? Fill it in the next morning, then carry on.'];
  return `<section class="screen" data-key="daily"><h1 class="head">Daily reminder</h1>
<p class="title">${ui.sent ? 'Saved it in your calendar?' : 'Open Dots every day'}</p>
<p class="text">${ui.sent ? 'Then you are set. If not, tap the button again.' : 'It only works if you show up daily. It takes a minute, so pick a time you are always free.'}</p>
<input class="at" type="time" data-in="at" aria-label="Reminder time" value="${esc(at)}" required>
<button class="wide" data-act="${isApple ? 'calendar' : 'google'}">${isApple ? 'Add to Calendar' : 'Add to Google Calendar'}</button>
${quiet(isApple ? 'Use Google Calendar instead' : 'Use another calendar', isApple ? 'google' : 'calendar')}
${had && !ui.sent ? '<p class="soft">If you are changing the time, delete the old reminder from your calendar.</p>' : ''}
<h2 class="sub">What helps</h2><ul class="tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>
<div class="grow"></div>${quiet(had || set === 'no' ? 'Done' : 'Not now', 'later')}</section>`;
}
/* A web app cannot set an alarm itself, so the reminder is a repeating calendar event. */
function reminder() {
  const at = app.querySelector('.at').value || '21:00', [h, m] = at.split(':').map(Number), start = new Date();
  start.setHours(h, m, 0, 0); if (start <= new Date()) start.setDate(start.getDate() + 1);
  const two = (n) => String(n).padStart(2, '0'), local = (d) => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}T${two(d.getHours())}${two(d.getMinutes())}00`;
  return { at, from: local(start), to: local(new Date(+start + 3e5)) };
}
function calendarFile({ from, to }) {
  const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Dots//EN', 'BEGIN:VEVENT', `UID:${now}@dots`, `DTSTAMP:${now}`, `DTSTART:${from}`, `DTEND:${to}`, 'RRULE:FREQ=DAILY', 'SUMMARY:Open Dots', 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Open Dots', 'TRIGGER:PT0S', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
function sent(at) { setRemind(at); set({ at, sent: true }); tell('Save it in your calendar'); }

function backupScreen() {
  const n = data.goals.length, some = n > 0;
  return `<section class="screen" data-key="backup">${alert()}<h1 class="head">Backup</h1><div class="grow"></div>
${ui.file ? `<p class="title">${some ? 'Replace what is here?' : 'Import these goals?'}</p><p class="text">The file has ${ui.file.goals.length === 1 ? '1 goal' : ui.file.goals.length + ' goals'}.${some ? ` The ${n === 1 ? '1 goal' : n + ' goals'} on this device now will be replaced.` : ''}</p>`
: `<p class="title">${ui.said ? esc(ui.said) : some ? 'Your goals live only on this device' : 'Bring your goals here'}</p><p class="text">${some ? 'Export a file now and then. To use them on another device, import the file there from this same screen.' : 'On your other device, open Goals, then the backup link at the bottom, and export. Send the file here and import it.'}</p>`}
<div class="grow"></div>${ui.file ? `<button class="wide" data-act="replace">Import</button>${quiet('Cancel', 'keepmine')}` : `${some ? '<button class="wide" data-act="export">Export my goals</button>' : ''}<label class="${some ? 'quiet' : 'wide'} pickfile" tabindex="0" role="button" aria-label="Import from a file" data-act="pick">Import from a file<input type="file" class="sr" tabindex="-1" aria-hidden="true" data-in="file" accept=".json,application/json"></label>${quiet('Back', 'back')}`}</section>`;
}

/* Drawing: change only what differs, so motion and typing carry on --------------- */
function match(from, to) {
  if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName || from.dataset?.key !== to.dataset?.key || from.className?.toString() !== to.className?.toString() && from.nodeName !== 'svg') { from.replaceWith(to.cloneNode(true)); return; }
  if (from.nodeType === 3) { if (from.data !== to.data) from.data = to.data; return; }
  for (const a of [...from.attributes]) if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
  for (const a of to.attributes) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  if (from.nodeName === 'INPUT' && from.type !== 'file' && from !== document.activeElement && from.value !== to.getAttribute('value')) from.value = to.getAttribute('value') ?? '';
  const A = [...from.childNodes], B = [...to.childNodes];
  B.forEach((n, i) => A[i] ? match(A[i], n) : from.append(n.cloneNode(true)));
  A.slice(B.length).forEach((n) => n.remove());
}
const app = document.getElementById('app');
function draw() {
  if (!ready) return;
  if (!data.goals.length && !['new', 'backup', 'welcome'].includes(ui.view)) ui = { view: 'new' };
  if (!data.goals.length && ui.view === 'new' && !ui.draft && !welcomed()) ui = { view: 'welcome' };
  if (data.goals.length && ui.view === 'welcome') ui = { view: 'today' };
  const html = { today: todayScreen, new: newScreen, goals: goalsScreen, old: oldScreen, year: yearScreen, month: monthScreen, backup: backupScreen, daily: dailyScreen, welcome: welcomeScreen }[ui.view] || todayScreen;
  const t = document.createElement('template'); t.innerHTML = `<main id="app">${html()}</main>`;
  match(app, t.content.firstChild);
}
const tell = (t) => { document.getElementById('live').textContent = t; };

/* Actions ----------------------------------------------------------------- */
const day = () => ui.day ?? today;
const over = (more) => set({ over: { ...ui.over, ...more } });
const act = {
  today: () => go('today'), goals: () => go('goals'), year: () => go('year'), backup: () => go('backup'), years: (b) => set({ y: +b.dataset.y }), month: (b) => go('month', { day: +b.dataset.day }),
  new: () => { go('new'); app.querySelector('.type')?.focus(); },
  back: () => { if (history.length > 1 && history.state) history.back(); else go('today'); },
  day: (b) => { const d = +b.dataset.day, more = d === today ? {} : { day: d }; if (ui.view === 'today') { ui = { view: 'today', ...more }; history.replaceState(ui, ''); draw(); } else go('today', more); },
  wait: () => set({ wait: !ui.wait }),
  tap: (b) => { const id = +b.dataset.id, on = E.logged(data, id, day()); save(E.setLog(data, id, day(), on ? 0 : E.usual(data, goal(id), day()))); set({ wait: false }); const v = E.dayView(data, day()); tell(`${v.did} of ${v.due.length} done`); },
  less: (b) => bump(+b.dataset.id, -1), more: (b) => bump(+b.dataset.id, 1),
  idea: (b) => set({ draft: b.dataset.text, over: {} }),
  time: (b) => { const t = +b.dataset.t, { rule } = parsed(); const later = rule.from > today && ui.over?.from !== undefined; over({ t, on: undefined, from: later ? E.nextStart(t, today) : ui.over?.from }); },
  fewer: () => step(-1), extra: () => step(1),
  once: (b) => over({ once: !!b.dataset.v }), from: (b) => over({ from: +b.dataset.d }),
  keep: () => {
    const { name, rule } = parsed(); if (!name) return;
    if (ui.edit != null) save(E.changeGoal(data, ui.edit, name, rule, today)); else { save(E.addGoal(data, name, rule)); navigator.storage?.persist?.().catch(() => {}); }
    tell(ui.edit != null ? 'Saved' : 'Goal added'); go(ui.edit != null ? 'goals' : remind() === null ? 'daily' : 'today');
  },
  edit: (b) => { const g = goal(+b.dataset.id), r = g.rules.at(-1); go('new', { edit: g.id, name: g.name, draft: g.name, over: ruleOver(r) }); },
  stop: () => { save(E.stopGoal(data, ui.edit, today)); tell('Stopped'); go('goals'); },
  old: (b) => go('old', { id: +b.dataset.id }),
  again: () => { save(E.restartGoal(data, ui.id, today)); go('today'); },
  drop: () => { if (!ui.sure) return set({ sure: true }); save(E.dropGoal(data, ui.id)); tell('Deleted'); go('goals'); },
  start: () => { try { localStorage.setItem(WELCOMED, '1'); } catch {} ui = { view: 'new', met: true }; history.replaceState(ui, ''); draw(); scrollTo(0, 0); },
  import: () => { history.replaceState(ui, ''); go('backup'); },
  daily: () => go('daily'),
  later: () => { const first = remind() === null; if (first) setRemind('no'); if (first || ui.sent) go('today'); else act.back(); },
  calendar: () => {
    const r = reminder(), url = URL.createObjectURL(new Blob([calendarFile(r)], { type: 'text/calendar' }));
    sent(r.at);
    // iPhones open their own Add to Calendar sheet for this; a download would only reach Files.
    if (isApple) location.href = url; else { const a = document.createElement('a'); a.href = url; a.download = 'dots-reminder.ics'; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 6e4);
  },
  // Only the words "Open Dots" and the time go to Google, and only after this tap.
  google: () => { const r = reminder(); open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=Open+Dots&dates=${r.from}/${r.to}&recur=RRULE:FREQ%3DDAILY`, '_blank', 'noopener'); sent(r.at); },
  export: backup,
  replace: () => { const file = ui.file; save(E.check(file)); trouble = ''; go('today'); tell('Goals imported'); },
  keepmine: () => set({ file: null })
};
const ruleOver = (r) => ({ t: r.t, q: r.q, on: r.on, amt: r.amt, pre: r.pre, unit: r.unit, once: r.once, from: r.from });
function bump(id, dir) { const v = E.logged(data, id, day()), by = E.nudge(v - (dir < 0 ? 1e-9 : 0)); save(E.setLog(data, id, day(), Math.max(0, v + dir * by))); draw(); }
function step(dir) {
  const { rule: r } = parsed(), by = r.amt ? E.nudge(r.q - (dir < 0 ? 1e-9 : 0)) : 1;
  over({ on: null, amt: r.amt, pre: r.pre, unit: r.unit, q: Math.min(r.t === 1 && !r.amt ? 7 : Infinity, Math.max(1, r.q + dir * by)) });
}
async function backup() {
  const at = new Date(), stamp = [at.getFullYear(), String(at.getMonth() + 1).padStart(2, '0'), String(at.getDate()).padStart(2, '0')].join('-');
  const file = new File([JSON.stringify({ ...data, backedUp: today })], `dots-${stamp}.json`, { type: 'application/json' });
  const touch = matchMedia('(pointer: coarse)').matches;
  try {
    if (touch && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
  } catch (e) { if (e.name !== 'AbortError') set({ said: 'The file could not be exported. Try again.' }); return; }
  save({ ...data, backedUp: today }); set({ said: 'Exported' });
}

app.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) act[b.dataset.act]?.(b); });
app.addEventListener('input', (e) => {
  const x = e.target, kind = x.dataset.in;
  if (kind === 'draft') {
    // Editing keeps the goal's timeline unless the new words name one.
    const p = E.parse(x.value, {}, today), keep = ui.edit != null && !p.explicit;
    set({ draft: x.value, over: keep ? ruleOver(goal(ui.edit).rules.at(-1)) : ui.edit != null ? { from: goal(ui.edit).rules.at(-1).from } : {} });
  }
  if (kind === 'at') set({ at: x.value, sent: false });
  if (kind === 'amount') { const v = parseFloat(x.value.replace(/,/g, '')); if (v > 0) { save(E.setLog(data, +x.dataset.id, day(), v)); draw(); } }
});
app.addEventListener('focusout', (e) => { if (e.target.dataset.in === 'amount') setTimeout(draw); });
app.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input:not([type=file])')) e.target.blur();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.act === 'pick') { e.preventDefault(); e.target.querySelector('input').click(); }
});
app.addEventListener('change', async (e) => {
  if (e.target.dataset.in !== 'file' || !e.target.files[0]) return;
  try { set({ file: E.check(JSON.parse(await e.target.files[0].text())), said: '' }); } catch { set({ said: 'That file is not a Dots backup' }); }
  e.target.value = '';
});
addEventListener('popstate', (e) => { ui = e.state?.view ? e.state : { view: 'today' }; if (ui.edit != null && !goal(ui.edit)) ui = { view: 'goals' }; draw(); });
// Another tab changed something.
addEventListener('storage', (e) => { if (e.key !== 'one-dot') return; const s = store.reread(); if (s) { adopt(s); draw(); } });
// A new day begins, even if the app was left open.
const tick = () => { const d = E.dayOf(new Date()); if (d !== today) { today = d; cache = new Map(); if (ui.view === 'today') { ui = { view: 'today' }; history.replaceState(ui, ''); } draw(); } };
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
setInterval(tick, 30000);

store.load((s) => { adopt(s); draw(); }).then((s) => { adopt(s.data); trouble = s.trouble || ''; ready = true; draw(); history.replaceState(ui, ''); });
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
