import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NewReminder } from '../src/lib/actions';
import { ReminderView, viewReminders } from '../src/lib/care';
import { boxesOf } from '../src/lib/stock';
import { NOT_SHOWN } from '../src/lib/shown';
import { act, COUNTED_SINCE, Done, Hands } from '../src/lib/tools';
import type { Reminder } from '../src/types';

const clock = { date: '2026-12-28', time: '14:30' };
const reminder = (id: string, title: string, time: string, more: Partial<Reminder> = {}): Reminder =>
  ({ id, title, time, elderlyId: 'fatima', type: 'medication', status: 'pending', repeat: 'daily', ...more });

/** Everything Atheer can reach, with a list of what it did with it */
function family(reminders: Reminder[] = [], more: Partial<Hands> = {}) {
  const log: string[] = [], added: NewReminder[] = [], done: Done[] = [];
  const undo = (what: string) => async () => { log.push(`undo ${what}`); };
  const hands: Hands = {
    me: 'sara',
    clock,
    boxes: boxesOf(reminders, clock.date),
    reminders: viewReminders(reminders, clock, 'Asia/Dubai'),
    addReminder: async r => { added.push(r); return undo(r.title); },
    markDone: async (r: ReminderView) => { log.push(`done ${r.title} for ${r.day}`); return undo(r.title); },
    takeOn: async (what, r) => { log.push(`takes on ${what}${r ? ` ${r.title}` : ''}`); return undo(what); },
    addStock: async (r, given) => { log.push(`stock ${r.title} ${JSON.stringify(given)}`); return undo('stock'); },
    sendMessage: async text => { log.push(`sent ${text}`); },
    alertFamily: () => { log.push('alert'); },
    look: {},
    looked: what => { log.push(`looked at ${what}`); },
    ...more,
  };
  return { log, added, done, hands, call: (name: string, args: Record<string, unknown> = {}, from = 0) => act({ name, args }, hands, done, from) };
}

// ---- Adding a reminder

test('adds a reminder for every day', async () => {
  const { call, added, done } = family();
  assert.deepEqual(await call('add_reminder', { title: ' Blood pressure tablet ', time: '20:00', kind: 'medication', repeat: 'daily' }), { ok: true, action_id: '1', first_day: 'today' });
  assert.deepEqual(added, [{ title: 'Blood pressure tablet', time: '20:00', type: 'medication', repeat: 'daily' }]);
  assert.deepEqual(done[0].deed, { kind: 'reminder', title: 'Blood pressure tablet', time: '20:00', repeat: 'daily', day: '2026-12-28' });
});

test('says so when a daily reminder only starts tomorrow', async () => {
  const { call, done } = family();
  assert.deepEqual(await call('add_reminder', { title: 'Tablet', time: '08:00', kind: 'medication', repeat: 'daily' }), { ok: true, action_id: '1', first_day: 'tomorrow', tell: 'Today that time has already passed, so the first time is tomorrow. Say so.' });
  assert.deepEqual(done[0].deed, { kind: 'reminder', title: 'Tablet', time: '08:00', repeat: 'daily', day: '2026-12-29' });
});

test('something for once, without a date, is for the next time the clock says so', async () => {
  const { call, added } = family();
  await call('add_reminder', { title: 'Call Sara', time: '17:00', kind: 'check-in', repeat: 'once' });
  await call('add_reminder', { title: 'Call Omar', time: '09:00', kind: 'check-in', repeat: 'once' });
  assert.deepEqual(added.map(r => r.date), ['2026-12-28', '2026-12-29']);
});

test('adds an appointment on a later day', async () => {
  const { call, added } = family();
  assert.deepEqual(await call('add_reminder', { title: 'Eye doctor', time: '10:00', kind: 'appointment', repeat: 'once', date: '2027-01-06' }), { ok: true, action_id: '1', first_day: '2027-01-06' });
  assert.equal(added[0].date, '2027-01-06');
});

for (const [why, args] of Object.entries({
  'without a time': { title: 'Tablet' },
  'at a time that does not exist': { title: 'Tablet', time: '25:00' },
  'at a time in words': { title: 'Tablet', time: 'eight' },
  'without saying what it is for': { title: '  ', time: '20:00' },
  'on a day that does not exist': { title: 'Doctor', time: '20:00', repeat: 'once', date: '2027-02-30' },
  'on a day that has gone by': { title: 'Doctor', time: '20:00', repeat: 'once', date: '2026-12-27' },
  'earlier today': { title: 'Doctor', time: '09:00', repeat: 'once', date: '2026-12-28' },
})) {
  test(`does not add a reminder ${why}`, async () => {
    const { call, added, done } = family();
    const outcome = await call('add_reminder', { kind: 'medication', repeat: 'daily', ...args });
    assert.equal(outcome.ok, false);
    assert.ok(outcome.error);
    assert.deepEqual([added, done], [[], []]);
  });
}

