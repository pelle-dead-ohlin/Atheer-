import assert from 'node:assert/strict';
import { test } from 'node:test';
import { firstDay, viewReminders } from '../src/lib/care';
import { betterTime, lastMark, summaryDue, weekOf } from '../src/lib/doses';
import { Mark, Reminder } from '../src/types';

// What is known about the medicines of the days that have passed.

const TODAY = '2026-12-28', ZONE = 'Asia/Dubai'; // four hours ahead of UTC
const day = (ago: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - ago * 86_400_000).toISOString().slice(0, 10);

/** Marked by herself on that day at that time, where she lives */
const mark = (ago: number, at: string, more: Partial<Mark> = {}): Record<string, Mark> =>
  ({ [day(ago)]: { at: new Date(`${day(ago)}T${at}:00+04:00`).toISOString(), by: 'Fatima', own: true, time: '08:00', ...more } });
const tablet = (more: Partial<Reminder> = {}): Reminder =>
  ({ id: 'r1', elderlyId: 'e1', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', starts: '2026-11-01', ...more });
const week = (...reminders: Reminder[]) => weekOf(reminders, TODAY, ZONE);

test('the seven days before today, the oldest first', () => {
  assert.deepEqual(week().days, ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
});

test('every planned dose is taken, late or missed', () => {
  const w = week(tablet({ history: { ...mark(7, '08:05'), ...mark(6, '07:40'), ...mark(5, '08:30'), ...mark(4, '08:31'), ...mark(2, '10:00'), ...mark(0, '08:00') } }));
  assert.deepEqual(w.medicines[0].days, ['taken', 'taken', 'taken', 'late', 'missed', 'late', 'missed']);
  assert.deepEqual(w.medicines[0].at, ['08:05', '07:40', '08:30', '08:31', undefined, '10:00', undefined]);
  const { planned, taken, late } = w.medicines[0];
  assert.deepEqual({ planned, taken, late }, { planned: 7, taken: 5, late: 2 });
  assert.deepEqual({ planned: w.planned, taken: w.taken, late: w.late }, { planned: 7, taken: 5, late: 2 });
});

test('when somebody else marks it, nobody knows whether it was late', () => {
  const w = week(tablet({ history: mark(1, '21:00', { by: 'Sara', own: undefined }) }));
  assert.equal(w.medicines[0].days.at(-1), 'taken');
  assert.equal(w.medicines[0].at.at(-1), undefined);
  assert.equal(w.medicines[0].usual, undefined);
});

test('marked just after midnight, it counts for the evening before', () => {
  const at = '2026-12-27T00:20:00+04:00';
  const w = week(tablet({ time: '23:30', history: { [day(2)]: { at: new Date(at).toISOString(), by: 'Fatima', own: true, time: '23:30' } } }));
  assert.equal(w.medicines[0].days[5], 'late');
});

test('the time that counts is the one it had on that day', () => {
  const w = week(tablet({ time: '09:00', history: { ...mark(2, '09:05'), ...mark(1, '09:05', { time: '09:00' }) } }));
  assert.deepEqual(w.medicines[0].days.slice(5), ['late', 'taken']);
});

test('nothing is missed before it started, or after it was removed', () => {
  assert.deepEqual(week(tablet({ starts: day(2) })).medicines[0].days, ['none', 'none', 'none', 'none', 'none', 'missed', 'missed']);
  const removed = week(tablet({ removedOn: day(4), history: mark(4, '08:00') })).medicines[0];
  assert.deepEqual(removed.days, ['missed', 'missed', 'missed', 'taken', 'none', 'none', 'none']);
  assert.equal(removed.removed, true);
  assert.deepEqual(week(tablet({ removedOn: day(4) })).medicines[0].days.slice(3), ['none', 'none', 'none', 'none']);
  assert.equal(week(tablet({ removedOn: day(20) })).medicines.length, 0);
  assert.equal(week(tablet({ starts: TODAY })).medicines.length, 0);
});

test('a reminder from before there was a history starts with the first time it was marked', () => {
  assert.equal(week(tablet({ starts: undefined, lastCompletedDate: day(9) })).medicines.length, 0);
  assert.deepEqual(week(tablet({ starts: undefined, history: mark(3, '08:00') })).medicines[0].days, ['none', 'none', 'none', 'none', 'taken', 'missed', 'missed']);
});

test('a medicine for one day counts on that day', () => {
  const once = tablet({ repeat: 'once', date: day(3), starts: day(3) });
  assert.deepEqual(week(once).medicines[0].days, ['none', 'none', 'none', 'none', 'missed', 'none', 'none']);
  assert.equal(week({ ...once, date: day(30), starts: day(30) }).medicines.length, 0);
});

test('only medicines are medicines, and check-ins are counted apart', () => {
  const w = week(
    tablet({ id: 'a', type: 'appointment', title: 'Eye doctor' }),
    tablet({ id: 'c', type: 'check-in', title: 'Morning check-in', asks: true, starts: day(3), history: { ...mark(3, '09:00'), ...mark(1, '09:00') } }),
    tablet({ id: 'd', type: 'check-in', title: 'Drink water' }),
    tablet({ id: 'late', time: '20:00', title: 'Evening tablet' }),
    tablet({ id: 'early' }),
  );
  assert.deepEqual(w.medicines.map(m => m.id), ['early', 'late'], 'in the order of the day');
  assert.deepEqual(w.checkIns, { planned: 3, answered: 2 });
  assert.equal(week(tablet()).checkIns, undefined);
});

test('a reminder that never got a time is taken or missed, but never late', () => {
  assert.deepEqual(week(tablet({ time: '', history: mark(1, '15:00', { time: '' }) })).medicines[0].days.slice(5), ['missed', 'taken']);
});

test('when they usually take it', () => {
  const w = week(tablet({ history: { ...mark(5, '08:50'), ...mark(4, '09:10'), ...mark(3, '09:20'), ...mark(2, '21:00') } }));
  assert.equal(w.medicines[0].usual, '09:15');
  assert.equal(week(tablet({ history: { ...mark(5, '08:50'), ...mark(4, '09:10') } })).medicines[0].usual, undefined, 'twice is not usually');
});

// ---- A better time

const often = (...times: string[]) => Object.assign({}, ...times.map((at, i) => mark(i + 1, at)));

test('often late: suggests the time they really take it', () => {
  assert.equal(betterTime(tablet({ history: often('09:10', '09:20', '08:50', '09:05', '08:05') }), TODAY, ZONE), '09:00');
  assert.equal(betterTime(tablet({ time: '20:00', history: Object.assign({}, ...['21:10', '21:20', '21:15', '21:05', '20:00', '21:30'].map((at, i) => mark(i + 1, at, { time: '20:00' }))) }), TODAY, ZONE), '21:15');
});

test('no suggestion without enough to go by', () => {
  const none = (why: string, r: Partial<Reminder>) => assert.equal(betterTime(tablet(r), TODAY, ZONE), undefined, why);
  const late = ['09:10', '09:20', '08:50', '09:05', '09:15'];
  none('nothing known', {});
  none('too few', { history: often('09:10', '09:20', '08:50', '09:05') });
  none('on time as often as not', { history: often('09:10', '09:20', '08:50', '09:05', '08:00', '08:01', '08:02', '08:03') });
  none('too long ago', { history: Object.assign({}, ...late.map((at, i) => mark(i + 15, at))) });
  none('marked by someone else', { history: Object.assign({}, ...late.map((at, i) => mark(i + 1, at, { own: undefined }))) });
  none('the time was changed since', { time: '09:00', history: often(...late) });
  none('for one day only', { repeat: 'once', date: day(1), history: often(...late) });
  none('not a medicine', { type: 'appointment', history: often(...late) });
  none('the course is over', { ends: day(1), history: often(...late) });
  none('no longer in the schedule', { removedOn: day(1), history: often(...late) });
  none('that would be the next day', { time: '23:30', history: Object.assign({}, ...late.map((_, i) => ({ [day(i + 1)]: { at: new Date(`${day(i)}T00:20:00+04:00`).toISOString(), by: 'Fatima', own: true, time: '23:30' } }))) });
});

test('after someone has looked at it and kept the time, it is quiet for a month', () => {
  const history = often('09:10', '09:20', '08:50', '09:05', '09:15');
  assert.equal(betterTime(tablet({ history, keptOn: day(29) }), TODAY, ZONE), undefined);
  assert.equal(betterTime(tablet({ history, keptOn: day(30) }), TODAY, ZONE), '09:15');
});

// ---- The summary of the week

test('Atheer writes the summary once a week, and not before there has been a whole one', () => {
  const full = week(tablet());
  assert.equal(summaryDue(full, undefined), true);
  assert.equal(summaryDue(full, day(8)), true);
  assert.equal(summaryDue(full, day(7)), false);
  assert.equal(summaryDue(full, day(1)), false);
  assert.equal(summaryDue(week(tablet({ starts: day(6) })), undefined), false);
  assert.equal(summaryDue(week(), undefined), false);
  const checkIn = (starts: string) => week(tablet({ type: 'check-in', asks: true, starts }));
  assert.equal(summaryDue(checkIn(day(7)), undefined), true, 'a week of check-ins is one too');
  assert.equal(summaryDue(checkIn(day(6)), undefined), false);
});

// ---- The schedule of today

test('a removed reminder is out of the schedule', () => {
  assert.deepEqual(viewReminders([tablet(), tablet({ id: 'r2', removedOn: day(1) })], { date: TODAY, time: '07:00' }, ZONE).map(r => r.id), ['r1']);
});

test('a new reminder starts today, or tomorrow if its time has gone by', () => {
  const clock = { date: TODAY, time: '14:30' };
  assert.equal(firstDay('14:30', clock), TODAY);
  assert.equal(firstDay('20:00', clock), TODAY);
  assert.equal(firstDay('08:00', clock), '2026-12-29');
});

test('taking a mark back leaves the one before it', () => {
  const r = tablet({ history: { ...mark(3, '08:00'), ...mark(1, '08:10'), ...mark(0, '08:20') } });
  assert.deepEqual(lastMark(r, TODAY), { day: day(1), mark: r.history![day(1)] });
  assert.equal(lastMark(tablet({ history: mark(0, '08:00') }), TODAY), undefined);
  assert.equal(lastMark(tablet(), TODAY), undefined);
});
