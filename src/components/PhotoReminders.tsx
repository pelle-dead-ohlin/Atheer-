import { ReactNode, useEffect, useRef, useState } from 'react';
import { Camera, Plus, X } from 'lucide-react';
import { NewReminder } from '../lib/actions';
import { postAsUser } from '../lib/api';
import { canRemind, Draft, draftsFrom, ReadMedicine, remindersOf } from '../lib/drafts';
import { useLanguage } from '../lib/language';
import { shrink } from '../lib/photo';
import { StockFields } from './CareCards';
import { column, Panel } from './Frame';
import { Button, Card, field, RoundButton, Said, Switch, TextButton } from './ui';

const LONGEST_MS = 60_000;

/** Lets a phone choose between its camera and the photos it has */
export function PhotoButton({ tone, className, children, onPhoto }: { tone?: 'quiet'; className?: string; children: ReactNode; onPhoto: (photo: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button tone={tone} icon={Camera} className={className} onClick={() => input.current!.click()}>{children}</Button>
      <input
        ref={input} type="file" accept="image/*" hidden
        onChange={e => { const photo = e.target.files?.[0]; e.target.value = ''; if (photo) onPhoto(photo); }}
      />
    </>
  );
}

/** One medicine to check: what will be added can be changed, and what is on the photo is there to compare it with. */
function DraftCard({ draft, today, onChange }: { draft: Draft; today: string; onChange: (changes: Partial<Draft>) => void }) {
  const { w } = useLanguage();
  const [course] = useState(!!draft.ends); // the field stays while it is being changed
  const [printed] = useState(draft.count);
  const { title, label, times, howOften, count, each } = draft;
  const setTime = (i: number, time: string) => onChange({ times: times.map((t, j) => (j === i ? time : t)) });
  const quote = label && <p className="t-17 snug text-soft">{w.photo.label} <Said className="slanted">{`“${label}”`}</Said></p>;

  if (!canRemind(draft)) return (
    <Card className="flex flex-col gap-2 px-4.5 py-4">
      <h2 className="t-19 snug font-semibold"><Said>{title}</Said></h2>
      {quote}
      <p className="t-17 snug font-medium text-amber">{howOften === 'when_needed' ? w.photo.whenNeeded : w.photo.someDays}</p>
    </Card>
  );
  const hint = howOften === 'not_printed' ? w.photo.notPrinted : draft.timesPrinted ? '' : w.photo.suggested;
  return (
    <Card className="flex flex-col gap-3.5 px-4.5 py-4">
      <label>
        <span className="mb-1.5 block t-17 font-semibold">{w.photo.name}</span>
        <textarea dir="auto" rows={2} maxLength={200} value={title} onChange={e => onChange({ title: e.target.value })} className={`${field} block resize-none`} />
      </label>
      {quote}
      <fieldset>
        <legend className="mb-1.5 t-17 font-semibold">{w.photo.times}</legend>
        <div className="flex flex-wrap items-center gap-2.5">
          {times.map((time, i) => (
            <span key={i} className="flex max-w-full flex-wrap items-center gap-1">
              <input type="time" required aria-label={w.time} value={time} onChange={e => setTime(i, e.target.value)} className={`${field} w-auto! max-w-full px-3.5!`} />
              <RoundButton icon={X} label={w.photo.removeTime(time)} onClick={() => { const left = times.filter((_, j) => j !== i); onChange({ times: left, on: draft.on && left.length > 0 }); }} className="size-[46px] text-soft" />
            </span>
          ))}
          <Button tone="quiet" size="small" icon={Plus} onClick={() => onChange({ times: [...times, '09:00'], on: true })}>{w.photo.addTime}</Button>
        </div>
        {hint && <p className="mt-2 t-16 snug font-medium text-amber">{hint}</p>}
      </fieldset>
      {course && (
        <label>
          <span className="mb-1.5 block t-17 font-semibold">{w.photo.lastDay}</span>
          <input type="date" min={today} value={draft.ends} onChange={e => onChange({ ends: e.target.value })} className={field} />
        </label>
      )}
      <div data-adding={draft.on || undefined}>
        <StockFields count={count} each={each} note={printed && count === printed ? w.photo.printed : ''} onChange={onChange} />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-rule pt-2.5">
        <span className="t-17 font-semibold">{w.photo.include}</span>
        <Switch on={draft.on} label={`${w.photo.include}: ${title}`} onClick={() => onChange({ on: !draft.on })} />
      </div>
    </Card>
  );
}

/** Atheer reads the medicines on a photo, and a family member checks them. Nothing is saved before that. */
export default function PhotoReminders({ photo, today, urgent, onAnother, onByHand, onAdd, onClose }: {
  photo: File;
  today: string;
  urgent?: string;
  onAnother: (photo: File) => void;
  onByHand: () => void;
  onAdd: (reminders: NewReminder[]) => Promise<unknown>;
  onClose: () => void;
}) {
  const { w, lang } = useLanguage();
  const [state, setState] = useState<'reading' | 'unreadable' | 'failed' | 'checking' | 'saving' | 'notSaved'>('reading');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [picture, setPicture] = useState('');

  useEffect(() => {
    const url = URL.createObjectURL(photo);
    setPicture(url);
    (async () => {
      const image = await shrink(photo).catch(err => { console.error('Could not open the photo:', err); });
      if (!image) return setState('unreadable');
      try {
        const { medicines } = await postAsUser<{ medicines: ReadMedicine[] }>('/api/gemini/medicine', { image, language: lang }, LONGEST_MS);
        setDrafts(draftsFrom(medicines, today));
        setState('checking');
      } catch (err) {
        console.error('Could not read the photo:', err);
        setState('failed');
      }
    })();
    return () => URL.revokeObjectURL(url);
  }, []);

  const reminders = remindersOf(drafts);
  const cards = useRef<HTMLDivElement>(null);
  const add = async () => {
    // The browser says what is wrong with a number, instead of Atheer leaving it out
    const wrong = cards.current!.querySelector<HTMLInputElement>('[data-adding] input:invalid');
    if (wrong) return wrong.reportValidity();
    setState('saving');
    try {
      await onAdd(reminders);
      onClose();
    } catch (err) {
      console.error('Could not add the reminders:', err);
      setState('notSaved');
    }
  };

  const reading = state === 'reading', problem = state === 'unreadable' ? w.photo.unreadable : state === 'failed' ? w.photo.failed : !reading && drafts.length === 0 ? w.photo.nothing : '';
  const foot = !reading && !problem && (
    <div className="flex flex-col gap-2">
      {state === 'notSaved' && <p role="alert" className="font-semibold text-alert">{w.fail.save} {w.again}</p>}
      <Button className="w-full" disabled={state === 'saving' || reminders.length === 0} onClick={add}>{state === 'saving' ? w.saving : w.photo.add(reminders.length)}</Button>
    </div>
  );
  return (
    <Panel title={w.photo.title} urgent={urgent} foot={foot} onClose={onClose}>
      <div ref={cards} className={`${column} flex flex-col gap-4.5 pt-5 pb-7`}>
        {state !== 'unreadable' && picture && <img src={picture} alt={w.photo.alt} className="max-h-72 w-full rounded-card border border-line bg-well object-contain" />}
        <div role="status">
          {reading && <p className="serif-22">{w.photo.reading}</p>}
          {problem && <p className="t-19 snug font-medium">{problem}</p>}
          {!reading && !problem && <p className="t-18 snug font-medium">{w.photo.check}</p>}
        </div>
        {(reading || problem) && <p className="t-16 snug text-soft">{w.photo.privacy}</p>}
        {drafts.map(d => <DraftCard key={d.id} draft={d} today={today} onChange={changes => setDrafts(all => all.map(one => (one.id === d.id ? { ...one, ...changes } : one)))} />)}
        {!reading && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <PhotoButton tone={problem ? undefined : 'quiet'} onPhoto={onAnother}>{w.photo.another}</PhotoButton>
            {problem && <TextButton onClick={onByHand}>{w.photo.byHand}</TextButton>}
          </div>
        )}
      </div>
    </Panel>
  );
}
