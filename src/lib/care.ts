import { EmergencyAlert, HealthLog, Reminder, UserLocation, UserProfile, UserRole } from '../types';

// ---- Clock -----------------------------------------------------------------
// Reminder times are wall-clock times where the elderly person lives, so every
// device (including family abroad) works out "today" in that time zone.

export interface CareClock {
  date: string; // yyyy-MM-dd
  time: string; // HH:mm
}

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const clocks = new Map<string | undefined, Intl.DateTimeFormat>(); // making one is slow, and a week needs it often

function clockIn(timeZone?: string): Intl.DateTimeFormat {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  };
  try {
    return new Intl.DateTimeFormat('en-GB', { ...options, timeZone });
  } catch {
    return new Intl.DateTimeFormat('en-GB', options); // unknown zone name
  }
}

export function careClock(at: Date, timeZone?: string): CareClock {
  const formatter = clocks.get(timeZone) || clockIn(timeZone);
  clocks.set(timeZone, formatter);
  const p = Object.fromEntries(formatter.formatToParts(at).map(x => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

// ---- Reminders ---------------------------------------------------------------

/** How long a reminder keeps interrupting. Much later than this, a dose may not be safe to take. */
const LATE_MINUTES = 120;

export type ReminderState =
  | 'done'      // marked done for its day
  | 'due'       // its time came within the last two hours and nobody has marked it done
  | 'missed'    // later than that, and still not marked done
  | 'upcoming'  // later today
  | 'scheduled' // one-off on a future day
  | 'skipped'   // daily, but added today after its time: starts tomorrow
  | 'past';     // one-off on an earlier day, or daily and its last day is over

export interface ReminderView extends Reminder {
  state: ReminderState;
  day: string; // the day this state is about; recorded when it is marked done
}

/** Wall-clock minutes, for comparing times within one zone. */
export const minutes = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) / 60_000;

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * 24 * 60 * 60_000).toISOString().slice(0, 10);

/** The first day that something at this time goes off, from now on */
export const firstDay = (time: string, clock: CareClock) => (time >= clock.time ? clock.date : addDays(clock.date, 1));

export function viewReminder(r: Reminder, clock: CareClock, timeZone?: string): ReminderView {
  const today = clock.date;
  const view = (day: string, state: ReminderState): ReminderView => ({ ...r, day, state });
  const lateBy = (day: string) => minutes(today, clock.time) - minutes(day, r.time);

  if (r.repeat === 'once' && r.date) {
    const late = lateBy(r.date);
    if (r.lastCompletedDate) return view(r.date, r.date < today ? 'past' : 'done');
    if (late < 0) return view(r.date, r.date === today ? 'upcoming' : 'scheduled');
    if (late < LATE_MINUTES) return view(r.date, 'due');
    return view(r.date, r.date === today ? 'missed' : 'past');
  }

  // Daily. Reminders saved before daily resets existed only have `status`, which is ignored here.
  const doneFor = (day: string) => (r.lastCompletedDate || '') >= day;
  const addedAfter = (day: string) => {
    if (!r.timestamp) return false;
    const added = careClock(new Date(r.timestamp), timeZone);
    return minutes(added.date, added.time) > minutes(day, r.time);
  };

  const over = (day: string) => !!r.ends && day > r.ends;

  // Saved without a time: stays on the list but never goes off
  if (!/^\d\d:\d\d$/.test(r.time || '')) return view(today, over(today) ? 'past' : doneFor(today) ? 'done' : 'upcoming');

  // Just after midnight, last night's reminder can still be waiting. Marking it done
  // must count for yesterday, or tonight's would never go off.
  const yesterday = addDays(today, -1);
  if (lateBy(yesterday) < LATE_MINUTES && !doneFor(yesterday) && !addedAfter(yesterday) && !over(yesterday)) {
    return view(yesterday, 'due');
  }
  if (over(today)) return view(r.ends!, 'past');

  if (doneFor(today)) return view(today, 'done');
  const late = lateBy(today);
  if (late < 0) return view(today, 'upcoming');
  if (addedAfter(today)) return view(today, 'skipped');
  return view(today, late < LATE_MINUTES ? 'due' : 'missed');
}

/** Reminders worth showing now, in time order, each with its current state. */
export function viewReminders(reminders: Reminder[], clock: CareClock, timeZone?: string): ReminderView[] {
  return reminders
    .filter(r => !r.removedOn)
    .map(r => viewReminder(r, clock, timeZone))
    .filter(r => r.state !== 'past')
    .sort((a, b) => `${a.day} ${a.time || ''}`.localeCompare(`${b.day} ${b.time || ''}`));
}

export const canMarkDone = (r: ReminderView) =>
  r.state === 'upcoming' || r.state === 'due' || r.state === 'missed';

/** The reminders that get the amber card: everything due now, or else the latest one missed. The rest stay quiet in the list. */
export function needsSomeone(views: ReminderView[]): ReminderView[] {
  const due = views.filter(r => r.state === 'due');
  return due.length > 0 ? due : views.filter(r => r.state === 'missed').slice(-1);
}

export function todayProgress(views: ReminderView[]) {
  const count = (...states: ReminderState[]) => views.filter(r => states.includes(r.state)).length;
  return {
    total: count('done', 'due', 'missed', 'upcoming'),
    done: count('done'),
    due: count('due'),
    missed: count('missed'),
  };
}

// ---- Health logs ---------------------------------------------------------------

/** True when the elderly person wrote or said the log themself. */
export function isSelfLog(log: HealthLog): boolean {
  if (log.authorId) return log.authorId === log.elderlyId;
  return !log.summary?.startsWith('Family Member manual log'); // logs from before authorId existed
}

/** What was said or written */
export const words = (log: HealthLog) => String(log.data?.transcript || log.summary || '');

// ---- Location ------------------------------------------------------------------

export interface Point {
  lat: number;
  lng: number;
}

const FRESH_MS = 2 * 60_000; // sharing devices report every 30 seconds

export const isFresh = (updatedAt: string, now: Date) =>
  now.getTime() - new Date(updatedAt).getTime() < FRESH_MS;

export function distanceKm(a: Point, b: Point): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Someone in the family and, if it is known, where they are */
export interface Person {
  uid: string;
  name: string;
  elderly: boolean;
  you: boolean;
  at?: Point & { updatedAt: string };
  live: boolean; // `at` is from the last two minutes
}

/** Everyone in the family: first the people being cared for, last whoever is looking at the screen. */
export function whereEveryoneIs(
  members: UserProfile[], shared: UserLocation[], alerts: EmergencyAlert[], now: Date, me: string,
): Person[] {
  return members.map((m): Person => {
    const [at] = [
      ...shared.filter(l => l.userId === m.uid),
      ...(m.lastLocation ? [m.lastLocation] : []),
      ...alerts.filter(a => a.location && (a.raisedBy || a.elderlyId) === m.uid).map(a => a.location!), // sent with a call for help
    ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return { uid: m.uid, name: m.displayName, elderly: m.role === UserRole.ELDERLY, you: m.uid === me, at, live: !!at && isFresh(at.updatedAt, now) };
  }).sort((a, b) => Number(b.elderly) - Number(a.elderly) || Number(a.you) - Number(b.you));
}

export const mapsLink = (p: Point) => `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}`;

/** The family member nearest to `target`. An old place only counts when nobody's is live. */
export function closestPerson(people: Person[], target?: Person): { person: Person; km: number } | undefined {
  if (!target?.at) return undefined;
  const from = target.at;
  return people
    .filter(p => p.at && !p.elderly && p.uid !== target.uid)
    .map(person => ({ person, km: distanceKm(from, person.at!) }))
    .sort((a, b) => Number(b.person.live) - Number(a.person.live) || a.km - b.km)[0];
}
