import { ReactNode, useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Check, Eye, Undo2 } from 'lucide-react';
import { careClock } from '../lib/care';
import { useLanguage } from '../lib/language';
import { Deed, Look } from '../lib/tools';
import { dayName, when } from '../lib/when';
import { line } from '../lib/words';
import { UserProfile, VoiceInteraction } from '../types';
import { db } from './FirebaseProvider';
import { Card, Heading, Said, TextButton } from './ui';

const PAGE = 30;

/** One thing Atheer did, in words. `children` is a button to undo it, while that is possible. */
export function DeedRow({ deed, now, children }: { deed: Deed; now: Date; children?: ReactNode }) {
  const { w, lang } = useLanguage();
  const what = (d: Deed): string => {
    switch (d.kind) {
      case 'reminder': {
        const day = d.day === careClock(now).date ? w.today.toLowerCase() : dayName(d.day, lang);
        return w.did.reminder(d.title, d.repeat === 'daily' ? w.everyDay(d.time) : w.onDay(day, d.time));
      }
      case 'done': return w.did.done(d.title);
      case 'message': return w.did.message(d.text);
      case 'note': return w.did.note(d.text);
      case 'alert': return w.did.alert;
      case 'check': return w.did.check;
      case 'buy': return w.did.buy(d.title);
      case 'stock': return w.did.stock(d.title, d.left);
      case 'back': return d.deed.kind === 'check' ? w.did.checkBack : w.did.back('title' in d.deed ? d.deed.title : 'text' in d.deed ? d.deed.text : '');
    }
  };
  const Icon = deed.kind === 'back' ? Undo2 : Check;
  return (
    <li className="flex min-h-[46px] items-center justify-between gap-3">
      <p className="flex min-w-0 items-start gap-2 t-17 snug font-medium">
        <Icon aria-hidden className={`mt-[.2em] size-[1.1em] shrink-0 ${deed.kind === 'back' ? 'text-soft' : 'text-live'}`} strokeWidth={2.6} />
        <span className="min-w-0 wrap-anywhere">{what(deed)}</span>
      </p>
      {children}
    </li>
  );
}

/** What the AI got to see for an answer, besides the question */
export function LookedAt({ looked }: { looked?: Look[] }) {
  const { w } = useLanguage();
  if (!looked?.length) return null;
  return (
    <p className="mt-1.5 flex items-start gap-2 t-16 snug text-soft">
      <Eye aria-hidden className="mt-[.15em] size-[1.1em] shrink-0" />
      <span>{w.lookedAt(looked.map(what => w.look[what]).join(w.comma))}</span>
    </p>
  );
}

export function Talk({ question, answer }: { question: string; answer?: string }) {
  return (
    <>
      <p className="t-18 snug font-semibold"><Said>{question}</Said></p>
      {answer && <p className="mt-[5px]"><Said className="font-serif t-19 leading-[1.5] slanted lining-nums lang-ar:t-21 lang-ar:leading-[1.65]">{answer}</Said></p>}
    </>
  );
}

/** What the family asked Atheer before. `except` is the conversation that is already on screen. */
export default function VoiceHistory({ familyId, me, members, now, except }: { familyId: string; me: string; members: UserProfile[]; now: Date; except?: string }) {
  const { w, lang } = useLanguage();
  const [size, setSize] = useState(PAGE);
  const [talks, setTalks] = useState<VoiceInteraction[]>();

  useEffect(() => onSnapshot(
    query(collection(db, 'families', familyId, 'voiceHistory'), orderBy('timestamp', 'desc'), limit(size + 1)),
    snap => setTalks(snap.docs.map(d => ({ id: d.id, ...d.data() }) as VoiceInteraction)),
    err => { console.error('Could not load the conversations:', err); setTalks(t => t || []); },
  ), [familyId, size]);

  if (!talks) return null;
  const shown = talks.slice(0, size).filter(t => t.id !== except);
  const who = (uid: string) => (uid === me ? line(w, w.you) : members.find(m => m.uid === uid)?.displayName || w.someone);
  return (
    <Card className="px-4.5 pt-4 pb-1.5">
      <Heading title={w.earlier} />
      {shown.length === 0 && <p className="pb-3 text-soft">{w.noTalks}</p>}
      <ul>
        {shown.map(t => (
          <li key={t.id} className="border-t border-rule py-3.5 first:border-t-0">
            <Talk question={t.userText} answer={t.aiResponse} />
            {t.did && <ul className="mt-1">{t.did.map((deed, i) => <DeedRow key={i} deed={deed} now={now} />)}</ul>}
            <LookedAt looked={t.looked} />
            {t.timestamp && <p className="mt-1 t-16 text-soft">{w.noteBy(who(t.userId), when(t.timestamp, now, lang))}</p>}
          </li>
        ))}
      </ul>
      {talks.length > size && <TextButton onClick={() => setSize(size + PAGE)}>{w.more}</TextButton>}
    </Card>
  );
}
