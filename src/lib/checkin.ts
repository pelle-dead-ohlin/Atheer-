import type { ReminderView } from './care';

// The daily check-in: Atheer asks how someone is, once more if there is no answer, and then tells the family.

/** How long someone has to answer, each of the two times */
export const ANSWER_MS = 15 * 60_000;

/** What to do now. `asked`: when Atheer asked today, on this device. `told`: the family knows that there was no answer. */
export function nextStep(checkIn: ReminderView | undefined, asked: number[], told: boolean, now: number): 'wait' | 'ask' | 'again' | 'alert' {
  if (!checkIn || checkIn.state === 'done' || told) return 'wait';
  if (asked.length === 0) return checkIn.state === 'due' ? 'ask' : 'wait';
  if (now - asked[asked.length - 1] < ANSWER_MS) return 'wait';
  return asked.length === 1 ? 'again' : 'alert';
}

const SOON_MS = 60_000;

/** Whether Atheer is about to ask, and the server has to be awake for it. On their own device, where the time is theirs. */
export const asksSoon = (checkIn: ReminderView | undefined, asked: number[], told: boolean, now: number): boolean => (asked.length > 0
  ? nextStep(checkIn, asked, told, now + SOON_MS) === 'again'
  : checkIn?.state === 'upcoming' && Date.parse(`${checkIn.day}T${checkIn.time}:00`) - now <= SOON_MS);

/** One line for the family about how someone is, for people who read English and people who read Arabic */
export interface Line {
  en: string;
  ar: string;
}

/** What the AI gets instead of a question, to make it speak first */
export const CUE = `(Nobody has said anything yet. It is time for the daily check-in. Look at the latest notes. Then greet them by name, in a way that fits the time of day, and ask how they are, in one short sentence. If they were unwell or worried in the last days, ask about that.)`;
