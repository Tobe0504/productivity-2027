import * as E from './engine.js';
import * as store from './store.js';
import { CHOICES, goalIcon, icon } from './icons.js';

let trouble = '';
// The daily reminder belongs to this phone, so it stays out of the goals and their backups.
const REMIND = 'one-dot-remind', WELCOMED = 'one-dot-welcomed';
const remind = () => { try { return localStorage.getItem(REMIND); } catch { return 'no'; } };
const setRemind = (v) => { try { localStorage.setItem(REMIND, v); } catch {} };

// Someone who skipped the reminder is offered it once more, when they have a few days to protect.
const TWICE = 'one-dot-remind-twice', AGAIN_AT = 3; let twice = false;
const offeredTwice = () => { twice = true; try { localStorage.setItem(TWICE, '1'); } catch {} };
const offered = () => { try { return twice || localStorage.getItem(TWICE) === '1'; } catch { return twice; } };

let data = E.empty(), cache = new Map(), ready = false, settled = false, began = false;
let today = E.dayOf(new Date());
let ui = history.state?.view && !history.state.again ? history.state : { view: 'today' };
const adopt = (s) => { data = s; cache = new Map(); };
const FULL = 'This device is not letting the app save. Free up some space, or leave private browsing.';
const save = (s) => { adopt(s); store.save(s, (ok) => { const was = trouble; if (!ok) trouble = FULL; else if (trouble === FULL) trouble = ''; if (trouble !== was) draw(); }); };
const welcomed = () => { try { return localStorage.getItem(WELCOMED) === '1'; } catch { return ui.met === true; } };
const fill = (d) => { if (!cache.has(d)) cache.set(d, E.dayView(data, d).f); return cache.get(d); };

/* Moving around, with the phone's own back gesture --------------------------- */
function go(view, more = {}) { began = false; sunk = null; const over = ui.sheet; ui = { view, ...more }; history[over ? 'replaceState' : 'pushState'](ui, ''); draw(); scrollTo(0, 0); }
/** Opens a sheet as a step of its own, so the back gesture closes it. */
let opener = '';
function raise(kind) { opener = kind; ui = { ...ui, sheet: kind }; history.pushState(ui, ''); draw(); app.querySelector('.choice')?.focus({ preventScroll: true }); }
function set(more) { ui = { ...ui, ...more }; history.replaceState(ui, ''); draw(); }
const goal = (id) => data.goals.find((g) => g.id === id), habit = (id) => data.habits.find((h) => h.id === id);
const nothing = () => !data.goals.length && !data.habits.length;
let later = null; // the day someone put today's questions off

/* Screens ----------------------------------------------------------------- */
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const quiet = (text, act, more = '') => `<button class="quiet" data-act="${act}" ${more}>${text}</button>`;
/** A goal's icon: the one chosen for it, or one that fits its words, or else its first letter, so goals stay easy to tell apart. */
const guess = (name) => { const i = goalIcon(name); return i === 'goals' ? 'letter' : i; };
const known = new Set(CHOICES.map(([k]) => k));
const letter = (name) => `<b class="letter" aria-hidden="true">${esc((name.match(/[\p{L}\p{N}]/u) || ['•'])[0].toUpperCase())}</b>`;
const mark = (name, chosen) => { const i = chosen === 'letter' || known.has(chosen) ? chosen : guess(name); return i === 'letter' ? letter(name) : icon(i); };
const tool = (name, label, act, more = '') => `<button class="tool" data-act="${act}" aria-label="${label}" ${more}>${icon(name)}</button>`;
/** The top of a screen: an optional way back, its name, and anything that belongs on the right. */
const top = (title, { back = '', right = '' } = {}) => `<header class="top">${back}<h1>${title}</h1>${right}</header>`;
const BACK = tool('back', 'Back', 'back');
const nav = (here) => `<nav class="nav">${[['today', 'Today', 'today'], ['goals', 'Goals', 'goals'], ['add', 'Add', 'plus'], ['year', 'Year', 'year'], ['streak', 'Streak', 'fire']].map(([act, label, name]) => `<button data-act="${act}" aria-label="${label}"${act === (here === 'habits' ? 'today' : here) ? ' aria-current="page"' : ''}>${icon(name)}</button>`).join('')}</nav>`;
/** Goals and habits are separate pages, and this switches between them. It carries a dot while a habit has a question waiting. */
const MENU = () => { const n = new Set(E.questions(data, today).map((q) => q.h.id)).size;
  return `<button class="tool menu${n ? ' waiting' : ''}" data-act="menu" aria-haspopup="dialog" aria-label="Menu${n ? ', a habit has a question for you' : ''}">${icon('menu')}</button>`; };
const choice = (act, i, title, note, here = false) => `<button class="choice" data-act="${act}"${here ? ' aria-current="page"' : ''}><b>${icon(i)}</b><span><strong>${title}</strong><em>${note}</em></span>${here ? icon('tick') : ''}</button>`;
const KINDS = () => choice('new', 'goals', 'Something to keep doing', 'Read, run, save, pray') + choice('stay', 'avoid', 'Something to stay away from', 'Junk food, scrolling, late nights');
const small = (act, i, title, note) => `<button class="choice small" data-act="${act}">${icon(i)}<strong>${title}</strong><em>${note}</em></button>`;
const kept = () => data.backedUp === null ? 'Not backed up yet' : today === data.backedUp ? 'Today' : E.say(data.backedUp);
/** What slides up from the bottom, for the plus and for the menu. */
function sheet() {
  if (!ui.sheet) return '';
  const v = E.dayView(data, today), live = data.habits.filter((h) => h.ended == null).length, asks = E.questions(data, today).length;
  return `<div class="veil" data-act="shut"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="${ui.sheet === 'menu' ? 'Menu' : 'What do you want to add?'}">${ui.sheet === 'menu'
    ? choice('today', 'goals', 'Goals', !data.goals.length ? 'None yet' : v.due.length ? `${v.did} of ${v.due.length} done today` : 'Nothing needed today', ui.view === 'today') + choice('habits', 'avoid', 'Habits', asks ? 'How was yesterday?' : live ? `Staying away from ${live}` : 'None yet', ui.view === 'habits')
      + `<div class="more">${small('daily', 'bell', 'Daily reminder', /^\d/.test(remind() || '') ? remind() : 'Off')}${small('backup', 'shield', 'Backup', kept())}${isPhone && !installed() ? small('install', 'phone', 'Add to Home Screen', '') : ''}</div>`
    : `<h2 class="sub">What do you want to add?</h2>${KINDS()}`}</div>`;
}
const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const bar = (n, of) => `<span class="bar" aria-hidden="true"><i style="width:${Math.min(100, n / of * 100).toFixed(1)}%"></i></span>`;
const LONG = { weekday: 'long', day: 'numeric', month: 'long' };
const alert = () => trouble ? `<div class="note" role="alert">${esc(trouble)}</div>` : '';

