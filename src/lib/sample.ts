import type { EmergencyAlert, HealthLog, Mark, Message, Reminder, VoiceInteraction } from '../types';
import { addDays, careClock, deviceTimeZone } from './care';
import type { Line } from './checkin';

// The sample family: Fatima, her daughter Sara and her son Omar. Nobody of them exists. Two weeks of their days, up to
// this minute, so that everything Atheer does has something to show. In English, whatever the screen is in.

type New<T> = Omit<T, 'id'>;
export interface SampleIds { sara: string; omar: string; fatima: string }
export const SAMPLE_NAMES: Record<keyof SampleIds, string> = { sara: 'Sara', omar: 'Omar', fatima: 'Fatima' };

const DAYS = 14;

/** What she answered to the daily check-in, by how many days ago. Not the day she did not feel like it. */
const ANSWERS: Record<number, [said: string, line: Line]> = {
  0: ['I slept well, and my knee feels almost normal', { en: 'Slept well, and the knee feels almost normal.', ar: 'نوم جيد، والركبة شبه طبيعية.' }],
  1: ['Much better. I walked to the end of the garden and back', { en: 'Much better. Walked to the end of the garden and back.', ar: 'أفضل بكثير. مشي إلى آخر الحديقة والعودة.' }],
  2: ['A little tired, but the knee is better', { en: 'A little tired, but the knee is better.', ar: 'تعب بسيط، لكن الركبة أفضل.' }],
  3: ['I slept badly again, maybe four hours', { en: 'Slept badly again, about four hours.', ar: 'نوم متقطع مرة أخرى، حوالي أربع ساعات.' }],
  4: ['My knee hurts on the stairs and I hardly slept', { en: 'The knee hurts on the stairs, and hardly any sleep.', ar: 'ألم في الركبة على الدرج، ونوم قليل جدًا.' }],
  5: ['I am fine, I will cook lunch today', { en: 'Fine, and cooking lunch today.', ar: 'بخير، وتحضير الغداء اليوم.' }],
  7: ['Good. My neighbour comes for tea', { en: 'Good. A neighbour comes for tea.', ar: 'بخير. زيارة من الجيران لشرب الشاي.' }],
  8: ['I slept well', { en: 'Slept well.', ar: 'نوم جيد.' }],
};
/** When they took the blood pressure tablet, by how many days ago. Today's within the hour, or the family would hear about that one too. */
const LATE_MORNINGS = ['08:55', '08:55', '09:10', '08:10', '09:00', '09:15', '08:05', '09:00', '08:50', '08:05', '09:05', '08:00', '08:55', '08:05'];

