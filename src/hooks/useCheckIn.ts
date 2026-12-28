import { useEffect, useState } from 'react';
import { helpTitle } from '../components/EmergencyPanel';
import { addHealthLog, addLine, completeReminder, createAlert, resolveAlert } from '../lib/actions';
import { wakeServer } from '../lib/api';
import { ReminderView } from '../lib/care';
import { asksSoon, Line, nextStep } from '../lib/checkin';
import { useLanguage } from '../lib/language';
import { chime, speak } from '../lib/notify';
import { ring } from '../lib/push';
import { recall, remember } from '../lib/store';
import { WORDS } from '../lib/words';
import { UserProfile } from '../types';

const KEY = 'atheer_check_in';

/** What happened to one check-in on this device. Kept, so that opening Atheer again doesn't start it all over. */
interface Log {
  of: string; // which check-in, on which day and at what time
  asked: number[]; // when
  told: boolean; // the family knows that there was no answer
  there: boolean; // somebody touched the screen, even if they didn't answer
}

function kept(): Log | null {
  try {
    return JSON.parse(recall(KEY) || 'null');
  } catch {
    return null;
  }
}

const failed = (what: string) => (err: unknown) => console.error(`Check-in: could not ${what}:`, err);

/**
 * The daily check-in, on the device of the person being cared for. Atheer asks how they are, asks once more, and
 * tells the family what they said, or that nobody answers.
 */
export function useCheckIn({ profile, members, reminder, now, busy, onAsk, onOver }: {
  profile: UserProfile;
  members: UserProfile[];
  /** Today's check-in. Left out on the family's own devices. */
  reminder?: ReminderView;
  now: Date;
  /** Something is going on that should not be interrupted. That puts a question off, but never the message that nobody answers. */
  busy: boolean;
  /** Time to ask, on screen and out loud */
  onAsk: (usual: string) => void;
  /** The question can go: it was answered with one tap, or by someone else, or not at all */
  onOver: () => void;
}) {
  const { voiceLang } = useLanguage();
  const [answering, setAnswering] = useState(false); // asked, and no answer yet
  const [last, setLast] = useState(kept);
  const of = reminder ? `${reminder.id} ${reminder.day} ${reminder.time}` : ''; // at another time it starts afresh
  const log: Log = last?.of === of ? last : { of, asked: [], told: false, there: false };
  const note = (changes: Partial<Log>) => {
    const next = { ...log, ...changes };
    remember(KEY, JSON.stringify(next));
    setLast(next);
  };

  const name = profile.displayName, me = profile.uid;
  const silence = `silence-${reminder?.id}-${reminder?.day}`; // the alert that nobody answers
  const alarmed = log.told && !log.there;

  const ask = () => {
    note({ asked: [...log.asked, now.getTime()], there: false });
    setAnswering(true);
    chime();
    onAsk(WORDS[voiceLang].checkIn.ask(name, now.getHours()));
  };
  const over = () => { setAnswering(false); onOver(); };

  /** There is an answer, so nobody has to worry */
  const answered = () => {
    setAnswering(false);
    completeReminder(profile, reminder!).catch(failed('mark it as done'));
    if (alarmed) resolveAlert(profile, silence).catch(failed('clear the alert'));
  };
  /** One line for everyone, on their screens and phones. If they were alerted before, it takes the place of that alert. */
  const tell = (logId: string, line: Line, alerted = false) => {
    addLine(profile.familyId, logId, line).catch(failed('save the line for the family'));
    if (!alerted) ring(members, me, w => ({ title: w.checkIn.from(name), body: line[w.lang] }), { tag: alarmed ? `alert-${silence}` : 'check-in' });
  };
  /** For what they didn't say in their own words */
  const report = (said: string, text: 'isFine' | 'quiet') =>
    addHealthLog(profile, me, said)
      .then(entry => tell(entry.id, { en: WORDS.en.checkIn[text](name), ar: WORDS.ar.checkIn[text](name) }))
      .catch(failed('tell the family'));

  const nobodyAnswers = () => {
    note({ told: true });
    if (log.there) {
      // Someone is at the screen and doesn't want to talk: good to know, and no reason for an alarm
      answered();
      report('', 'quiet');
      return over();
    }
    createAlert(profile, 'unresponsive', me, '', silence).saved.catch(failed('alert the family'));
    ring(members, me, w => ({ title: helpTitle(w, { type: 'unresponsive', raisedBy: me, elderlyId: me }, [profile]), body: w.helpAnswer }), { tag: `alert-${silence}`, urgent: true });
  };

  useEffect(() => {
    const step = nextStep(reminder, log.asked, log.told, now.getTime());
    if (asksSoon(reminder, log.asked, log.told, now.getTime())) wakeServer();
    if (step === 'alert') nobodyAnswers();
    else if (step !== 'wait' && !busy) ask();
  }, [now, busy, of, reminder?.state]);

  // Marked on another device or by a family member who spoke to them, or switched off
  useEffect(() => { if (answering && (!reminder || reminder.state === 'done')) over(); }, [reminder?.state]);

  return {
    answering,
    /** The family has been alerted that there is no answer */
    alarmed,
    /** Asks right now, because they tapped it in their schedule */
    ask,
    fine: () => {
      answered();
      report(WORDS[voiceLang].checkIn.fine, 'isFine');
      onOver();
      speak(WORDS[voiceLang].checkIn.thanks);
    },
    touched: () => { if (reminder && !log.there) note({ there: true }); },
    /** Closed without an answer. Atheer comes back to it. */
    later: () => { note({ there: true }); setAnswering(false); },
    /** What a conversation with Atheer does with the answer */
    answer: answering ? { answered, tell: (saved: { id: string }, line: Line, alerted: boolean) => tell(saved.id, line, alerted) } : undefined,
  };
}
