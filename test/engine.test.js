import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/v5/engine.js';

const TODAY = E.num(2027, 1, 16); // Tuesday 16 February 2027
const make = (text, today = TODAY, s = E.empty()) => { const p = E.parse(text, {}, today); return E.addGoal(s, p.name, p.rule); };

test('periods line up with the calendar', () => {
  assert.equal(E.weekday(TODAY), 1);
  assert.deepEqual(E.period(1, TODAY), [TODAY - 1, TODAY + 5]);
  assert.deepEqual(E.period(2, TODAY), [E.num(2027, 1, 1), E.num(2027, 1, 28)]);
  assert.deepEqual(E.period(3, E.num(2027, 11, 31)), [E.num(2027, 9, 1), E.num(2027, 11, 31)]);
  assert.deepEqual(E.period(4, E.num(2028, 6, 1)), [E.num(2028, 6, 1), E.num(2028, 11, 31)]);
  assert.deepEqual(E.period(2, E.num(2028, 1, 29)), [E.num(2028, 1, 1), E.num(2028, 1, 29)]);
});

test('plain words become goals', () => {
  for (const [text, name, often] of [
    ['Run 3 times a week', 'Run', '3 times a week'],
    ['Run 5 km 3 times a week', 'Run 5 km', '3 times a week'],
    ['Asleep by 11 every night', 'Asleep by 11', 'Every day'],
    ['Read 15 pages every day', 'Read 15 pages', 'Every day'],
    ['read 24 books this year', 'Read', '24 books this year'],
    ['Save ₦1.5m this year', 'Save', '₦1.5m this year'],
    ['Save 600k this year', 'Save', '600k this year'],
    ['Save $50 a week', 'Save', '$50 a week'],
    ['Cycle 1,000 km this year', 'Cycle', '1,000 km this year'],
    ['Run 500 km', 'Run', '500 km a year'],
    ['Send money home once a month', 'Send money home', 'Once a month'],
    ['See the dentist this half', 'See the dentist', 'Once this half-year'],
    ['Write 20,000 words this quarter', 'Write', '20k words this quarter'],
    ['Call mum every Sunday', 'Call mum', 'Every Sunday'],
    ['Gym on Monday and Thursday', 'Gym', 'Mon, Thu'],
    ['Read 15 pages every weekday', 'Read 15 pages', 'Weekdays'],
    ['Gym twice a week', 'Gym', 'Twice a week'],
    ['Pray', 'Pray', 'Every day'],
    ['Meditate for half an hour every day', 'Meditate for half an hour', 'Every day'],
    ['Run 5k every day', 'Run 5k', 'Every day']
  ]) { const p = E.parse(text, {}, TODAY); assert.equal(p.name, name, text); assert.equal(E.often(p.rule, TODAY), often, text); }
});

test('a goal set in late December starts in January', () => {
  const dec = E.num(2026, 11, 25), jan = E.num(2027, 0, 1);
  for (const text of ['Save ₦1.5m this year', 'Run 500 km in 2027', 'Read 24 books next year']) assert.equal(E.parse(text, {}, dec).rule.from, jan, text);
  assert.equal(E.often(E.parse('Run 500 km in 2027', {}, dec).rule, dec), '500 km in 2027');
  assert.equal(E.nextStart(0, dec), jan);
  assert.equal(E.parse('Pray every day', {}, dec).rule.from, dec);
  const s = make('Run 500 km in 2027', dec);
  assert.deepEqual(E.dayView(s, dec), { due: [], wait: [], did: 0, f: null });
  assert.equal(E.active(s.goals[0], jan), true);
  assert.equal(E.active(s.goals[0], E.num(2028, 0, 1)), false);
});

test('weekly goals wait until waiting would put you behind', () => {
  const mon = TODAY - 1; let s = make('Run 3 times a week', mon);
  const due = [0, 1, 2, 3, 4, 5, 6].map((i) => E.owed(s, s.goals[0], mon + i));
  assert.deepEqual(due, [0, 1, 1, 2, 2, 2, 3]);
  s = E.setLog(s, 1, mon, 1);
  assert.equal(E.owed(s, s.goals[0], mon + 1), 0);
  for (const d of [2, 4]) s = E.setLog(s, 1, mon + d, 1);
  assert.equal(E.owed(s, s.goals[0], mon + 6), 0);
  assert.equal(E.owed(s, s.goals[0], mon + 8), 1, 'a new week starts again');
});

test('a goal added midweek asks only for what is left', () => {
  const fri = TODAY + 3, s = make('Run 3 times a week', fri);
  assert.equal(E.progress(s, s.goals[0], fri).q, 1);
  assert.equal(E.progress(s, s.goals[0], fri + 3).q, 3);
});

test('set days show only on those days', () => {
  const s = make('Gym on Monday and Thursday', TODAY);
  assert.deepEqual([0, 1, 2, 3, 6].map((i) => E.owed(s, s.goals[0], TODAY + i)), [0, 0, 1, 0, 1]);
});

