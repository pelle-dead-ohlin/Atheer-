import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { NewReminder } from '../src/lib/actions';
import { ReminderView, viewReminders } from '../src/lib/care';
import { act, Done, Hands } from '../src/lib/tools';
import type { Reminder } from '../src/types';

const clock = { date: '2026-12-28', time: '14:30' };
const reminder = (id: string, title: string, time: string, more: Partial<Reminder> = {}): Reminder =>
  ({ id, title, time, elderlyId: 'fatima', type: 'medication', status: 'pending', repeat: 'daily', ...more });

/** Everything Atheer can reach, with a list of what it did with it */
function family(reminders: Reminder[] = [], more: Partial<Hands> = {}) {
  const log: string[] = [], added: NewReminder[] = [], done: Done[] = [];
  const undo = (what: string) => async () => { log.push(`undo ${what}`); };
  const hands: Hands = {
    clock,
    reminders: viewReminders(reminders, clock, 'Asia/Dubai'),
    addReminder: async r => { added.push(r); return undo(r.title); },
    markDone: async (r: ReminderView) => { log.push(`done ${r.title} for ${r.day}`); return undo(r.title); },
    sendMessage: async text => { log.push(`sent ${text}`); },
    alertFamily: () => { log.push('alert'); },
    look: {},
    looked: what => { log.push(`looked at ${what}`); },
    ...more,
  };
  return { log, added, done, hands, call: (name: string, args: Record<string, unknown> = {}) => act({ name, args }, hands, done) };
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
