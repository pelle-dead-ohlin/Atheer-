import { useEffect, useRef, useState } from 'react';
import { callsSince, saveSummary } from '../lib/actions';
import { postAsUser } from '../lib/api';
import { addDays, careClock } from '../lib/care';
import { betterTime, summaryDue, weekOf } from '../lib/doses';
import * as looks from '../lib/looks';
import { EmergencyAlert, HealthLog, Reminder, Summary, UserProfile } from '../types';

const MOST_NOTES = 40;

/**
 * The seven days before today: what was marked, what was said, and what Atheer wrote about it. It writes by itself
 * once a week, on the first family member's device that is open then.
 */
export function useWeek({ profile, elderlyId, reminders, logs, loaded, today, zone }: {
  profile: UserProfile;
  /** Whose week it is. Nobody's, on their own device. */
  elderlyId?: string;
  /** All of theirs, with the ones that were removed */
  reminders: Reminder[];
  /** All of theirs, with the summaries */
  logs: HealthLog[];
  loaded: boolean;
  today: string;
  zone?: string;
}) {
  const week = weekOf(reminders, today, zone), from = week.days[0], to = week.days[6];
  const notes = logs.filter(l => l.type !== 'weekly' && week.days.includes(careClock(new Date(l.timestamp), zone).date)).slice(0, MOST_NOTES);
  const [summary] = logs.flatMap(l => l.data?.week || []).sort((a, b) => b.to.localeCompare(a.to));

  const key = `${elderlyId} ${to}`;
  const [calls, setCalls] = useState<{ key: string; all: EmergencyAlert[] }>();
  const [writing, setWriting] = useState<{ key: string; failed: boolean }>();

  const loadCalls = async () => {
    const found = await callsSince(profile.familyId, elderlyId!, new Date(`${addDays(from, -1)}T00:00:00Z`)); // it was that day somewhere
    const all = found.filter(a => week.days.includes(careClock(new Date(a.timestamp), zone).date));
    setCalls({ key, all });
    return all;
  };
  const write = async () => {
    setWriting({ key, failed: false });
    try {
      const texts = await postAsUser<Pick<Summary, 'family' | 'doctor'>>('/api/gemini/week', {
        week: looks.week(week, weekOf(reminders, from, zone)),
        ...looks.notes(notes, zone, MOST_NOTES),
        calls: looks.calls(await loadCalls(), zone),
      });
      await saveSummary(profile, elderlyId!, { from, to, family: texts.family, doctor: texts.doctor });
      setWriting(undefined);
    } catch (err) {
      console.error('Could not write the summary of the week:', err);
      setWriting({ key, failed: true });
    }
  };

  const tried = useRef(''); // once: if it didn't work, there is a button
  const due = loaded && !!elderlyId && summaryDue(week, summary?.to);
  useEffect(() => {
    if (!due || tried.current === key) return;
    tried.current = key;
    write();
  }, [due, key]);

  return {
    week, notes, summary, write,
    /** Of these seven days */
    calls: calls?.key === key ? calls.all : [],
    loadCalls,
    state: writing?.key !== key ? 'ready' as const : writing.failed ? 'failed' as const : 'writing' as const,
    /** Medicines that are often late, with the time at which they are really taken */
    better: reminders.flatMap(reminder => {
      const time = betterTime(reminder, today, zone);
      return time ? [{ reminder, time }] : [];
    }),
  };
}

export type WeekView = ReturnType<typeof useWeek>;