test('monthly goals surface near the end', () => {
  const a = E.num(2027, 2, 1), s = make('Send money home once a month', a);
  assert.equal(E.owed(s, s.goals[0], a + 14), 0);
  assert.equal(E.owed(s, s.goals[0], a + 30), 1);
});

test('small yearly amounts do not nag', () => {
  const jan = E.num(2027, 0, 1); let s = make('Read 24 books this year', jan);
  assert.equal(E.owed(s, s.goals[0], jan), 0);
  assert.ok(E.owed(s, s.goals[0], jan + 14) > 0);
  s = E.setLog(s, 1, jan + 14, 1);
  assert.equal(E.owed(s, s.goals[0], jan + 15), 0);
});

test('doing something early never shrinks the dot', () => {
  let s = make('Pray', TODAY - 1); s = make('Read 15 pages every day', TODAY - 1, s); s = make('See the dentist this half', TODAY - 1, s);
  s = E.setLog(s, 1, TODAY, 1); const before = E.dayView(s, TODAY).f;
  s = E.setLog(s, 3, TODAY, 1); assert.ok(E.dayView(s, TODAY).f >= before);
});

test('changing, stopping and restarting never rewrites the past', () => {
  const start = TODAY - 40; let s = make('Pray', start); s = make('Run 3 times a week', start, s);
  for (let d = start; d < TODAY; d += 2) { s = E.setLog(s, 1, d, 1); if (d % 3 === 0) s = E.setLog(s, 2, d, 1); }
  const past = () => Array.from({ length: 40 }, (_, i) => E.dayView(s, start + i).f), was = past();
  s = E.changeGoal(s, 2, 'Run', { ...s.goals[1].rules[0], q: 5 }, TODAY); assert.deepEqual(past(), was);
  s = E.changeGoal(s, 1, 'Pray', { ...E.parse('Pray once a month', {}, TODAY).rule }, TODAY); assert.deepEqual(past(), was);
  s = E.stopGoal(s, 2, TODAY); assert.deepEqual(past(), was); assert.equal(E.active(s.goals[1], TODAY), false);
  s = E.restartGoal(s, 2, TODAY + 10); assert.deepEqual(past(), was);
  assert.equal(E.active(s.goals[1], TODAY + 5), false); assert.equal(E.active(s.goals[1], TODAY + 10), true);
  s = E.addGoal(s, 'New', E.parse('New every day', {}, TODAY).rule); assert.deepEqual(past(), was);
});

test('scores ignore days with nothing needed, and today until it is complete', () => {
  let s = make('Pray', TODAY - 3); s = E.setLog(s, 1, TODAY - 3, 1); s = E.setLog(s, 1, TODAY - 2, 1);
  assert.equal(E.score(s, TODAY - 30, TODAY, TODAY), 67);
  s = E.setLog(s, 1, TODAY, 1); assert.equal(E.score(s, TODAY - 30, TODAY, TODAY), 75);
  assert.equal(E.score(E.empty(), TODAY - 9, TODAY, TODAY), null);
});

test('history has one cell for each period', () => {
  const mon = TODAY - 1; let s = make('Run twice a week', mon - 21);
  s = E.setLog(s, 1, mon - 21, 1); s = E.setLog(s, 1, mon - 14, 1); s = E.setLog(s, 1, mon - 12, 1);
  const h = E.history(s, s.goals[0], TODAY);
  assert.deepEqual(h.slice(0, 4).map((c) => [c.kind, c.f]), [['past', 0.5], ['past', 1], ['past', 0], ['now', 0]]);
  assert.equal(h.length, 13);
});

test('a backup survives the round trip, and other files are refused', () => {
  let s = make('Save ₦1.5m this year'); s = make('Gym on Monday and Thursday', TODAY, s); s = E.setLog(s, 1, TODAY, 47250.5);
  assert.deepEqual(E.check(JSON.parse(JSON.stringify(s))), s);
  for (const x of [null, {}, [], { v: 2 }, { v: 1, goals: [{}], log: {} }, { v: 1, goals: [], log: { x: {} } }]) assert.throws(() => E.check(x));
});

