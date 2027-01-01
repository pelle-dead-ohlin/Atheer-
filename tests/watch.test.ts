import assert from 'node:assert/strict';
import { test } from 'node:test';
import { careClock, viewReminders } from '../src/lib/care';
import { answer, checkerOf, inNeed, news, openAgain, overdue, reopened, settled, stillOpen, toClaim, toldSoFar, toTell } from '../src/lib/watch';
import { WORDS } from '../src/lib/words';
import { Reminder, Stock, UserProfile, UserRole } from '../src/types';

// Which medicines nobody has marked an hour after their time, and who still has to be told.

const zone = 'Asia/Dubai';
const today = '2026-12-28', yesterday = '2026-12-27';
const at = (time: string) => new Date(`${today}T${time}:00+04:00`);

const elder = (uid: string, timeZone: string): UserProfile =>
  ({ uid, displayName: uid, role: UserRole.ELDERLY, familyId: 'f1', preferences: { timeZone } });
const fatima = elder('fatima', zone);
const justNow = at('09:04').toISOString();

/** A daily medicine */
const med = (id: string, more: Partial<Reminder> = {}): Reminder =>
  ({ id, elderlyId: 'fatima', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', ...more });

const overdueAt = (all: Reminder[], time: string) => {
  const clock = careClock(at(time), zone);
  return overdue(viewReminders(all, clock, zone), clock);
};

test('an hour after its time, not before', () => {
  const countAt = (time: string) => overdueAt([med('a')], time).length;
  assert.deepEqual(['08:59', '09:00', '14:00'].map(countAt), [0, 1, 1]);
});

test('only medicines', () => {
  const clock = careClock(at('10:00'), zone);
  const views = viewReminders([med('a', { type: 'appointment' }), med('b', { type: 'check-in', title: 'Walk' })], clock, zone);
  assert.deepEqual(overdue(views, clock), []);
});

test('a medicine for one day only counts too', () => {
  assert.equal(overdueAt([med('a', { repeat: 'once', date: today })], '09:00').length, 1);
});

test('due together is one message, and another time another one', () => {
  const all = [med('c', { time: '09:30' }), med('a'), med('b')];
  assert.deepEqual(toTell(all, [fatima], at('11:00')).map(m => [m.time, m.reminders.length]), [['08:00', 2], ['09:30', 1]]);
});

test('told once a day', () => {
  const told = toTell([med('a', { watch: { day: today, told: justNow } })], [fatima], at('10:00'));
  assert.equal(told.length, 0);
  const again = toTell([med('a', { watch: { day: yesterday, told: justNow } })], [fatima], at('10:00'));
  assert.equal(again.length, 1);
});

test('someone who is already checking does not count as told', () => {
  const taker = { uid: 'u1', name: 'Sara', at: `${today}T05:00:00Z` };
  assert.equal(toTell([med('a', { watch: { day: today, taker } })], [fatima], at('10:00')).length, 1);
});

test('at half past midnight, last night’s dose is for yesterday', () => {
  const m = toTell([med('a', { time: '23:30' })], [fatima], at('00:30'));
  assert.deepEqual(m.map(x => x.day), [yesterday]);
  const told = toTell([med('a', { time: '23:30', watch: { day: yesterday, told: justNow } })], [fatima], at('00:30'));
  assert.deepEqual(told, []);
});

test('everyone who is cared for is watched, in their own time zone', () => {
  const omar = elder('omar', 'Europe/London');
  const all = [med('a'), med('b', { elderlyId: 'omar' })];
  // 09:05 in Dubai is 05:05 in London
  assert.deepEqual(toTell(all, [fatima, omar], at('09:05')).map(x => x.elder.uid), ['fatima']);
  // 13:05 in Dubai is 09:05 in London. One message each, in the order of the people
  assert.deepEqual(toTell(all, [omar, fatima], at('13:05')).map(x => [x.elder.uid, x.reminders.map(r => r.id)]), [['omar', ['b']], ['fatima', ['a']]]);
});

test('marked, told or removed in the meantime: nothing to send', () => {
  assert.deepEqual(
    [{}, { lastCompletedDate: today }, { watch: { day: today, told: justNow } }, { removedOn: today }].map(x => stillOpen(med('a', x), today, '08:00')),
    [true, false, false, false],
  );
  assert.equal(stillOpen(med('a', { lastCompletedDate: yesterday }), today, '08:00'), true);
});

test('who marked it is only said once nothing of that message is left, and only if there was one', () => {
  const watch = { day: today, told: justNow };
  const isSettled = (r: Reminder, ...others: Reminder[]) => {
    const [view] = viewReminders([r], careClock(at('10:00'), zone), zone);
    return settled(view, [r, ...others], fatima, at('10:00'));
  };
  const a = med('a', { watch }), b = med('b', { watch });
  assert.equal(isSettled(a), true);
  assert.equal(isSettled(a, b), false);
  assert.equal(isSettled(a, { ...b, lastCompletedDate: today }), true);
  assert.equal(isSettled(a, med('c', { time: '08:30' }), med('d', { elderlyId: 'omar' }), med('e', { type: 'appointment' })), true);
  assert.equal(isSettled(med('a')), false);
  assert.equal(isSettled(med('a', { watch: { ...watch, day: yesterday } })), false);
});

test('moved to another time in the meantime: nothing to send about the old one', () => {
  assert.equal(stillOpen(med('a', { time: '20:00' }), today, '08:00'), false);
});

const watch = { day: today, told: justNow };
const stock = (more: Partial<Stock> = {}): Stock => ({ box: 'x', count: 4, at: '2026-12-25T12:00:00Z', each: 1, ...more });
/** What a device that saw `before` shows about `after` */
const newsAt = (before: Reminder[], after: Reminder[], time = '09:05') => {
  const { missed, low } = news(new Set(toldSoFar(before)), after, [fatima], at(time));
  return { missed: missed.map(m => [m.day, m.time, m.reminders.map(r => r.id)]), low: low.map(b => [b.box, b.told]) };
};
const nothing = { missed: [], low: [] };

test('told while this device was open: one message for each day and time', () => {
  const all = [med('a'), med('b'), med('c', { time: '07:30' }), med('d')];
  assert.deepEqual(newsAt(all, all.map(r => (r.id === 'd' ? r : { ...r, watch }))), { missed: [[today, '07:30', ['c']], [today, '08:00', ['a', 'b']]], low: [] });
});

test('nothing about what this device has seen, what was marked since, or who is checking', () => {
  assert.deepEqual(newsAt([med('a', { watch })], [med('a', { watch })]), nothing);
  assert.deepEqual(newsAt([med('a')], [med('a', { watch, lastCompletedDate: today })]), nothing);
  assert.deepEqual(newsAt([med('a')], [med('a', { watch: { day: today, taker: { uid: 'u1', name: 'Sara', at: '' } } })]), nothing);
  assert.deepEqual(newsAt([med('a')], [med('a', { watch: { ...watch, day: yesterday } })]), nothing); // found out a day later
});

test('told again the next day is new, and just after midnight it is still last night’s', () => {
  assert.equal(newsAt([med('a', { watch: { ...watch, day: yesterday } })], [med('a', { watch })]).missed.length, 1);
  const late = med('a', { time: '23:30' });
  assert.deepEqual(newsAt([late], [{ ...late, watch: { day: yesterday, told: at('00:30').toISOString() } }], '00:30').missed, [[yesterday, '23:30', ['a']]]);
});

test('a box that runs low is new at each level, and again after more was bought', () => {
  const both = (more: Partial<Stock>) => [med('a', { stock: stock(more) }), med('b', { stock: stock(more) })];
  assert.deepEqual(newsAt(both({}), both({ told: 'low', toldAt: justNow })).low, [['x', 'low']]);
  assert.deepEqual(newsAt(both({ told: 'low' }), both({ told: 'low' })), nothing);
  assert.deepEqual(newsAt(both({ told: 'low' }), both({ told: 'last', toldAt: justNow })).low, [['x', 'last']]);
  assert.deepEqual(newsAt(both({ told: 'low' }), both({ told: 'low', toldAt: justNow, at: '2026-12-27T12:00:00Z' })).low, [['x', 'low']]);
  assert.deepEqual(newsAt(both({ told: 'low' }), both({ at: '2026-12-27T12:00:00Z' })), nothing);
});

test('a device that slept shows what was told a minute ago, and nothing that was told hours ago', () => {
  const low = (toldAt: string): Partial<Reminder> => ({ id: 'b', lastCompletedDate: today, stock: stock({ told: 'low', toldAt }) });
  const before = [med('a'), med('b', { lastCompletedDate: today, stock: stock() })];
  const after = (told: string) => newsAt(before, [med('a', { watch: { day: today, told } }), med('b', low(told))], '14:00');
  assert.deepEqual(after(at('09:00').toISOString()), nothing);
  assert.deepEqual(after(at('13:58').toISOString()), nothing);
  const both = { missed: [[today, '08:00', ['a']]], low: [['x', 'low']] };
  assert.deepEqual(after(at('13:59').toISOString()), both);
  assert.deepEqual(newsAt(before, [med('a'), med('b', { lastCompletedDate: today, stock: stock({ told: 'low' }) })]), nothing); // nobody knows when
});

test('what is told counts as just now on a device whose clock is behind, and one that is ahead tells it itself', () => {
  const told = at('09:00').toISOString(), after = [med('a', { watch: { day: today, told } })];
  assert.equal(newsAt([med('a')], after, '08:50').missed.length, 1); // ten minutes behind whoever told it
  assert.equal(newsAt([med('a')], after, '09:01').missed.length, 1); // a minute ahead
  // An hour ahead: it is the first to claim, with its own time, and everyone else sees that as the future
  assert.equal(toTell([med('a')], [fatima], at('09:00')).length, 1);
  assert.equal(newsAt([med('a')], after, '09:00').missed.length, 1);
  assert.equal(newsAt([med('a')], after, '08:00').missed.length, 1);
});

// ---- Taken back after the family was told

const marked = (time: string, by = 'Sara'): Partial<Reminder> =>
  ({ lastCompletedDate: today, history: { [today]: { at: at(time).toISOString(), by, time: '08:00' } } });
const again = (r: Reminder, all: Reminder[], time = '10:00', day = today) => reopened({ id: r.id, day }, all, fatima, at(time)).map(one => one.id);

test('undo after the family was told: that medicine is open again', () => {
  const a = med('a', { watch, ...marked('09:30') });
  assert.deepEqual(again(a, [a]), ['a']);
  assert.deepEqual(again(a, [{ ...a, lastCompletedDate: undefined, history: {} }]), ['a'], 'also once this device shows the undo');
  assert.deepEqual(again(a, [{ ...a, history: { ...a.history, [yesterday]: { at: '', by: 'Omar', time: '08:00' } } }]), ['a'], 'with an earlier mark to go back to');
  assert.deepEqual(again(med('a'), []), [], 'removed since');
});

test('undo when two share a message: it names those that are still open', () => {
  const a = med('a', { watch, ...marked('09:30') }), b = med('b', { watch, ...marked('09:31') });
  assert.deepEqual(again(a, [a, b]), ['a']);
  assert.deepEqual(again(a, [a, med('b', { watch })]), ['a', 'b']);
  // Not those of another message, or of somebody else
  const others = [med('c', { time: '08:30', watch }), med('d', { elderlyId: 'omar', watch }), med('e')];
  assert.deepEqual(again(a, [a, ...others]), ['a']);
});

test('undo says nothing if the family was not told, or if the dose is no longer overdue', () => {
  const a = med('a', { watch, ...marked('09:30') });
  assert.deepEqual(again(a, [{ ...a, watch: undefined }]), []);
  assert.deepEqual(again(a, [{ ...a, watch: { ...watch, day: yesterday } }]), []);
  assert.deepEqual(again(a, [{ ...a, time: '20:00' }]), [], 'moved to tonight');
  assert.deepEqual(reopened({ id: 'a', day: today }, [a], fatima, new Date(at('10:00').getTime() + 24 * 60 * 60_000)), [], 'the next day');
  const other = med('b', { watch });
  assert.deepEqual(again(a, [{ ...a, removedOn: today }, other]), [], 'nothing about the other one alone');
});

test('a device that showed a message sees which of it are open again, without those it never showed', () => {
  const [shown] = toTell([med('a'), med('b')], [fatima], at('09:05'));
  const open = (all: Reminder[], time = '10:00') => openAgain(shown, all, at(time)).map(r => r.id);
  const a = med('a', { watch }), b = med('b', { watch, ...marked('09:31') });
  assert.deepEqual(open([a, b]), ['a']);
  assert.deepEqual(open([a, med('b', { watch }), med('c', { watch })]), ['a', 'b']);
  assert.deepEqual(open([{ ...a, ...marked('09:30') }, b]), []);
});

// ---- Who can claim

test('an empty family claims nothing, and claims once somebody is there', () => {
  const sara: UserProfile = { ...fatima, uid: 'sara', role: UserRole.FAMILY_MEMBER };
  const all = [med('a', { stock: stock() })];
  const claims = (family: UserProfile[]) => {
    const { missed, low } = toClaim(all, [fatima], family, at('10:00'));
    return [missed.length, low.length];
  };
  assert.deepEqual(claims([]), [0, 0]);
  assert.deepEqual(claims([fatima]), [0, 0], 'nobody but the person being cared for');
  assert.deepEqual(claims([fatima, sara]), [1, 1]);
});

test('who is checking counts for that day only', () => {
  const taker = { uid: 'u1', name: 'Sara', at: `${today}T05:00:00Z` };
  const of = (day: string) => checkerOf(viewReminders([med('a', { watch: { day, taker } })], careClock(at('10:00'), zone), zone)[0]);
  assert.deepEqual([of(today)?.name, of(yesterday)], ['Sara', undefined]);
});

test('a shown message is answered by the last mark, once all of its medicines are marked', () => {
  const [shown] = toTell([med('a'), med('b', { title: 'Heart' })], [fatima], at('10:00'));
  const mark = (time: string, by: string, day = today) => ({ history: { [day]: { at: at(time).toISOString(), by, time: '08:00' } } });
  const omar = med('a', mark('10:05', 'Omar')), sara = med('b', { title: 'Heart', ...mark('10:01', 'Sara') });

  assert.equal(answer(shown, [omar, med('b')]), undefined);
  assert.equal(answer(shown, [omar, med('b', mark('08:01', 'Sara', yesterday))]), undefined);
  assert.deepEqual(answer(shown, [omar, sara]), { title: 'Tablet', mark: omar.history![today] });
  // One that was removed no longer has to be marked, but it is no answer
  assert.deepEqual(answer(shown, [med('a', { removedOn: today }), sara]), { title: 'Heart', mark: sara.history![today] });
});

test('a shown message is over once all of its medicines are removed, whether they are kept or not', () => {
  const [shown] = toTell([med('a'), med('b')], [fatima], at('10:00'));
  const gone = med('a', { removedOn: today });
  assert.equal(answer(shown, [gone, med('b')]), undefined);
  assert.equal(answer(shown, [gone, med('b', { removedOn: today })]), 'removed');
  assert.equal(answer(shown, [gone, med('c')]), 'removed');
});

test('who needs something, each in their own time zone', () => {
  const john = elder('john', 'America/New_York'); // nine hours behind Dubai
  const his = (id: string, more: Partial<Reminder> = {}) => med(id, { elderlyId: 'john', ...more });
  const needAt = (all: Reminder[], time: string) =>
    inNeed(all, [fatima, john], at(time)).map(n => [n.elder.uid, n.missed.map(r => r.id), n.low.map(b => b.box)]);

  const both = [med('a'), his('b')];
  assert.deepEqual(needAt(both, '10:00'), [['fatima', ['a'], []]]);
  assert.deepEqual(needAt(both, '18:00'), [['fatima', ['a'], []], ['john', ['b'], []]]);

  const done = { lastCompletedDate: today };
  assert.deepEqual(needAt([med('a', done), his('b', { stock: stock({ box: 'j' }) }), med('c', { ...done, stock: stock({ count: 40 }) })], '10:00'), [['john', [], ['j']]]);
  assert.deepEqual(needAt([med('a', done)], '10:00'), []);
});

test('the message names the time, because it can arrive late, and the line on the overview does not', () => {
  const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, ''); // the marks around names
  const { en, ar } = WORDS;
  assert.equal(plain(en.care.missedPush('Fatima', '08:00', 'Tablet')), 'Fatima may have missed, at 08:00: Tablet');
  assert.equal(plain(ar.care.missedPush('Fatima', '08:00', 'Tablet')), 'ربما فات Fatima الساعة 08:00: Tablet');
  assert.equal(plain(en.care.missedLine('Fatima', 'Tablet')), 'Fatima may have missed: Tablet');
  assert.equal(plain(ar.care.missedLine('Fatima', 'Tablet')), 'ربما فات Fatima: Tablet');
});
