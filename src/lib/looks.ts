import { HealthLog, UserProfile, UserRole } from '../types';
import { careClock, isSelfLog, ReminderView, words } from './care';

// What the AI gets when it asks to look at something, and nothing more. No ids of people, no places, no addresses of
// phones, and nobody's name unless it asked who is in the family. src/components/Privacy.tsx tells the family about it.

export const schedule = (reminders: ReminderView[]) => ({
  reminders: reminders.slice(0, 40).map(({ id, title, type, time, date, state, asks }) =>
    ({ id, title, kind: type, time, ...(date ? { date } : {}), state, ...(asks ? { atheer_asks: true } : {}) })),
});

/** With times as they are where the person being cared for lives */
export const notes = (logs: HealthLog[], timeZone?: string) => ({
  notes: logs.slice(0, 10).map(log => {
    const { date, time } = careClock(new Date(log.timestamp), timeZone);
    return { when: `${date} ${time}`, by: isSelfLog(log) ? 'the person being cared for' : 'the family', text: words(log).slice(0, 300) };
  }),
});

export const family = (members: UserProfile[]) => ({
  people: members.map(m => ({ name: m.displayName, being_cared_for: m.role === UserRole.ELDERLY })),
});