test('streaks count each day opened once', () => {
  let s = E.empty(); for (const d of [0, 0, 1, 2]) s = E.openDay(s, TODAY + d);
  assert.deepEqual(s.runs, [[TODAY, TODAY + 2]]);
  assert.deepEqual(E.streak(s, TODAY + 2), { n: 3, next: 7, best: 3 });
  assert.equal(E.streak(s, TODAY + 3).n, 3, 'still alive before today is opened');
  assert.equal(E.streak(s, TODAY + 4).n, 0, 'a missed day ends it');
  s = E.openDay({ ...s, shown: 7 }, TODAY + 5);
  assert.deepEqual(E.streak(s, TODAY + 5), { n: 1, next: 7, best: 3 }); assert.equal(s.shown, 0);
});
test('landmarks', () => {
  assert.deepEqual([0, 6, 7, 13, 14, 364, 365, 729, 730].map(E.landmark), [0, 0, 7, 7, 14, 300, 365, 365, 730]);
  assert.deepEqual([0, 6, 7, 300, 365, 730].map(E.nextLandmark), [7, 7, 14, 365, 730, 1095]);
});
test('a wrong clock cannot break or inflate a streak', () => {
  let s = E.openDay(E.empty(), TODAY); s = E.openDay(s, TODAY + 40); s = E.openDay(s, TODAY + 1);
  assert.equal(E.streak(s, TODAY + 1).n, 2); assert.equal(E.streak(s, TODAY + 1).best, 2);
});
test('streaks survive saving and joining a backup', () => {
  const a = { ...E.empty(), runs: [[TODAY - 3, TODAY - 1]] }, b = { ...E.empty(), runs: [[TODAY, TODAY]] };
  assert.equal(E.streak(E.bringIn(b, E.check(JSON.parse(JSON.stringify(a)))), TODAY).n, 4);
  assert.deepEqual(E.check({ ...a, runs: [[5, 2], 'x', [1, 2]] }).runs, [[1, 2]]);
});

test('a chosen icon is kept through changes and backups', () => {
  let s = make('Practice'); const id = s.goals[0].id, r = s.goals[0].rules[0];
  s = E.setIcon(s, id, 'music'); s = E.changeGoal(s, id, 'Practice more', r, TODAY + 3); s = E.restartGoal(E.stopGoal(s, id, TODAY + 4), id, TODAY + 9);
  assert.equal(E.check(JSON.parse(JSON.stringify(s))).goals[0].icon, 'music');
  assert.equal('icon' in E.setIcon(s, id, null).goals[0], false);
  s.goals[0].icon = '<b>'; assert.equal('icon' in E.check(s).goals[0], false);
});

const fog = (target = 30, start = TODAY - 5) => E.addHabit(E.empty(), { what: 'Smoking', name: 'Fog', target, start });
const mark = (s, days, from = TODAY - 5) => days.reduce((x, v, i) => E.answer(x, 1, from + i, v), s);
test('a habit shrinks with each day away and grows back one day on a slip', () => {
  assert.deepEqual(E.standing(mark(fog(), [true, true, true]).habits[0]), { p: 3, away: 3, left: 27 });
  assert.deepEqual(E.standing(mark(fog(), [true, true, true, false]).habits[0]), { p: 2, away: 3, left: 28 });
  assert.deepEqual(E.standing(mark(fog(), [false, false, true]).habits[0]), { p: 1, away: 1, left: 29 }, 'never bigger than full');
});
test('habits only ask about days that are over, a week back at most', () => {
  assert.deepEqual(E.unanswered(fog(30, TODAY).habits[0], TODAY), [], 'not on the day it starts');
  assert.deepEqual(E.unanswered(fog(30, TODAY).habits[0], TODAY + 1), [TODAY]);
  assert.deepEqual(E.unanswered(mark(fog(), [true, false]).habits[0], TODAY), [TODAY - 3, TODAY - 2, TODAY - 1]);
  assert.equal(E.unanswered(fog(30, TODAY - 60).habits[0], TODAY).length, 7);
  assert.deepEqual(E.unanswered(fog(30, TODAY + 9).habits[0], TODAY), []);
  assert.equal(E.unanswered(E.answer(mark(fog(), [true]), 1, TODAY - 5, null).habits[0], TODAY)[0], TODAY - 5, 'an answer can be taken back');
});
test('a habit is gone at its target, and can go on for longer', () => {
  let s = mark(fog(3), [true, true, true]); assert.equal(E.gone(s.habits[0]), true); assert.deepEqual(E.questions(s, TODAY), []);
  s = E.changeHabit(s, 1, { target: 33 }); assert.equal(E.gone(s.habits[0]), false); assert.equal(E.standing(s.habits[0]).left, 30); assert.equal(E.questions(s, TODAY).length, 2);
  s = E.changeHabit(s, 1, { ended: TODAY }); assert.deepEqual(E.questions(s, TODAY), []);
});
test('questions come by day, then by habit', () => {
  let s = fog(30, TODAY - 2); s = E.addHabit(s, { what: 'Sugar', name: 'Sweet', target: 7, start: TODAY - 1 });
  assert.deepEqual(E.questions(s, TODAY).map((q) => [q.day - TODAY, q.h.name]), [[-2, 'Fog'], [-1, 'Fog'], [-1, 'Sweet']]);
});
test('habits survive a backup, older backups have none, and goals are untouched', () => {
  let s = make('Pray', TODAY - 3, mark(fog(), [true, false])); s = E.setLog(s, 2, TODAY, 1);
  assert.deepEqual(E.check(JSON.parse(JSON.stringify(s))), s);
  assert.equal(E.dayView(s, TODAY).f, 1, 'habits do not change the day');
  const { habits, ...old } = s; assert.deepEqual(E.check(old).habits, []);
  assert.throws(() => E.check({ ...s, habits: [{ ...habits[0], target: 0 }] })); assert.throws(() => E.check({ ...s, habits: [{ ...habits[0], id: 2 }] }));
});
