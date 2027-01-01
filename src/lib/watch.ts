import { CareClock, ReminderView, careClock, minutes, viewReminders } from './care';
import { lastMark } from './doses';
import { Box, boxesOf, toWarn } from './stock';
import { Mark, Reminder, Taker, UserProfile, UserRole } from '../types';

// Which medicines nobody has marked, and who in the family still has to be told. It says "not marked": nobody knows
// whether it was taken.

export const TELL_AFTER = 60; // minutes

/** Medicines that nobody has marked an hour after their time, for one person */
export function overdue(views: ReminderView[], clock: CareClock): ReminderView[] {
  const now = minutes(clock.date, clock.time);
  // From `r.day`, not from today: just after midnight it can still be last night's
  return views.filter(r => r.type === 'medication' && (r.state === 'due' || r.state === 'missed') && now - minutes(r.day, r.time) >= TELL_AFTER);
}

/** Who said they will check on them about this dose, not about an earlier one */
export const checkerOf = (r: ReminderView): Taker | undefined => (r.watch?.day === r.day ? r.watch.taker : undefined);

export interface Missed {
  elder: UserProfile;
  time: string;
  day: string;
  reminders: ReminderView[];
}

const told = (r: Reminder, day: string) => r.watch?.day === day && !!r.watch.told;

/** One person's reminders, where they live */
function viewsOf(elder: UserProfile, all: Reminder[], now: Date): { views: ReminderView[]; clock: CareClock } {
  const zone = elder.preferences?.timeZone;
  const clock = careClock(now, zone);
  return { views: viewReminders(all.filter(r => r.elderlyId === elder.uid), clock, zone), clock };
}

function overdueFor(elder: UserProfile, all: Reminder[], now: Date): ReminderView[] {
  const { views, clock } = viewsOf(elder, all, now);
  return overdue(views, clock);
}

export interface Need {
  elder: UserProfile;
  missed: ReminderView[];
  low: Box[];
}

/** Which of `elders` have an overdue medicine or a box that runs low, each in their own time zone */
export const inNeed = (all: Reminder[], elders: UserProfile[], now: Date): Need[] => elders.map((elder): Need => {
  const { views, clock } = viewsOf(elder, all, now);
  return { elder, missed: overdue(views, clock), low: boxesOf(all.filter(r => r.elderlyId === elder.uid), clock.date).filter(b => b.level) };
}).filter(n => n.missed.length > 0 || n.low.length > 0);

/** Those of one day and time are one message */
function together(elder: UserProfile, views: ReminderView[]): Missed[] {
  const messages = new Map<string, Missed>(); // the views come in order of day and time
  for (const r of views) {
    const key = `${r.day} ${r.time}`;
    const one = messages.get(key) || { elder, time: r.time, day: r.day, reminders: [] };
    one.reminders.push(r);
    messages.set(key, one);
  }
  return [...messages.values()];
}

/** For everyone in `elders`, in their own time zone. Those due together are one message. */
export function toTell(all: Reminder[], elders: UserProfile[], now: Date): Missed[] {
  return elders.flatMap(elder => together(elder, overdueFor(elder, all, now).filter(r => !told(r, r.day))));
}

/**
 * What this device can claim and send. Nothing while it knows of nobody to send it to: the members can come after the
 * reminders, and what is claimed is never told again.
 */
export function toClaim(all: Reminder[], elders: UserProfile[], members: UserProfile[], now: Date): { missed: Missed[]; low: Box[] } {
  if (members.every(m => m.role === UserRole.ELDERLY)) return { missed: [], low: [] };
  return {
    missed: toTell(all, elders, now),
    low: elders.flatMap(elder => boxesOf(all.filter(r => r.elderlyId === elder.uid), careClock(now, elder.preferences?.timeZone).date).filter(toWarn)),
  };
}

/** Whether this still has to be told, with the reminder as the database has it now. At another time it is another message. */
export const stillOpen = (fresh: Reminder, day: string, time: string): boolean =>
  fresh.time === time && !told(fresh, day) && (fresh.lastCompletedDate || '') < day && !fresh.removedOn;

