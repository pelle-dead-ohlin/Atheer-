import { AlertType, EmergencyAlert, HealthLog, UserProfile, UserRole } from '../types';
import { careClock, isSelfLog, ReminderView, words } from './care';
import type { Week } from './doses';
import type { Box } from './stock';

// What the AI gets when it asks to look at something, and nothing more. No ids of people, no places, no addresses of
// phones, and nobody's name unless it asked who is in the family. src/components/Privacy.tsx tells the family about it.

const weekday = new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' });
/** "Monday 2026-12-21", because models are bad at working out which day that was */
const named = (day: string) => `${weekday.format(new Date(`${day}T00:00:00Z`))} ${day}`;
/** The day and the time it was where the person being cared for lives */
const there = (iso: string, timeZone?: string) => {
  const { date, time } = careClock(new Date(iso), timeZone);
  return `${named(date)} ${time}`;
};

/**
 * Reminders that share a box all show the same tablets. That someone will buy more, but not who. "about" is in the names,
 * because the server can have older instructions than this page
 */
export const schedule = (reminders: ReminderView[], boxes: Box[] = []) => ({
  reminders: reminders.slice(0, 40).map(({ id, title, type, time, date, ends, state, asks }) => {
    const box = boxes.find(b => b.ids.includes(id));
    return {
      id, title, kind: type, time, ...(date ? { date } : {}), ...(ends ? { last_day: ends } : {}), state, ...(asks ? { atheer_asks: true } : {}),
      ...(box ? { about_tablets_left: box.left, about_days_left: box.days } : {}), ...(box?.taker ? { someone_will_buy: true } : {}),
    };
  }),
});

export const notes = (logs: HealthLog[], timeZone?: string, most = 10) => ({
  notes: logs.slice(0, most).map(log => (
    { when: there(log.timestamp, timeZone), by: isSelfLog(log) ? 'the person being cared for' : 'the family', text: words(log).slice(0, 300) }
  )),
});

const inAll = ({ planned, taken, late }: { planned: number; taken: number; late: number }) => ({ planned, marked: taken, marked_late: late });

export const week = (now: Week, before: Week) => ({
  from: named(now.days[0]), to: named(now.days[6]),
  in_all: inAll(now),
  ...(before.planned ? { the_week_before: inAll(before) } : {}),
  medicines: now.medicines.map(m => ({
    title: m.title, time: m.time, ...inAll(m),
    not_marked_on: now.days.filter((_, i) => m.days[i] === 'missed').map(named),
    ...(m.usual ? { usually_marked_at: m.usual } : {}),
    ...(m.removed ? { no_longer_in_the_schedule: true } : {}),
  })),
  ...(now.checkIns ? { check_ins: now.checkIns } : {}),
});

const CALLS: Record<AlertType, string> = {
  manual_sos: 'asked for help with the button', emergency_services: 'asked for help with the button',
  voice_emergency: 'said something that sounded like an emergency', fall: 'fell',
  missed_medication: 'missed a medicine', unresponsive: 'did not answer the check-in',
};
/** Without the place, which goes with every call for help */
export const calls = (alerts: EmergencyAlert[], timeZone?: string) => alerts.slice(0, 20).map(a => ({
  when: there(a.timestamp, timeZone),
  what: a.raisedBy && a.raisedBy !== a.elderlyId ? 'a family member asked for help' : CALLS[a.type] || 'asked for help',
  ...(a.said ? { said: a.said.slice(0, 300) } : {}),
}));

export const family = (members: UserProfile[]) => ({
  people: members.map(m => ({ name: m.displayName, being_cared_for: m.role === UserRole.ELDERLY })),
});
