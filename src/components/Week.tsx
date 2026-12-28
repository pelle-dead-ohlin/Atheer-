import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Clock, Printer, Sparkles, X } from 'lucide-react';
import { WeekView } from '../hooks/useWeek';
import { careClock } from '../lib/care';
import { DoseState, Medicine, Week } from '../lib/doses';
import { InLanguage, useLanguage } from '../lib/language';
import { dayName, shortDay, when } from '../lib/when';
import { Lang } from '../lib/words';
import { Reminder, UserProfile } from '../types';
import DoctorSheet from './DoctorSheet';
import { helpTitle } from './EmergencyPanel';
import { column, Panel } from './Frame';
import { Button, Choices, Heading, Said, TextButton, Time } from './ui';

// The days that have passed: a mark for every day, what Atheer wrote about them, and a better time for what is often late.

const MARKS = {
  taken: { icon: Check, colours: 'bg-live text-on-live' },
  late: { icon: Clock, colours: 'border-2 border-live text-checkin' }, // taken, so it is green too
  missed: { icon: X, colours: 'bg-amber-dot text-on-amber' },
};

/** Never a colour alone: a tick, a clock or a cross */
function Mark({ state }: { state: DoseState }) {
  const { icon: Icon, colours } = state === 'none' ? { icon: null, colours: '' } : MARKS[state];
  return (
    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full ${colours}`}>
      {Icon ? <Icon className="size-[1.05rem]" strokeWidth={2.8} /> : <span className="size-1.5 rounded-full bg-edge" />}
    </span>
  );
}

/** Seven days side by side. `label` says what there is to know about one of them. */
function Days({ days, states, label }: { days: string[]; states: DoseState[]; label: (i: number) => string }) {
  const { lang } = useLanguage();
  return (
    <ol className="flex flex-wrap justify-between gap-x-1 gap-y-2">
      {days.map((day, i) => (
        <li key={day} title={label(i)} className="flex min-w-8 flex-col items-center gap-1">
          <span aria-hidden className="t-16 text-soft">{shortDay(day, lang)}</span>
          <Mark state={states[i]} />
          <span className="sr-only">{label(i)}</span>
        </li>
      ))}
    </ol>
  );
}

/** What the marks mean */
function Legend() {
  const { w } = useLanguage();
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 t-16">
      {(['taken', 'late', 'missed'] as const).map(state => <li key={state} className="flex items-center gap-2"><Mark state={state} />{w.week.states[state]}</li>)}
    </ul>
  );
}

/** All medicines of a day together: the one that needs a look counts */
const together = (week: Week) => week.days.map((_, i): DoseState => {
  const states = week.medicines.map(m => m.days[i]);
  return (['missed', 'late', 'taken'] as const).find(state => states.includes(state)) || 'none';
});

function Numbers({ week, className = '' }: { week: Week; className?: string }) {
  const { w } = useLanguage();
  const parts = [
    week.planned > 0 && w.week.marked(week.taken, week.planned),
    week.late > 0 && w.week.late(week.late),
    week.checkIns && w.week.answered(week.checkIns.answered, week.checkIns.planned),
  ].filter(Boolean);
  return <p className={`t-17 snug font-medium ${className}`}>{parts.join(w.comma)}</p>;
}

export interface WeekActions {
  move: (r: Reminder, time: string) => void;
  keep: (r: Reminder) => void;
}

/** Atheer proposes, a family member decides */
function BetterTime({ reminder, time, actions }: { reminder: Reminder; time: string; actions: WeekActions }) {
  const { w } = useLanguage();
  return (
    <div className="rounded-[22px] border-[1.5px] border-amber-edge bg-amber-card px-4.5 pt-3.5 pb-4">
      <p className="t-17 snug font-medium">{w.week.better(reminder.title, time, reminder.time)}</p>
      <p className="mt-1 t-16 snug text-soft">{w.week.askFirst}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="small" className="grow" onClick={() => actions.move(reminder, time)}>{w.week.move(time)}</Button>
        <Button size="small" tone="quiet" className="grow" onClick={() => actions.keep(reminder)}>{w.week.keep(reminder.time)}</Button>
      </div>
    </div>
  );
}

const suggestions = (view: WeekView, actions: WeekActions) =>
  view.better.map(({ reminder, time }) => <BetterTime key={reminder.id} reminder={reminder} time={time} actions={actions} />);

/** On the family's home screen, below the schedule */
export function WeekCard({ view, actions, onOpen }: { view: WeekView; actions: WeekActions; onOpen: () => void }) {
  const { w, lang } = useLanguage();
  const { week, summary, state } = view;
  const states = together(week), recent = summary && summary.to >= week.days[0];
  return (
    <>
      <Heading title={w.week.title}><TextButton onClick={onOpen}>{w.week.see}</TextButton></Heading>
      <div className="flex flex-col gap-3.5 pb-1">
        <Numbers week={week} />
        {week.planned > 0 && <Days days={week.days} states={states} label={i => w.week.on(dayName(week.days[i], lang), w.week.states[states[i]])} />}
        {state === 'writing' ? <p role="status" className="t-17 text-soft">{w.week.writing}</p>
          : recent && (
            <p className="flex items-start gap-2 t-17 snug">
              <Sparkles aria-hidden className="mt-[.15em] size-[1.15em] shrink-0 text-mark" />
              <Said className="line-clamp-4">{summary.family[lang]}</Said>
            </p>
          )}
        {suggestions(view, actions)}
      </div>
    </>
  );
}

function MedicineRow({ medicine: m, days }: { medicine: Medicine; days: string[] }) {
  const { w, lang } = useLanguage();
  const notes = [m.usual && w.week.usual(m.usual), m.removed && w.week.removed].filter(Boolean);
  return (
    <li className="border-t border-rule pt-4 pb-4.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="min-w-min flex-1 t-18 snug font-semibold"><Said>{m.title}</Said></h3>
        {m.time && <Time className="t-20">{m.time}</Time>}
      </div>
      <p className="mb-3 t-16 snug text-soft">{[w.week.marked(m.taken, m.planned), m.late > 0 && w.week.late(m.late)].filter(Boolean).join(w.comma)}. {notes.join(' ')}</p>
      <Days days={days} states={m.days} label={i => w.week.on(dayName(days[i], lang), w.week.states[m.days[i]], m.at[i])} />
    </li>
  );
}

/** The whole week: every medicine, what Atheer wrote, and a page for the doctor */
export function WeekPanel({ view, actions, person, members, now, zone, urgent, onClose }: {
  view: WeekView;
  actions: WeekActions;
  person: UserProfile;
  members: UserProfile[];
  now: Date;
  zone?: string;
  urgent?: string;
  onClose: () => void;
}) {
  const { w, lang } = useLanguage();
  const { week, summary, state, calls } = view;
  const [paper, setPaper] = useState<Lang>(lang);
  useEffect(() => { view.loadCalls().catch(err => console.error('Could not load the calls for help:', err)); }, []);

  const print = () => {
    const title = document.title;
    document.title = `${person.displayName} ${week.days[0]} - ${week.days[6]}`; // the name of the PDF
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    window.print();
  };
  return (
    <Panel title={w.week.title} urgent={urgent} onClose={onClose}>
      <div className={`${column} flex flex-col gap-6 pt-5 pb-8`}>
        <section className="flex flex-col gap-1.5">
          {summary && (
            <>
              <p className="t-18"><Said>{summary.family[lang]}</Said></p>
              <p className="t-16 snug text-soft">{w.week.byAtheer(dayName(summary.from, lang), dayName(summary.to, lang))}</p>
            </>
          )}
          <p role="status" className="t-17 snug font-medium">{state === 'writing' ? w.week.writing : state === 'failed' ? w.week.failed : ''}</p>
          {state !== 'writing' && <TextButton className="self-start t-17" onClick={view.write}>{summary ? w.week.again : w.week.write}</TextButton>}
        </section>
        {suggestions(view, actions)}
        <section>
          <Numbers week={week} className="mb-3" />
          {week.medicines.length > 0 && (
            <>
              <Legend />
              <p className="mt-2 mb-4 t-16 snug text-soft">{w.week.lateIs}</p>
              <ul>{week.medicines.map(m => <MedicineRow key={m.id} medicine={m} days={week.days} />)}</ul>
            </>
          )}
        </section>
        {calls.length > 0 && (
          <section>
            <Heading title={w.week.calls} />
            <ul className="flex flex-col gap-2.5">
              {calls.map(a => (
                <li key={a.id} className="t-17 snug">
                  <span className="font-medium">{helpTitle(w, a, members)}</span>{a.said && <> <Said className="slanted">{`“${a.said}”`}</Said></>}
                  <span className="block t-16 text-soft">{when(a.timestamp, now, lang)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section className="rounded-card border border-line bg-card px-4.5 pt-3.5 pb-4.5">
          <h2 className="serif-24">{w.week.doctor}</h2>
          <p className="mt-1 mb-3.5 t-17 snug">{w.week.doctorText}</p>
          <Choices<Lang> label={w.week.language} name="paper" value={paper} onChange={setPaper} options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'العربية' }]} />
          <Button icon={Printer} className="mt-4 w-full" onClick={print}>{w.week.print}</Button>
        </section>
      </div>
      {createPortal(
        <div className="paper"><InLanguage lang={paper}><DoctorSheet view={view} person={person} members={members} printed={careClock(now, zone).date} zone={zone} /></InLanguage></div>,
        document.body,
      )}
    </Panel>
  );
}
