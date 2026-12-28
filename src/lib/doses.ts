import type { Mark, Reminder } from '../types';
import { addDays, careClock, minutes } from './care';

// What is known about the days that have passed: which medicines were marked in time, which late, and which not at
// all. Atheer only knows what was marked. Whether it was really swallowed, nobody can tell from this.

const LATE_AFTER = 30; // minutes
const DAY = 24 * 60;

export type DoseState =
  | 'taken'
  | 'late'   // marked by themselves, more than half an hour after its time
  | 'missed' // not marked
  | 'none';  // not for that day

/** One medicine in the days of a week */
export interface Medicine {
  id: string;
  title: string;
  time: string;
  removed: boolean; // no longer in the schedule
  days: DoseState[];
  at: (string | undefined)[]; // HH:mm on each day, if they marked it themselves
  planned: number;
  taken: number; // with the late ones
  late: number;
  usual?: string; // HH:mm, around when they mark it themselves
}

export interface Week {
  days: string[]; // yyyy-MM-dd, the oldest first
  medicines: Medicine[]; // in the order of the day
  planned: number;
  taken: number;
  late: number;
  checkIns?: { planned: number; answered: number };
}

const time = (at: number) => [Math.floor(at / 60) % 24, Math.round(at % 60)].map(n => String(n).padStart(2, '0')).join(':');
const middle = (numbers: number[]) => {
  const sorted = [...numbers].sort((a, b) => a - b), half = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/** Minutes after midnight of the day it was for, which can be more than a day has */
function markedAt(day: string, mark: Mark, zone?: string): number {
  const { date, time } = careClock(new Date(mark.at), zone);
  return minutes(date, time) - minutes(day, '00:00');
}
const plannedAt = (mark: Mark) => minutes('1970-01-01', mark.time); // not a number if it has no time

function stateOn(day: string, r: Reminder, zone?: string): DoseState {
  const mark = r.history?.[day];
  if (mark) return mark.own && markedAt(day, mark, zone) - plannedAt(mark) > LATE_AFTER ? 'late' : 'taken';

  // Reminders from before there was a history start with the first time they were marked
  const starts = r.starts || Object.keys(r.history || {}).sort()[0];
  const planned = starts && day >= starts && (r.repeat !== 'once' || day === r.date) && (!r.removedOn || day < r.removedOn) && (!r.ends || day <= r.ends);
  return planned ? 'missed' : 'none';
}

/** The seven days before `today`, which is not over yet */
export function weekOf(reminders: Reminder[], today: string, zone?: string): Week {
  const days = [7, 6, 5, 4, 3, 2, 1].map(ago => addDays(today, -ago));
  const count = (states: DoseState[]) => {
    const how = (...wanted: DoseState[]) => states.filter(s => wanted.includes(s)).length;
    return { planned: how('taken', 'late', 'missed'), taken: how('taken', 'late'), late: how('late') };
  };

  const medicines = reminders.filter(r => r.type === 'medication').map((r): Medicine => {
    const states = days.map(day => stateOn(day, r, zone));
    const at = days.map(day => (r.history?.[day]?.own ? markedAt(day, r.history[day], zone) : undefined)), own = at.filter(one => one !== undefined);
    return {
      id: r.id, title: r.title, time: r.time, removed: !!r.removedOn, days: states, ...count(states),
      at: at.map(one => (one === undefined ? undefined : time(one))), usual: own.length > 2 ? time(middle(own)) : undefined,
    };
  }).filter(m => m.planned > 0).sort((a, b) => `${a.time} ${a.title}`.localeCompare(`${b.time} ${b.title}`));

  const checkIns = count(reminders.filter(r => r.asks).flatMap(r => days.map(day => stateOn(day, r, zone))));
  return {
    days, medicines, ...count(medicines.flatMap(m => m.days)),
    ...(checkIns.planned ? { checkIns: { planned: checkIns.planned, answered: checkIns.taken } } : {}),
  };
}

/** The latest mark before the one for `day`, which is taken back */
export function lastMark(r: Reminder, day: string): { day: string; mark: Mark } | undefined {
  const last = Object.keys(r.history || {}).filter(one => one !== day).sort().at(-1);
  return last ? { day: last, mark: r.history![last] } : undefined;
}

// ---- A better time ----------------------------------------------------------------------------

const LOOK_BACK = 14; // days
const ENOUGH = 5; // doses to go by
const OFTEN = 4; // of them late, and more than half
const STEP = 15; // minutes
const QUIET_DAYS = 30; // after someone has decided against it

/** For a medicine that is often late: the time at which they really take it. The family decides, never Atheer. */
export function betterTime(r: Reminder, today: string, zone?: string): string | undefined {
  if (r.type !== 'medication' || r.repeat === 'once' || r.removedOn || (r.ends && r.ends < today)) return undefined;
  if (r.keptOn && r.keptOn > addDays(today, -QUIET_DAYS)) return undefined;

  const own = Object.entries(r.history || {}).filter(([day, mark]) => day >= addDays(today, -LOOK_BACK) && mark.own && mark.time && mark.time === r.time);
  const late = own.filter(([day, mark]) => markedAt(day, mark, zone) - plannedAt(mark) > LATE_AFTER);
  if (own.length < ENOUGH || late.length < OFTEN || late.length * 2 <= own.length) return undefined;

  const at = Math.round(middle(own.map(([day, mark]) => markedAt(day, mark, zone))) / STEP) * STEP;
  return at < DAY ? time(at) : undefined;
}

// ---- The summary ---------------------------------------------------------------------------------

/** Once there has been a whole week, and then every seven days. `latest` is the last day of the summary before. */
export const summaryDue = (week: Week, latest?: string) =>
  (week.medicines.some(m => m.days[0] !== 'none') || week.checkIns?.planned === 7) && (!latest || latest <= addDays(week.days[6], -7));
