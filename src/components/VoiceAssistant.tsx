import { Mic } from 'lucide-react';
import { useVoice } from '../hooks/useVoice';
import { useLanguage } from '../lib/language';
import { UserProfile } from '../types';
import { column, Panel } from './Frame';
import { Card } from './ui';
import VoiceHistory, { Talk } from './VoiceHistory';

const LANGUAGES = [['ar', 'العربية'], ['en', 'English']] as const;

/** Talking to Atheer. The listening itself is in useVoice, so that it can start with the tap that opens this. */
export default function VoiceAssistant({ voice, profile, members, now, urgent, onClose }: {
  voice: ReturnType<typeof useVoice>;
  profile: UserProfile;
  members: UserProfile[];
  now: Date;
  urgent?: string;
  onClose: () => void;
}) {
  const { w, voiceLang, setVoiceLang } = useLanguage();
  const { state, problem, heard, answer, start, stop } = voice;
  const listening = state === 'listening' || state === 'waiting', label = listening ? w.talk.stop : w.talk.start;

  const foot = (
    <div className="flex flex-col items-center gap-1 pt-2 pb-0.5 text-center short:flex-row short:justify-center short:gap-6 short:pt-0 short:text-start">
      <button data-first type="button" aria-label={label} disabled={state === 'thinking'} onClick={listening ? stop : start} className="relative grid size-34 place-items-center rounded-full">
        <span aria-hidden className={`absolute inset-0 rounded-full border border-edge/50 ${state === 'listening' ? 'ringing' : ''}`}><span className="absolute inset-2.5 rounded-full border border-edge" /></span>
        <span className={`relative grid size-23 place-items-center rounded-full bg-olive text-on-olive ${state === 'thinking' ? 'opacity-60' : ''}`}><Mic aria-hidden className="size-10" /></span>
      </button>
      <div>
        <p role="status" className="serif-23 text-balance slanted">{problem ? w.talk[problem] : w.talk[state]}</p>
        <p className="mt-1 t-17 text-soft">{state === 'thinking' ? '\u00A0' : label}</p>
      </div>
    </div>
  );
  return (
    <Panel title={w.talkTo} urgent={urgent} foot={foot} onClose={onClose}>
      <div className={`${column} flex flex-col gap-4.5 pt-5 pb-7`}>
        <fieldset className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2.5">
          <legend className="float-start t-18 font-semibold">{w.speakIn}</legend>
          <div className="ms-auto flex gap-0.5 rounded-full border border-edge p-[3px]">
            {LANGUAGES.map(([code, name]) => (
              <label key={code} lang={code} className={`grid min-h-12 place-items-center rounded-full px-4.5 t-17 font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${voiceLang === code ? 'bg-olive text-on-olive' : ''}`}>
                <input type="radio" name="voice" checked={voiceLang === code} onChange={() => setVoiceLang(code)} className="sr-only" />{name}
              </label>
            ))}
          </div>
        </fieldset>
        <div aria-live="polite">{heard && <Card className="px-4.5 py-4"><Talk question={heard} answer={answer?.text} /></Card>}</div>
        <VoiceHistory familyId={profile.familyId} me={profile.uid} members={members} now={now} except={answer?.id} />
      </div>
    </Panel>
  );
}
