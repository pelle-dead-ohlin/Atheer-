import { useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { NewReminder } from '../lib/actions';

interface ReminderFormProps {
  today: string;
  forName?: string;
  onAdd: (r: NewReminder) => Promise<void>;
  onClose: () => void;
}

const field = 'w-full p-4 bg-editorial-bg border-none rounded-2xl font-serif text-lg focus:ring-2 focus:ring-editorial-accent transition-all';
const caption = 'editorial-caps text-xs text-gray-400 block mb-2';

export default function ReminderForm({ today, forName, onAdd, onClose }: ReminderFormProps) {
  const [form, setForm] = useState<NewReminder & { date: string }>({
    title: '', time: '09:00', type: 'medication', repeat: 'daily', date: today,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (changes: Partial<typeof form>) => setForm(f => ({ ...f, ...changes }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onAdd(form);
      onClose();
    } catch (err) {
      console.error('Could not add reminder:', err);
      setError('Could not save this. Please try again.');
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-editorial-ink/40 backdrop-blur-sm flex items-center justify-center z-[100] p-6"
    >
      <form onSubmit={submit} className="bg-white rounded-[40px] p-10 w-full max-w-md shadow-2xl">
        <div className="flex justify-between items-center mb-8">
          <h3 className="text-2xl font-serif italic">{forName ? `New reminder for ${forName}` : 'Add Schedule Item'}</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-6">
          <label className="block">
            <span className={caption}>What's the task?</span>
            <input required value={form.title} onChange={e => set({ title: e.target.value })} placeholder="e.g. Morning Medication" className={field} />
          </label>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className={caption}>Type</span>
              <select
                value={form.type}
                onChange={e => {
                  const type = e.target.value as NewReminder['type'];
                  set({ type, repeat: type === 'appointment' ? 'once' : 'daily' });
                }}
                className={field}
              >
                <option value="medication">Medicine</option>
                <option value="appointment">Appointment</option>
                <option value="check-in">Check-in</option>
              </select>
            </label>
            <label className="block">
              <span className={caption}>Repeats</span>
              <select value={form.repeat} onChange={e => set({ repeat: e.target.value as NewReminder['repeat'] })} className={field}>
                <option value="daily">Every day</option>
                <option value="once">Once</option>
              </select>
            </label>
            <label className="block">
              <span className={caption}>Time</span>
              <input required type="time" value={form.time} onChange={e => set({ time: e.target.value })} className={field} />
            </label>
            {form.repeat === 'once' && (
              <label className="block">
                <span className={caption}>Date</span>
                <input required type="date" min={today} value={form.date} onChange={e => set({ date: e.target.value })} className={field} />
              </label>
            )}
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <button disabled={saving || !form.title.trim()} className="w-full py-5 bg-editorial-accent text-white rounded-full font-bold shadow-lg hover:bg-black transition-all disabled:opacity-50 mt-4">
            {saving ? 'Saving...' : 'Add to Schedule'}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