test('does not add what is already there', async () => {
  const { call, added } = family([reminder('r1', 'Blood pressure tablet', '20:00')]);
  const outcome = await call('add_reminder', { title: 'blood pressure tablet', time: '20:00', kind: 'medication', repeat: 'daily' });
  assert.equal(outcome.ok, false);
  assert.match(String(outcome.error), /already/);
  assert.deepEqual(added, []);
});

// ---- Marking as done

test('marks a reminder as done, for the day it is about', async () => {
  const { call, log, done } = family([reminder('r1', 'Lunch tablet', '13:30')]);
  assert.deepEqual(await call('mark_done', { reminder_id: 'r1' }), { ok: true, action_id: '1' });
  assert.deepEqual(log, ['done Lunch tablet for 2026-12-28']);
  assert.deepEqual(done[0].deed, { kind: 'done', title: 'Lunch tablet' });
});

test('does not mark what is unknown, already done, or for another day', async () => {
  const { call, log } = family([
    reminder('r1', 'Morning tablet', '08:00', { lastCompletedDate: '2026-12-28' }),
    reminder('r2', 'Eye doctor', '10:00', { repeat: 'once', date: '2027-01-06', type: 'appointment' }),
  ]);
  for (const id of ['r1', 'r2', 'r9', undefined]) assert.equal((await call('mark_done', { reminder_id: id })).ok, false, String(id));
  assert.deepEqual(log, []);
});

// ---- Tablets, and who sees to what

const counted = (count = 4, more: object = {}) => ({ stock: { box: 'x', count, at: '2026-12-28T00:00:00Z', each: 1, ...more } });
const by = (uid: string) => ({ uid, name: uid, at: '2026-12-28T10:00:00Z' });

test('“I bought 30” adds them, and can be taken back', async () => {
  const { call, log, done } = family([reminder('a', 'Metformin', '20:00', counted())]);
  assert.deepEqual(await call('add_stock', { reminder_id: 'a', bought: 30 }), { ok: true, action_id: '1', left: 34 });
  assert.deepEqual(done[0].deed, { kind: 'stock', title: 'Metformin', left: 34 });
  assert.deepEqual(await call('take_back', { action_id: '1' }), { ok: true });
  assert.deepEqual(log, ['stock Metformin {"bought":30}', 'undo stock']);
});

test('without a count, bought is not enough', async () => {
  const { call, log } = family([reminder('a', 'Metformin', '20:00')]);
  assert.deepEqual(await call('add_stock', { reminder_id: 'a', bought: 30 }), { ok: false, error: 'It is not known how many were left. Ask how many there are altogether now, and give that as total.' });
  assert.deepEqual(log, []);
  assert.deepEqual(await call('add_stock', { reminder_id: 'a', total: 34.5 }), { ok: true, action_id: '1', left: 34.5 }, 'a total starts one');
  assert.deepEqual(log, ['stock Metformin {"total":34.5}']);
});

test('none left is a count too', async () => {
  const { call } = family([reminder('a', 'Metformin', '20:00', counted())]);
  assert.deepEqual(await call('add_stock', { reminder_id: 'a', total: 0 }), { ok: true, action_id: '1', left: 0 });
});

test('refuses both numbers, none, and numbers that cannot be', async () => {
  const { call, log, done } = family([reminder('a', 'Metformin', '20:00', counted())]);
  for (const args of [
    { bought: 30, total: 34 }, {}, { bought: null, total: null }, { bought: 0 }, { bought: -5 }, { total: -5 }, { bought: 1001 }, { total: 1001 },
    { bought: 'many' }, { total: '30' }, { bought: 0.3 }, { total: 2.25 }, { bought: NaN }, { total: Infinity },
  ]) {
    const { ok, error } = await call('add_stock', { reminder_id: 'a', ...args });
    assert.equal(ok, false, JSON.stringify(args));
    assert.ok(error);
  }
  assert.deepEqual([log, done], [[], []]);
});

test('counts only medicines that are taken every day', async () => {
  const { call, log } = family([
    reminder('once', 'Antibiotic', '20:00', { repeat: 'once', date: '2026-12-28' }), reminder('walk', 'Walk', '20:00', { type: 'check-in' }), reminder('gone', 'Aspirin', '20:00', { removedOn: '2026-12-27', ...counted() }),
  ]);
  for (const id of ['once', 'walk', 'gone', 'r9', undefined]) assert.equal((await call('add_stock', { reminder_id: id, total: 30 })).ok, false, String(id));
  assert.deepEqual(log, []);
});