/** Everything about them until `now`, for a device that is where they live */
export function sampleData(now: Date, { sara, omar, fatima }: SampleIds) {
  const today = careClock(now, deviceTimeZone()).date;
  const day = (ago: number) => addDays(today, -ago);
  /** A time after midnight can be written as 24:02 */
  const at = (ago: number, time: string) => { const on = new Date(`${day(ago)}T00:00:00`); on.setHours(Number(time.slice(0, 2)), Number(time.slice(3))); return on.toISOString(); };
  const past = <T extends { timestamp?: string }>(all: T[]) => all.filter(one => Date.parse(one.timestamp!) <= now.getTime());
  const two = (n: number) => String(n).padStart(2, '0');
  const later = (time: string, minutes: number) => { const all = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes; return `${two(Math.floor(all / 60))}:${two(all % 60)}`; };

  // ---- The schedule
  /** Marked every day until now, at the times that `when` gives. Where it gives none, nobody marked it. */
  const history = (time: string, when: (ago: number) => string | { by: string; at: string } | undefined) => {
    const marks = Array.from({ length: DAYS + 1 }, (_, ago): [string, Mark] | undefined => {
      const mark = when(ago);
      if (!mark) return undefined;
      const own = typeof mark === 'string', stamp = at(ago, own ? mark : mark.at);
      return Date.parse(stamp) > now.getTime() ? undefined : [day(ago), { at: stamp, by: own ? SAMPLE_NAMES.fatima : mark.by, time, ...(own ? { own } : {}) }];
    }).filter(one => !!one);
    const [last] = marks; // the latest comes first
    return { history: Object.fromEntries(marks), lastCompletedDate: last[0], completedAt: last[1].at, completedByName: last[1].by };
  };
  const daily = { elderlyId: fatima, repeat: 'daily', status: 'pending', voiceNotice: true, starts: day(DAYS + 1), timestamp: at(DAYS + 2, '18:00') } as const;
  const soon = `${two(now.getHours())}:${two(Math.floor(now.getMinutes() / 15) * 15)}`; // the last quarter of an hour, so that it is due now
  // Its time was 75 minutes ago, so the family is to hear about it. Just after midnight that was yesterday.
  const forgotten = careClock(new Date(now.getTime() - 75 * 60_000), deviceTimeZone());
  const reminders: New<Reminder>[] = [
    { ...daily, title: 'Blood pressure tablet', type: 'medication', time: '08:00', ...history('08:00', ago => LATE_MORNINGS[ago] || '08:05') },
    { ...daily, title: 'Diabetes tablet after lunch', type: 'medication', time: '13:30', ...history('13:30', ago => (ago === 5 ? undefined : ago === 9 ? { by: SAMPLE_NAMES.sara, at: '14:10' } : later('13:30', 3 + ago % 9))) },
    // Four left, so that it runs low. Nobody was told yet: the visitor's own device does that.
    { ...daily, title: 'Heart tablet', type: 'medication', time: '20:00', stock: { box: 'sample-heart', count: 4, at: now.toISOString(), each: 1 }, ...history('20:00', ago => (ago === 3 || ago === 11 ? undefined : later('20:00', 2 + ago % 7))) },
    { ...daily, title: 'Cholesterol tablet', type: 'medication', time: forgotten.time, ...history(forgotten.time, ago => (day(ago) < forgotten.date ? later(forgotten.time, 2 + ago % 6) : undefined)) },
    { ...daily, title: 'Vitamin D with food', type: 'medication', time: soon, ...history(soon, ago => (ago ? later(soon, 1 + ago % 10) : undefined)) },
    { ...daily, title: 'Walk in the garden', type: 'check-in', time: '17:30', ...history('17:30', ago => later('17:30', 5 + ago % 20)) },
    { ...daily, title: 'Morning check-in', type: 'check-in', asks: true, time: '09:00', ...history('09:00', ago => (ago === 6 ? undefined : later('09:00', 2 + ago % 3))) },
    { ...daily, title: 'Eye doctor', type: 'appointment', repeat: 'once', time: '10:30', date: day(-3), starts: day(-3), timestamp: at(2, '19:20') },
  ];

  // ---- What was said and written down
  const note = (ago: number, time: string, authorId: string, transcript: string, line?: Line): New<HealthLog> =>
    ({ elderlyId: fatima, authorId, type: 'wellness', data: { transcript, ...(line ? { line } : {}) }, ...(line ? { summary: line.en } : {}), timestamp: at(ago, time) });
  const healthLogs = past([
    ...Object.entries(ANSWERS).map(([ago, [said, line]]) => note(Number(ago), later('09:00', 2 + Number(ago) % 3), fatima, said, line)),
    note(4, '11:40', sara, 'We were at the clinic. The knee is only bruised, nothing is broken.'),
    note(2, '18:05', omar, 'A short walk together. No trouble with the knee.'),
  ]);

  const alerts: New<EmergencyAlert>[] = [{
    familyId: '', elderlyId: fatima, raisedBy: fatima, type: 'voice_emergency', said: 'I slipped in the kitchen and my knee hurts', status: 'resolved', timestamp: at(5, '12:20'),
    going: { [omar]: { name: SAMPLE_NAMES.omar, at: at(5, '12:21') } }, resolvedByName: SAMPLE_NAMES.omar, resolvedAt: at(5, '12:48'),
  }];

  const appointment = new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date(`${day(-3)}T12:00:00`));
  const message = (ago: number, time: string, who: keyof SampleIds, text: string, via?: 'atheer'): New<Message> =>
    ({ senderId: { sara, omar, fatima }[who], senderName: SAMPLE_NAMES[who], text, ...(via ? { via } : {}), timestamp: at(ago, time) });
  const messages = past([
    message(5, '12:50', 'omar', 'I am with her. She slipped in the kitchen, but she can stand and walk.'),
    message(5, '12:54', 'sara', 'Thank you for going so fast! I will take her to the clinic tomorrow.'),
    message(3, '10:12', 'fatima', 'Sara, please bring milk when you come.', 'atheer'),
    message(3, '10:20', 'sara', 'Of course. I will be there at five.'),
    message(1, '19:15', 'omar', `I can drive her to the eye doctor on ${appointment}.`),
    message(1, '19:18', 'sara', 'Perfect, thank you!'),
  ]);

  // ---- What they asked Atheer
  const talk = (ago: number, time: string, userId: string, userText: string, aiResponse: string, more: Partial<VoiceInteraction>): New<VoiceInteraction> =>
    ({ userId, userText, aiResponse, language: 'en-US', timestamp: at(ago, time), ...more });
  const talks = past([
    talk(3, '10:12', fatima, 'Tell Sara to bring milk', 'I told Sara.', { did: [{ kind: 'message', text: 'Sara, please bring milk when you come.' }] }),
    talk(2, '19:20', sara, `Mum sees the eye doctor on ${appointment} at half past ten`, `I put the eye doctor in the schedule, on ${appointment} at half past ten.`,
      { did: [{ kind: 'reminder', title: 'Eye doctor', time: '10:30', repeat: 'once', day: day(-3) }] }),
    talk(1, '18:40', sara, 'How did Mum sleep this week?', 'Badly on two nights after the fall, about four hours. Since then the nights are better.', { looked: ['notes'] }),
  ]);
  return { reminders, healthLogs, alerts, messages, talks };
}