const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
/* On an iPhone, the Home Screen app and each browser keep separate goals, so people are asked to pick the Home Screen before they start. */
const isPhone = isApple || /Android/.test(navigator.userAgent), STAY = 'one-dot-browser';
const browser = (UA => /CriOS/.test(UA) ? 'Chrome' : /FxiOS/.test(UA) ? 'Firefox' : /EdgiOS/.test(UA) ? 'Edge' : isApple && /Safari\//.test(UA) ? 'Safari' : '')(navigator.userAgent);
let stayed = false, offer = null, added = false; // offer: Android's own way to add the app
const staying = () => { try { return stayed || localStorage.getItem(STAY) === '1'; } catch { return stayed; } };
const land = () => isPhone && !installed() && (added || !staying()) && ui.view !== 'backup';
addEventListener('beforeinstallprompt', (e) => { if (!isPhone) return; e.preventDefault(); offer = e; draw(); });
addEventListener('appinstalled', () => { offer = null; if (isPhone) { added = true; draw(); } });
function installScreen() {
  const some = !nothing(), here = browser || 'this browser';
  const step = (i, t) => `<li>${icon(i)}<span>${t}</span></li>`;
  if (added) return `<section class="screen" data-key="install"><div class="grow"></div><div class="badge">${icon('tick')}</div><h1 class="title">Dots is on your Home Screen</h1><p class="text">Open it from there from now on.</p><div class="grow"></div>${quiet('Carry on here', 'browser')}</section>`;
  const steps = [
    some && isApple ? step('up', `<button class="link" data-act="export">Export your goals</button> to bring them with you.${ui.said ? ` <b role="status">${esc(ui.said)}.</b>` : ''}`) : '',
    isApple && !browser ? step('move', 'Open this page in Safari.') : '',
    offer ? '' : step('plus', isApple ? 'Tap Share (it may be under •••), then <b>Add to Home Screen</b>.' : 'Open your browser’s menu, then tap <b>Add to Home screen</b>.'),
    offer ? '' : step('phone', 'Open Dots from your Home Screen.'),
    some && isApple ? step('down', 'Tap <b>Import a backup</b> there and pick the file.') : ''].join('');
  return `<section class="screen" data-key="install">${alert()}<div class="grow"></div><div class="mark" aria-hidden="true"></div>
<h1 class="title">${some && isApple ? 'Move Dots to your Home Screen' : 'Add Dots to your Home Screen'}</h1>
<p class="text">${isApple ? `Dots in ${here} and Dots on your Home Screen keep separate goals. Use the Home Screen one, because an iPhone can clear a website’s data after a week without a visit.` : 'It opens like an app, works offline and is easier to come back to every day.'}</p>
${steps ? `<ol class="tips steps">${steps}</ol>` : ''}<div class="grow"></div>
${offer ? '<button class="wide" data-act="install">Add to Home Screen</button>' : ''}${quiet(`Keep using ${here}`, 'browser')}</section>`;
}

function row(g, day) {
  const p = E.progress(data, g, day), { r } = p, all = p.before + p.today, span = E.W[r.t], owe = E.owed(data, g, day), now = day === today;
  const note = r.t === 0 ? '' : r.amt ? (p.today ? `${E.fmt(r, all, true)} of ${E.fmt(r, p.q)}` : all >= p.q ? `All ${E.fmt(r, p.q)} done` : owe ? `${E.fmt(r, Math.ceil(owe))} to catch up` : `On pace for ${E.fmt(r, p.q)}`)
    : all >= p.q ? `Done for ${now ? 'this' : 'that'} ${span}` : r.on || p.q > 1 ? `${all} of ${p.q} ${now ? 'this' : 'that'} ${span}` : `By ${E.say(p.b)}`;
  const counted = r.amt && p.today;
  return `<div class="row"><button class="goal" aria-pressed="${p.today > 0}" data-act="tap" data-id="${g.id}">${mark(g.name, g.icon)}<span><strong>${esc(g.name)}</strong>${note ? `<em>${esc(note)}</em>` : ''}</span>${counted ? '' : `<i class="check">${icon('tick')}</i>`}</button>${counted ? `<button class="step" data-act="less" data-id="${g.id}" aria-label="Less">${icon('less')}</button><input data-in="amount" data-id="${g.id}" inputmode="decimal" autocomplete="off" aria-label="${esc(g.name)}${r.unit ? ', ' + esc(r.unit) : ''}" style="width:${String(p.today).length + 2}ch" value="${p.today}"><button class="step" data-act="more" data-id="${g.id}" aria-label="More">${icon('plus')}</button>` : ''}</div>`;
}

/** In a long list, goals already done move below the rest. The order only changes when the screen is opened, never under a finger. */
let sunk = null;
function sink(list, day) {
  if (sunk?.day !== day) sunk = { day, done: new Set(list.filter((g) => E.logged(data, g.id, day)).map((g) => g.id)) };
  return [...list.filter((g) => !sunk.done.has(g.id)), ...list.filter((g) => sunk.done.has(g.id))];
}

function todayScreen() {
  const day = ui.day ?? today, v = E.dayView(data, day), now = day === today;
  const full = (g) => { const p = E.progress(data, g, day); return p.before + p.today >= p.q; };
  const open = v.wait.filter((g) => !full(g)), rest = [...open, ...v.wait.filter(full)], showWait = ui.wait && rest.length > 0;
  const next = data.goals.filter((g) => g.rules[0].from > day).sort((a, b) => a.rules[0].from - b.rules[0].from)[0];
  const size = v.f === null ? (v.wait.length ? 1 : 0.05) : v.f ? 0.2 + 0.8 * v.f : 0.07;
  const words = v.due.length ? `${v.did} of ${v.due.length} done` : v.wait.length ? 'Nothing needed' : next ? 'Not started yet' : 'No goals on this day';
  const pool = showWait ? rest : v.due, many = pool.length > 6;
  const list = many ? sink(pool, day) : pool;
  const first = data.goals.length ? Math.min(...data.goals.map((g) => g.rules[0].from)) : today;
  return `<section class="screen fixed${many ? ' many' : ''}" data-key="today">${alert()}
${top(E.say(day, LONG), { back: MENU(), right: chip() })}<div class="grow"></div>
<div class="sky" role="img" aria-label="${words}"><div class="dot" style="transform:scale(${size.toFixed(3)})"></div></div>
${many && v.due.length ? `<p class="soft">${words}</p>` : ''}
${list.length ? `<div class="list">${list.map((g) => row(g, day)).join('')}</div>` : `<p class="title" style="margin-bottom:8px">${v.wait.length ? `Nothing needed ${now ? 'today' : 'that day'}` : next ? 'Not started yet' : 'No goals on this day'}</p>${!v.wait.length && next ? `<p class="soft" style="margin-bottom:16px">${esc(next.name)} starts ${E.say(next.rules[0].from)}</p>` : ''}`}
${rest.length ? quiet(showWait ? (now ? 'Back to today' : 'Back to that day') : open.length ? `${open.length} can wait` : `${rest.length} already done`, 'wait') : ''}
${first < today || !now ? `<div class="days" role="group" aria-label="Last seven days">${Array.from({ length: 7 }, (_, i) => { const d = today - 6 + i, f = fill(d), w = f === null ? 4 : 5 + f * 13; return `<button data-act="day" data-day="${d}" aria-label="${E.say(d, LONG)}" aria-current="${d === day ? 'date' : 'false'}"><i style="width:${w}px;height:${w}px;background:${d === day ? '#1a1a1a' : f ? 'var(--dot)' : f === null ? '#d3d3d0' : '#8c8c8c'}"></i></button>`; }).join('')}</div>` : ''}
${now ? (fill(today - 1) === 0 ? quiet('Yesterday is empty. Fill it in', 'day', `data-day="${today - 1}"`) : '') : quiet('Go to today', 'today')}
<div class="grow"></div>${nav('today')}</section>`;
}

/* Habits to stay away from. Only the nickname is ever shown, except where the habit is changed. */
const share = (p, h) => (h.target - Math.min(p, h.target)) / h.target;
const togo = (n) => `${days(n)} to go`;
const habitNote = (h) => { const { away, left } = E.standing(h), n = E.unanswered(h, today).length;
  return h.ended != null ? (left ? `Stopped after ${days(away)} away` : `Gone, ${days(away)} away`) : h.start > today ? `Starts ${E.say(h.start)}` : n ? (n === 1 ? 'How was yesterday?' : `${days(n)} to answer`) : left ? togo(left) : 'Gone'; };
const tile = (h) => { const now = share(E.standing(h).p, h), n = h.ended == null && E.unanswered(h, today).length;
  return `<button class="tile${n ? ' asks' : ''}" data-act="habit" data-id="${h.id}"><b><i style="transform:scale(${Math.max(now, 0.04).toFixed(3)})"></i></b><strong>${esc(h.name)}</strong><em>${esc(habitNote(h))}</em></button>`; };
function habitsScreen() {
  const live = data.habits.filter((h) => h.ended == null), past = data.habits.filter((h) => h.ended != null);
  return `<section class="screen fixed" data-key="habits">${alert()}${top('Habits', { back: MENU() })}<div class="scroll stack">${live.length ? `<div class="grow"></div><div class="tiles${live.length === 1 ? ' one' : ''}">${live.map(tile).join('')}</div><div class="grow"></div>`
    : `<div class="grow"></div><div class="tiles one"><div class="tile"><b></b></div></div><p class="title">Nothing to stay away from</p><p class="text">Add a habit and its dot shrinks each day you stay away.</p><button class="wide" data-act="stay" style="margin-top:20px">Add a habit</button><div class="grow"></div>`}
${past.length ? `<h2 class="sub">Finished</h2>${past.map((h) => `<button class="item old" data-act="habit" data-id="${h.id}">${letter(h.name)}<span><strong>${esc(h.name)}</strong><em>${esc(habitNote(h))}</em></span></button>`).join('')}` : ''}</div>${nav('habits')}</section>`;
}
/** The habit's dot. `was` draws where it stood before, as a dashed ring. */
function shrinking(h, was = null) {
  const now = share(E.standing(h).p, h), old = was === null ? null : share(was, h);
  // On long targets a day is under a pixel, so the ring always keeps a little distance.
  const ring = old === null || old === now ? null : now === 0 ? 1 : old > now ? Math.max(old, now + 0.06) : Math.min(old, now - 0.06);
  return `<div class="sky huge" role="img" aria-label="${esc(h.name)}, ${togo(h.target - E.standing(h).p)}"><div class="dot" style="transform:scale(${now && Math.max(now, 0.04).toFixed(3)})"></div><i class="ring${ring !== null && ring < now ? ' inside' : ''}" style="--w:${ring === null ? 0 : ring.toFixed(3)}"></i></div>`;
}
/** Every habit screen has the same parts in the same places, so the dot moves instead of being redrawn. */
const habitFrame = (h, { back = '', right = '', was = null, here = '' }, body) => `<section class="screen" data-key="habit${h.id}">${alert()}${top(esc(h.name), { back, right })}${shrinking(h, was)}${body}${here ? nav(here) : ''}</section>`;
const onDay = (d) => d === today - 1 ? 'yesterday' : `on ${E.say(d, { weekday: 'long' })}`;

function askScreen(h, own) {
  const open = E.unanswered(h, today), day = open[0];
  return habitFrame(h, { back: own ? BACK : '', right: `<span class="soft">${togo(E.standing(h).left)}</span>`, here: 'today' }, `<h2 class="title">Did you stay away ${onDay(day)}?</h2>
<div class="yesno"><button data-act="slip" data-id="${h.id}" data-day="${day}">${icon('close')}No</button><button data-act="away" data-id="${h.id}" data-day="${day}">${icon('tick')}Yes</button></div>
<div class="under">${open.length > 1 ? quiet(`Yes to all ${open.length} days`, 'allaway', `data-id="${h.id}"`) : ''}${own ? '' : quiet('Later', 'putoff')}</div>`);
}
/** With three or more habits, one question covers them all. */
function askAllScreen(list) {
  const day = list[0].day, slips = ui.slips || [];
  return `<section class="screen" data-key="askall${day}">${alert()}<div class="grow"></div><h1 class="title">Did you stay away from ${slips.length ? 'these' : 'all of these'} ${onDay(day)}?</h1><p class="text">Untick any that slipped.</p>
<div class="asked">${list.map(({ h }) => `<div class="row"><button class="goal" aria-pressed="${!slips.includes(h.id)}" data-act="slipped" data-id="${h.id}">${letter(h.name)}<span><strong>${esc(h.name)}</strong><em>${togo(E.standing(h).left)}</em></span><i class="check">${icon('tick')}</i></button></div>`).join('')}</div>
<div class="grow"></div><button class="wide" data-act="answerall">${slips.length ? 'Save' : 'Yes, all of them'}</button><div class="under">${quiet('Later', 'putoff')}</div>${nav('today')}</section>`;
}
function answeredScreen(h) {
  const { p, away, left } = E.standing(h), was = ui.was, one = Math.abs(p - was) === 1;
  const [a, b] = p > was ? [one ? 'Smaller than yesterday' : 'Smaller than before', `${left} more ${left === 1 ? 'day' : 'days'} and it is gone.`]
    : p < was ? ['It grew back a little', `Your ${days(away)} away still ${away === 1 ? 'counts' : 'count'}. Tomorrow it can shrink again.`] : ['The same size as before', away ? `You have stayed away ${days(away)} so far.` : 'Tomorrow is the next chance to shrink it.'];
  return habitFrame(h, { right: `<span class="soft">${days(away)} away</span>`, was }, `<h2 class="title">${a}</h2><p class="text">${b}</p>
<button class="wide" data-act="answered" style="margin-top:20px">${!ui.own && later !== today && E.questions(data, today).length ? 'Next' : 'Done'}</button><div class="under">${quiet('Change my answer', 'unanswer', `data-id="${h.id}" data-day="${ui.day}"`)}</div>`);
}
function goneScreen(h) {
  const { away } = E.standing(h);
  return habitFrame(h, { right: `<span class="soft">${days(away)} away</span>`, was: 0 }, `<h2 class="title">${esc(h.name)} is gone</h2><p class="text">You stayed away for ${days(away)}.</p>
<button class="wide" data-act="longer" data-id="${h.id}" style="margin-top:20px">Stay away for 30 more</button><div class="under">${quiet('Finish here', 'finish', `data-id="${h.id}"`)}</div>`);
}
function habitScreen() {
  const h = habit(ui.id); if (!h) return habitsScreen();
  const { away, left } = E.standing(h);
  if (h.ended != null) return habitFrame(h, { back: BACK, was: left ? null : 0 }, `<h2 class="title">${left ? 'Stopped' : 'Gone'}</h2><p class="text">You stayed away for ${days(away)}.</p>
<button class="wide" data-act="habitagain" style="margin-top:20px">Start again</button><div class="under">${quiet(icon('trash') + (ui.sure ? 'Tap again to delete it and its history' : 'Delete it'), 'drophabit')}</div>`);
  if (E.gone(h)) return goneScreen(h);
  if (E.unanswered(h, today).length) return askScreen(h, true);
  const week = Array.from({ length: E.LOOK_BACK }, (_, i) => today - E.LOOK_BACK + i);
  return habitFrame(h, { back: BACK, right: tool('write', 'Change', 'edithabit', `data-id="${h.id}"`), here: 'today' }, h.start > today ? `<h2 class="title">Starts ${E.say(h.start)}</h2><p class="text">Dots will ask about it the day after.</p><div style="height:20px"></div>`
    : `<h2 class="title">${togo(left)}</h2><p class="text">${away ? `You have stayed away ${days(away)}.` : h.start === today ? 'Today is day one. Tomorrow, Dots will ask how it went.' : 'Every day away makes it smaller.'}</p>
${h.start < today ? `<div class="week" role="group" aria-label="Last seven days, tap to change">${week.map((d) => `<button data-act="flip" data-id="${h.id}" data-day="${d}" aria-pressed="${h.marks[d] === 1}" aria-label="${E.say(d, LONG)}, ${h.marks[d] === 1 ? 'stayed away' : 'slipped'}" ${d in h.marks ? '' : 'disabled'}><i class="check">${icon('tick')}</i>${E.say(d, { weekday: 'short' })}</button>`).join('')}</div>` : '<div style="height:20px"></div>'}`);
}

/** Adding one is a single sentence with three gaps. */
const drafted = () => ({ what: (ui.what || '').trim(), name: (ui.nick || '').trim(), target: Math.min(9999, parseInt(ui.n, 10) || 0), start: ui.start ?? today });
function stayScreen() {
  const h = ui.id != null ? habit(ui.id) : null, d = drafted(), begun = h && h.start <= today;
  const gap = (kind, label, hint, v, more) => `<label class="gap" data-v="${esc(v || hint)}"><input data-in="${kind}" aria-label="${label}" placeholder="${hint}" value="${esc(v)}" autocomplete="off" enterkeyhint="done" ${more}></label>`;
  const p = h ? E.standing(h).p : 0, size = d.target ? Math.max(0.04, (d.target - Math.min(p, d.target)) / d.target) : 1;
  return `<section class="screen" data-key="stay">${alert()}${top(h ? 'Change habit' : 'New habit', { back: tool('close', 'Cancel', 'back') })}
<div class="sky huge" aria-hidden="true"><div class="dot" style="transform:scale(${size.toFixed(3)})"></div></div>
<p class="sentence">I will stay away from ${gap('what', 'What you are staying away from', 'junk food', ui.what || '', 'maxlength="40" autocapitalize="none"')} for ${gap('n', 'Number of days', '30', ui.n ?? '', 'maxlength="4" inputmode="numeric"')} ${d.target === 1 ? 'day' : 'days'}. Call it ${gap('nick', 'Nickname', 'a nickname', ui.nick || '', 'maxlength="40" autocapitalize="words"')}</p>
<p class="text">Dots only shows the nickname.${h ? '' : ' Every day away makes the dot smaller.'}</p>
<div class="opt" role="group" aria-label="How long" style="margin-top:14px">${icon('goals')}<div>${[7, 30, 90, 365].map((n) => `<button data-act="length" data-n="${n}" aria-pressed="${d.target === n}">${n === 365 ? 'A year' : n + ' days'}</button>`).join('')}</div></div>
${begun ? '' : `<div class="opt" role="group" aria-label="Start">${icon('year')}<div>${[...new Set([today, nextYear(), d.start])].sort((a, b) => a - b).map((x) => `<button data-act="begin" data-d="${x}" aria-pressed="${x === d.start}">Start ${x === today ? 'now' : x === nextYear() ? 'next year' : E.say(x)}</button>`).join('')}</div></div>`}
<div class="grow"></div><button class="wide" data-act="keephabit" style="margin:14px 0 12px" ${d.what && d.target ? '' : 'disabled'}>${h ? 'Save' : 'Add habit'}</button>${h ? quiet(icon('stop') + 'Stop this habit', 'finish', `data-id="${h.id}"`) : ''}</section>`;
}
/** What Today and Habits show before anything else: a habit that is gone, or the questions waiting. */
function first() {
  if (!['today', 'habits'].includes(ui.view) || ui.day != null || ui.wait) return null;
  const over = data.habits.find(E.gone); if (over) return () => goneScreen(over);
  const list = later === today ? [] : E.questions(data, today); if (!list.length) return null;
  const same = list.filter((q) => q.day === list[0].day);
  return same.length > 2 ? () => askAllScreen(same) : () => askScreen(list[0].h);
}

/* Streaks */
/** The streak on Today: how long it is, and how far to the next landmark. */
function chip() {
  const { n, next } = E.streak(data, today); if (!n) return '';
  return `<button class="chip${began ? ' began' : ''}" data-act="streak" aria-label="${n} day streak, ${days(next - n)} to the ${next} day landmark">${icon('fire', 'lit')}<strong>${n}</strong>${bar(n, next)}<span>${next}</span></button>`;
}
function streakScreen() {
  const { n, next, best } = E.streak(data, today), week = today - E.weekday(today);
  return `<section class="screen" data-key="streak">${alert()}${top('Streak')}<div class="grow"></div>
<div class="flame">${icon('fire', 'lit')}</div><p class="big">${n}</p><p class="title">day streak</p>
<p class="text">${n > 1 || best === n ? 'It grows the first time you open Dots each day.' : `A new start. Your best is ${days(best)}.`}</p>
<div class="week" role="img" aria-label="Opened on ${days(Array.from({ length: 7 }, (_, i) => week + i).filter((d) => d <= today && E.opened(data, d)).length)} this week">${Array.from({ length: 7 }, (_, i) => { const d = week + i, on = d <= today && E.opened(data, d); return `<div${d === today ? ' class="now"' : ''}><i class="check${on ? ' on' : ''}">${icon('tick')}</i>${E.say(d, { weekday: 'short' })}</div>`; }).join('')}</div>
<div class="toward"><p><strong>Next landmark</strong><span>${days(next - n)} to go</span></p>${bar(n, next)}<p><span>${days(n)}</span><span>${days(next)}</span></p></div>
<ul class="marks" aria-label="Landmarks">${E.LANDMARKS.map((x) => `<li class="${best >= x ? 'got' : x === next ? 'aim' : ''}"><i>${best >= x ? icon('tick') : x}</i><span class="${best >= x ? '' : 'sr'}">${x}${best >= x ? '<b class="sr"> days, reached</b>' : ' days'}</span></li>`).join('')}</ul>
<div class="grow"></div>${nav('streak')}</section>`;
}
/** Shown once for each landmark, the first time the app is opened after reaching it. */
const reached = () => { const mark = E.landmark(E.streak(data, today).n); return mark > data.shown ? mark : 0; };
function landmarkScreen() {
  const mark = reached(), { n, next } = E.streak(data, today);
  return `<section class="screen" data-key="landmark"><div class="grow"></div>
<div class="burst" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<i style="--a:${i * 360 / 14}deg;--r:${i % 2 ? 92 : 112}px;--s:${[10, 6, 8, 5][i % 4]}px"></i>`).join('')}<b>${icon('fire')}</b></div>
<h1 class="big">${mark} days</h1><p class="title">Landmark reached</p>
<p class="text">You opened Dots ${n} days in a row.</p>
<div class="toward"><p><strong>Next landmark</strong><span>${days(next - n)} to go</span></p>${bar(n, next)}<p><span>${days(n)}</span><span>${days(next)}</span></p></div>
<div class="grow"></div><button class="wide" data-act="onward">Keep going</button>${data.backedUp === null || today - data.backedUp > 30 ? quiet(icon('shield') + 'Back up what you have so far', 'guard') : ''}</section>`;
}

function welcomeScreen() {
  const facts = [['lock', 'Only on this device', 'Your goals are encrypted and saved here, nowhere else. No account, no tracking, and we never see them.'],
    ['move', 'Yours to move', 'Export your goals to a file, then import it on another phone or computer.'],
    ['shield', 'Yours to look after', 'Deleting the app or clearing your browser’s data erases your goals, so export a backup now and then.']];
  return `<section class="screen" data-key="welcome">${alert()}<div class="grow"></div><div class="mark" aria-hidden="true"></div>
