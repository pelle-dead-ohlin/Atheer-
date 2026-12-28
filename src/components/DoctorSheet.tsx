import { WeekView } from '../hooks/useWeek';
import { careClock, words } from '../lib/care';
import { Medicine } from '../lib/doses';
import { useLanguage } from '../lib/language';
import { dayName, fullDay } from '../lib/when';
import { UserProfile } from '../types';
import { helpTitle } from './EmergencyPanel';
import { author } from './Notes';
import { Said } from './ui';

/** Seven days on paper, for a doctor. Only ever printed: src/index.css hides it on the screen. */
export default function DoctorSheet({ view, person, members, printed, zone }: {
  view: WeekView;
  person: UserProfile;
  members: UserProfile[];
  printed: string;
  zone?: string;
}) {
  const { w, lang } = useLanguage();
  const { week, summary, notes, calls } = view;
  /** The day and the time where that person lives */
  const at = (iso: string) => {
    const { date, time } = careClock(new Date(iso), zone);
    return dayName(date, lang) + w.comma + time;
  };
  const cell = (m: Medicine, i: number) => {
    const state = m.days[i];
    return state === 'missed' ? <b>✗</b> : state === 'late' ? <b>{m.at[i]}</b> : state === 'taken' ? m.at[i] || '✓' : '';
  };
  return (
    <article>
      <h1>{w.sheet.title(person.displayName)}</h1>
      <p>{w.sheet.period(fullDay(week.days[0], lang), fullDay(week.days[6], lang), fullDay(printed, lang))}</p>

      {summary?.to === week.days[6] && (
        <section>
          <h2>{w.sheet.short}</h2>
          <p><Said>{summary.doctor[lang]}</Said></p>
          <small>{w.sheet.shortBy}</small>
        </section>
      )}

      <section>
        <h2>{w.sheet.medicines}</h2>
        {week.medicines.length === 0 ? <p>{w.sheet.noMedicines}</p> : (
          <>
            <table>
              <thead>
                <tr>
                  <th>{w.sheet.medicine}</th><th>{w.sheet.planned}</th>
                  {week.days.map(day => <th key={day}>{dayName(day, lang)}</th>)}
                  <th>{w.sheet.total}</th>
                </tr>
              </thead>
              <tbody>
                {week.medicines.map(m => (
                  <tr key={m.id}>
                    <th scope="row"><Said>{m.title}</Said></th><td>{m.time}</td>
                    {week.days.map((day, i) => <td key={day}>{cell(m, i)}</td>)}
                    <td>{m.taken}/{m.planned}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <small>{w.sheet.key}</small>
          </>
        )}
      </section>

      <section>
        <h2>{w.week.calls}</h2>
        {calls.length === 0 ? <p>{w.sheet.noCalls}</p> : (
          <ul>{calls.map(a => <li key={a.id}>{at(a.timestamp)}: {helpTitle(w, a, members)}{a.said && <> <Said>{`“${a.said}”`}</Said></>}</li>)}</ul>
        )}
      </section>

      <section>
        <h2>{w.sheet.notes}</h2>
        {notes.length === 0 ? <p>{w.sheet.noNotes}</p> : (
          <ul>{[...notes].reverse().map(log => <li key={log.id}>{at(log.timestamp)}{w.comma}{author(log, members, '', w)}: <Said>{words(log)}</Said></li>)}</ul>
        )}
      </section>
      <small>{w.sheet.limits}</small>
    </article>
  );
}
