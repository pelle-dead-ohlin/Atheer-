import { FormEvent, useState } from 'react';
import { Smile } from 'lucide-react';
import { ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { useAsk } from './Ask';
import { Button, Dialog, field, TextButton } from './ui';

/** The daily check-in, below the schedule on the family's screens: offers it, or says when it is. */
export default function CheckInRow({ name, checkIn, onSet, onOff }: {
  name: string;
  checkIn?: ReminderView;
  onSet: (time: string) => Promise<unknown>;
  onOff: () => Promise<unknown>;
}) {
  const { w } = useLanguage();
  const { save } = useAsk();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState('');

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    if (await save(action, w.fail.save)) setOpen(false);
    setBusy(false);
  };
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-2.5 border-t border-rule py-3.5">
      <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-checkin-tint text-checkin"><Smile className="size-5.5" strokeWidth={2.1} /></span>
      <p className="min-w-min flex-[1_1_9rem] t-17 snug">
        <span className="font-semibold">{checkIn ? checkIn.title : w.checkIn.title(9)}</span><br />
        <span className="t-16 text-soft">{checkIn ? w.checkIn.every(checkIn.time) : w.checkIn.offer(name)}</span>
      </p>
      <Button tone="quiet" size="small" onClick={() => { setTime(checkIn?.time || '09:00'); setOpen(true); }}>{checkIn ? w.change : w.checkIn.setUp}</Button>
      {open && (
        <Dialog title={w.checkIn.at} onClose={() => setOpen(false)}>
          <form className="mt-4 flex flex-col gap-4" onSubmit={(e: FormEvent) => { e.preventDefault(); run(() => onSet(time)); }}>
            <input data-first required type="time" aria-label={w.time} value={time} onChange={e => setTime(e.target.value)} className={field} />
            <p className="snug">{w.checkIn.how(name)}</p>
            <div className="flex flex-wrap gap-2.5">
              <Button type="submit" className="grow" disabled={busy}>{busy ? w.saving : w.save}</Button>
              <Button tone="quiet" className="grow" onClick={() => setOpen(false)}>{w.cancel}</Button>
            </div>
            {checkIn && <TextButton className="self-start t-17" disabled={busy} onClick={() => run(onOff)}>{w.checkIn.turnOff}</TextButton>}
          </form>
        </Dialog>
      )}
    </div>
  );
}
