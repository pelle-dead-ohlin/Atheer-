import { FormEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Send } from 'lucide-react';
import { sendMessage } from '../lib/actions';
import { useLanguage } from '../lib/language';
import { clearNotifications } from '../lib/notify';
import { when } from '../lib/when';
import { line } from '../lib/words';
import { Message, UserProfile } from '../types';
import { useAsk } from './Ask';
import { db } from './FirebaseProvider';
import { column, Panel } from './Frame';
import { RoundButton, Said } from './ui';

const NEWEST = 50;
// On a phone the keyboard would come up over the messages, and many only open the chat to read
const hasMouse = matchMedia('(pointer: fine)');

export default function FamilyChat({ profile, members, now, urgent, onClose }: { profile: UserProfile; members: UserProfile[]; now: Date; urgent?: string; onClose: () => void }) {
  const { w, lang } = useLanguage();
  const { tell } = useAsk();
  const id = useId();
  const [messages, setMessages] = useState<(Message & { waiting: boolean })[]>();
  const [text, setText] = useState('');
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => onSnapshot(
    query(collection(db, 'families', profile.familyId, 'messages'), orderBy('timestamp', 'desc'), limit(NEWEST)),
    { includeMetadataChanges: true }, // to see when a message has left this device
    snap => setMessages(snap.docs.map(d => ({ id: d.id, ...d.data(), waiting: d.metadata.hasPendingWrites }) as Message & { waiting: boolean }).reverse()),
    err => { console.error('Could not load the messages:', err); setMessages(m => m || []); },
  ), [profile.familyId]);

  const newest = messages?.at(-1)?.id;
  useLayoutEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [newest]);
  useEffect(() => { clearNotifications('chat'); }, [newest]); // it is on screen now

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setText('');
    try {
      await sendMessage(profile, members, message);
    } catch (err) {
      console.error('Could not send the message:', err);
      setText(now => now || message); // to try again without typing it twice
      tell(`${w.fail.send} ${w.again}`);
    }
  };

  const foot = (
    <form onSubmit={send}>
      <label htmlFor={id} className="mb-2 block t-17 font-semibold">{w.message}</label>
      <div className="flex gap-2.5">
        <input data-first={hasMouse.matches || undefined} id={id} dir="auto" autoComplete="off" enterKeyHint="send" maxLength={2000} value={text} onChange={e => setText(e.target.value)} className="h-14 min-w-0 flex-1 rounded-full border-[1.5px] border-edge bg-card px-5 t-18" />
        <RoundButton type="submit" icon={Send} label={w.send} className="size-14 bg-olive text-on-olive rtl:*:-scale-x-100" />
      </div>
    </form>
  );
  return (
    <Panel title={w.familyChat} urgent={urgent} foot={foot} onClose={onClose}>
      <ul aria-live="polite" className={`${column} flex flex-col gap-4.5 pt-5 pb-6`}>
        {messages?.length === 0 && <li className="text-soft">{w.noMessages}</li>}
        {messages?.length === NEWEST && <li className="t-16 text-soft">{w.latest}</li>}
        {messages?.map((m, i) => {
          const mine = m.senderId === profile.uid, at = when(m.timestamp, now, lang);
          return (
            <li key={m.id} ref={i === messages.length - 1 ? end : undefined} className={`flex scroll-mb-6 flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
              <p className={`max-w-[min(18.25rem,100%)] rounded-[20px] border px-[17px] py-3 whitespace-pre-wrap ${mine ? 'border-olive bg-olive text-on-olive' : 'border-line bg-card'}`}>
                <Said className="t-18 snug lang-ar:t-20">{m.text}</Said>
              </p>
              <p className="px-1.5 t-16 text-soft">{m.waiting ? w.onItsWay : line(w, mine ? at : w.noteBy(m.senderName, at), m.via && w.throughAtheer)}</p>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
