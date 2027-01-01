import { Bell, Smile } from 'lucide-react';
import { resolveAlert, setGoing } from '../lib/actions';
import { needsSomeone, todayProgress } from '../lib/care';
import { useLanguage } from '../lib/language';
import { Need } from '../lib/watch';
import { clockTime, isToday } from '../lib/when';
import { EmergencyAlert, UserProfile } from '../types';
import { useAsk } from './Ask';
import { NeedLine } from './CareCards';
import CheckInRow from './CheckInRow';
import { AlertCard, Coming, helpTitle } from './EmergencyPanel';
import { FamilyRow } from './FamilyPanel';
import { BottomBar, column, Header, Trio, useWide } from './Frame';
import { HomeProps } from './Home';
import { MapCard, useNearest } from './MapCoordination';
import { NoteList } from './Notes';
import Schedule from './Schedule';
import { AddButton, box, Button, Card, field, Heading, Said, Status, TextButton } from './ui';
import { WeekCard } from './Week';

function CallForHelp({ alert, small, home }: { alert: EmergencyAlert; small: boolean; home: HomeProps }) {
  const { w } = useLanguage();
  const { save } = useAsk();
  const person = home.people.find(p => p.uid === (alert.raisedBy || alert.elderlyId));
  return (
    <AlertCard
      alert={alert} small={small} now={home.now} title={helpTitle(w, alert, home.members)}
      closest={useNearest(home.people, person)?.text} place={person?.at || alert.location}
      going={home.profile.uid in (alert.going || {})}
      onGoing={going => save(() => setGoing(home.profile, alert.id, going), w.fail.save)}
      onClear={() => save(() => resolveAlert(home.profile, alert.id), w.fail.clear)}
    >
      <Coming alert={alert} people={home.people} className="mt-2 t-18" />
    </AlertCard>
  );
}

