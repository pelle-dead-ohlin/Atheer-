import type { Reminder } from '../types';

// A save through a transaction is there before this device's own reminders show it, because those come from the server
// a moment later. Whatever Atheer does next in the same breath would work with the old ones: "No, not 30, 20" added 20
// to the 34 that had just been taken back.

/** What the database has on one reminder after a save, and what it had before */
export interface Wrote {
  id: string;
  field: 'stock' | 'watch';
  was: unknown;
  is: unknown;
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])] as never[];
  return keys.every(key => same(a[key], b[key]));
};

/** Whether `now` shows what was written, or what came after it. `before`: what this device showed when the save began */
export const caughtUp = (now: Reminder[], before: Reminder[], wrote: Wrote[]): boolean => wrote.every(({ id, field, was, is }) => {
  const one = now.find(r => r.id === id);
  if (!one || same(one[field], is)) return true;
  return !same(one[field], was) && !same(one[field], before.find(r => r.id === id)?.[field]);
});

/** How it fails when it was saved but this device does not show it */
export const NOT_SHOWN = 'Saved, but not on this screen yet';
const LONGEST_MS = 8000; // whoever asked has stopped waiting by then

/** What is on this screen, for saves that have to wait for it */
export function onScreen() {
  let now: Reminder[] = [], open = true;
  const waiting = new Set<() => void>();
  const look = () => { for (const one of [...waiting]) one(); };
  return {
    show: (reminders: Reminder[]) => { now = reminders; open = true; look(); },
    /** Nothing will be shown any more */
    close: () => { open = false; look(); },
    /** Saves, and waits until that is on the screen */
    after: async <T extends { wrote: Wrote[] }>(save: () => Promise<T>): Promise<T> => {
      const before = now, saved = await save();
      await new Promise<void>((resolve, reject) => {
        const end = (shown: boolean) => {
          clearTimeout(timer);
          waiting.delete(check);
          if (shown) resolve();
          else reject(new Error(NOT_SHOWN));
        };
        const check = () => {
          if (!open) end(false);
          else if (caughtUp(now, before, saved.wrote)) end(true);
        };
        const timer = setTimeout(end, LONGEST_MS, false);
        waiting.add(check);
        check();
      });
      return saved;
    },
  };
}
