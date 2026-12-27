import { useEffect, useRef, useState } from 'react';
import { ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { chime, showNotification, speak } from '../lib/notify';

const SNOOZE_MS = 10 * 60_000;
const REPEAT_MS = 5 * 60_000;

/**
 * Sounds, speaks and shows a notification when a reminder is due, and again every
 * five minutes until it is done or put off for ten.
 */
export function useReminderAlarm(reminders: ReminderView[], now: Date) {
  const { w } = useLanguage();
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const [rangAt, setRangAt] = useState(0);
  const announcedAt = useRef<Record<string, number>>({});

  const due = reminders.filter(r => r.state === 'due');
  const ringing = due.filter(r => (snoozedUntil[r.id] || 0) <= now.getTime());

  useEffect(() => {
    const ids = new Set(ringing.map(r => r.id));
    for (const id of Object.keys(announcedAt.current)) {
      if (!ids.has(id)) delete announcedAt.current[id];
    }
    const toAnnounce = ringing.filter(r => now.getTime() - (announcedAt.current[r.id] || 0) >= REPEAT_MS);
    if (toAnnounce.length === 0) return;

    chime();
    for (const r of toAnnounce) {
      announcedAt.current[r.id] = now.getTime();
      if (r.voiceNotice !== false) speak(r.title);
      showNotification(`${w.app}: ${r.title}`, w.reminderAt(r.time), `reminder-${r.id}`);
    }
    setRangAt(Date.now());
  }, [ringing.map(r => r.id).join(), now]);

  return {
    ringing,
    /** When it last made a sound */
    rangAt,
    /** When the ones that were put off come back, if all of them were */
    backAt: due.length > 0 && ringing.length === 0 ? new Date(Math.min(...due.map(r => snoozedUntil[r.id]))) : undefined,
    /** Puts off everything that is waiting now */
    snooze: () => setSnoozedUntil(s => ({ ...s, ...Object.fromEntries(ringing.map(r => [r.id, Date.now() + SNOOZE_MS])) })),
  };
}
