import type { Reminder, Stock, Taker } from '../types';

// How many tablets are left: what was counted, less what has been marked since. Nothing is taken off by itself,
// so taking a mark back puts the tablet back.

export const LOW_DAYS = 5, LAST_DAYS = 2;

export interface Box {
  box: string;
  title: string;
  ids: string[]; // the reminders that are not removed
  elderlyId: string;
  at: string; // of the last count
  left: number;
  days: number; // full days that `left` lasts
  level?: 'low' | 'last';
  told?: 'low' | 'last';
  toldAt?: string;
  taker?: Taker;
}

type Counted = Reminder & { stock: Stock };

const daysFrom = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

/** Whether it takes from the box every day from now on */
const active = (r: Reminder, today: string) => !r.removedOn && r.repeat !== 'once' && !(r.ends && r.ends < today);

/** Tablets still to be taken until the last day of a course. Never enough if it goes on */
function needed(r: Counted, today: string): number {
  if (!r.ends) return Infinity;
  const from = r.starts && r.starts > today ? r.starts : today; // a course can still be to come
  const marked = Object.keys(r.history || {}).filter(day => day >= from && day <= r.ends!).length;
  return (daysFrom(from, r.ends) + 1 - marked) * r.stock.each;
}

const saidOf = ({ told, taker }: Stock) => (told === 'last' ? 4 : told ? 2 : 0) + (taker ? 1 : 0);

/**
 * What is true of a box: its newest count. Its reminders can differ, because one device can add a time while another
 * one counts. With the same time of counting, the one that knows more of what was said since.
 */
export const newestOf = (all: Reminder[]): Stock | undefined => all.flatMap(r => r.stock || [])
  .reduce<Stock | undefined>((best, one) => (best && (Date.parse(best.at) - Date.parse(one.at) || saidOf(best) - saidOf(one)) >= 0 ? best : one), undefined);

/** Every box that something is still taken from */
export function boxesOf(reminders: Reminder[], today: string): Box[] {
  const boxes = new Map<string, Counted[]>();
  for (const r of reminders) {
    if (r.stock && r.type === 'medication') boxes.set(r.stock.box, [...(boxes.get(r.stock.box) || []), r as Counted]);
  }

  return [...boxes].flatMap(([box, all]): Box[] => {
    const daily = all.filter(r => active(r, today));
    if (!daily.length) return [];
    const [{ title, elderlyId }] = daily, stock = newestOf(all)!;

    // A removed time has used its tablets all the same
    const used = all.flatMap(r => Object.values(r.history || {})
      .filter(mark => Date.parse(mark.at) > Date.parse(stock.at))
      .map(() => r.stock.each));
    const left = Math.max(0, used.reduce((rest, each) => rest - each, stock.count));
    const days = Math.floor(left / daily.reduce((sum, r) => sum + r.stock.each, 0));

    const enough = daily.reduce((sum, r) => sum + needed(r, today), 0) <= left;
    const level = enough ? undefined : days <= LAST_DAYS ? 'last' : days <= LOW_DAYS ? 'low' : undefined;

    return [{
      box, title, elderlyId, at: stock.at, left, days, level, told: stock.told, toldAt: stock.toldAt, taker: stock.taker,
      ids: all.filter(r => !r.removedOn).map(r => r.id),
    }];
  });
}

/** Somebody has just counted: nobody has to buy any for now, and no warning has been given about these */
export function counted(box: string, count: number, each: number): Stock {
  if (!(count >= 0) || !(each > 0)) throw new RangeError(`Not a count of tablets: ${count}, ${each} each time`);
  return { box, count, at: new Date().toISOString(), each };
}

/** After buying more, for each reminder of the box. `all`: the reminders, because each can take a different number */
export function refilled(b: Box, all: Reminder[], bought: number): { id: string; stock: Stock }[] {
  const at = new Date().toISOString(); // once: the newest is the truth, and all of these are
  return all.flatMap(r => (r.stock && b.ids.includes(r.id) ? [{ id: r.id, stock: { ...counted(b.box, b.left + bought, r.stock.each), at } }] : []));
}

/** The same for all of them, but each keeps how many it takes */
const agreed = (all: Counted[], stock: Omit<Stock, 'each'>) => all.map(r => ({ id: r.id, stock: { ...stock, each: r.stock.each } }));

/** The box in the database, if that still has the count that `b` is about */
function still(b: Box, fresh: Reminder[]): { all: Counted[]; stock: Stock } | undefined {
  const all = fresh.filter((r): r is Counted => r.stock?.box === b.box), stock = newestOf(all);
  return stock?.at === b.at ? { all, stock } : undefined;
}

/** Who will buy more, as the database has it now. `fresh`: every reminder of the box */
export const buyerOf = (b: Box, fresh: Reminder[]): Taker | undefined => still(b, fresh)?.stock.taker;

/** For each reminder of the box, once the family is being warned. Nothing if they were, or if somebody has counted since */
export function warned(b: Box, fresh: Reminder[]): { id: string; stock: Stock }[] {
  const now = still(b, fresh);
  if (!now || !toWarn({ ...b, told: now.stock.told }) || now.all.every(r => r.removedOn)) return [];
  return agreed(now.all, { ...now.stock, told: b.level, toldAt: new Date().toISOString() });
}

/** The same once someone will buy more, or nobody after all. Nothing if somebody has counted since */
export function buying(b: Box, fresh: Reminder[], taker?: Taker): { id: string; stock: Stock }[] {
  const now = still(b, fresh);
  if (!now) return [];
  const { taker: _, ...stock } = now.stock;
  return agreed(now.all, { ...stock, ...(taker ? { taker } : {}) });
}

