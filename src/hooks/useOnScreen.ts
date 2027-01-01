import { useEffect, useState } from 'react';
import { onScreen } from '../lib/shown';
import { Reminder } from '../types';

/**
 * For a save after which Atheer may go straight on: it resolves once a render with it is on the screen, so that whatever
 * is worked out from `reminders` is up to date too. See lib/shown.ts.
 */
export function useOnScreen(reminders: Reminder[]) {
  const [screen] = useState(onScreen);
  useEffect(() => { screen.show(reminders); }, [reminders]);
  useEffect(() => screen.close, []);
  return screen.after;
}
