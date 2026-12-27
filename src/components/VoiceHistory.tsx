import { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useLanguage } from '../lib/language';
import { when } from '../lib/when';
import { line } from '../lib/words';
import { UserProfile, VoiceInteraction } from '../types';
import { db } from './FirebaseProvider';
import { Card, Heading, Said, TextButton } from './ui';

const PAGE = 30;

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
            {t.timestamp && <p className="mt-1 t-16 text-soft">{w.noteBy(who(t.userId), when(t.timestamp, now, lang))}</p>}
          </li>
        ))}
      </ul>
      {talks.length > size && <TextButton onClick={() => setSize(size + PAGE)}>{w.more}</TextButton>}
    </Card>
  );
}
