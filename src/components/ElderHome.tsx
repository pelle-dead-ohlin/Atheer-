import { ReactNode, useState } from 'react';
import { Bell, Heart, MapPin, Mic, Pencil } from 'lucide-react';
import { useDeviceAlerts } from '../hooks/useDeviceAlerts';
import { useReminderAlarm } from '../hooks/useReminderAlarm';
import { isSelfLog, ReminderView, todayProgress, words } from '../lib/care';
import { useLanguage } from '../lib/language';
import { clockTime, isToday, when } from '../lib/when';
import { WORDS } from '../lib/words';
import { Coming, MyAlert } from './EmergencyPanel';
import { BottomBar, Header, Trio, useWide } from './Frame';
import { HomeProps } from './Home';
import { amberCard, NowCard } from './ReminderAlerts';
import { isComing, Row } from './Schedule';
import { AddButton, box, Button, Card, Heading, Said, Switch, TextButton } from './ui';

function Today({ home, waiting }: { home: HomeProps; waiting: ReminderView[] }) {
  const { w } = useLanguage();
  const [showDone, setShowDone] = useState(false);
  const [editing, setEditing] = useState(false);
  const { reminders, profile, actions, loaded } = home;

  const today = reminders.filter(r => !isComing(r)), coming = reminders.filter(isComing), { done, total } = todayProgress(reminders);
  const rows = today.filter(r => editing || !waiting.includes(r) && (r.state !== 'done' || showDone));
  const late = rows.some(r => r.state === 'due' || r.state === 'missed'); // then they are not only for later
  const row = (r: ReminderView, i: number) => <Row key={r.id} r={r} size="elder" me={profile.displayName} actions={actions} editing={editing} className={i === 0 ? 'border-t-0' : ''} />;

  return (
    <Card className="px-4.5 pt-4 pb-2">
      <Heading title={late || editing || showDone ? w.today : w.later} className="serif-27">
        {(editing || reminders.length > 0) && <TextButton className="t-18" onClick={() => setEditing(!editing)}>{editing ? w.finish : w.edit}</TextButton>}
        <AddButton label={w.add} onClick={actions.add} className="size-13 bg-olive text-on-olive" />
      </Heading>
      {total > 0 && (
        <p className="flex min-h-[46px] flex-wrap items-center gap-x-4 t-19 text-soft">
          {w.count(done, total)}
          {done > 0 && !editing && <TextButton className="t-18" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>{showDone ? w.hide : w.show}</TextButton>}
        </p>
      )}
      {rows.length === 0 && <p className="pt-1 pb-3 t-19 text-soft">{!loaded ? w.loading : total === 0 ? w.nothingScheduled : w.nothingLater}</p>}
      <ul>{rows.map(row)}</ul>
      {coming.length > 0 && <><h3 className="mt-3 serif-23">{w.comingUp}</h3><ul>{coming.map(row)}</ul></>}
    </Card>
  );
}

function Feeling({ home }: { home: HomeProps }) {
  const { w, lang } = useLanguage();
  const last = home.logs.find(log => isSelfLog(log) && (log.data?.transcript || !log.data?.line)), quiet = { tone: 'quiet', size: 'large', className: 'min-w-min flex-1 px-2.5!' } as const;
  return (
    <Card className="px-4.5 pt-5 pb-2.5">
      <div aria-hidden className="mx-auto mb-2.5 grid size-[min(9.25rem,50vw)] place-items-center rounded-full border border-line">
        <span className="grid size-[110px] place-items-center rounded-full bg-well"><span className="grid size-12 place-items-center rounded-[14px] bg-olive text-on-olive"><Heart className="size-[25px]" /></span></span>
      </div>
      <h2 className="text-center serif-29 text-balance text-mark slanted">{w.feel}</h2>
      <div className="my-4.5 flex flex-wrap gap-3">
        <Button icon={Mic} {...quiet} onClick={home.talk}>{w.sayIt}</Button>
        <Button icon={Pencil} {...quiet} onClick={() => home.open('write')}>{w.writeIt}</Button>
      </div>
      {last ? (
        <>
          <p className="t-18 text-soft">{isToday(last.timestamp, home.now) ? w.youSaidToday(clockTime(new Date(last.timestamp))) : w.youSaid(when(last.timestamp, home.now, lang))}</p>
          <p className="break-words"><Said className="serif-21 leading-[1.4] slanted lang-ar:leading-[1.6]">{words(last)}</Said></p>
        </>
      ) : <p className="pb-2 text-center t-18 text-soft">{w.nothingSaid}</p>}
      {home.logs.length > 0 && <TextButton className="t-18" onClick={() => home.open('notes')}>{w.earlierNotes}</TextButton>}
    </Card>
  );
}

