import { FormEvent, useState } from 'react';
import { NewReminder } from '../lib/actions';
import { useLanguage } from '../lib/language';
import { givenStock } from '../lib/stock';
import { StockFields } from './CareCards';
import { PhotoButton } from './PhotoReminders';
import { Button, Choices, Dialog, field, KIND_ICONS } from './ui';

/** `today` is the date where the reminder will ring. `forName` is left out when people add one for themselves. */
export default function ReminderForm({ today, forName, onAdd, onPhoto, onClose }: {
  today: string;
  forName?: string;
  onAdd: (r: NewReminder) => Promise<unknown>;
  /** A photo to read the medicines from. Left out for the person being cared for: someone in the family has to check them. */
  onPhoto?: (photo: File) => void;
  onClose: () => void;
}) {
  const { w } = useLanguage();
  const [form, setForm] = useState<NewReminder & { date: string }>({ title: '', time: '09:00', type: 'medication', repeat: 'daily', date: today });
  const [stock, setStock] = useState({ count: '', each: '1' });
  const [state, setState] = useState<'writing' | 'saving' | 'failed'>('writing');
  const set = (changes: Partial<typeof form>) => setForm(f => ({ ...f, ...changes }));

  // The family counts the tablets, and only what is taken every day can run low
  const counts = !!forName && form.type === 'medication' && form.repeat === 'daily';
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('saving');
    try {
      const given = counts && givenStock(stock.count, stock.each);
      await onAdd({ ...form, ...(given ? { stock: given } : {}) });
      onClose();
    } catch (err) {
      console.error('Could not add the reminder:', err);
      setState('failed');
    }
  };

  const label = 'mb-2 block t-17 font-semibold';
  return (
    <Dialog title={forName ? w.newReminderFor(forName) : w.newReminder} onClose={onClose}>
      {onPhoto && (
        <div className="mt-4 border-b border-rule pb-4.5">
          <PhotoButton tone="quiet" className="w-full" onPhoto={onPhoto}>{w.photo.fromPhoto}</PhotoButton>
          <p className="mt-2 t-16 snug text-soft">{w.photo.fromPhotoText}</p>
        </div>
      )}
      <form onSubmit={submit} className="mt-4 flex flex-col gap-5">
        <label>
          <span className={label}>{w.what}</span>
          <input data-first required dir="auto" maxLength={200} value={form.title} onChange={e => set({ title: e.target.value })} placeholder={w.whatExample} className={field} />
        </label>
        <Choices
          name="kind" label={w.type} value={form.type}
          options={(['medication', 'appointment', 'check-in'] as const).map(value => ({ value, label: w.kind[value], icon: KIND_ICONS[value] }))}
          onChange={type => set({ type, repeat: type === 'appointment' ? 'once' : 'daily' })}
        />
        <Choices
          name="repeat" label={w.repeats} value={form.repeat}
          options={[{ value: 'daily', label: w.daily }, { value: 'once', label: w.once }]}
          onChange={repeat => set({ repeat })}
        />
        <div className="flex flex-wrap gap-4 *:flex-[1_1_9.4rem]">
          <label>
            <span className={label}>{w.time}</span>
            <input required type="time" value={form.time} onChange={e => set({ time: e.target.value })} className={field} />
          </label>
          {form.repeat === 'once' && (
            <label>
              <span className={label}>{w.date}</span>
              <input required type="date" min={today} value={form.date} onChange={e => set({ date: e.target.value })} className={field} />
            </label>
          )}
        </div>
        {counts && <StockFields {...stock} onChange={changes => setStock(s => ({ ...s, ...changes }))} />}
        {state === 'failed' && <p role="alert" className="font-semibold text-alert">{w.fail.save} {w.again}</p>}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" className="grow" disabled={state === 'saving' || !form.title.trim()}>{state === 'saving' ? w.saving : w.addToSchedule}</Button>
          <Button tone="quiet" className="grow" onClick={onClose}>{w.cancel}</Button>
        </div>
      </form>
    </Dialog>
  );
}
