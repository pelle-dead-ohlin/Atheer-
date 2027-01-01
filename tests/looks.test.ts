import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewReminders } from '../src/lib/care';
import { weekOf } from '../src/lib/doses';
import { boxesOf } from '../src/lib/stock';
import { calls, family, notes, schedule, week } from '../src/lib/looks';
import { EmergencyAlert, HealthLog, Reminder, UserProfile, UserRole } from '../src/types';

// What leaves the family for the AI when it asks to look at something.

const clock = { date: '2026-12-28', time: '14:30' };

test('the schedule: what, when and whether it was done, but not who did it', () => {
  const reminders: Reminder[] = [
    { id: 'r1', elderlyId: 'uid-fatima', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', lastCompletedDate: '2026-12-28', completedAt: '2026-12-28T04:05:00Z', completedByName: 'Sara' },
    { id: 'r2', elderlyId: 'uid-fatima', title: 'Eye doctor', type: 'appointment', time: '10:00', repeat: 'once', date: '2027-01-06', status: 'pending' },
  ];
  assert.deepEqual(schedule(viewReminders(reminders, clock, 'Asia/Dubai')), { reminders: [
    { id: 'r1', title: 'Tablet', kind: 'medication', time: '08:00', state: 'done' },
    { id: 'r2', title: 'Eye doctor', kind: 'appointment', time: '10:00', date: '2027-01-06', state: 'scheduled' },
  ] });
});

test('the schedule says how many are left, without names of buyers', () => {
  const taker = { uid: 'uid-sara', name: 'Sara', at: '2026-12-27T10:00:00Z' }, stock = { box: 'x', count: 5, at: '2026-12-27T00:00:00Z', each: 0.5, told: 'low' as const };
  const med = (id: string, more: Partial<Reminder>): Reminder => ({ id, elderlyId: 'uid-fatima', title: 'Tablet', type: 'medication', time: '20:00', repeat: 'daily', status: 'pending', ...more });
  const reminders = [
    med('r1', { stock: { ...stock, taker }, time: '19:00', history: { '2026-12-27': { at: '2026-12-27T15:00:00Z', by: 'Omar', time: '19:00' } } }), med('r2', { stock: { ...stock, taker } }),
    med('r3', { stock: { ...stock, box: 'y' }, time: '21:00' }), med('r4', { time: '22:00' }),
  ];
  const seen = schedule(viewReminders(reminders, clock, 'Asia/Dubai'), boxesOf(reminders, clock.date)), row = { title: 'Tablet', kind: 'medication', state: 'upcoming' };
  assert.deepEqual(seen, { reminders: [
    { id: 'r1', ...row, time: '19:00', about_tablets_left: 4.5, about_days_left: 4, someone_will_buy: true },
    { id: 'r2', ...row, time: '20:00', about_tablets_left: 4.5, about_days_left: 4, someone_will_buy: true },
    { id: 'r3', ...row, time: '21:00', about_tablets_left: 5, about_days_left: 10 },
    { id: 'r4', ...row, time: '22:00' },
  ] });
  assert.doesNotMatch(JSON.stringify(seen), /Sara|Omar|uid-/);
});

test('the notes: the latest ten, at the time it was there, without names or ids', () => {
  const log = (n: number, more: Partial<HealthLog> = {}): HealthLog =>
    ({ id: `log-${n}`, elderlyId: 'uid-fatima', authorId: 'uid-fatima', type: 'wellness', data: { transcript: `note ${n}` }, timestamp: '2026-12-28T05:05:00Z', ...more });
  const seen = notes([log(1), log(2, { authorId: 'uid-sara' }), ...Array.from({ length: 20 }, (_, i) => log(i + 3))], 'Asia/Dubai');
  assert.equal(seen.notes.length, 10);
  assert.deepEqual(seen.notes[0], { when: 'Monday 2026-12-28 09:05', by: 'the person being cared for', text: 'note 1' });
  assert.equal(seen.notes[1].by, 'the family');
  assert.doesNotMatch(JSON.stringify(seen), /uid-|log-/);
});

test('the family: names and who is being cared for, never places or phones', () => {
  const members = [
    { uid: 'uid-fatima', displayName: 'Fatima', role: UserRole.ELDERLY, familyId: 'f1', lastLocation: { lat: 24.45, lng: 54.37, updatedAt: '' } },
    { uid: 'uid-sara', displayName: 'Sara', role: UserRole.FAMILY_MEMBER, familyId: 'f1', preferences: { phones: { a: { endpoint: 'https://push', keys: { p256dh: 'k', auth: 'a' }, lang: 'en' } } } },
  ] as UserProfile[];
  assert.deepEqual(family(members), { people: [{ name: 'Fatima', being_cared_for: true }, { name: 'Sara', being_cared_for: false }] });
});

test('the week: how often each medicine was marked, with days it can read, and not who marked it', () => {
  const mark = (day: string, at: string) => ({ [day]: { at: `${day}T${at}:00Z`, by: 'Sara', own: true, time: '08:00' } });
  const reminders: Reminder[] = [
    { id: 'r1', elderlyId: 'uid-fatima', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', starts: '2026-12-20',
      history: { ...mark('2026-12-20', '04:00'), ...mark('2026-12-25', '04:00'), ...mark('2026-12-26', '05:30'), ...mark('2026-12-27', '05:20') } },
    { id: 'r2', elderlyId: 'uid-fatima', title: 'Morning check-in', type: 'check-in', asks: true, time: '09:00', repeat: 'daily', status: 'pending', starts: '2026-12-27' },
  ];
  const seen = week(weekOf(reminders, '2026-12-28', 'Asia/Dubai'), weekOf(reminders, '2026-12-21', 'Asia/Dubai'));
  assert.deepEqual(seen, {
    from: 'Monday 2026-12-21', to: 'Sunday 2026-12-27',
    in_all: { planned: 7, marked: 3, marked_late: 2 },
    the_week_before: { planned: 1, marked: 1, marked_late: 0 },
    medicines: [{
      title: 'Tablet', time: '08:00', planned: 7, marked: 3, marked_late: 2, usually_marked_at: '09:20',
      not_marked_on: ['Monday 2026-12-21', 'Tuesday 2026-12-22', 'Wednesday 2026-12-23', 'Thursday 2026-12-24'],
    }],
    check_ins: { planned: 1, answered: 0 },
  });
  assert.doesNotMatch(JSON.stringify(seen), /Sara|uid-|r1/);
});

test('calls for help: when, what and the words, but not where', () => {
  const alert = { id: 'a1', familyId: 'f1', elderlyId: 'uid-fatima', status: 'resolved', timestamp: '2026-12-23T06:00:00Z', location: { lat: 24.45, lng: 54.37, updatedAt: '' } };
  assert.deepEqual(calls([
    { ...alert, type: 'voice_emergency', raisedBy: 'uid-fatima', said: 'I fell' }, { ...alert, type: 'unresponsive' }, { ...alert, type: 'manual_sos', raisedBy: 'uid-sara' },
  ] as EmergencyAlert[], 'Asia/Dubai'), [
    { when: 'Wednesday 2026-12-23 10:00', what: 'said something that sounded like an emergency', said: 'I fell' },
    { when: 'Wednesday 2026-12-23 10:00', what: 'did not answer the check-in' },
    { when: 'Wednesday 2026-12-23 10:00', what: 'a family member asked for help' },
  ]);
});
