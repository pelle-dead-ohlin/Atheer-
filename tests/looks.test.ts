import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewReminders } from '../src/lib/care';
import { family, notes, schedule } from '../src/lib/looks';
import { HealthLog, Reminder, UserProfile, UserRole } from '../src/types';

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

test('the notes: the latest ten, at the time it was there, without names or ids', () => {
  const log = (n: number, more: Partial<HealthLog> = {}): HealthLog =>
    ({ id: `log-${n}`, elderlyId: 'uid-fatima', authorId: 'uid-fatima', type: 'wellness', data: { transcript: `note ${n}` }, timestamp: '2026-12-28T05:05:00Z', ...more });
  const seen = notes([log(1), log(2, { authorId: 'uid-sara' }), ...Array.from({ length: 20 }, (_, i) => log(i + 3))], 'Asia/Dubai');
  assert.equal(seen.notes.length, 10);
  assert.deepEqual(seen.notes[0], { when: '2026-12-28 09:05', by: 'the person being cared for', text: 'note 1' });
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
