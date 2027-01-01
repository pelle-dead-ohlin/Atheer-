import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewReminder } from '../src/lib/care';
import { weekOf } from '../src/lib/doses';
import { Draft, draftsFrom, ReadMedicine, remindersOf } from '../src/lib/drafts';
import { Reminder } from '../src/types';

// What was read on a photo of a medicine becomes a draft. Only what a family member leaves in is saved.

const TODAY = '2026-12-28';
const read = (more: Partial<ReadMedicine> = {}): ReadMedicine =>
  ({ name: 'Metformin 500 mg', dose: '1 tablet after food', label: 'Take ONE tablet TWICE daily after food', how_often: 'every_day', times: ['08:00', '20:00'], times_printed: false, days: 0, ...more });
const draft = (more: Partial<ReadMedicine> = {}) => draftsFrom([read(more)], TODAY)[0];

test('a medicine for every day becomes a draft with its times', () => {
  const { id, ...rest } = draft();
  assert.ok(id);
  assert.deepEqual(rest, {
    title: 'Metformin 500 mg, 1 tablet after food', label: 'Take ONE tablet TWICE daily after food', howOften: 'every_day', times: ['08:00', '20:00'], timesPrinted: false, ends: '', count: '', each: '1', on: true,
  } satisfies Omit<Draft, 'id'>);
});

test('one reminder for each time', () => {
  assert.deepEqual(remindersOf([draft()]), [
    { title: 'Metformin 500 mg, 1 tablet after food', time: '08:00', type: 'medication', repeat: 'daily' },
    { title: 'Metformin 500 mg, 1 tablet after food', time: '20:00', type: 'medication', repeat: 'daily' },
  ]);
});

test('a course ends after its days, with today as the first', () => {
  assert.equal(draft({ days: 7 }).ends, '2027-01-03');
  assert.equal(draft({ days: 1 }).ends, TODAY);
  assert.equal(remindersOf([draft({ days: 7 })])[0].ends, '2027-01-03');
  for (const days of [-1, 0, 2.5, 5000, NaN]) assert.equal(draft({ days }).ends, '', String(days));
});

test('the number in the box is taken over only if it is printed', () => {
  assert.equal(draft({ pack: 30 }).count, '30');
  assert.deepEqual([1, 1000].map(pack => draft({ pack }).count), ['1', '1000']);
  for (const pack of [undefined, 0, -1, 2.5, 1001, 5000, NaN]) assert.equal(draft({ pack }).count, '', String(pack));
});

test('the count goes with every time of a medicine, and only if there is one', () => {
  assert.deepEqual(remindersOf([{ ...draft({ pack: 30 }), each: '0.5' }]).map(r => r.stock), [{ count: 30, each: 0.5 }, { count: 30, each: 0.5 }]);
  assert.ok(remindersOf([draft()]).every(r => !('stock' in r)));
  assert.deepEqual(remindersOf([{ ...draft(), each: '2' }]).map(r => r.stock), [{ each: 2 }, { each: 2 }], 'or how many each time, for a medicine that has a count');
});

test('what is not for every day is never made into a daily reminder', () => {
  for (const how_often of ['some_days', 'when_needed'] as const) {
    const one = draft({ how_often });
    assert.equal(one.on, false);
    assert.deepEqual(remindersOf([{ ...one, on: true }]), [], how_often);
  }
});

test('when the label does not say how often, a person has to give the time', () => {
  const one = draft({ how_often: 'not_printed', times: ['08:00'] });
  assert.deepEqual(one.times, [], 'the model may not make one up');
  assert.equal(one.on, false);
  assert.equal(remindersOf([{ ...one, on: true, times: ['09:30'] }]).length, 1);
});

test('only real times count, each once and in order', () => {
  assert.deepEqual(draft({ times: ['20:00', '8:00', '25:00', '08:00', '20:00', 'noon'] }).times, ['08:00', '20:00']);
  assert.equal(draft({ times: ['noon'] }).on, false);
  assert.deepEqual(remindersOf([{ ...draft(), times: ['20:00', '', '08:00', '20:00'] }]).map(r => r.time), ['08:00', '20:00']);
});

test('nothing without a name, and nothing that was left out', () => {
  assert.deepEqual(draftsFrom([read({ name: ' ' })], TODAY), []);
  assert.deepEqual(remindersOf([{ ...draft(), title: '  ' }]), []);
  assert.deepEqual(remindersOf([{ ...draft(), on: false }]), []);
});

test('an answer that makes no sense gives no drafts', () => {
  for (const wrong of [undefined, null, 'no', {}, [null], [{ name: 5 }]]) assert.deepEqual(draftsFrom(wrong as never, TODAY), []);
  assert.equal(draftsFrom(Array.from({ length: 50 }, () => read()), TODAY).length, 20);
  assert.equal(draft({ name: 'x'.repeat(500) }).title.length, 200);
  assert.equal(draft({ how_often: 'always' as never }).howOften, 'not_printed');
});

// ---- A course of medicine that comes to an end

const course: Reminder = { id: 'r', elderlyId: 'e', title: 'Antibiotic', type: 'medication', time: '23:30', repeat: 'daily', status: 'pending', starts: '2026-12-22', ends: '2026-12-28' };
const state = (date: string, time: string) => viewReminder(course, { date, time }).state;

test('after its last day it does not ring again', () => {
  assert.equal(state('2026-12-28', '08:00'), 'upcoming');
  assert.equal(state('2026-12-28', '23:40'), 'due');
  assert.equal(state('2026-12-29', '00:20'), 'due', 'the last one is still waiting');
  assert.equal(state('2026-12-29', '02:00'), 'past');
  assert.equal(state('2027-01-05', '23:30'), 'past');
});

test('and it is not missed after that', () => {
  assert.deepEqual(weekOf([course], '2027-01-01').medicines[0].days, ['missed', 'missed', 'missed', 'missed', 'none', 'none', 'none']);
});