/** A family member's screen: what needs someone, the day, the map and the notes. */
export default function FamilyHome({ home, elders, others, onCareFor, zoneNote, onCheckIn, turnOnAlerts }: {
  home: HomeProps;
  elders: UserProfile[];
  /** Who else has something overdue or running low */
  others: Need[];
  onCareFor: (uid: string) => void;
  zoneNote?: string;
  /** At what time Atheer asks how they are, or null for not at all */
  onCheckIn: (time: string | null) => Promise<unknown>;
  /** Left out once they are on, on this device */
  turnOnAlerts?: () => void;
}) {
  const { w, lang } = useLanguage();
  const wide = useWide();
  const { profile, caredFor, people, members, reminders, logs, alerts, now, open } = home;
  const today = logs.find(l => l.data?.line && isToday(l.timestamp, now)); // how they are, from the check-in

  const low = home.boxes.filter(b => b.level), late = home.overdue.length;
  const { missed, due } = todayProgress(reminders.filter(r => !home.overdue.includes(r))), next = reminders.find(r => r.state === 'upcoming' && r.time);
  const fine = alerts.length === 0 && needsSomeone(reminders).length === 0 && low.length === 0, calm = fine && others.length === 0;
  const needs = others.map(need => <NeedLine key={need.elder.uid} need={need} onOpen={() => onCareFor(need.elder.uid)} />);
  const below = !wide && alerts.length > 0 && needs.length > 0; // on a phone nothing amber stands above a call for help
  const overview = (
    <div>
      <h1 className={`lang-ar:tracking-normal ${wide ? 'serif-34' : 'serif-32'} tracking-[-.01em]`}>{w.overview}</h1>
      {(caredFor || alerts.length > 0) && (calm || !fine) && (
        <Status colour={alerts.length ? 'alert' : calm ? 'live' : 'amber'} className="mt-1.5">
          {alerts.length ? w.openAlerts(alerts.length) : late ? w.missed(late + missed) : due ? w.due(due) : missed ? w.missed(missed)
            : low.length === 1 ? w.care.lowText(low[0].title, low[0].days) : low.length ? w.care.lowTitle : w.clear}
        </Status>
      )}
      {!below && needs}
      {today?.data.line && (
        <p className="mt-2 flex items-start gap-2 t-18 snug font-medium">
          <Smile aria-hidden className="mt-[.12em] size-[1.2em] shrink-0 text-checkin" strokeWidth={2.1} />
          <span><Said>{today.data.line[lang]}</Said> <span className="t-16 font-normal text-soft">{clockTime(new Date(today.timestamp))}</span></span>
        </p>
      )}
      {calm && next && <p className="mt-1.5 text-soft">{w.nextIs(next.title, next.time)}</p>}
      {elders.length > 1 && (
        <label className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 t-17 font-semibold">
          {w.caringFor}
          <select value={caredFor?.uid} onChange={e => onCareFor(e.target.value)} className={`${field} min-w-40 flex-1 font-semibold`}>
            {elders.map(m => <option key={m.uid} value={m.uid}>{m.displayName}</option>)}
          </select>
        </label>
      )}
    </div>
  );

  const calls = alerts.map((alert, i) => <CallForHelp key={alert.id} alert={alert} small={i > 0} home={home} />);
  // Without this nobody hears a call for help, so it is not hidden in the family panel
  const quiet = turnOnAlerts && (
    <button type="button" onClick={turnOnAlerts} className={`${box} flex w-full flex-wrap items-center gap-x-3.5 gap-y-2 px-4.5 py-4 text-start`}>
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-olive text-on-olive"><Bell aria-hidden className="size-5.5" /></span>
      <span className="min-w-min flex-1">
        <span className="block t-18 snug font-semibold">{w.alertsOn}</span>{' '}
        <span className="block t-16 snug text-soft">{w.alertsOnText}</span>
      </span>
    </button>
  );
  const day = caredFor ? (
    <>
      <Schedule key={caredFor.uid} reminders={reminders} overdue={home.overdue} name={caredFor.displayName} profile={profile} wide={wide} note={zoneNote} actions={home.actions} onCheck={home.care.check} boxes={home.boxes} onBuy={home.care.buy} onBought={home.care.bought} onCount={home.care.count} />
      <CheckInRow name={caredFor.displayName} checkIn={reminders.find(r => r.asks)} onSet={onCheckIn} onOff={() => onCheckIn(null)} />
    </>
  ) : (
    <div className={wide ? '' : 'pb-2'}>
      <h2 className="serif-24">{w.nobodyYet}</h2>
      <p className="mt-1.5 mb-4">{w.nobodyYetText}</p>
      <Button onClick={() => open('family')}>{w.seeCode}</Button>
    </div>
  );
  const past = home.week.week, week = (past.planned > 0 || past.checkIns) && <WeekCard view={home.week} actions={home.weekActions} onOpen={() => open('week')} />;
  const newest = wide ? 3 : 2;
  const notes = caredFor && (
    <>
      <Heading title={w.notes}><AddButton label={w.addNote} onClick={() => open('note')} /></Heading>
      <div className="mt-2.5 mb-1"><NoteList logs={logs.slice(0, newest)} members={members} me={profile.uid} now={now} onCard={!wide} /></div>
      {logs.length > newest && <TextButton onClick={() => open('notes')}>{w.allNotes}</TextButton>}
    </>
  );
  const map = <MapCard people={people} caredFor={caredFor?.uid} now={now} location={home.location} height={wide ? 'h-44' : 'h-[222px]'} onOpen={() => open('map')} />;
  const family = <FamilyRow people={people} title={home.familyTitle} small={wide} onClick={() => open('family')} />;
  const trio = <Trio size={wide ? 'wide' : 'phone'} onTalk={home.talk} onChat={() => open('chat')} />;

  if (!wide) return (
    <div className="flex min-h-dvh flex-col">
      <Header end={home.avatar} />
      <main className={`${column} flex flex-1 flex-col gap-4.5 pt-5 pb-6.5`}>
        {overview}
        {calls}
        {below && <div>{needs}</div>}
        {quiet}
        <Card className="px-4.5 pt-4 pb-2">{day}</Card>
        {week && <Card>{week}</Card>}
        {map}
        {notes && <Card className="px-4.5 pt-4 pb-2.5">{notes}</Card>}
        {family}
      </main>
      <BottomBar>{trio}</BottomBar>
    </div>
  );
  return (
    <div className="flex min-h-dvh flex-col">
      <Header wide end={home.avatar}>
        <Status colour={alerts.length ? 'alert' : 'live'} className="me-2.5">{alerts.length ? w.openAlerts(alerts.length) : w.noAlerts}</Status>
      </Header>
      <main className="flex flex-1 flex-col">
        {calls.length > 0 && <div className="grid gap-4 border-b border-line px-8 py-6">{calls}</div>}
        <div className="flex flex-1">
          <div className="flex min-w-0 flex-[1_1_17.5rem] flex-col gap-7 ps-8 pe-6.5 pt-7">
            {overview}
            {quiet}
            {notes && <section>{notes}</section>}
            <div className="sticky bottom-0 mt-auto bg-ground pt-2.5 pb-5.5">{trio}</div>
          </div>
          <section className="min-w-0 flex-[6_1_26.25rem] border-x border-line bg-card px-3 pt-6 pb-6.5"><div className="mx-auto max-w-200 px-5">{day}{week && <div className="mt-6 border-t border-line pt-4">{week}</div>}</div></section>
          <div className="flex min-w-0 flex-[1_1_18.75rem] flex-col gap-4.5 px-5 pt-6 pb-5.5">{map}{family}</div>
        </div>
      </main>
    </div>
  );
}