/** The screen of the person being cared for: the same look, everything larger, and help always at the bottom. */
export default function ElderHome({ home, waiting, alarm, deviceAlerts, onHelp }: {
  home: HomeProps;
  waiting: ReminderView[];
  alarm: ReturnType<typeof useReminderAlarm>;
  deviceAlerts: ReturnType<typeof useDeviceAlerts>;
  onHelp: () => void;
}) {
  const { w, lang } = useLanguage();
  const wide = useWide();
  const { profile, now, location, alerts } = home;
  const mine = alerts.filter(a => (a.raisedBy || a.elderlyId) === profile.uid);

  const day = (
    <>
      {mine.map(a => (
        <MyAlert key={a.id} coming={<Coming alert={a} people={home.people} className="mt-2.5 t-22" />}>{w.myAlertText(when(a.timestamp, now, lang))}</MyAlert>
      ))}
      {waiting.length > 0 && <section className={amberCard}><NowCard waiting={waiting} alarm={alarm} me={profile.displayName} actions={home.actions} /></section>}
      {!(deviceAlerts.enabled && deviceAlerts.soundOn) && (
        <button type="button" onClick={deviceAlerts.enable} className={`${box} flex w-full flex-wrap items-center gap-x-4 gap-y-2 p-4.5 text-start`}>
          <span className="grid size-[54px] shrink-0 place-items-center rounded-full bg-olive text-on-olive"><Bell aria-hidden className="size-1/2" /></span>
          <span className="min-w-min flex-1">
            <span className="block t-21 snug font-semibold">{deviceAlerts.enabled ? w.soundBack : w.remindersOn}</span>{' '}
            <span className="block t-18 snug text-soft">{deviceAlerts.enabled ? w.soundBackText : w.remindersOnText}</span>
          </span>
        </button>
      )}
      <Today home={home} waiting={waiting} />
    </>
  );
  const herself = (
    <>
      <Feeling home={home} />
      <Card className="px-4.5 py-4">
        <div className="flex flex-wrap items-center justify-end gap-3.5">
          <div className="flex min-w-min flex-[1_1_11rem] gap-[13px]">
            <MapPin aria-hidden className={`mt-0.5 size-[27px] shrink-0 ${location.isActive ? 'text-live' : 'text-soft'}`} />
            <p className="t-20 snug"><span className="font-semibold">{w.share}</span><br /><span className="t-18 text-soft">{location.isActive ? w.on : w.off}. {location.isActive ? w.shareOn : w.shareOff}</span></p>
          </div>
          <Switch on={location.isActive} label={w.share} onClick={location.toggleActive} />
        </div>
        {location.error && <p role="alert" className="mt-2 t-18 snug font-semibold text-alert">{w.locationProblem[location.error]}</p>}
      </Card>
    </>
  );
  const stack = (cards: ReactNode) => <div className="flex min-w-0 flex-col gap-4.5">{cards}</div>;

  return (
    <div className="flex min-h-dvh flex-col">
      <Header end={home.avatar} />
      <main className={`mx-auto flex w-full flex-1 flex-col gap-4.5 pt-5 pb-6.5 ${wide ? 'max-w-280 px-8' : 'max-w-140 px-5'}`}>
        <h1 className="serif-40 leading-[1.12] tracking-[-.015em] lang-ar:leading-[1.36] lang-ar:tracking-normal">{w.greeting(now.getHours())} <Said className="slanted">{profile.displayName}</Said></h1>
        {wide ? <div className="grid grid-cols-2 items-start gap-7">{stack(day)}{stack(herself)}</div> : <>{day}{herself}</>}
      </main>
      <BottomBar>
        <button type="button" onClick={onHelp} className="flex min-h-[74px] w-full min-w-0 flex-wrap items-center justify-center gap-x-3.5 rounded-[37px] bg-strong px-6 py-2.5 t-24 snug font-semibold text-on-strong">
          <span>{w.assist}</span> <span lang={w.otherLang} dir={WORDS[w.otherLang].dir} className="t-20 font-medium text-on-strong-soft">{WORDS[w.otherLang].assist}</span>
        </button>
        <Trio size="elder" onTalk={home.talk} onChat={() => home.open('chat')} />
      </BottomBar>
    </div>
  );
}