/** `r` has just been marked. Whether the family was told about it, and nothing else of that message is still unmarked. */
export const settled = (r: ReminderView, all: Reminder[], elder: UserProfile, now: Date): boolean =>
  told(r, r.day) && !overdueFor(elder, all, now).some(other => other.id !== r.id && other.day === r.day && other.time === r.time);

/** What is still missed of a message that the family got */
const stillMissed = ({ elder, day, time }: Pick<Missed, 'elder' | 'day' | 'time'>, all: Reminder[], now: Date): ReminderView[] =>
  overdueFor(elder, all, now).filter(r => r.day === day && r.time === time && told(r, day));

/**
 * The mark of `r` for its day has just been taken back. All that is missed of its message again, or nothing if the
 * family was not told about `r` or it is no longer overdue. `all` can still have the mark.
 */
export function reopened(r: { id: string; day: string }, all: Reminder[], elder: UserProfile, now: Date): ReminderView[] {
  const fresh = all.map(one => (one.id === r.id ? { ...one, lastCompletedDate: lastMark(one, r.day)?.day } : one));
  const time = fresh.find(one => one.id === r.id)?.time;
  const missed = time ? stillMissed({ elder, day: r.day, time }, fresh, now) : [];
  return missed.some(one => one.id === r.id) ? missed : [];
}

/** The same on a device that showed the message, whoever took the mark back. Only what it showed: the rest is not news here */
export const openAgain = (shown: Missed, all: Reminder[], now: Date): ReminderView[] =>
  stillMissed(shown, all, now).filter(r => shown.reminders.some(one => one.id === r.id));

/**
 * What becomes of a message that a device showed: the last of its medicines to be marked takes its place, once none is
 * left. 'removed' if all of them were taken out of the schedule. Nothing while one is still open.
 */
export function answer(shown: Missed, all: Reminder[]): { title: string; mark: Mark } | 'removed' | undefined {
  const ids = shown.reminders.map(r => r.id);
  const left = all.filter(r => ids.includes(r.id) && !r.removedOn).map(r => ({ title: r.title, mark: r.history?.[shown.day] }));
  if (left.length === 0) return 'removed';
  if (left.some(r => !r.mark)) return undefined;
  return (left as { title: string; mark: Mark }[]).sort((a, b) => Date.parse(b.mark.at) - Date.parse(a.mark.at))[0];
}

const doseKey = (id: string, day: string) => `${id} ${day}`;
const boxKey = (box: string, at: string, level: string) => `${box} ${at} ${level}`; // after a new count it can run low again

/** Everything the family has been told, for a device to remember what it has seen */
export const toldSoFar = (all: Reminder[]): string[] => all.flatMap(r => [
  ...(r.watch?.told ? [doseKey(r.id, r.watch.day)] : []),
  ...(r.stock?.told ? [boxKey(r.stock.box, r.stock.at, r.stock.told)] : []),
]);

const NEWS_MS = 2 * 60_000;
/** Or a device that slept would show in the evening what the phones got at noon. With a clock that is behind it can be in the future. */
const justTold = (at: string | undefined, now: Date) => now.getTime() - Date.parse(at || '') < NEWS_MS;

/** What the family was told just now that this device has not seen, whichever device told it. Not what was marked since. */
export function news(seen: Set<string>, all: Reminder[], elders: UserProfile[], now: Date): { missed: Missed[]; low: Box[] } {
  const each = elders.map(elder => ({ elder, ...viewsOf(elder, all, now) }));
  return {
    // Not `overdue`: the clock of the device that told it can be a little ahead of this one
    missed: each.flatMap(({ elder, views }) => together(elder, views.filter(r =>
      (r.state === 'due' || r.state === 'missed') && told(r, r.day) && justTold(r.watch!.told, now) && !seen.has(doseKey(r.id, r.day))))),
    low: each.flatMap(({ elder, clock }) => boxesOf(all.filter(r => r.elderlyId === elder.uid), clock.date)
      .filter(b => b.told && justTold(b.toldAt, now) && !seen.has(boxKey(b.box, b.at, b.told)))),
  };
}
