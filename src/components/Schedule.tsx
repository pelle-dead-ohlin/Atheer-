import { ReactNode, useId, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { needsSomeone, ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { Box, eachOf, medicineOf } from '../lib/stock';
import { dayName } from '../lib/when';
import { UserProfile } from '../types';
import { CountDialog, LowCard, MissedCard } from './CareCards';
import { AddButton, amberBox, Button, DoneBy, Heading, KindPill, RoundButton, Said, TextButton, Time } from './ui';

// The day of the person being cared for.

export interface ReminderActions {
  add: () => void;
  complete: (r: ReminderView) => void;
  undo: (r: ReminderView) => void;
  remove: (r: ReminderView) => void;
}

/** Not for today */
export const isComing = (r: ReminderView) => r.state === 'scheduled' || r.state === 'skipped';

const SIZES = {
  phone: { row: 'py-[13px]', time: 't-20', title: 't-18', kind: 'tag-16', button: 'size-12' },
  wide: { row: 'py-[15px]', time: 't-24', title: 't-20', kind: 'tag-16', button: 'size-14' },
  elder: { row: 'py-[17px]', time: 't-27', title: 't-22', kind: 'tag-18', button: 'size-14' },
};

export function ReminderTime({ r, className }: { r: ReminderView; className: string }) {
  const { w } = useLanguage();
  return /^\d\d:\d\d$/.test(r.time || '') ? <Time className={className}>{r.time}</Time> : <span className="t-17 font-semibold">{w.anyTime}</span>;
}

/** On a computer: the time, what it is, then its kind, which drops below the name when there is no room beside it. */
function Columns({ time, title, kind, children }: { time: ReactNode; title: ReactNode; kind: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex items-baseline gap-x-3.5">
      <div className="min-w-[4.6rem] shrink-0">{time}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-[5px]">
          <div className="min-w-0 flex-[1_1_12.5rem]">{title}</div>
          <div className="flex-[0_1_9.4rem]">{kind}</div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** An empty ring to tap when it is done */
function Ring({ title, className, onClick }: { title: string; className: string; onClick: () => void }) {
  const { w } = useLanguage();
  return (
    <button type="button" aria-label={w.markOne(title)} title={w.markDone} onClick={onClick} className={`group grid shrink-0 place-items-center rounded-full ${className}`}>
      <span className="grid size-[calc(100%-14px)] place-items-center rounded-full border-2 border-edge">
        <Check aria-hidden className="size-1/2 opacity-0 group-hover:opacity-70" strokeWidth={2.4} />
      </span>
    </button>
  );
}

/** One reminder and what can be done with it: a ring to mark it, Undo, or while editing a button to remove it. `count` is about its tablets. */
export function Row({ r, size, me, actions, editing = false, count, className = '' }: {
  r: ReminderView;
  size: keyof typeof SIZES;
  me: string;
  actions: ReminderActions;
  editing?: boolean;
  count?: { text: string; onClick: () => void };
  className?: string;
}) {
  const { w, lang } = useLanguage();
  const id = useId();
  const s = SIZES[size], done = r.state === 'done', open = r.state === 'due' || r.state === 'missed' || r.state === 'upcoming';
  const colour = done ? 'text-soft' : '';

  const time = <ReminderTime r={r} className={`${s.time} ${colour}`} />;
  const title = <p id={id} className={`snug ${s.title} ${done ? 'font-medium text-soft' : 'font-semibold'}`}><Said>{r.title}</Said></p>;
  const by = done && <DoneBy name={r.completedByName} me={me} className={size === 'elder' ? 't-18' : 't-16'} />;
  const kind = by || <KindPill type={r.type} className={s.kind} />;
  const tablets = count && <TextButton aria-describedby={id} onClick={count.onClick} className="t-17 text-start">{count.text}</TextButton>;
  const more = r.state === 'missed' ? <p className="mt-0.5 t-17 snug font-semibold text-amber">{w.notMarked}</p>
    : r.state === 'scheduled' ? <p className="mt-0.5 t-17 snug">{dayName(r.day, lang)}</p>
    : r.state === 'skipped' ? <p className="mt-0.5 t-17 snug">{w.tomorrow}</p>
    : r.ends && open ? <p className="mt-0.5 t-16 snug text-soft">{w.until(dayName(r.ends, lang))}</p> : null;

  const words = size === 'wide' ? <Columns time={time} title={title} kind={kind}>{more}{tablets}</Columns>
    : size === 'elder' ? (
      <div>
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">{time}{!done && kind}</div>
        <div className="mt-[5px]">{title}{more}{by}</div>
      </div>
    ) : (
      <div className="flex flex-wrap gap-x-[13px]">
        <div className="min-w-[3.6rem] shrink-0 pt-0.5">{time}</div>
        <div className="min-w-min flex-[1_1_9.5rem]">{title}{more}<div className={done ? '' : 'mt-[7px]'}>{kind}</div>{tablets}</div>
      </div>
    );

  return (
    <li className={`flex flex-wrap items-center justify-end gap-x-3 border-t border-rule max-[21.8rem]:gap-x-1.5 ${size === 'wide' && !editing && isComing(r) ? 'pe-17' : ''} ${s.row} ${className}`}>
      <div className="min-w-min flex-1">{words}</div>
      {editing ? <RoundButton icon={Trash2} label={w.remove(r.title)} onClick={() => actions.remove(r)} className={`border-2 border-alert text-alert ${s.button}`} />
        : done ? <TextButton aria-describedby={id} onClick={() => actions.undo(r)}>{w.undo}</TextButton>
        : open && <Ring title={r.title} className={s.button} onClick={() => actions.complete(r)} />}
    </li>
  );
}

/** What needs someone now: one reminder with a large button, or several that are due together, each with its ring. */
function Waiting({ waiting, name, me, wide, actions }: { waiting: ReminderView[]; name: string; me: string; wide: boolean; actions: ReminderActions }) {
  const { w } = useLanguage();
  const [r] = waiting, missed = r.state === 'missed';

  if (waiting.length > 1) return (
    <div className={`${amberBox} ${wide ? 'rounded-card px-5 pt-5 pb-1' : 'rounded-[22px] px-4.5 pt-4 pb-1'}`}>
      <h3 className={`text-amber ${wide ? 'serif-26' : 'serif-25'}`}>{w.due(waiting.length)}</h3>
      <p className="mb-1.5">{w.waitingFor(name)}</p>
      <ul>{waiting.map(one => <Row key={one.id} r={one} size={wide ? 'wide' : 'phone'} me={me} actions={actions} className="border-amber-edge/60" />)}</ul>
    </div>
  );

  const time = <ReminderTime r={r} className="t-26 text-amber" />, kind = <KindPill type={r.type} />;
  const why = <><span className="font-semibold text-amber">{missed ? w.notMarked : w.dueNow}.</span> {missed ? w.mayHaveMissed(name) : w.waitingFor(name)}</>;
  const button = (className: string) => <Button icon={Check} className={className} onClick={() => actions.complete(r)}>{w.markDone}</Button>;

  return wide ? (
    <div className={`${amberBox} rounded-card px-5 pt-5 pb-[22px]`}>
      <div className="pe-17">
        <Columns time={time} title={<h3 className="serif-26"><Said>{r.title}</Said></h3>} kind={kind}>
          <p className="mt-1 mb-4 t-18">{why}</p>
          {button('min-w-[min(230px,100%)]')}
        </Columns>
      </div>
    </div>
  ) : (
    <div className={`${amberBox} rounded-[22px] px-4.5 pt-4 pb-4.5`}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">{time}{kind}</div>
      <h3 className="mt-2 serif-25"><Said>{r.title}</Said></h3>
      <p className="mt-1 mb-3.5">{why}</p>
      {button('w-full')}
    </div>
  );
}

/** The schedule on a family member's screen. */
export default function Schedule({ reminders, overdue, name, profile, wide, note, actions, onCheck, boxes, onBuy, onBought, onCount }: {
  reminders: ReminderView[];
  /** Those of `reminders` that have a card of their own, because nobody marked them for an hour */
  overdue: ReminderView[];
  name: string;
  /** Who is looking at it */
  profile: UserProfile;
  wide: boolean;
  note?: string;
  actions: ReminderActions;
  onCheck: (rs: ReminderView[], on: boolean) => Promise<unknown>;
  boxes: Box[];
  onBuy: (box: Box, on: boolean) => Promise<unknown>;
  // These two have to fail if they could not be saved
  onBought: (box: Box, count: number) => Promise<unknown>;
  onCount: (r: ReminderView, count: number, each?: number) => Promise<unknown>;
}) {
  const { w } = useLanguage();
  const [editing, setEditing] = useState(false);
  const [counting, setCounting] = useState(''); // the id
  const me = profile.displayName;
  const size = wide ? 'wide' : 'phone';

  const missed = editing ? [] : overdue;
  const today = reminders.filter(r => !isComing(r) && !missed.includes(r)), coming = reminders.filter(isComing);
  const waiting = editing ? [] : needsSomeone(today);
  const rows = today.filter(r => !waiting.includes(r) || r === waiting[0]); // the amber card stands where the first of them was
  const side = waiting.length === 0 ? '' : wide ? 'mx-5' : 'mx-2'; // and reaches a little past the others
  const countOf = (r: ReminderView) => {
    if (!editing || r.type !== 'medication' || r.repeat === 'once') return undefined;
    const box = boxes.find(b => b.ids.includes(r.id));
    return { text: box ? w.care.left(box.left) : w.care.count, onClick: () => setCounting(r.id) };
  };
  const row = (r: ReminderView, className: string) => <Row key={r.id} r={r} size={size} me={me} actions={actions} editing={editing} count={countOf(r)} className={className} />;
  const medicine = reminders.find(r => r.id === counting);

  return (
    <>
      <Heading title={w.schedule} className={wide ? 'serif-32' : 'serif-24'}>
        {(editing || reminders.length > 0) && <TextButton onClick={() => setEditing(!editing)}>{editing ? w.finish : w.edit}</TextButton>}
        <AddButton label={w.add} onClick={actions.add} className={`bg-olive text-on-olive ${wide ? 'size-[50px]' : 'size-[46px]'}`} />
      </Heading>
      {note && <p className="t-16 text-soft">{note}</p>}
      {reminders.length === 0 && <p className="pt-1 pb-3 text-soft">{w.nothingScheduled}</p>}
      {missed.length > 0 && <div className={wide ? '-mx-5 mt-3.5' : '-mx-2 mt-2'}><MissedCard missed={missed} name={name} me={profile.uid} wide={wide} onTaken={actions.complete} onCheck={onCheck} /></div>}
      {/* Always there, because its dialog has to stay when nothing runs low any more */}
      <div className={!boxes.some(b => b.level) ? '' : wide ? '-mx-5 mt-3.5' : '-mx-2 mt-2'}><LowCard boxes={boxes} me={profile.uid} wide={wide} onBuy={onBuy} onBought={onBought} /></div>
      <ul className={`${wide ? 'mt-2.5' : 'mt-1.5'} ${waiting.length === 0 ? '' : wide ? '-mx-5' : '-mx-2'}`}>
        {rows.map((r, i) => r === waiting[0]
          ? <li key={r.id} className={wide ? 'mt-1 mb-2' : 'mt-0.5 mb-1.5'}><Waiting waiting={waiting} name={name} me={me} wide={wide} actions={actions} /></li>
          : row(r, `${side} ${i === 0 || rows[i - 1] === waiting[0] ? 'border-t-0' : ''}`))}
      </ul>
      {coming.length > 0 && (
        <>
          <h3 className={`mt-4 ${wide ? 'serif-24' : 'serif-21'}`}>{w.comingUp}</h3>
          <ul>{coming.map((r, i) => row(r, i === 0 ? 'border-t-0' : ''))}</ul>
        </>
      )}
      {medicine && (
        <CountDialog
          title={medicine.title} ask={w.care.count} each={eachOf(medicineOf(medicine, reminders))} onClose={() => setCounting('')}
          onSave={(count, each) => onCount(medicine, count, each)}
        />
      )}
    </>
  );
}