const nameOf = (r: { title: string }) => r.title.trim().toLowerCase();

/** Every daily time of the same medicine, and whatever else is taken from their boxes. `all`: the reminders as they are saved */
export function medicineOf<T extends Reminder>(r: Pick<Reminder, 'elderlyId' | 'title'>, all: T[]): T[] {
  const theirs = all.filter(one => one.elderlyId === r.elderlyId && one.type === 'medication');
  const same = theirs.filter(one => !one.removedOn && one.repeat !== 'once' && nameOf(one) === nameOf(r));
  const boxes = same.flatMap(one => one.stock?.box || []);
  return theirs.filter(one => same.includes(one) || (one.stock && boxes.includes(one.stock.box)));
}

const REMOVED_DAYS = 7;
/** The box of a medicine that was removed a few days ago. Removing and adding it again is how its time is changed by hand */
function leftBehind(r: Pick<Reminder, 'elderlyId' | 'title'>, all: Reminder[], today: string): Stock | undefined {
  const last = newestOf(all.filter(one => one.elderlyId === r.elderlyId && one.type === 'medication' && one.repeat !== 'once'
    && nameOf(one) === nameOf(r) && one.removedOn && daysFrom(one.removedOn, today) <= REMOVED_DAYS));
  return last && newestOf(all.filter(one => one.stock?.box === last.box)); // another medicine can still take from it
}

const eachTime = (r: { stock?: { each: number } }) => r.stock?.each ?? 1;

/** How many are taken each time, or nothing if that is not the same every time */
export const eachOf = (rs: Reminder[]): number | undefined =>
  new Set(rs.map(eachTime)).size === 1 ? eachTime(rs[0]) : undefined;

/** After counting, for all reminders of a medicine: from now on they share one box. Without `each`, every one keeps its own. */
export function recounted(rs: { id: string; stock?: { box?: string; each: number } }[], count: number, each?: number): { id: string; stock: Stock }[] {
  const box = rs.find(r => r.stock?.box)?.stock?.box || crypto.randomUUID(), at = new Date().toISOString(); // once, as in `refilled`
  return rs.map(r => ({ id: r.id, stock: { ...counted(box, count, each ?? eachTime(r)), at } }));
}

/**
 * What to write to take a count back: what every reminder had before it. Nothing at all if somebody has counted since.
 * `before`: the reminders as they were, `written`: what the count changed, `fresh`: those and all of the box as they are now
 */
export function uncounted(before: Reminder[], written: { id: string; stock: Stock }[], fresh: Reminder[]): { id: string; stock?: Stock }[] | undefined {
  const [{ stock: { box, at } }] = written, was = newestOf(before.filter(r => r.stock?.box === box));
  const back: { id: string; stock?: Stock }[] = [];
  for (const { id, stock } of fresh) {
    const old = before.find(r => r.id === id);
    if (written.some(one => one.id === id)) {
      if (stock?.at !== at) return undefined;
      back.push({ id, stock: old?.stock });
    } else if (stock && Date.parse(stock.at) > Date.parse(at)) {
      return undefined;
    } else if (stock && !old) {
      back.push({ id, stock: was && { ...was, each: stock.each } }); // it joined the box since, and took over the count
    }
  }
  return back;
}

/** From the two fields of a form. Without a count, how many are taken each time is only worth keeping if it is not the usual 1 */
export function givenStock(count: string, each: string): { count?: number; each: number } | undefined {
  if (count) return { count: Number(count), each: Number(each) };
  return Number(each) > 0 && Number(each) !== 1 ? { each: Number(each) } : undefined;
}

/**
 * For new reminders, in their order, and for those already there that change with them. A daily medicine joins the one
 * with its title, or the family would be warned far too late. A count is of all of it as it is now, and of several
 * counts the smallest is the safe one. Without a count it takes from the box as it is, or from the one it had before it was
 * removed. `all`: the reminders as they are saved
 */
export function newStocks(
  elderlyId: string,
  added: (Pick<Reminder, 'title' | 'type' | 'repeat'> & { stock?: { count?: number; each: number } })[],
  all: Reminder[],
  today: string,
): { stocks: (Stock | undefined)[]; changed: { id: string; stock: Stock }[] } {
  const stocks = added.map((): Stock | undefined => undefined), changed: { id: string; stock: Stock }[] = [];
  const daily = added.map((r, i) => ({ ...r, i })).filter(r => r.type === 'medication' && r.repeat !== 'once');

  for (const name of new Set(daily.map(nameOf))) {
    const mine = daily.filter(r => nameOf(r) === name), there = medicineOf({ elderlyId, title: name }, all);
    const counts = mine.flatMap(r => r.stock?.count ?? []);
    if (counts.length > 0) {
      const now = recounted([...there, ...mine.map(r => ({ id: '', stock: r.stock }))], Math.min(...counts));
      changed.push(...now.slice(0, there.length));
      mine.forEach((r, n) => { stocks[r.i] = now[there.length + n].stock; });
    } else {
      const box = there.length > 0 ? newestOf(there) : leftBehind({ elderlyId, title: name }, all, today);
      if (box) for (const r of mine) stocks[r.i] = { ...box, each: eachTime(r) };
    }
  }
  return { stocks, changed };
}

/** What the family still has to be warned of. Each level once, and nothing less urgent after it */
export const toWarn = (b: Box): 'low' | 'last' | undefined =>
  b.told === 'last' || b.told === b.level ? undefined : b.level;