test('“I’ll get it” needs a medicine that has a count', async () => {
  const { call, log, done } = family([reminder('a', 'Metformin', '20:00', counted()), reminder('b', 'Aspirin', '20:00')]);
  for (const id of ['r9', undefined, 'b']) assert.equal((await call('take_on', { what: 'buy', reminder_id: id })).ok, false, String(id));
  assert.equal((await call('take_on', { what: 'cook', reminder_id: 'a' })).ok, false);
  assert.deepEqual(log, []);
  assert.deepEqual(await call('take_on', { what: 'buy', reminder_id: 'a' }), { ok: true, action_id: '1' });
  assert.deepEqual(done[0].deed, { kind: 'buy', title: 'Metformin' });
  assert.deepEqual(log, ['takes on buy Metformin']);
});

test('“I’ll check” needs something that is overdue', async () => {
  const none = family([reminder('a', 'Metformin', '20:00'), reminder('b', 'Aspirin', '08:00', { lastCompletedDate: '2026-12-28' })]);
  assert.deepEqual(await none.call('take_on', { what: 'check' }), { ok: false, error: 'No medicine has been waiting for an hour or more.' });
  assert.deepEqual(none.log, []);

  const { call, log, done } = family([reminder('a', 'Metformin', '13:00')]);
  assert.deepEqual(await call('take_on', { what: 'check' }), { ok: true, action_id: '1' });
  assert.deepEqual(done[0].deed, { kind: 'check' });
  assert.deepEqual(log, ['takes on check']);
});

test('what this person has already taken on is not taken on twice, but anyone else’s can be taken over', async () => {
  const of = (uid: string) => family([reminder('a', 'Metformin', '13:00', { ...counted(4, { taker: by(uid) }), watch: { day: '2026-12-28', taker: by(uid) } })]);
  for (const args of [{ what: 'check' }, { what: 'buy', reminder_id: 'a' }]) {
    const mine = of('sara'), { ok, error } = await mine.call('take_on', args);
    assert.equal(ok, false);
    assert.match(String(error), /already/);
    assert.deepEqual([mine.log, mine.done], [[], []]);
    assert.equal((await of('omar').call('take_on', args)).ok, true);
  }
  const some = family([reminder('a', 'Metformin', '13:00', { watch: { day: '2026-12-28', taker: by('sara') } }), reminder('b', 'Aspirin', '13:00')]);
  assert.equal((await some.call('take_on', { what: 'check' })).ok, true, 'one of the two is still open');
});

test('does not take back a count when somebody has counted since, and says why', async () => {
  const { call, done } = family([reminder('a', 'Metformin', '20:00', counted())], { addStock: async () => async () => { throw new Error(COUNTED_SINCE); } });
  await call('add_stock', { reminder_id: 'a', bought: 30 });
  assert.deepEqual(await call('take_back', { action_id: '1' }), { ok: false, error: COUNTED_SINCE });
  assert.equal(done[0].undo, undefined, 'it would fail every time');
  assert.equal(done.length, 1);
});

test('a slow count must not be given twice', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { call, done } = family([reminder('a', 'Metformin', '20:00', counted())], { addStock: () => new Promise(() => {}) });
  const outcome = call('add_stock', { reminder_id: 'a', bought: 30 });
  t.mock.timers.tick(10_000);
  const { ok, error } = await outcome;
  assert.equal(ok, false);
  assert.match(String(error), /may still arrive.*[Nn]ever.*again/);
  assert.deepEqual(done, []);
});

test('the same tablets are not added twice for one question', async () => {
  const { call, log, done } = family([reminder('a', 'Metformin', '08:00', counted()), reminder('b', 'Metformin', '20:00', counted()), reminder('c', 'Aspirin', '20:00', counted(4, { box: 'y' }))]);
  assert.equal((await call('add_stock', { reminder_id: 'a', bought: 30 })).ok, true);
  const { ok, error } = await call('add_stock', { reminder_id: 'b', bought: 30 });
  assert.equal(ok, false);
  assert.match(String(error), /^This was already added for this medicine\. /);
  assert.equal((await call('add_stock', { reminder_id: 'c', bought: 30 })).ok, true, 'another box');
  assert.equal((await call('add_stock', { reminder_id: 'b', total: 34 })).ok, true, 'a total can be given again');
  assert.equal((await call('add_stock', { reminder_id: 'b', bought: 30 }, done.length)).ok, true, 'and in the next question they can have bought more');
  assert.equal(log.length, 4);
});

