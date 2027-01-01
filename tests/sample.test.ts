import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, careClock, deviceTimeZone, viewReminders } from '../src/lib/care';
import { betterTime, summaryDue, weekOf } from '../src/lib/doses';
import { sampleData } from '../src/lib/sample';
import { boxesOf } from '../src/lib/stock';
import { toTell } from '../src/lib/watch';
import { HealthLog, Reminder, UserProfile, UserRole } from '../src/types';

// The sample family has to look right whenever someone presses the button.

const zone = deviceTimeZone(), ids = { sara: 'uid-sara', omar: 'uid-omar', fatima: 'uid-fatima' };
const fatima: UserProfile = { uid: ids.fatima, displayName: 'Fatima', role: UserRole.ELDERLY, familyId: '', preferences: { timeZone: zone } };

for (const time of ['00:05', '07:50', '09:30', '14:33', '20:10', '23:50']) {
  const now = new Date(`2026-12-30T${time}:00`), clock = careClock(now, zone);
  const data = sampleData(now, ids);
  const reminders = data.reminders.map((r, i) => ({ ...r, id: String(i) })) as Reminder[];

  test(`at ${time}: something is due, and the rest of the day so far is done`, () => {
    const today = viewReminders(reminders, clock, zone);
    assert.ok(today.some(r => r.state === 'due' && r.type === 'medication'), 'something to take now');
    assert.deepEqual(today.filter(r => r.state === 'missed').map(r => r.title), []);
    assert.ok(today.some(r => r.type === 'appointment' && r.state === 'scheduled'), 'and an appointment in the next days');
    assert.equal(reminders.filter(r => r.asks).length, 1);
  });

  test(`at ${time}: a week that shows something`, () => {
    const week = weekOf(reminders, clock.date, zone), before = weekOf(reminders, week.days[0], zone);
    assert.ok(week.taken >= 24 && week.taken < week.planned, `${week.taken} of ${week.planned}`);
    assert.ok(week.late > 0);
    assert.ok(before.taken > week.taken, 'the week before was a little better');
    assert.equal(week.checkIns!.planned, 7);
    assert.equal(summaryDue(week, undefined), true, 'so Atheer writes about it by itself');
    assert.deepEqual(reminders.flatMap(r => betterTime(r, clock.date, zone) || []), ['09:00']);
  });

  test(`at ${time}: nothing has happened in the future, and nothing is missing`, () => {
    const all = [...data.reminders, ...data.healthLogs, ...data.alerts, ...data.messages, ...data.talks];
    for (const one of all) assert.ok(Date.parse(one.timestamp!) <= now.getTime(), JSON.stringify(one));
    for (const r of reminders) for (const mark of Object.values(r.history || {})) assert.ok(Date.parse(mark.at) <= now.getTime());
    assert.deepEqual(JSON.parse(JSON.stringify(all)), all, 'the database refuses undefined');
  });

  test(`at ${time}: one medicine nobody marked, and one that runs low`, () => {
    assert.deepEqual(toTell(reminders, [fatima], now).flatMap(m => m.reminders.map(r => r.title)), ['Cholesterol tablet']);
    assert.deepEqual(boxesOf(reminders, clock.date).map(b => [b.title, b.days, b.level]), [['Heart tablet', 4, 'low']]);
  });
}

for (const [time, forgotten] of [['00:05', '2026-12-29'], ['14:33', '2026-12-30']]) {
  test(`at ${time}: the one that nobody marked was marked on every day before that`, () => {
    const { history } = sampleData(new Date(`2026-12-30T${time}:00`), ids).reminders.find(r => r.title === 'Cholesterol tablet')!;
    const days: string[] = [];
    for (let day = '2026-12-16'; day < forgotten; day = addDays(day, 1)) days.push(day); // the two weeks that the sample shows
    assert.deepEqual(Object.keys(history!).sort(), days);
  });
}

test('at every minute of the day: just the one medicine nobody marked, and four days of the other', () => {
  const wrong: string[] = [];
  for (let minute = 0; minute < 24 * 60; minute++) {
    const now = new Date(2026, 11, 30, 0, minute), clock = careClock(now, zone);
    const reminders = sampleData(now, ids).reminders.map((r, i) => ({ ...r, id: String(i) })) as Reminder[];
    const seen = JSON.stringify([
      toTell(reminders, [fatima], now).flatMap(m => m.reminders.map(r => r.title)),
      boxesOf(reminders, clock.date).map(b => [b.title, b.days, b.level]),
    ]);
    if (seen !== '[["Cholesterol tablet"],[["Heart tablet",4,"low"]]]') wrong.push(`${clock.time} ${seen}`);
  }
  assert.deepEqual(wrong, []);
});

test('everyone has said something, and the daily answers have a line in both languages', () => {
  const { messages, talks, healthLogs, alerts } = sampleData(new Date('2026-12-30T14:33:00'), ids);
  assert.deepEqual(new Set(messages.map(m => m.senderId)), new Set(Object.values(ids)));
  assert.ok(talks.some(t => t.userId === ids.fatima && t.did) && talks.some(t => t.userId === ids.sara && t.looked));
  const lines = healthLogs.flatMap((l: Partial<HealthLog>) => l.data?.line || []);
  assert.ok(lines.length >= 7 && lines.every(l => /[a-z]/.test(l.en) && /[\u0600-\u06FF]/.test(l.ar)));
  assert.ok(alerts.length === 1 && alerts[0].status === 'resolved' && alerts[0].said);
});
