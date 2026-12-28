import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANSWER_MS, asksSoon, nextStep } from '../src/lib/checkin';
import { viewReminder } from '../src/lib/care';
import type { Reminder } from '../src/types';

// When Atheer asks how someone is, asks once more, and tells the family that there was no answer.

const at = (time: string) => Date.parse(`2026-12-28T${time}:00+04:00`);
const checkIn = (time: string, now: string, more: Partial<Reminder> = {}) =>
  viewReminder({ id: 'c1', elderlyId: 'fatima', title: 'Morning check-in', type: 'check-in', asks: true, time, repeat: 'daily', status: 'pending', ...more }, { date: '2026-12-28', time: now }, 'Asia/Dubai');

test('waits a quarter of an hour for an answer', () => assert.equal(ANSWER_MS, 15 * 60_000));

test('asks when it is time, not before', () => {
  assert.equal(nextStep(checkIn('09:00', '08:59'), [], false, at('08:59')), 'wait');
  assert.equal(nextStep(checkIn('09:00', '09:00'), [], false, at('09:00')), 'ask');
});

test('asks once more, then alerts, then leaves it at that', () => {
  const asked = [at('09:00')];
  assert.equal(nextStep(checkIn('09:00', '09:14'), asked, false, at('09:14')), 'wait');
  assert.equal(nextStep(checkIn('09:00', '09:15'), asked, false, at('09:15')), 'again');
  asked.push(at('09:15'));
  assert.equal(nextStep(checkIn('09:00', '09:29'), asked, false, at('09:29')), 'wait');
  assert.equal(nextStep(checkIn('09:00', '09:30'), asked, false, at('09:30')), 'alert');
  assert.equal(nextStep(checkIn('09:00', '09:45'), asked, true, at('09:45')), 'wait');
});

test('stops as soon as there is an answer, or a family member has marked it', () => {
  const done = checkIn('09:00', '09:20', { lastCompletedDate: '2026-12-28' });
  assert.equal(nextStep(done, [at('09:00')], false, at('09:20')), 'wait');
});

test('a tablet that wakes up late still asks, and counts from then', () => {
  assert.equal(nextStep(checkIn('09:00', '10:40'), [], false, at('10:40')), 'ask');
  // The time to answer runs from the question, also when the reminder itself counts as missed by then
  const missed = checkIn('09:00', '11:05');
  assert.equal(missed.state, 'missed');
  assert.equal(nextStep(missed, [at('10:40')], false, at('10:54')), 'wait');
  assert.equal(nextStep(missed, [at('10:40')], false, at('11:05')), 'again');
  assert.equal(nextStep(missed, [at('10:40'), at('11:05')], false, at('11:20')), 'alert');
});

test('does not start hours later: the family sees it as missed', () => {
  assert.equal(nextStep(checkIn('09:00', '15:00'), [], false, at('15:00')), 'wait');
});

test('nothing to do without a check-in', () => assert.equal(nextStep(undefined, [], false, at('09:00')), 'wait'));

test('a minute before Atheer asks, the server has to be awake', () => {
  const here = (time: string) => Date.parse(`2026-12-28T${time}`); // the device is where they live
  const upcoming = checkIn('09:00', '08:58'), due = checkIn('09:00', '09:05'), asked = [here('09:00:00')];
  assert.equal(asksSoon(upcoming, [], false, here('08:58:50')), false);
  assert.equal(asksSoon(upcoming, [], false, here('08:59:05')), true);
  assert.equal(asksSoon(due, asked, false, here('09:05:00')), false);
  assert.equal(asksSoon(due, asked, false, here('09:14:10')), true, 'also for the second time');
  assert.equal(asksSoon({ ...due, state: 'done' }, asked, false, here('09:14:10')), false);
  assert.equal(asksSoon(due, [...asked, here('09:15:00')], false, here('09:29:30')), false, 'to alert the family it asks nobody');
  assert.equal(asksSoon(undefined, [], false, here('08:59:05')), false);
});