test('after it was taken back, they can be added again', async () => {
  const { call } = family([reminder('a', 'Metformin', '08:00', counted())]);
  await call('add_stock', { reminder_id: 'a', bought: 30 });
  await call('take_back', { action_id: '1' });
  assert.equal((await call('add_stock', { reminder_id: 'a', bought: 20 })).ok, true);
  assert.equal((await call('add_stock', { reminder_id: 'a', bought: 20 })).ok, false);
});

test('what is slow may still arrive, so it must not be done again', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const never = () => new Promise<never>(() => {}), reminders = [reminder('a', 'Metformin', '13:00', counted())];
  const slowly = async (outcome: Promise<Record<string, unknown>>) => { t.mock.timers.tick(10_000); const { ok, error } = await outcome; assert.equal(ok, false); return String(error); };
  const again = /may still arrive.*[Nn]ever.*again/;

  const on = family(reminders, { takeOn: never });
  assert.match(await slowly(on.call('take_on', { what: 'check' })), again);
  assert.match(await slowly(on.call('take_on', { what: 'buy', reminder_id: 'a' })), again);

  const back = family(reminders, { takeOn: async () => never, addStock: async () => never });
  await back.call('take_on', { what: 'check' });
  await back.call('add_stock', { reminder_id: 'a', bought: 30 });
  const [check, stock] = [await slowly(back.call('take_back', { action_id: '1' })), await slowly(back.call('take_back', { action_id: '2' }))];
  assert.match(check, again);
  assert.doesNotMatch(check, /add nothing/i);
  assert.match(stock, again);
  assert.match(stock, /add nothing to this medicine now/i);
  assert.equal((await back.call('add_stock', { reminder_id: 'a', bought: 20 })).ok, false, 'and the page refuses it for this question');
});

test('saved, but not on this screen: the AI hears the same as when it is slow', async () => {
  const gone = async () => { throw new Error(NOT_SHOWN); };
  const { call, done } = family([reminder('a', 'Metformin', '13:00', counted())], { takeOn: gone, addStock: async () => gone });
  assert.match(String((await call('take_on', { what: 'check' })).error), /may still arrive/);
  await call('add_stock', { reminder_id: 'a', bought: 30 });
  assert.match(String((await call('take_back', { action_id: '1' })).error), /add nothing/i);
  assert.equal(done[0].undo, undefined, 'it was taken back, most likely');
});

// ---- Messages, notes, help

test('sends a message to the family, which cannot be taken back', async () => {
  const { call, log, done } = family();
  assert.deepEqual(await call('send_message', { text: ' I need milk ' }), { ok: true });
  assert.deepEqual(log, ['sent I need milk']);
  assert.deepEqual(done[0].deed, { kind: 'message', text: 'I need milk' });
  assert.equal(done[0].undo, undefined);
});

test('does not pretend to send a message when nobody else is there', async () => {
  const { call, done } = family([], { sendMessage: undefined });
  assert.equal((await call('send_message', { text: 'Hello' })).ok, false);
  assert.deepEqual(done, []);
});

test('writes a note for a family member', async () => {
  const notes: string[] = [];
  const { call, done } = family([], { addNote: async text => { notes.push(text); return async () => { notes.pop(); }; } });
  assert.deepEqual(await call('add_note', { text: 'She ate well' }), { ok: true, action_id: '1' });
  assert.deepEqual(notes, ['She ate well']);
  assert.deepEqual(done[0].deed, { kind: 'note', text: 'She ate well' });
});

test('keeps an elderly person’s own words as a note', async () => {
  let kept = 0;
  const { call, done } = family([], { keepNote: () => { kept++; } });
  assert.deepEqual(await call('keep_note'), { ok: true });
  assert.equal(kept, 1);
  assert.deepEqual(done, [], 'it was a note already, so there is nothing to show');
});

test('alerts the family without claiming that it arrived', async () => {
  const { call, log, done } = family();
  const outcome = await call('alert_family', { reason: 'She fell' });
  assert.deepEqual(log, ['alert']);
  assert.equal(outcome.ok, true);
  assert.match(String(outcome.note), /not certain/);
  assert.deepEqual(done, [], 'whoever raises the alert writes it down, because the AI is not the only one who can');
});

test('what this person may not do is refused', async () => {
  const { call } = family();
  for (const name of ['add_note', 'keep_note', 'delete_everything', 'constructor']) assert.equal((await call(name, { text: 'x' })).ok, false, name);
});

// ---- Looking things up

