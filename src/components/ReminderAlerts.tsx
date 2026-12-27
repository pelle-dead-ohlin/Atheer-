import { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { ReminderView } from '../lib/care';
import { chime, showNotification, speak } from '../lib/notify';

const SNOOZE_MS = 10 * 60_000;
const REPEAT_MS = 5 * 60_000;

interface ReminderAlertsProps {
  reminders: ReminderView[];
  now: Date;
  onDone: (r: ReminderView) => Promise<void>;
  onHelp: () => void;
}

/** Interrupts the elderly person when a reminder is due, until it is done or snoozed. */
export default function ReminderAlerts({ reminders, now, onDone, onHelp }: ReminderAlertsProps) {
  const [snoozedUntil, setSnoozedUntil] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const announcedAt = useRef<Record<string, number>>({});

  const due = reminders.filter(r => r.state === 'due' && (snoozedUntil[r.id] || 0) <= now.getTime());

  useEffect(() => {
    const dueIds = new Set(due.map(r => r.id));
    for (const id of Object.keys(announcedAt.current)) {
      if (!dueIds.has(id)) delete announcedAt.current[id];
    }
    const toAnnounce = due.filter(r => now.getTime() - (announcedAt.current[r.id] || 0) >= REPEAT_MS);
    if (toAnnounce.length === 0) return;

    chime();
    for (const r of toAnnounce) {
      announcedAt.current[r.id] = now.getTime();
      if (r.voiceNotice !== false) speak(r.title);
      showNotification(`Atheer: ${r.title}`, `Reminder for ${r.time}`, `reminder-${r.id}`);
    }
  }, [due.map(r => r.id).join(), now]);

  const current = due[0];
  if (!current) return null;

  const done = async () => {
    setSaving(true);
    try {
      await onDone(current);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="alertdialog" aria-labelledby="reminder-title" className="fixed inset-0 z-[110] bg-editorial-ink/60 backdrop-blur-sm flex items-center justify-center p-6">
      <div className="bg-white rounded-[40px] p-6 sm:p-10 max-h-full overflow-y-auto w-full max-w-md shadow-2xl text-center">
        <Bell className="w-14 h-14 text-editorial-highlight mx-auto mb-6" />
        <p className="text-xl text-gray-500 mb-2">{current.time}</p>
        <h3 id="reminder-title" dir="auto" className="text-4xl font-serif italic mb-10 break-words">{current.title}</h3>
        <button onClick={done} disabled={saving} className="w-full py-6 bg-editorial-accent text-white rounded-full font-bold text-xl mb-4 disabled:opacity-50">
          Done / تم
        </button>
        <button
          onClick={() => setSnoozedUntil(s => ({ ...s, [current.id]: Date.now() + SNOOZE_MS }))}
          className="w-full py-5 rounded-full border-2 border-editorial-accent/30 font-bold text-lg"
        >
          Remind me in 10 minutes / ذكرني بعد ١٠ دقائق
        </button>
        {due.length > 1 && <p className="mt-6 text-sm text-gray-500">{due.length - 1} more waiting</p>}
        {/* This covers the main help button, so it needs its own */}
        <button onClick={onHelp} className="mt-10 w-full py-4 rounded-full border-2 border-red-600 text-red-700 font-bold">
          I need help / أحتاج مساعدة
        </button>
      </div>
    </div>
  );
}
