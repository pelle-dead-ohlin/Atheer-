import assert from 'node:assert/strict';
import { test, TestContext } from 'node:test';
import { Box, boxesOf, buying, counted, eachOf, givenStock, medicineOf, newStocks, recounted, refilled, toWarn, uncounted, warned } from '../src/lib/stock';
import { Reminder, Stock } from '../src/types';

// How many tablets are left, worked out from what was marked.

const today = '2026-12-28';

/** A daily medicine */
const med = (id: string, more: Partial<Reminder> = {}): Reminder =>
  ({ id, elderlyId: 'e1', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', ...more });
/** Marked at 08:05 on each of these days */
const marks = (...days: string[]): Reminder['history'] =>
  Object.fromEntries(days.map(day => [day, { at: `${day}T08:05:00.000Z`, by: 'Fatima', own: true, time: '08:00' }]));
const stock = (more: Partial<Stock> = {}): Stock => ({ box: 'x', count: 10, at: '2026-12-25T12:00:00Z', each: 1, ...more });

test('what was marked since the count is gone from the box', () => {
  const [b] = boxesOf([med('a', { stock: stock(), history: marks('2026-12-25', '2026-12-26', '2026-12-27') })], today);
  assert.equal(b.left, 8); // the 25th was marked before the count
  assert.equal(b.days, 8);
  assert.equal(b.level, undefined);
});

test('two times a day use one box', () => {
  const each = (id: string) => med(id, { stock: stock({ count: 20 }), history: marks('2026-12-26') });
  const boxes = boxesOf([each('a'), each('b')], today);
  assert.equal(boxes.length, 1);
  const [b] = boxes;
  assert.equal(b.left, 18);
  assert.equal(b.days, 9);
  assert.deepEqual(b.ids, ['a', 'b']);
});

test('half a tablet each time is not rounded', () => {
  const [b] = boxesOf([med('a', { stock: stock({ count: 5, each: 0.5 }), history: marks('2026-12-26', '2026-12-27', today) })], today);
  assert.equal(b.left, 3.5);
  assert.equal(b.days, 7);
});

test('undo puts it back', () => {
  const left = (history: Reminder['history']) => boxesOf([med('a', { stock: stock(), history })], today)[0].left;
  assert.equal(left(marks('2026-12-26')), left(marks('2026-12-26', '2026-12-27')) + 1);
});

test('low at 5 days and last at 2', () => {
  const levelWith = (count: number) => boxesOf([med('a', { stock: stock({ count }) })], today)[0].level;
  assert.deepEqual([6, 5, 3, 2, 0].map(levelWith), [undefined, 'low', 'low', 'last', 'last']);
});

test('a course that ends before the tablets do needs no more', () => {
  const course = (count: number, history?: Reminder['history']) =>
    boxesOf([med('a', { ends: '2026-12-30', stock: stock({ count }), history })], today)[0];
  assert.equal(course(3).level, undefined);
  assert.equal(course(2).level, 'last');
  // today's is marked, so only two more are needed: 3 counted, 1 gone
  assert.equal(course(3, marks(today)).level, undefined);
});

test('a course needs no more only if every time of it ends', () => {
  const [b] = boxesOf([med('a', { ends: today, stock: stock({ count: 3 }) }), med('b', { stock: stock({ count: 3 }) })], today);
  assert.equal(b.level, 'last');
});

test('a removed time counts what it used, and uses nothing more', () => {
  const [b] = boxesOf([
    med('a', { stock: stock() }),
    med('b', { removedOn: '2026-12-28', stock: stock(), history: marks('2026-12-26', '2026-12-27') }),
  ], today);
  assert.deepEqual(b.ids, ['a']);
  assert.equal(b.left, 8);
  assert.equal(b.days, 8);
});

test('never below nothing, and no box without a count', () => {
  const [empty] = boxesOf([med('a', { stock: stock({ count: 1 }), history: marks('2026-12-26', '2026-12-27') })], today);
  assert.equal(empty.left, 0);
  assert.deepEqual(boxesOf([med('a')], today), []);
});

test('no box when nothing takes from it every day', () => {
  assert.deepEqual(boxesOf([
    med('a', { removedOn: today, stock: stock() }),
    med('b', { repeat: 'once', date: today, stock: stock() }),
    med('c', { ends: '2026-12-27', stock: stock() }),
  ], today), []);
});

test('a box is described by its first time that is still taken', () => {
  const taker = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' };
  const [b] = boxesOf([
    med('old', { title: 'Old name', removedOn: today, stock: stock() }),
    med('a', { title: 'Heart tablet', stock: stock({ count: 4, taker, told: 'low', toldAt: '2026-12-27T09:00:00Z' }) }),
  ], today);
  assert.deepEqual(b, { box: 'x', title: 'Heart tablet', ids: ['a'], elderlyId: 'e1', at: stock().at, left: 4, days: 4, level: 'low', told: 'low', toldAt: '2026-12-27T09:00:00Z', taker });
});

test('each level is told once', () => {
  const warn = ([level, told]: Box['level'][]) => toWarn({ level, told } as Box);
  assert.deepEqual(
    ([['low', undefined], ['low', 'low'], ['last', 'low'], ['last', 'last'], ['low', 'last'], [undefined, undefined]] as Box['level'][][]).map(warn),
    ['low', undefined, 'last', undefined, undefined, undefined],
  );
});

test('only medicines take from a box', () => {
  assert.deepEqual(boxesOf([med('a', { type: 'appointment', stock: stock() })], today), []);
  const [b] = boxesOf([
    med('walk', { type: 'check-in', title: 'Walk', stock: stock(), history: marks('2026-12-26') }),
    med('a', { stock: stock() }),
  ], today);
  assert.deepEqual([b.title, b.ids, b.left, b.days], ['Tablet', ['a'], 10, 10]);
});

test('a course that has not started needs tablets only from its first day', () => {
  const [b] = boxesOf([med('a', { starts: '2026-12-29', ends: '2026-12-31', stock: stock({ count: 3 }) })], today);
  assert.equal(b.level, undefined);
});

test('each box has its own count', () => {
  const boxes = boxesOf([
    med('a', { stock: stock(), history: marks('2026-12-26') }),
    med('b', { title: 'Other tablet', stock: stock({ box: 'y', count: 30, each: 2 }), history: marks('2026-12-26', '2026-12-27') }),
  ], today);
  assert.deepEqual(boxes.map(b => [b.box, b.left]), [['x', 9], ['y', 26]]);
});

/** One that is about to be added */
const add = (title: string, count?: number, each = 1, more: object = {}) =>
  ({ title, type: 'medication' as const, repeat: 'daily' as const, ...(count === undefined ? {} : { stock: { count, each } }), ...more } as { title: string; type: 'medication'; repeat: 'daily'; stock?: { count?: number; each: number } });

test('new reminders with the same title share a box, and each keeps how many it takes', () => {
  const { stocks: [a, none, b, other], changed } = newStocks('e1', [add('Metformin', 30), add('Walk', undefined, 1, { type: 'check-in' }), add(' metFORMIN ', 30, 0.5), add('Aspirin', 10)], [], today);
  assert.equal(none, undefined);
  assert.deepEqual(b, { ...a, each: 0.5 });
  assert.notEqual(other!.box, a!.box);
  assert.deepEqual(Object.keys(a!).sort(), ['at', 'box', 'count', 'each']); // nothing undefined: the database refuses it
  assert.deepEqual(changed, []);
});

test('the same medicine twice on one photo: the smallest count, also for the one without', () => {
  const { stocks } = newStocks('e1', [add('Metformin', 30), add('metformin', 28, 2), add('Metformin ')], [], today);
  assert.deepEqual(stocks.map(s => [s!.count, s!.each]), [[28, 1], [28, 2], [28, 1]]);
  assert.equal(new Set(stocks.map(s => s!.box + s!.at)).size, 1);
});

/** As the database has them after adding: `newStocks` says what changes */
function added(all: Reminder[], id: string, r: ReturnType<typeof add>, time: string): Reminder[] {
  const { stocks: [own], changed } = newStocks('e1', [r], all, today);
  return [...all.map(one => ({ ...one, ...changed.find(c => c.id === one.id) })), med(id, { title: r.title, time, ...(own ? { stock: own } : {}) })];
}

test('28 given at 08:00 and again at 20:00 are the same 28', t => {
  movingClock(t);
  const all = added(added([], 'a', add('Tablet', 28), '08:00'), 'b', add('tablet ', 28), '20:00');
  assert.equal(all[0].stock!.at, all[1].stock!.at);
  const boxes = boxesOf(all, today);
  assert.deepEqual(boxes.map(b => [b.ids, b.left, b.days]), [[['a', 'b'], 28, 14]]);
});

test('a new time with a count: all of the medicine is in one box, counted now, with nothing told', t => {
  movingClock(t);
  const taker = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' };
  const all = [med('a', { stock: stock({ told: 'low', taker, each: 2 }) }), med('b'), med('c', { stock: stock({ box: 'y', each: 0.5 }) }), med('other', { title: 'Aspirin', stock: stock({ box: 'z' }) }), med('his', { elderlyId: 'e2' })];
  const { stocks: [own], changed } = newStocks('e1', [add('Tablet', 40, 1.5)], all, today);
  assert.deepEqual(changed.map(c => [c.id, c.stock.each]), [['a', 2], ['b', 1], ['c', 0.5]]);
  const { at } = own!;
  assert.deepEqual(own, { box: 'x', count: 40, at, each: 1.5 });
  for (const { stock: { each, ...rest } } of changed) assert.deepEqual(rest, { box: 'x', count: 40, at });
});

test('a new time without a count joins the box as it is', () => {
  const taker = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' }, now = stock({ told: 'low', taker, each: 2 });
  // after buying more, a removed time still has the old count
  const all = [med('gone', { removedOn: today, stock: stock({ count: 3, at: '2026-12-01T10:00:00Z' }) }), med('b'), med('a', { stock: now })];
  assert.deepEqual(newStocks('e1', [add(' TABLET')], all, today), { stocks: [{ ...now, each: 1 }], changed: [] });
  assert.deepEqual(newStocks('e1', [add('Tablet')], [med('b')], today), { stocks: [undefined], changed: [] });
});

test('a medicine that was removed and added again goes on with its box, for a week', () => {
  const taker = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' }, old = stock({ told: 'low', taker, each: 2 });
  const gone = (removedOn: string, more: Partial<Reminder> = {}) => med('gone', { removedOn, stock: old, history: marks('2026-12-26', '2026-12-27'), ...more });
  const join = (all: Reminder[], more: object = {}) => newStocks('e1', [add(' TABLET', undefined, 1, more)], all, today);
  const joined = { stocks: [{ ...old, each: 1 }], changed: [] }, none = { stocks: [undefined], changed: [] };

  assert.deepEqual(join([gone('2026-12-25')]), joined, '3 days ago');
  assert.deepEqual([join([gone('2026-12-21')]), join([gone('2026-12-20')]), join([gone('2026-12-18')])], [joined, none, none], '7, 8 and 10 days ago');

  // What it used before still counts
  const all = [gone('2026-12-27'), med('new', { time: '20:00', stock: join([gone('2026-12-27')]).stocks[0] })];
  assert.deepEqual(boxesOf(all, today).map(b => [b.ids, b.left]), [[['new'], 6]]);

  // The same medicine of the same person, and not one for a single day
  for (const more of [{ elderlyId: 'e2' }, { title: 'Other' }, { repeat: 'once' as const }, { type: 'check-in' as const }]) assert.deepEqual(join([gone('2026-12-25', more)]), none);
  for (const more of [{ repeat: 'once' }, { type: 'check-in' }]) assert.deepEqual(join([gone('2026-12-25')], more), none);
});

test('an active medicine goes before a removed one, and the newest count of a removed box is the truth', () => {
  const gone = med('gone', { removedOn: '2026-12-27', stock: stock({ box: 'y', at: '2026-12-27T12:00:00Z' }) });
  const join = (all: Reminder[]) => newStocks('e1', [add('Tablet')], all, today).stocks[0]?.box;
  assert.equal(join([gone, med('a', { stock: stock() })]), 'x');
  assert.equal(join([gone, med('a')]), undefined, 'also if nobody has counted it');
  assert.equal(join([med('older', { removedOn: '2026-12-26', stock: stock() }), gone]), 'y');

  const renamed = med('b', { title: 'Tablet 500', stock: stock({ box: 'y', count: 40, at: '2026-12-28T06:00:00Z' }) });
  assert.equal(newStocks('e1', [add('Tablet')], [gone, renamed], today).stocks[0]!.count, 40);
});

test('only a daily medicine joins a box', () => {
  const all = [med('a', { stock: stock() })];
  for (const more of [{ repeat: 'once' as const }, { type: 'check-in' as const }]) {
    assert.deepEqual(newStocks('e1', [add('Tablet', 30, 1, more)], all, today), { stocks: [undefined], changed: [] });
  }
});

test('a count makes sense or is refused', () => {
  assert.equal(counted('x', 0, 0.5).count, 0);
  for (const [count, each] of [[10, 0], [10, -1], [10, NaN], [-1, 1], [NaN, 1]]) assert.throws(() => counted('x', count, each), RangeError);
});

/** Each time somebody looks at the clock, it has moved on */
function movingClock(t: TestContext) {
  let ms = Date.parse(`${today}T10:00:00Z`);
  const iso = Date.prototype.toISOString;
  t.mock.method(Date.prototype, 'toISOString', () => iso.call(new Date(ms++)));
}

test('one box has one time of counting, also when the clock moves on in between', t => {
  movingClock(t);

  const all = [med('a', { stock: stock({ told: 'low' }) }), med('b', { stock: stock({ told: 'low', each: 0.5 }) }), med('c', { stock: stock({ told: 'low' }) })];
  const [box] = boxesOf(all, today);
  const after = refilled(box, [...all, med('other', { stock: stock({ box: 'y' }) }), med('none')], 30);
  assert.deepEqual(after.map(r => [r.id, r.stock.each]), [['a', 1], ['b', 0.5], ['c', 1]]);
  assert.deepEqual(new Set(after.map(r => r.stock.at)).size, 1);
  for (const { stock: { each, at, ...rest } } of after) assert.deepEqual(rest, { box: 'x', count: 40 }); // no taker, nothing told

  const { stocks } = newStocks('e1', [1, 0.5, 1].map(each => add('Tablet', 30, each)), [], today);
  assert.equal(new Set(stocks.map(s => s!.at)).size, 1);
});

test('a medicine is every daily time with its title, and what shares their box', () => {
  const a = med('a', { title: 'Metformin' });
  const all = [
    a, med('b', { title: ' metFORMIN ', stock: stock({ box: 'x' }) }), med('c', { title: 'Metformin', repeat: undefined, stock: stock({ box: 'y' }) }),
    med('renamed', { title: 'Metformin 500', stock: stock({ box: 'x' }) }), med('gone', { title: 'Metformin', removedOn: today, stock: stock({ box: 'y' }) }),
    med('gone, no box', { title: 'Metformin', removedOn: today }), med('once', { title: 'Metformin', repeat: 'once', date: today }),
    med('walk', { title: 'Metformin', type: 'check-in' }), med('of someone else', { title: 'Metformin', elderlyId: 'e2' }), med('other', { stock: stock({ box: 'z' }) }),
  ];
  assert.deepEqual(medicineOf(a, all).map(r => r.id), ['a', 'b', 'c', 'renamed', 'gone']);
});

test('after counting, all of a medicine are in one box with one time, and each keeps how many it takes', t => {
  movingClock(t);
  const taker = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' };
  const all = [med('a'), med('b', { stock: stock({ each: 2, told: 'low', taker }) }), med('c', { stock: stock({ box: 'y', each: 0.5 }) })];
  const after = recounted(all, 28);
  assert.deepEqual(after.map(r => [r.id, r.stock.each]), [['a', 1], ['b', 2], ['c', 0.5]]);
  assert.equal(new Set(after.map(r => r.stock.at)).size, 1);
  for (const { stock: { each, at, ...rest } } of after) assert.deepEqual(rest, { box: 'x', count: 28 }); // nobody has to buy, nothing told

  assert.deepEqual(recounted(all, 28, 1.5).map(r => r.stock.each), [1.5, 1.5, 1.5]);
  const [one, two] = recounted([med('a'), med('b')], 28);
  assert.ok(one.stock.box);
  assert.equal(one.stock.box, two.stock.box);
});

test('how many are taken each time, if it is the same every time', () => {
  const takes = (...each: (number | undefined)[]) => eachOf(each.map((n, i) => med(String(i), n ? { stock: stock({ each: n }) } : {})));
  assert.deepEqual([takes(undefined), takes(2, 2), takes(1, 2), takes(1, undefined), takes(2, undefined)], [1, 2, undefined, 1, undefined]);
});

// ---- When the reminders of one box differ: one device added a time while another one counted

const sara = { uid: 'u1', name: 'Sara', at: '2026-12-27T10:00:00Z' }, omar = { uid: 'u2', name: 'Omar', at: '2026-12-27T11:00:00Z' };
const older = stock({ count: 3, told: 'low', taker: sara, each: 0.5 }), newer = stock({ count: 6, at: '2026-12-27T12:00:00Z' });
const shares = (r: { id: string; stock: Stock }[]) => r.map(({ id, stock: { each, ...rest } }) => [id, each, rest]);

test('the newest count is the truth, with what was told and who buys, in any order', () => {
  const a = med('a', { stock: older, history: marks('2026-12-26', '2026-12-27') }), b = med('b', { stock: newer, history: marks(today) });
  for (const all of [[a, b], [b, a]]) {
    const [box] = boxesOf(all, today);
    assert.deepEqual([box.at, box.left, box.days, box.level, box.told, box.taker], [newer.at, 5, 3, 'low', undefined, undefined]);
  }
  const [box] = boxesOf([med('a', { stock: newer }), med('b', { stock: { ...older, at: '2026-12-28T06:00:00Z' } })], today);
  assert.deepEqual([box.left, box.told, box.taker], [3, 'low', sara]);
});

test('the newest count is the truth also on a time that was removed since', () => {
  const [box] = boxesOf([med('a', { stock: older }), med('b', { stock: newer, removedOn: today })], today);
  assert.deepEqual([box.at, box.left, box.ids], [newer.at, 6, ['a']]);
});

test('warns about a box whose reminders differ, and then they agree', () => {
  const all = [med('a', { stock: older }), med('b', { stock: { ...newer, count: 5 } }), med('other', { stock: stock({ box: 'y' }) }), med('none')];
  const [box] = boxesOf(all, today), before = Date.now(), after = warned(box, all), { toldAt } = after[0].stock;
  assert.ok(Date.parse(toldAt!) >= before && Date.parse(toldAt!) <= Date.now(), 'when it was told');
  const { each, ...now } = { ...newer, count: 5, told: 'low', toldAt };
  assert.deepEqual(shares(after), [['a', 0.5, now], ['b', 1, now]]);
  assert.deepEqual(warned(box, all.map(r => ({ ...r, ...after.find(one => one.id === r.id) }))), [], 'once');
});

test('does not warn if somebody has counted since, if it was told, or if nothing is left of the box', () => {
  const all = [med('a', { stock: older }), med('b', { stock: { ...newer, count: 5 } })], [box] = boxesOf(all, today);
  assert.deepEqual(warned(box, [...all, med('c', { stock: { ...newer, at: '2026-12-28T06:00:00Z' } })]), []);
  assert.deepEqual(warned(box, [all[0]]), [], 'the count it was about has been taken back');
  assert.deepEqual(warned(box, [...all, med('c', { stock: { ...newer, count: 5, told: 'low' } })]), []);
  assert.deepEqual(warned(box, all.map(r => ({ ...r, removedOn: today }))), []);
  assert.deepEqual(warned(box, []), []);
});

test('who will buy more is on every reminder of a box whose reminders differ', () => {
  const all = [med('a', { stock: older }), med('b', { stock: newer })], [box] = boxesOf(all, today);
  const { each, ...now } = newer;
  assert.deepEqual(shares(buying(box, all, omar)), [['a', 0.5, { ...now, taker: omar }], ['b', 1, { ...now, taker: omar }]]);
  assert.deepEqual(buying({ ...box, at: older.at }, all, omar), [], 'somebody has counted since');
});

test('a new time takes the newest count, and how many it takes each time', () => {
  const all = [med('a', { stock: older }), med('b', { stock: newer })];
  assert.deepEqual(newStocks('e1', [{ ...add('Tablet'), stock: { each: 2 } }], all, today).stocks, [{ ...newer, each: 2 }]);
  assert.deepEqual(newStocks('e1', [{ ...add('Tablet'), stock: { each: 2 } }], [med('a')], today), { stocks: [undefined], changed: [] }, 'nobody has counted');
  const { stocks } = newStocks('e1', [add('Tablet', 30), { ...add('Tablet'), stock: { each: 2 } }], [], today);
  assert.deepEqual(stocks.map(s => [s!.count, s!.each]), [[30, 1], [30, 2]]);
});

test('what was filled in about the tablets: also how many each time without a count, but not the usual one', () => {
  assert.deepEqual([givenStock('30', '1'), givenStock('30', '0.5'), givenStock('', '2'), givenStock('', '1'), givenStock('', '')],
    [{ count: 30, each: 1 }, { count: 30, each: 0.5 }, { each: 2 }, undefined, undefined]);
});

// ---- Taking a count back

const now = '2026-12-28T09:00:00.000Z', later = '2026-12-28T09:30:00.000Z';
const written = (all: Reminder[], more: Partial<Stock> = {}) => all.map(r => ({ id: r.id, stock: stock({ count: 34, at: now, each: r.stock?.each, ...more }) }));
const saved = (all: Reminder[], w: { id: string; stock: Stock }[]) => all.map(r => ({ ...r, ...w.find(one => one.id === r.id) }));

test('taking a count back leaves every reminder as it was', () => {
  const before = [med('a', { stock: older }), med('b', { stock: newer }), med('c')], w = written(before);
  assert.deepEqual(uncounted(before, w, saved(before, w)), [{ id: 'a', stock: older }, { id: 'b', stock: newer }, { id: 'c', stock: undefined }]);
  assert.deepEqual(uncounted(before, w, saved(before, w).slice(1)), [{ id: 'b', stock: newer }, { id: 'c', stock: undefined }], 'one that is gone stays gone');
});

test('not if somebody has counted since', () => {
  const before = [med('a', { stock: older }), med('b', { stock: newer })], w = written(before), fresh = saved(before, w);
  assert.equal(uncounted(before, w, [fresh[0], med('b', { stock: stock({ at: later }) })]), undefined);
  assert.equal(uncounted(before, w, [fresh[0], med('b', { stock: stock({ at: '2026-12-28T08:59:00Z' }) })]), undefined, 'also with a clock that is behind');
  assert.equal(uncounted(before, w, [...fresh, med('new', { stock: stock({ at: later }) })]), undefined, 'also if this device does not know that reminder yet');
  assert.notEqual(uncounted(before, w, saved(fresh, w.map(one => ({ ...one, stock: { ...one.stock, told: 'low' as const, taker: sara } })))), undefined, 'a warning is not a count');
});

test('a time that joined the box since goes back with it', () => {
  const joined = med('new', { stock: stock({ count: 34, at: now, each: 2 }) });
  const had = [med('a', { stock: older }), med('b', { stock: newer })], w = written(had);
  assert.deepEqual(uncounted(had, w, [...saved(had, w), joined])!.at(-1), { id: 'new', stock: { ...newer, each: 2 } });
  const none = [med('a')], first = written(none, { each: 1 });
  assert.deepEqual(uncounted(none, first, [...saved(none, first), joined]), [{ id: 'a', stock: undefined }, { id: 'new', stock: undefined }]);
});