<h1 class="title">Your goals stay with you</h1>
<dl class="facts">${facts.map(([i, a, b]) => `<div>${icon(i)}<dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="grow"></div>
${isApple && installed() ? '<p class="note" style="margin-bottom:14px">Already have goals in Safari? They stay there. Export them from Safari, then import the file here.</p>' : ''}<button class="wide" data-act="start">Get started</button>${quiet(icon('down') + 'Import a backup', 'import')}</section>`;
}

/** The first screen for someone with nothing yet. */
function chooseScreen() {
  return `<section class="screen" data-key="choose">${alert()}<div class="grow"></div><div class="mark" aria-hidden="true"></div><h1 class="title" style="margin-bottom:14px">What do you want to add first?</h1>${KINDS()}<div class="grow"></div>${quiet(icon('down') + 'Import a backup', 'backup')}</section>`;
}
const IDEAS = ['Run 3 times a week', 'Read 15 pages every day', 'Save ₦1.5m this year'];
const parsed = () => E.parse(ui.draft || '', ui.over || {}, today);
function newScreen() {
  const draft = ui.draft || '', editing = ui.edit != null, { name, rule: r } = parsed(), blank = !draft.trim();
  const g = editing ? goal(ui.edit) : null, begun = g && g.rules[0].from <= today;
  const starts = [...new Set([today, E.nextStart(r.t, today), nextYear(), Math.max(today, r.from)])].sort((a, b) => a - b);
  const when = (d) => d === today ? 'now' : d === nextYear() ? 'next year' : d - today < 7 ? E.say(d, { weekday: 'long' }) : E.say(d);
  const press = (on) => `aria-pressed="${on}"`;
  return `<section class="screen" data-key="new">${alert()}
${top(editing ? 'Change goal' : 'New goal', { back: tool('close', 'Cancel', 'back') })}
<div class="typing">${blank ? icon('goals') : `<button class="face" data-act="faces" aria-label="Change icon" aria-expanded="${!!ui.faces}">${mark(name || draft, ui.icon)}</button>`}<input class="type${draft.length > 26 ? ' long' : ''}" data-in="draft" aria-label="Your goal" placeholder="Type a goal" value="${esc(draft)}" maxlength="120" autocomplete="off" autocapitalize="sentences" enterkeyhint="done"></div>
${blank ? `<p class="soft side">Say how often, if you know.</p>
<h2 class="sub">Or start from one of these</h2>${IDEAS.map((t) => `<button class="idea" data-act="idea" data-text="${esc(t)}">${mark(t)}${esc(t)}</button>`).join('')}<div class="grow"></div>`
: ui.faces ? facesGrid(name || draft)
: `<div class="times" role="group" aria-label="Timeline">${E.T.map((t, i) => `<button data-act="time" data-t="${i}" ${press(i === r.t)}><b><i style="width:${[6, 10, 14, 19, 24, 29][i]}px;height:${[6, 10, 14, 19, 24, 29][i]}px"></i></b>${t}</button>`).join('')}</div>
<div class="opt">${icon('goals')}<p>${esc(E.often(r, today))}</p>${r.t ? `<button class="step" data-act="fewer" aria-label="Less">${icon('less')}</button><button class="step" data-act="extra" aria-label="More">${icon('plus')}</button>` : ''}</div>
<div class="opt" role="group" aria-label="Repeat">${icon('repeat')}<button data-act="once" data-v="" ${press(!r.once)}>Repeats</button><button data-act="once" data-v="1" ${press(r.once)}>Just once</button></div>
${begun ? '' : `<div class="opt" role="group" aria-label="Start">${icon('year')}<div>${starts.map((d) => `<button data-act="from" data-d="${d}" ${press(d === Math.max(today, r.from))}>Start ${when(d)}</button>`).join('')}</div></div>`}
<p class="plan">${esc(E.plan(r, today))}</p>
<button class="wide" data-act="keep" ${name ? '' : 'disabled'}>${editing ? 'Save' : 'Add goal'}</button><div class="grow"></div>`}
${editing ? quiet(icon('stop') + 'Stop this goal', 'stop') : ''}</section>`;
}

const dots = (cells) => { let out = ''; cells.forEach((c, i) => { const x = 11 + i * 24.6, r = 2 + c.f * 8, now = c.kind === 'now';
  if (now) out += `<circle cx="${x}" cy="15" r="10" fill="#ffe0d1"/>`;
  if (c.kind === 'next' || c.f === null) out += `<circle cx="${x}" cy="15" r="1.5" fill="#d3d3d0"/>`; else if (c.f || !now) out += `<circle cx="${x}" cy="15" r="${c.f ? r : 1.5}" fill="${c.f ? 'var(--dot)' : '#8c8c8c'}"/>`; });
  return `<svg viewBox="0 0 342 30" aria-hidden="true">${out}</svg>`; };
/** The latest seven periods, small enough to sit beside the name. */
const recent = (cells) => { const at = cells.findIndex((c) => c.kind === 'now'), end = at < 0 ? cells.length : at + 1, last = cells.slice(Math.max(0, end - 7), end);
  return `<svg class="past" viewBox="0 0 91 13" aria-hidden="true">${last.map((c, i) => { const x = 6.5 + (7 - last.length + i) * 13, now = c.kind === 'now';
    return (now ? `<circle cx="${x}" cy="6.5" r="5.5" fill="#ffe0d1"/>` : '') + (c.f ? `<circle cx="${x}" cy="6.5" r="${1.5 + c.f * 4}" fill="var(--dot)"/>` : now ? '' : `<circle cx="${x}" cy="6.5" r="1.5" fill="${c.f === null ? '#d3d3d0' : '#8c8c8c'}"/>`); }).join('')}</svg>`; };
const GROUP = ['Daily', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
function goalsScreen() {
  const old = data.goals.filter((g) => E.finished(g, today)), live = data.goals.filter((g) => !old.includes(g)).sort((a, b) => a.rules.at(-1).t - b.rules.at(-1).t);
  const item = (g, act, cls = '') => { const r = E.ruleAt(g, g.rules[0].from > today ? g.rules[0].from : today), how = act === 'old' ? 'Finished' : r.from > today && !r.once ? `${E.often(r, today)}, from ${E.say(r.from)}` : E.often(r, today);
    return `<button class="item ${cls}" data-act="${act}" data-id="${g.id}">${mark(g.name, g.icon)}<span><strong>${esc(g.name)}</strong><em>${esc(how)}</em></span>${g.rules[0].from > today ? '' : recent(E.history(data, g, today))}</button>`; };
  return `<section class="screen fixed" data-key="goals">${alert()}${top('Goals')}<div class="scroll">${live.map((g, i) => { const t = g.rules.at(-1).t; return (live.length > 8 && t !== live[i - 1]?.rules.at(-1).t ? `<h2 class="sub">${GROUP[t]}</h2>` : '') + item(g, 'edit'); }).join('') || '<p class="soft" style="margin-top:30px">No goals right now.</p>'}
${old.length ? `<h2 class="sub">Finished</h2>${old.map((g) => item(g, 'old', 'old')).join('')}` : ''}</div>${nav('goals')}</section>`;
}
function oldScreen() {
  const g = goal(ui.id); if (!g) return goalsScreen();
  return `<section class="screen" data-key="old">${top('Finished goal', { back: BACK })}<div class="grow"></div><div class="badge">${mark(g.name, g.icon)}</div><p class="title">${esc(g.name)}</p><div style="width:100%;margin:18px 0">${dots(E.history(data, g, today))}</div><p class="text">Its days still count in your year.</p><div class="grow"></div>
<button class="wide" data-act="again">Start it again</button>${quiet(icon('trash') + (ui.sure ? 'Tap again to delete it and its history' : 'Delete it'), 'drop')}</section>`;
}

function facesGrid(name) {
  const now = ui.icon || guess(name);
  const cell = (key, label, art) => `<button data-act="face" data-icon="${key}" aria-label="${label}" aria-pressed="${key === now}">${art}</button>`;
  return `<h2 class="sub">Choose an icon</h2><div class="faces" role="group" aria-label="Icons">${cell('letter', 'First letter', letter(name))}${CHOICES.map(([k, label]) => cell(k, label, icon(k))).join('')}</div><div class="grow"></div>`;
}
const nextYear = () => E.num(E.parts(today).y + 1, 0, 1);
function yearScreen() {
  const y = ui.y ?? E.parts(today).y, now = y === E.parts(today).y, firstYear = data.goals.length ? Math.min(...data.goals.map((g) => E.parts(g.rules[0].from).y)) : y;
  const months = Array.from({ length: 12 }, (_, m) => { const a = E.num(y, m, 1), b = E.num(y, m + 1, 1) - 1; let c = '';
    for (let d = a; d <= b; d++) { const f = d > today ? null : fill(d); c += `<circle cx="${6 + (d - a) * 11}" cy="7" r="${f ? 1.1 + f * 4.2 : 1}" fill="${f ? 'var(--dot)' : f === 0 ? '#8c8c8c' : '#d3d3d0'}"/>`; }
    return `<button data-act="month" data-day="${a}" aria-label="${E.say(a, { month: 'long' })}" ${a > today ? 'disabled' : ''}><svg viewBox="0 0 342 14" aria-hidden="true">${c}</svg></button>`; });
  return `<section class="screen" data-key="year">${top(y, { right: (y > firstYear ? tool('prev', y - 1, 'years', `data-y="${y - 1}"`) : '') + (now ? '' : tool('next', y + 1, 'years', `data-y="${y + 1}"`)) })}
<div class="months">${months.join('')}</div><div class="grow"></div>${nav('year')}</section>`;
}
function monthScreen() {
  const [a, b] = E.period(2, ui.day), lead = E.weekday(a);
  const cell = (d) => { const f = d > today ? null : fill(d), w = f === null ? 4 : 5 + f * 17; return `<button data-act="day" data-day="${d}" aria-label="${E.say(d, LONG)}${f === null ? '' : ', ' + Math.round(f * 100) + '%'}" ${d > today ? 'disabled' : ''}><b><i style="width:${w}px;height:${w}px;background:${f ? 'var(--dot)' : f === 0 ? '#8c8c8c' : '#d3d3d0'}"></i></b>${d - a + 1}</button>`; };
  const n = E.score(data, a, b, today, fill);
  return `<section class="screen" data-key="month">${top(E.say(a, { month: 'long', year: 'numeric' }), { back: BACK })}<p class="title">${n === null ? 'Nothing to count yet' : `You kept ${n}%`}</p><p class="text" style="margin:4px 0 12px">Tap a day to see it or fix it.</p><div class="cal">${'<span></span>'.repeat(lead)}${Array.from({ length: b - a + 1 }, (_, i) => cell(a + i)).join('')}</div><div class="grow"></div></section>`;
}
function dailyScreen() {
  const set = remind(), had = /^\d/.test(set || ''), at = ui.at || (had ? set : '21:00');
  const tips = [
    isApple ? 'For something louder, set a repeating alarm in the Clock app.' : 'For something louder, set a repeating alarm in your clock app.',
    'Do it right after something you never skip, like brushing your teeth.',
    installed() ? 'Keep the Dots icon on your first Home Screen.' : 'Add Dots to your Home Screen, so it is always in sight.',
    'Missed a goal? Fill it in the next day. A streak only counts days you open Dots.'];
  return `<section class="screen" data-key="daily">${top('Daily reminder')}<div class="badge">${icon('alarm')}</div>
<p class="title">${ui.sent ? 'Saved it in your calendar?' : ui.again ? `${E.streak(data, today).n} days in a row` : 'Open Dots every day'}</p>
<p class="text">${ui.sent ? 'Then you are set. If not, tap the button again.' : ui.again ? 'A daily reminder helps you keep it going. Pick a time you are always free.' : 'It only works if you show up daily. It takes a minute, so pick a time you are always free.'}</p>
<input class="at" type="time" data-in="at" aria-label="Reminder time" value="${esc(at)}" required>
<button class="wide" data-act="${isApple ? 'calendar' : 'google'}">${isApple ? 'Add to Calendar' : 'Add to Google Calendar'}</button>
${quiet(isApple ? 'Use Google Calendar instead' : 'Use another calendar', isApple ? 'google' : 'calendar')}
${had && !ui.sent ? '<p class="soft">If you are changing the time, delete the old reminder from your calendar.</p>' : ''}
<h2 class="sub">What helps</h2><ul class="tips">${tips.map((t, i) => `<li>${icon(['alarm', 'repeat', 'phone', 'write'][i])}${t}</li>`).join('')}</ul>
<div class="grow"></div>${quiet(had || set === 'no' && !ui.again ? 'Done' : 'Not now', 'later')}</section>`;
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
  const some = !nothing(), count = (d) => [[d.goals.length, 'goal'], [d.habits.length, 'habit']].filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(' and ') || 'no goals';
  return `<section class="screen" data-key="backup">${alert()}${top('Backup', { back: BACK })}<div class="grow"></div><div class="badge">${icon(ui.file || !some ? 'down' : 'shield')}</div>
${ui.file ? `<p class="title">${some ? 'Replace what is here?' : 'Import these goals?'}</p><p class="text">The file has ${count(ui.file)}.${some ? ` What is on this device now (${count(data)}) will be replaced.` : ''}</p>`
: `<p class="title">${ui.said ? esc(ui.said) : some ? 'Your goals live only on this device' : 'Bring your goals here'}</p><p class="text">${some ? 'Export a file now and then. It is encrypted, holds your goals, habits and streak, and opens only in Dots. To move to another device, import it there from this same screen.' : 'On your other device, open the menu at the top left, tap Backup, and export. Send the file here and import it.'}</p>`}
<div class="grow"></div>${ui.file ? `<button class="wide" data-act="replace">Import</button>${quiet('Cancel', 'keepmine')}` : `${some ? `<button class="wide" data-act="export">${icon('up')}Export my goals</button>` : ''}<label class="${some ? 'quiet' : 'wide'} pickfile" tabindex="0" role="button" aria-label="Import from a file" data-act="pick">${icon('down')}Import from a file<input type="file" class="sr" tabindex="-1" aria-hidden="true" data-in="file" accept=".json,application/json"></label>`}</section>`;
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
  if (nothing() && !['choose', 'new', 'stay', 'backup', 'welcome'].includes(ui.view)) ui = { view: 'choose' };
  if (nothing() && ui.view === 'choose' && !welcomed()) ui = { view: 'welcome' };
  if (!nothing() && ['welcome', 'choose'].includes(ui.view)) ui = { view: 'today' };
  // Someone with only habits has no goals page to come home to.
  const home = ui.view === 'today' && !data.goals.length && data.habits.length && ui.day == null;
  const showing = reached() && !['new', 'stay', 'backup', 'welcome'].includes(ui.view);
  if (!land() && !showing && !ui.sheet && ['today', 'habits'].includes(ui.view) && ui.day == null && !nothing() && remind() === 'no' && !offered() && E.opened(data, today) && E.streak(data, today).n >= AGAIN_AT && !first()) {
    offeredTwice();
    ui = { view: 'daily', again: true }; history.replaceState(ui, '');
  }
  const html = land() || ui.view === 'install' ? installScreen : showing ? landmarkScreen : first() || (home && ui.view === 'today' && habitsScreen) || { today: todayScreen, streak: streakScreen, new: newScreen, choose: chooseScreen, habits: habitsScreen, stay: stayScreen, habit: habitScreen, answered: () => { const h = habit(ui.id); return !h ? habitsScreen() : E.gone(h) ? goneScreen(h) : answeredScreen(h); }, goals: goalsScreen, old: oldScreen, year: yearScreen, month: monthScreen, backup: backupScreen, daily: dailyScreen, welcome: welcomeScreen }[ui.view] || todayScreen;
  const t = document.createElement('template'); t.innerHTML = `<main id="app">${html()}${land() ? '' : sheet()}</main>`;
  const page = t.content.firstChild; if (ui.sheet && !land()) page.firstChild.setAttribute('inert', '');
  match(app, page);
}
const tell = (t) => { document.getElementById('live').textContent = t; };

/* Actions ----------------------------------------------------------------- */
const day = () => ui.day ?? today;
const over = (more) => set({ over: { ...ui.over, ...more } });
const act = {
  today: () => go('today'), goals: () => go('goals'), year: () => go('year'), streak: () => go('streak'), backup: () => go('backup'), years: (b) => set({ y: +b.dataset.y }), month: (b) => go('month', { day: +b.dataset.day }),
  browser: () => { stayed = true; added = false; try { localStorage.setItem(STAY, '1'); } catch {} if (ui.view === 'install') act.back(); else { draw(); scrollTo(0, 0); } },
  install: async () => { const o = offer; if (!o) return go('install'); offer = null; await o.prompt(); const { outcome } = await o.userChoice; if (outcome === 'accepted') { added = true; ui = { ...ui, sheet: undefined }; history.replaceState(ui, ''); } draw(); },
  habits: () => go('habits'), add: () => raise('add'), menu: () => raise('menu'), shut: () => history.back(),
  new: () => { go('new'); app.querySelector('.type')?.focus(); },
  stay: () => { go('stay', { n: '30' }); app.querySelector('[data-in=what]')?.focus(); },
  answered: () => go(ui.own ? 'habits' : 'today'),
  back: () => { if (history.length > 1 && history.state) history.back(); else go('today'); },
  day: (b) => { sunk = null; const d = +b.dataset.day, more = d === today ? {} : { day: d }; if (ui.view === 'today') { ui = { view: 'today', ...more }; history.replaceState(ui, ''); draw(); } else go('today', more); },
  onward: () => { save({ ...data, shown: reached() }); draw(); scrollTo(0, 0); },
  guard: () => { save({ ...data, shown: reached() }); go('backup'); },
  wait: () => { sunk = null; set({ wait: !ui.wait }); },
  tap: (b) => { const id = +b.dataset.id, on = E.logged(data, id, day()); save(E.setLog(data, id, day(), on ? 0 : E.usual(data, goal(id), day()))); set({ wait: false }); const v = E.dayView(data, day()); tell(`${v.did} of ${v.due.length} done`); },
  less: (b) => bump(+b.dataset.id, -1), more: (b) => bump(+b.dataset.id, 1),
  faces: () => set({ faces: !ui.faces }),
  // Choosing what would have been picked anyway keeps the icon following the goal's words.
  face: (b) => { const { name } = parsed(), i = b.dataset.icon; set({ faces: false, icon: i === guess(name || ui.draft) ? null : i }); app.querySelector('.face')?.focus({ preventScroll: true }); scrollTo(0, 0); tell('Icon changed'); },
  idea: (b) => set({ draft: b.dataset.text, over: {} }),
  time: (b) => { const t = +b.dataset.t, { rule } = parsed(); const later = rule.from > today && ui.over?.from !== undefined; over({ t, on: undefined, from: later ? (rule.from === nextYear() ? rule.from : E.nextStart(t, today)) : ui.over?.from }); },
  fewer: () => step(-1), extra: () => step(1),
  once: (b) => over({ once: !!b.dataset.v }), from: (b) => over({ from: +b.dataset.d }),
  keep: () => {
    const { name, rule } = parsed(); if (!name) return;
    const s = ui.edit != null ? E.changeGoal(data, ui.edit, name, rule, today) : E.addGoal(data, name, rule);
    save(E.setIcon(s, ui.edit ?? s.goals.at(-1).id, ui.icon));
    if (ui.edit == null) { navigator.storage?.persist?.().catch(() => {}); }
    tell(ui.edit != null ? 'Saved' : 'Goal added'); go(ui.edit != null ? 'goals' : remind() === null ? 'daily' : 'today');
  },
  edit: (b) => { const g = goal(+b.dataset.id), r = g.rules.at(-1); go('new', { edit: g.id, name: g.name, draft: g.name, icon: g.icon, over: ruleOver(r) }); },
  stop: () => { save(E.stopGoal(data, ui.edit, today)); tell('Stopped'); go('goals'); },
  old: (b) => go('old', { id: +b.dataset.id }),
  again: () => { save(E.restartGoal(data, ui.id, today)); go('today'); },
  drop: () => { if (!ui.sure) return set({ sure: true }); save(E.dropGoal(data, ui.id)); tell('Deleted'); go('goals'); },
  start: () => { try { localStorage.setItem(WELCOMED, '1'); } catch {} ui = { view: 'choose', met: true }; history.replaceState(ui, ''); draw(); scrollTo(0, 0); },
  import: () => { history.replaceState(ui, ''); go('backup'); },
  daily: () => go('daily'),
  later: () => { const first = remind() === null; if (first) { setRemind('no'); if (E.streak(data, today).n >= AGAIN_AT) offeredTwice(); } if (first || ui.sent || ui.again) go(data.habits.length && ui.from === 'habit' ? 'habits' : 'today'); else act.back(); },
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
  replace: () => { const file = ui.file; save(E.bringIn(data, E.check(file))); trouble = ''; go(remind() === null ? 'daily' : 'today'); tell('Goals imported'); },
  keepmine: () => set({ file: null }),
  length: (b) => set({ n: b.dataset.n }), begin: (b) => set({ start: +b.dataset.d }),
  habit: (b) => go('habit', { id: +b.dataset.id }),
  edithabit: (b) => { const h = habit(+b.dataset.id); go('stay', { id: h.id, what: h.what, nick: h.name === upper(h.what) ? '' : h.name, n: String(h.target), start: h.start }); },
  keephabit: () => {
    const d = drafted(); if (!d.what || !d.target) return;
    const all = { ...d, name: d.name || upper(d.what) }, was = ui.id;
    save(was != null ? E.changeHabit(data, was, all) : E.addHabit(data, all));
    if (was == null) navigator.storage?.persist?.().catch(() => {});
    tell(was != null ? 'Saved' : 'Habit added'); go(was == null && remind() === null ? 'daily' : 'habits', was == null ? { from: 'habit' } : {});
  },
  away: (b) => answer(b, true), slip: (b) => answer(b, false),
  allaway: (b) => { const h = habit(+b.dataset.id), open = E.unanswered(h, today), was = ui.was ?? E.standing(h).p; let s = data; for (const d of open) if (!E.gone(s.habits.find((x) => x.id === h.id))) s = E.answer(s, h.id, d, true); save(s); finishAsking(h.id, was, open.at(-1)); },
  putoff: () => { later = today; draw(); scrollTo(0, 0); },
  slipped: (b) => { const id = +b.dataset.id, l = ui.slips || []; set({ slips: l.includes(id) ? l.filter((x) => x !== id) : [...l, id] }); },
  answerall: () => { const list = E.questions(data, today), day = list[0].day, l = ui.slips || []; let s = data; for (const q of list) if (q.day === day) s = E.answer(s, q.h.id, day, !l.includes(q.h.id)); save(s); set({ slips: undefined }); tell('Saved'); scrollTo(0, 0); },
  unanswer: (b) => { save(E.answer(data, +b.dataset.id, +b.dataset.day, null)); ui = { view: 'habit', id: +b.dataset.id }; history.replaceState(ui, ''); draw(); },
  flip: (b) => { const id = +b.dataset.id, d = +b.dataset.day; save(E.answer(data, id, d, !habit(id).marks[d])); draw(); tell(togo(E.standing(habit(id)).left)); },
  longer: (b) => { const h = habit(+b.dataset.id); save(E.changeHabit(data, h.id, { target: h.target + 30 })); ui = { view: 'habit', id: h.id }; history.replaceState(ui, ''); draw(); tell('30 more days'); },
  finish: (b) => { const h = habit(+b.dataset.id); save(h.start > today ? E.dropHabit(data, h.id) : E.changeHabit(data, h.id, { ended: today })); tell('Finished'); go('habits'); },
  habitagain: () => { const { what, name, target } = habit(ui.id); save(E.addHabit(data, { what, name, target, start: today })); go('habits'); },
  drophabit: () => { if (!ui.sure) return set({ sure: true }); save(E.dropHabit(data, ui.id)); tell('Deleted'); go('habits'); }
};
const upper = (t) => t && t[0].toUpperCase() + t.slice(1);
/** Several days in a row are asked one after the other, and the result comes after the last. */
function answer(b, away) {
  const id = +b.dataset.id, day = +b.dataset.day, was = ui.was ?? E.standing(habit(id)).p;
  save(E.answer(data, id, day, away)); finishAsking(id, was, day);
}
function finishAsking(id, was, day) {
  const more = E.unanswered(habit(id), today).length > 0;
  ui = more ? { ...ui, was } : { view: 'answered', id, was, day, own: ui.view === 'habit' }; history.replaceState(ui, ''); draw(); scrollTo(0, 0);
  const h = habit(id); tell(more ? '' : `${h.name}, ${togo(E.standing(h).left)}`);
}
const ruleOver = (r) => ({ t: r.t, q: r.q, on: r.on, amt: r.amt, pre: r.pre, unit: r.unit, once: r.once, from: r.from });
function bump(id, dir) { const v = E.logged(data, id, day()), by = E.nudge(v - (dir < 0 ? 1e-9 : 0)); save(E.setLog(data, id, day(), Math.max(0, v + dir * by))); draw(); }
function step(dir) {
  const { rule: r } = parsed(), by = r.amt ? E.nudge(r.q - (dir < 0 ? 1e-9 : 0)) : 1;
  over({ on: null, amt: r.amt, pre: r.pre, unit: r.unit, q: Math.min(r.t === 1 && !r.amt ? 7 : Infinity, Math.max(1, r.q + dir * by)) });
}
async function backup() {
  const at = new Date(), stamp = [at.getFullYear(), String(at.getMonth() + 1).padStart(2, '0'), String(at.getDate()).padStart(2, '0')].join('-');
  const file = new File([await store.pack({ ...data, backedUp: today })], `dots-${stamp}.json`, { type: 'application/json' });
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
  if (kind === 'what' || kind === 'nick') set({ [kind]: x.value });
  if (kind === 'n') { const v = x.value.replace(/\D/g, ''); if (v !== x.value) x.value = v; set({ n: v }); }
  if (kind === 'at') set({ at: x.value, sent: false });
  if (kind === 'amount') { const v = parseFloat(x.value.replace(/,/g, '')); if (v > 0) { save(E.setLog(data, +x.dataset.id, day(), v)); draw(); } }
});
app.addEventListener('focusout', (e) => { if (e.target.dataset.in === 'amount') setTimeout(draw); });
app.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ui.sheet) history.back();
  if (e.key === 'Enter' && e.target.matches('input:not([type=file])')) e.target.blur();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.act === 'pick') { e.preventDefault(); e.target.querySelector('input').click(); }
});
app.addEventListener('change', async (e) => {
  if (e.target.dataset.in !== 'file' || !e.target.files[0]) return;
  try { set({ file: await store.unpack(await e.target.files[0].text()), said: '' }); } catch { set({ said: 'That file is not a Dots backup' }); }
  e.target.value = '';
});
addEventListener('popstate', (e) => { sunk = null; ui = e.state?.view ? e.state : { view: 'today' }; if (ui.edit != null && !goal(ui.edit) || ['stay', 'habit', 'answered'].includes(ui.view) && ui.id != null && !habit(ui.id)) ui = { view: ui.edit != null ? 'goals' : 'habits' }; draw(); if (opener && !ui.sheet) { app.querySelector(`[data-act=${opener}]`)?.focus({ preventScroll: true }); opener = ''; } });
// Another tab changed something.
addEventListener('storage', (e) => { if (e.key !== 'one-dot') return; store.reread().then((s) => { if (s) { adopt(s); draw(); } }); });
// A new day begins, even if the app was left open.
const tick = () => { const d = E.dayOf(new Date()); if (d !== today) { today = d; cache = new Map(); if (ui.view === 'today' || ui.again) { ui = { view: 'today' }; history.replaceState(ui, ''); } draw(); } arrive(); };
/** The first time the app is opened each day adds that day to the streak. */
function arrive() {
  if (!settled || document.hidden || E.opened(data, today)) return;
  began = true; save(E.openDay(data, today)); draw();
  const mark = reached(); if (mark) tell(`You reached the ${mark} day landmark`);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) sunk = null; else if (ready) { tick(); draw(); } });
setInterval(() => { if (ready) tick(); }, 30000);

store.load((s) => { adopt(s); draw(); }).then((s) => { adopt(s.data); trouble = s.trouble || ''; ready = true; draw(); history.replaceState(ui, ''); return s.settled; }).then(() => { settled = true; arrive(); });
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
