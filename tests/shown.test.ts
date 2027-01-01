import assert from 'node:assert/strict';
import { test } from 'node:test';
import { caughtUp, NOT_SHOWN, onScreen, Wrote } from '../src/lib/shown';
import type { Reminder, Stock } from '../src/types';

// A save through a transaction arrives before this device's own reminders show it. What Atheer does next must not work with the old ones.

const omar = { uid: 'u2', name: 'Omar', at: '2026-12-27T11:00:00Z' };
const stock = (count: number, more: Partial<Stock> = {}): Stock => ({ box: 'x', count, at: `2026-12-28T00:00:${count}Z`, each: 1, ...more });
const med = (id: string, more: Partial<Reminder> = {}): Reminder => ({ id, elderlyId: 'e1', title: 'Tablet', type: 'medication', time: '08:00', repeat: 'daily', status: 'pending', ...more });
const put = (id: string, was?: Stock, is?: Stock): Wrote => ({ id, field: 'stock', was, is });

test('caught up once every reminder shows what was written, whatever the order of its fields', () => {
  const wrote = [put('a', stock(34), stock(10, { taker: omar })), put('b', stock(34), undefined)], before = [med('a', { stock: stock(34) }), med('b', { stock: stock(34) })];
  assert.equal(caughtUp(before, before, wrote), false);
  const { taker, ...rest } = stock(10, { taker: omar }), a = med('a', { stock: { taker: { at: omar.at, name: 'Omar', uid: 'u2' }, ...rest } });
  assert.equal(caughtUp([a, before[1]], before, wrote), false, 'one of the two is still old');
  assert.equal(caughtUp([a, med('b')], before, wrote), true);
});

test('also once somebody has changed it again, or has deleted it, but not while it shows what was there before', () => {
  const wrote = [put('a', stock(34), stock(10))], before = [med('a', { stock: stock(20) })];
  assert.equal(caughtUp([med('a', { stock: stock(34) })], before, wrote), false, 'what the database had is newer than what was on screen, but it is not this save yet');
  assert.equal(caughtUp([med('a', { stock: stock(50) })], before, wrote), true);
  assert.equal(caughtUp([], before, wrote), true);
  assert.equal(caughtUp(before, before, []), true, 'nothing was written');
});

test('looks only at what was written', () => {
  const watch = { day: '2026-12-28', taker: omar }, before = [med('a', { stock: stock(4) })];
  assert.equal(caughtUp([med('a', { stock: stock(50) })], before, [{ id: 'a', field: 'watch', was: undefined, is: watch }]), false);
  assert.equal(caughtUp([med('a', { stock: stock(4), watch })], before, [{ id: 'a', field: 'watch', was: undefined, is: watch }]), true);
});

/** What came of it so far */
function follow<T>(promise: Promise<T>) {
  const now = { state: 'waiting' };
  promise.then(() => { now.state = 'done'; }, err => { now.state = err.message; });
  return now;
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('waits for the screen, and gives back what the save gave', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const screen = onScreen(), wrote = [put('a', stock(34), stock(4))];
  screen.show([med('a', { stock: stock(34) })]);
  const save = screen.after(async () => ({ wrote, more: 1 })), now = follow(save);
  await settle();
  screen.show([med('a', { stock: stock(34) })]);
  await settle();
  assert.equal(now.state, 'waiting');
  screen.show([med('a', { stock: stock(4) })]);
  assert.deepEqual(await save, { wrote, more: 1 });
});

test('does not wait for what is there already, and passes on that a save failed', async () => {
  const screen = onScreen();
  screen.show([med('a', { stock: stock(34) })]);
  await screen.after(async () => { screen.show([med('a', { stock: stock(4) })]); return { wrote: [put('a', stock(34), stock(4))] }; });
  await assert.rejects(screen.after(async () => { throw new Error('offline'); }), /offline/);
});

test('does not wait for ever', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const screen = onScreen();
  screen.show([med('a', { stock: stock(34) })]);
  const now = follow(screen.after(async () => ({ wrote: [put('a', stock(34), stock(4))] })));
  await settle();
  t.mock.timers.tick(10_000);
  await settle();
  assert.equal(now.state, NOT_SHOWN);
});

test('gives up when the screen is gone, also if the save arrives only then, and works again if it comes back', async () => {
  const screen = onScreen(), wrote = [put('a', stock(34), stock(4))], old = [med('a', { stock: stock(34) })];
  screen.show(old);
  const now = follow(screen.after(async () => ({ wrote })));
  await settle();
  screen.close(); // no timer is mocked here: one left behind would hold up the end of this file
  await settle();
  assert.equal(now.state, NOT_SHOWN);
  await assert.rejects(screen.after(async () => ({ wrote })), { message: NOT_SHOWN });

  screen.show(old); // React does this once more to every screen while developing
  const again = follow(screen.after(async () => ({ wrote })));
  await settle();
  assert.equal(again.state, 'waiting');
  screen.show([med('a', { stock: stock(4) })]);
  await settle();
  assert.equal(again.state, 'done');
});
