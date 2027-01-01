import { useId } from 'react';
import { Check } from 'lucide-react';
import { useReminderAlarm } from '../hooks/useReminderAlarm';
import { ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { checkerOf } from '../lib/watch';
import { clockTime } from '../lib/when';
import { ReminderActions, ReminderTime, Row } from './Schedule';
import { Button, KindPill, Said, useModal } from './ui';

// What the elderly person sees when a reminder is waiting: the same card on the home screen and over an open panel.

type Alarm = ReturnType<typeof useReminderAlarm>;

/** The first one large, the others below it with a ring each. */
export function NowCard({ waiting, alarm, me, actions, titleId }: { waiting: ReminderView[]; alarm: Alarm; me: string; actions: ReminderActions; titleId?: string }) {
  const { w } = useLanguage();
  const [r, ...rest] = waiting;
  const checking = [...new Set(waiting.flatMap(one => checkerOf(one)?.name || []))];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <ReminderTime r={r} className="t-38 text-amber" />
        <KindPill type={r.type} className="tag-19" />
      </div>
      <h2 id={titleId} className="mt-2.5 serif-33"><Said>{r.title}</Said></h2>
      {r.state === 'missed' && <p className="mt-1 t-20 font-semibold text-amber">{w.notMarked}</p>}
      {r.state === 'due' && alarm.backAt && <p className="mt-1 t-20">{w.snoozed(clockTime(alarm.backAt))}</p>}
      {checking.map(who => <p key={who} className="mt-1 t-20 snug wrap-anywhere">{w.care.checking(who)}</p>)}
      <div className="mt-4.5 flex flex-col gap-3">
        <Button data-first icon={Check} size="huge" onClick={() => actions.complete(r)}>{w.done}</Button>
        {alarm.ringing.length > 0 && <Button tone="quiet" size="large" onClick={alarm.snooze}>{w.snooze}</Button>}
      </div>
      {rest.length > 0 && (
        <>
          <p className="mt-5 mb-1 t-20 font-semibold text-amber">{w.moreWaiting(rest.length)}</p>
          <ul className="-mb-3">{rest.map(one => <Row key={one.id} r={one} size="elder" me={me} actions={actions} className="border-amber-edge/60" />)}</ul>
        </>
      )}
    </>
  );
}

export const amberCard = 'rounded-[28px] border-[1.5px] border-amber-edge bg-amber-card px-4.5 pt-4.5 pb-5';

/** Comes up over the chat, a form or whatever else is open. */
export default function ReminderAlerts({ onHelp, onHide, ...card }: { waiting: ReminderView[]; alarm: Alarm; me: string; actions: ReminderActions; onHelp: () => void; onHide: () => void }) {
  const { w } = useLanguage();
  const id = useId();
  return (
    <dialog {...useModal(onHide)} role="alertdialog" aria-labelledby={id} className={`m-auto max-h-[calc(100dvh-24px)] w-[min(100%-24px,32.5rem)] max-w-none overflow-y-auto text-ink shadow-lifted backdrop:bg-[rgb(0_0_0/.5)] ${amberCard}`}>
      <NowCard {...card} titleId={id} />
      <Button tone="strong" size="large" className="mt-6 w-full" onClick={onHelp}>{w.assist}</Button>
    </dialog>
  );
}
