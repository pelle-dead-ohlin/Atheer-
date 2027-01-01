import type { NewReminder } from './actions';
import { addDays } from './care';
import { givenStock } from './stock';

// A photo of a medicine box or a prescription becomes a few drafts. Reading can go wrong, so a family member checks
// every line first, and what is not for every day never turns into a reminder for every day.

/** One medicine as it was read (server/medicine.ts) */
export interface ReadMedicine {
  name: string;
  dose: string;
  label: string;
  how_often: 'every_day' | 'some_days' | 'when_needed' | 'not_printed';
  times: string[];
  times_printed: boolean;
  days: number;
  pack?: number; // tablets in the box, 0 if that is not printed. Missing from an older server
}

export interface Draft {
  id: string;
  title: string;
  label: string; // the instructions as they are printed, to compare with
  howOften: ReadMedicine['how_often'];
  times: string[];
  timesPrinted: boolean;
  ends: string; // yyyy-MM-dd, the last day, or empty if it goes on
  count: string; // tablets there are now, or empty if nobody knows
  each: string; // taken each time
  on: boolean; // to be added
}

const MOST = 20, MOST_DAYS = 365, MOST_TABLETS = 1000;
const HOW_OFTEN: ReadMedicine['how_often'][] = ['every_day', 'some_days', 'when_needed', 'not_printed'];

const text = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '');
const real = (times: unknown[]) => [...new Set(times.filter((t): t is string => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t))))].sort();

export function draftsFrom(medicines: ReadMedicine[], today: string): Draft[] {
  if (!Array.isArray(medicines)) return [];
  return medicines.slice(0, MOST).flatMap((m, i): Draft[] => {
    const name = text(m?.name, 200);
    if (!name) return [];
    const howOften = HOW_OFTEN.includes(m.how_often) ? m.how_often : 'not_printed';
    // The model may turn "twice a day" into two times, but not make up how often something is taken
    const times = howOften === 'every_day' && Array.isArray(m.times) ? real(m.times) : [];
    const days = Number.isInteger(m.days) && m.days > 0 && m.days <= MOST_DAYS ? m.days : 0;
    const count = Number.isInteger(m.pack) && m.pack! > 0 && m.pack! <= MOST_TABLETS ? String(m.pack) : '';
    return [{
      id: String(i), title: [name, text(m.dose, 100)].filter(Boolean).join(', ').slice(0, 200), label: text(m.label, 300),
      howOften, times, timesPrinted: m.times_printed === true, ends: days ? addDays(today, days - 1) : '',
      count, each: '1', on: times.length > 0,
    }];
  });
}

/** Whether Atheer can remind of it. It only knows every day, or once. */
export const canRemind = (d: Draft) => d.howOften === 'every_day' || d.howOften === 'not_printed';

export const remindersOf = (drafts: Draft[]): NewReminder[] => drafts
  .filter(d => d.on && canRemind(d) && d.title.trim())
  .flatMap(d => {
    const stock = givenStock(d.count, d.each);
    return real(d.times).map((time): NewReminder => (
      { title: d.title.trim(), time, type: 'medication', repeat: 'daily', ...(d.ends ? { ends: d.ends } : {}), ...(stock ? { stock } : {}) }
    ));
  });