test('gets only what it asks for, and that it looked is remembered', async () => {
  const { call, log, done } = family([], { look: { schedule: () => ({ reminders: ['tablet'] }), notes: () => ({ notes: ['slept badly'] }) } });
  assert.deepEqual(await call('read_schedule'), { ok: true, reminders: ['tablet'] });
  assert.deepEqual(log, ['looked at schedule']);
  assert.deepEqual(done, [], 'looking changes nothing');
});

test('cannot look at what is not there', async () => {
  const { call, log } = family([], { look: { schedule: () => ({ reminders: [] }) } });
  for (const name of ['read_notes', 'read_locations', 'read_', 'read_constructor']) assert.equal((await call(name)).ok, false, name);
  assert.deepEqual(log, []);
});

// ---- The daily check-in

test('tells the family in both languages how someone is, once Atheer has asked', async () => {
  const told: object[] = [];
  const { call } = family([], { tellFamily: line => { told.push(line); } });
  assert.deepEqual(await call('tell_family', { english: ' Fatima slept badly. ', arabic: 'فاطمة ما نامت زين.' }), { ok: true });
  assert.deepEqual(told, [{ en: 'Fatima slept badly.', ar: 'فاطمة ما نامت زين.' }]);
  assert.equal((await call('tell_family', { english: 'Only this' })).ok, false);
  assert.equal((await family().call('tell_family', { english: 'x', arabic: 'x' })).ok, false, 'not without a check-in');
});

test('sets up a daily check-in, one for each person', async () => {
  const { call, added } = family();
  await call('add_reminder', { title: 'Morning check-in', time: '09:00', kind: 'check-in', repeat: 'daily', atheer_asks: true });
  assert.equal(added[0].asks, true);
  await call('add_reminder', { title: 'Tablet', time: '09:00', kind: 'medication', repeat: 'daily', atheer_asks: true });
  assert.equal(added[1].asks, undefined, 'a medicine is never a question');

  const again = family([reminder('c1', 'Morning check-in', '09:00', { type: 'check-in', asks: true })]);
  const outcome = await again.call('add_reminder', { title: 'Ask her', time: '10:00', kind: 'check-in', repeat: 'daily', atheer_asks: true });
  assert.match(String(outcome.error), /already asks every day at 09:00/);
  assert.deepEqual(again.added, []);
});

// ---- Taking back

test('takes back what it did itself, once', async () => {
  const { call, log, done } = family();
  await call('add_reminder', { title: 'Tablet', time: '20:00', kind: 'medication', repeat: 'daily' });
  assert.deepEqual(await call('take_back', { action_id: '1' }), { ok: true });
  assert.deepEqual(log, ['undo Tablet']);
  assert.equal(done[0].undo, undefined);
  assert.deepEqual(done[1].deed, { kind: 'back', deed: done[0].deed });
  assert.equal((await call('take_back', { action_id: '1' })).ok, false);
  assert.deepEqual(log, ['undo Tablet']);
});

test('two quick taps on Undo take it back once, and it can be tried again if it failed', async () => {
  let tries = 0;
  const undo = async () => { if (++tries === 1) throw new Error('offline'); };
  const { call, done } = family([], { addReminder: async () => undo });
  await call('add_reminder', { title: 'Tablet', time: '20:00', kind: 'medication', repeat: 'daily' });
  await assert.rejects(call('take_back', { action_id: '1' }), /offline/);
  const [one, two] = await Promise.all([call('take_back', { action_id: '1' }), call('take_back', { action_id: '1' })]);
  assert.deepEqual([one.ok, two.ok, tries, done.length], [true, false, 2, 2]);
});

test('cannot take back a message, or something it did not do', async () => {
  const { call } = family([reminder('r1', 'Tablet', '20:00')]);
  await call('send_message', { text: 'Hello' });
  for (const id of ['1', '2', 'r1', undefined]) assert.equal((await call('take_back', { action_id: id })).ok, false, String(id));
});

// ---- When saving goes wrong

test('does not say it is done when the save fails', async () => {
  const { call, done } = family([], { addReminder: async () => { throw new Error('permission-denied'); } });
  await assert.rejects(call('add_reminder', { title: 'Tablet', time: '20:00', kind: 'medication', repeat: 'daily' }));
  assert.deepEqual(done, []);
});

test('does not wait forever for a save, and says it is not certain', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { call, done } = family([], { sendMessage: () => new Promise(() => {}) });
  const outcome = call('send_message', { text: 'Hello' });
  t.mock.timers.tick(10_000);
  const { ok, error } = await outcome;
  assert.equal(ok, false);
  assert.match(String(error), /not certain/);
  assert.deepEqual(done, []);
});
