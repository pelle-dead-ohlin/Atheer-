import { FormEvent, KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { Mic, Send, Smile } from 'lucide-react';
import { useVoice } from '../hooks/useVoice';
import { useLanguage } from '../lib/language';
import { COUNTED_SINCE } from '../lib/tools';
import { WORDS } from '../lib/words';
import { UserProfile } from '../types';
import { useAsk } from './Ask';
import { column, hasMouse, Panel } from './Frame';
import { PrivacyLink } from './Privacy';
import { Button, Card, field, RoundButton, Said, TextButton } from './ui';
import VoiceHistory, { DeedRow, LookedAt, Talk } from './VoiceHistory';

const LANGUAGES = [['ar', 'العربية'], ['en', 'English']] as const;

/** What a check-in shows until there is an answer: the question, and the quickest way to answer it */
function CheckIn({ asked, told, onFine, onHelp }: { asked: string; told: boolean; onFine: () => void; onHelp: () => void }) {
  const { w } = useLanguage();
  return (
    <div className="flex flex-col gap-5">
      <p aria-live="assertive" className="min-h-[2.4em] serif-33 text-balance">{asked && <Said>{asked}</Said>}</p>
      {told && <p className="t-19 snug font-semibold text-alert">{w.checkIn.told}</p>}
      <Button icon={Smile} size="huge" onClick={onFine}>{w.checkIn.fine}</Button>
      <Button tone="strong" size="large" onClick={onHelp}>{w.assist}</Button>
    </div>
  );
}

/** Talking or writing to Atheer. The conversation itself is in useVoice, so that listening can start with the tap that opens this. */
export default function VoiceAssistant({ voice, asks, checkIn, profile, members, now, urgent, onClose }: {
  voice: ReturnType<typeof useVoice>;
  /** What Atheer asks first. Then this opens with a field to answer in, instead of the microphone. */
  asks?: string;
  /** While the daily check-in waits for an answer. `touched` says that somebody is there. */
  checkIn?: { told: boolean; onFine: () => void; onHelp: () => void; touched: () => void };
  profile: UserProfile;
  members: UserProfile[];
  now: Date;
  urgent?: string;
  onClose: () => void;
}) {
  const { w, voiceLang, setVoiceLang } = useLanguage();
  const { save, tell } = useAsk();
  const id = useId();
  const { state, problem, asked, heard, answer, deeds, looked, start, stop, write, undo } = voice;
  const [writing, setWriting] = useState(!!asks);
  const [text, setText] = useState('');
  const [undoing, setUndoing] = useState('');
  const listening = state === 'listening' || state === 'waiting', label = listening ? w.talk.stop : w.talk.start;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (state === 'thinking' || !text.trim()) return;
    write(text.trim());
    setText('');
    if (!hasMouse()) (document.activeElement as HTMLElement | null)?.blur(); // the answer comes up where the keyboard is
  };
  const card = useRef<HTMLDivElement>(null);
  useEffect(() => { if (answer) card.current?.scrollIntoView({ block: 'nearest' }); }, [answer]);
  const enter = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    e.currentTarget.form!.requestSubmit();
  };
  // To try again without writing it twice
  useEffect(() => { if (writing && problem === 'unreachable') setText(now => now || heard); }, [problem]);

  // What was taken back is only shown as taken back
  const undone = deeds.flatMap(d => (d.deed.kind === 'back' ? d.deed.deed : []));
  const undoIt = async (one: string) => {
    setUndoing(one);
    await save(() => undo(one).catch(err => {
      if (err.message !== COUNTED_SINCE) throw err;
      tell(w.care.countedSince); // trying again would not help
    }), w.fail.undo);
    setUndoing('');
  };

  const foot = writing ? (
    <form onSubmit={submit}>
      <label htmlFor={id} className="mb-2 block t-17 font-semibold short:sr-only">{!heard && asks || w.talk.writeTo}</label>
      <div className="flex items-end gap-2.5">
        <textarea data-first autoFocus id={id} dir="auto" rows={2} enterKeyHint="send" maxLength={2000} value={text} onChange={e => setText(e.target.value)} onKeyDown={enter} className={`${field} block min-w-0 flex-1 resize-none short:h-14`} />
        <RoundButton type="submit" icon={Send} label={w.send} disabled={state === 'thinking' || !text.trim()} className="size-14 bg-olive text-on-olive rtl:*:-scale-x-100" />
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
        <p role="status" className="t-17 snug font-medium">{state === 'thinking' ? w.talk.thinking : problem && w.talk[problem]}</p>
        <TextButton className="ms-auto t-17" disabled={state === 'thinking'} onClick={() => { setWriting(false); start(); }}>{w.talk.speak}</TextButton>
      </div>
    </form>
  ) : (
    <div className="flex flex-col items-center gap-1 pt-2 pb-0.5 text-center short:flex-row short:justify-center short:gap-6 short:pt-0 short:text-start">
      <button data-first type="button" aria-label={label} disabled={state === 'thinking'} onClick={listening ? stop : start} className="relative grid size-[min(8.5rem,36vw)] shrink-0 place-items-center rounded-full">
        <span aria-hidden className={`absolute inset-0 rounded-full border border-edge/50 ${state === 'listening' ? 'ringing' : ''}`}><span className="absolute inset-[7.5%] rounded-full border border-edge" /></span>
        <span className={`relative grid size-[68%] place-items-center rounded-full bg-olive text-on-olive ${state === 'thinking' ? 'opacity-60' : ''}`}><Mic aria-hidden className="size-[43%]" /></span>
      </button>
      <div>
        <p role="status" className="serif-23 text-balance slanted">{problem ? w.talk[problem] : w.talk[state]}</p>
        <p className="mt-1 t-17 text-soft">{state === 'thinking' ? '\u00A0' : label}</p>
        <TextButton disabled={state === 'thinking'} onClick={() => { if (listening) stop(); setWriting(true); }}>{w.talk.write}</TextButton>
      </div>
    </div>
  );
  const wrapped = <div onClickCapture={checkIn?.touched}>{foot}</div>;
  if (checkIn && !heard) return (
    <Panel title={w.checkIn.title(now.getHours())} foot={wrapped} onClose={onClose}>
      <div className={`${column} pt-6 pb-7`}><CheckIn asked={asked} {...checkIn} /></div>
    </Panel>
  );
  return (
    <Panel title={w.talkTo} urgent={urgent} foot={wrapped} onClose={onClose}>
      <div className={`${column} flex flex-col gap-4.5 pt-5 pb-7`}>
        <fieldset className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2.5">
          <legend className="float-start t-18 font-semibold">{w.speakIn}</legend>
          <div className="ms-auto flex gap-0.5 rounded-full border border-edge p-[3px]">
            {LANGUAGES.map(([code, name]) => (
              <label key={code} lang={code} className={`grid min-h-12 place-items-center rounded-full px-[min(1.125rem,5vw)] t-17 font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${voiceLang === code ? 'bg-olive text-on-olive' : ''}`}>
                <input type="radio" name="voice" checked={voiceLang === code} onChange={() => setVoiceLang(code)} className="sr-only" />{name}
              </label>
            ))}
          </div>
        </fieldset>
        <div ref={card} aria-live="polite">
          {heard && (
            <Card className="px-4.5 py-4">
              <Talk question={heard} answer={answer?.text} />
              {deeds.length > 0 && (
                <ul className="mt-3 border-t border-rule pt-1.5">
                  {deeds.filter(d => !undone.includes(d.deed)).map(d => (
                    <DeedRow key={d.id} deed={d.deed} now={now}>
                      {d.undo && <TextButton className="shrink-0 t-17" disabled={undoing === d.id} onClick={() => undoIt(d.id)}>{w.undo}</TextButton>}
                    </DeedRow>
                  ))}
                </ul>
              )}
              <LookedAt looked={looked} />
            </Card>
          )}
        </div>
        {!heard && (
          <div lang={voiceLang} dir={WORDS[voiceLang].dir}>
            <p className="t-17 text-soft">{WORDS[voiceLang].talk.canAsk}</p>
            <ul className="mt-1.5 flex flex-col gap-1.5">
              {WORDS[voiceLang].talk.examples[profile.role].map(one => <li key={one} className="serif-21 slanted">{one}</li>)}
            </ul>
          </div>
        )}
        {!heard && <div><p className="t-16 snug text-soft">{w.privacy.talk}</p><PrivacyLink className="text-start" /></div>}
        <VoiceHistory familyId={profile.familyId} me={profile.uid} members={members} now={now} except={answer?.id} />
      </div>
    </Panel>
  );
}
