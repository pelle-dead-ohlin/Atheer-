import { FormEvent, useState } from 'react';
import { isSelfLog, words } from '../lib/care';
import { useLanguage } from '../lib/language';
import { line, Words } from '../lib/words';
import { when } from '../lib/when';
import { HealthLog, UserProfile } from '../types';
import { Panel, column } from './Frame';
import { Button, Dialog, field, Said } from './ui';

// How the person being cared for is doing, in their own words and the family's.

export function author(log: HealthLog, members: UserProfile[], me: string, w: Words) {
  const uid = log.authorId || (isSelfLog(log) ? log.elderlyId : '');
  if (uid === me) return line(w, w.you);
  return members.find(m => m.uid === uid)?.displayName || (uid ? w.someone : w.familyNote);
}

/** A thin line down the side, with a ring for every note */
export function NoteList({ logs, members, me, now, onCard = true }: { logs: HealthLog[]; members: UserProfile[]; me: string; now: Date; onCard?: boolean }) {
  const { w, lang } = useLanguage();
  if (logs.length === 0) return <p className="text-soft">{w.noNotes}</p>;
  return (
    <ul>
      {logs.map((log, i) => {
        const line = log.data?.line?.[lang], said = log.data?.transcript;
        return (
          <li key={log.id} className="relative ps-[30px] pb-4 last:pb-1">
            {i < logs.length - 1 && <span aria-hidden className="absolute start-1.5 top-3 -bottom-2 w-px bg-line" />}
            <span aria-hidden className={`absolute start-0 top-[.4em] size-[13px] rounded-full border-2 border-mark ${onCard ? 'bg-card' : 'bg-ground'}`} />
            <p className="t-17 snug font-medium"><Said>{line || words(log)}</Said></p>
            {line && said && line !== said && <p className="mt-0.5 t-16 snug"><Said className="slanted">{`“${said}”`}</Said></p>}
            <p className="t-16 text-soft">{w.noteBy(author(log, members, me, w), when(log.timestamp, now, lang))}</p>
          </li>
        );
      })}
    </ul>
  );
}

export function NotesPanel({ urgent, onClose, ...list }: { logs: HealthLog[]; members: UserProfile[]; me: string; now: Date; urgent?: string; onClose: () => void }) {
  const { w } = useLanguage();
  return (
    <Panel title={w.notes} urgent={urgent} onClose={onClose}>
      <div className={`${column} py-6`}><NoteList {...list} onCard={false} /></div>
    </Panel>
  );
}

/** For the family. The person being cared for writes to Atheer, which also notices when something is wrong. */
export function NoteForm({ onSave, onClose }: { onSave: (text: string) => Promise<unknown>; onClose: () => void }) {
  const { w } = useLanguage();
  const [text, setText] = useState('');
  const [state, setState] = useState<'writing' | 'saving' | 'failed'>('writing');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setState('saving');
    try {
      await onSave(text.trim());
      onClose();
    } catch (err) {
      console.error('Could not save the note:', err);
      setState('failed');
    }
  };

  return (
    <Dialog title={w.newNote} onClose={onClose}>
      <form onSubmit={submit} className="mt-4 flex flex-col gap-4">
        <label>
          <span className="mb-2 block t-17 font-semibold">{w.noteLabel}</span>
          <textarea data-first required dir="auto" rows={4} maxLength={2000} value={text} onChange={e => setText(e.target.value)} placeholder={w.noteExample} className={`${field} block resize-y`} />
        </label>
        {state === 'failed' && <p role="alert" className="font-semibold text-alert">{w.fail.save} {w.again}</p>}
        <div className="flex flex-wrap gap-2.5">
          <Button type="submit" className="grow" disabled={state === 'saving' || !text.trim()}>{state === 'saving' ? w.saving : w.saveNote}</Button>
          <Button tone="quiet" className="grow" onClick={onClose}>{w.cancel}</Button>
        </div>
      </form>
    </Dialog>
  );
}
