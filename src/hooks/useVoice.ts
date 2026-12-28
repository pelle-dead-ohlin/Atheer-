import { useEffect, useRef, useState } from 'react';
import type { Content } from '@google/genai';
import { collection, doc, setDoc } from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { converse } from '../lib/agent';
import { postAsUser } from '../lib/api';
import { CUE, Line } from '../lib/checkin';
import { useLanguage } from '../lib/language';
import { speak } from '../lib/notify';
import { act, Done, Hands, Look, Undo } from '../lib/tools';
import { watchOver } from '../lib/urgent';
import { WORDS } from '../lib/words';
import { UserProfile } from '../types';

export type TalkState = 'ready' | 'waiting' | 'listening' | 'thinking';
/** The words for each are in lib/words.ts. `kept`: no answer, but what was said has been saved for the family. */
export type TalkProblem = 'noSpeech' | 'blocked' | 'offline' | 'failed' | 'unsupported' | 'unreachable' | 'kept';

const PROBLEMS: Record<string, TalkProblem> = { 'no-speech': 'noSpeech', 'not-allowed': 'blocked', 'service-not-allowed': 'blocked', network: 'offline' };

/** The sound of an answer: plain 16-bit samples or a normal audio file. */
async function decode(player: AudioContext, audio: string, mimeType = ''): Promise<AudioBuffer> {
  const bytes = Uint8Array.from(atob(audio), c => c.charCodeAt(0));
  const samples = (rate: number) => {
    const data = new Int16Array(bytes.buffer, 0, bytes.length >> 1);
    const sound = player.createBuffer(1, data.length, rate);
    sound.getChannelData(0).set(Float32Array.from(data, n => n / 32768));
    return sound;
  };
  if (mimeType.includes('pcm')) return samples(Number(mimeType.match(/rate=(\d+)/)?.[1]) || 24000);
  try {
    return await player.decodeAudioData(bytes.buffer.slice(0));
  } catch (err) {
    console.error('Not a known audio file, trying plain samples:', err);
    return samples(24000);
  }
}

/** A server from before the agent can answer, but not act. It says in words that something is an emergency. */
async function answerOnly(message: string, context: object, alert: () => void) {
  const { text } = await postAsUser<{ text?: string }>('/api/gemini/chat', { message, context });
  if (!text) throw new Error('Empty reply');
  if (text.includes('EMERGENCY_DETECTED')) alert();
  return text.replace(/EMERGENCY_DETECTED:?\s*/g, '').trim();
}

const REMEMBERED = 4; // questions before this one that Atheer still has in mind
const OPENING_MS = 9000; // how long the AI may think about how to start a check-in

const wait = <T>(ms: number, then: T) => new Promise<T>(resolve => setTimeout(resolve, ms, then));

/** Something said that was saved as a note */
export interface Note {
  id: string;
  undo: Undo;
}

interface Options {
  profile: UserProfile;
  /** All that the AI starts with. For the rest it has to ask. */
  context: object;
  /** What it can look at and do for this person */
  hands: Omit<Hands, 'looked' | 'tellFamily' | 'keepNote' | 'alertFamily'>;
  /** Saves what someone said, in their own words. Left out for people whose words are not notes about themselves. */
  keepWords?: (text: string) => Promise<Note>;
  /** What to do with an answer to the daily check-in, while it waits for one */
  checkIn: () => {
    /** Somebody has answered, whatever it was */
    answered: () => void;
    /** What the family gets to read about it: the AI's line, or if it had none, the words themselves */
    tell: (note: Note, line: Line, alerted: boolean) => void;
  } | undefined;
  onEmergency: (said: string) => void;
}

/** A conversation with Atheer: listening or reading, letting it do what is asked, and saying the answer out loud. */
export function useVoice(options: Options) {
  const { voiceLang } = useLanguage();
  const [state, setState] = useState<TalkState>('ready');
  const [problem, setProblem] = useState<TalkProblem | ''>('');
  const [heard, setHeard] = useState('');
  const [answer, setAnswer] = useState<{ id: string; text: string } | null>(null);
  const [deeds, setDeeds] = useState<Done[]>([]);
  const [looked, setLooked] = useState<Look[]>([]);
  const [asked, setAsked] = useState(''); // what Atheer said first, in a check-in

  // While Atheer works on something the family's data can change: it always has to see how things are now
  const latest = useRef(options);
  latest.current = options;

  // What was said and done since the panel was opened. `first` is where the question on screen begins.
  const said = useRef<Content[][]>([]);
  const done = useRef<Done[]>([]);
  const first = useRef(0);

  // Goes up with every question and when the panel closes. Whatever belongs to an earlier turn stays off the screen and silent.
  const turn = useRef(0);
  const recognition = useRef<any>(null);
  const microphone = useRef<MediaStream | null>(null);
  const player = useRef<AudioContext | null>(null);
  const playing = useRef<AudioBufferSourceNode | null>(null);

  const closeMicrophone = () => {
    microphone.current?.getTracks().forEach(track => track.stop());
    microphone.current = null;
  };
  /** Stops listening and speaking */
  const hush = () => {
    turn.current++;
    try { recognition.current?.abort(); } catch { /* it had already ended */ }
    recognition.current = null;
    closeMicrophone();
    try { playing.current?.stop(); } catch { /* it had already ended */ }
    playing.current = null;
    window.speechSynthesis?.cancel();
  };
  useEffect(() => hush, []);

  /** Resolves when it has been said */
  const say = async (text: string, current: () => boolean) => {
    try {
      const { audio, mimeType } = await postAsUser<{ audio?: string; mimeType?: string }>('/api/gemini/tts', { text });
      if (!audio) throw new Error('No audio in reply');
      const sound = await decode(player.current!, audio, mimeType);
      if (!current()) return;
      const source = player.current!.createBufferSource();
      source.buffer = sound;
      source.connect(player.current!.destination);
      const ended = new Promise(resolve => { source.onended = resolve; });
      source.start();
      playing.current = source;
      await Promise.race([ended, wait(sound.duration * 1000 + 1000, null)]); // it never ends while the sound is switched off
    } catch (err) {
      console.error('No voice from the server, using the device’s own:', err);
      if (current()) await speak(text);
    }
  };

  const language = voiceLang === 'ar' ? 'ar-SA' : 'en-US';
  /** One turn of the AI, with only what it starts with */
  const model = (more: object = {}) => async (contents: Content[]) =>
    (await postAsUser<{ content: Content }>('/api/gemini/agent', { contents, context: { ...latest.current.context, language, ...more } })).content;

  /** Asks Atheer. Once asked, everything it does is finished and saved, even if the panel has been closed since. */
  const send = async (question: string, current: () => boolean, aloud: boolean) => {
    const { profile, keepWords, onEmergency } = latest.current, checkIn = latest.current.checkIn();
    const before = said.current, all = done.current, from = first.current = all.length, seen = new Set<Look>();
    const show = () => { if (current()) { setDeeds(all.slice(from)); setLooked([...seen]); } };

    const note = keepWords?.(question); // at once, so that nothing anyone says is ever lost
    note?.catch(err => console.error('Could not save what was said:', err));
    checkIn?.answered();
    let keep = !!checkIn, line: Line | undefined;
    const tell = (alerted: boolean) => {
      if (checkIn) note?.then(kept => checkIn.tell(kept, line || { en: question, ar: question }, alerted)).catch(() => {}); // not saved: said above
    };

    const alert = () => {
      all.push({ id: String(all.length + 1), deed: { kind: 'alert' } });
      show();
      onEmergency(question);
    };
    const withTools = async (raise: () => void) => {
      const { text, contents } = await converse({
        question,
        before: before.slice(-REMEMBERED).flat(),
        ask: model({ checkIn: !!checkIn }),
        act: async call => {
          const outcome = await act(call, {
            ...latest.current.hands,
            looked: what => { seen.add(what); },
            tellFamily: checkIn && (words => { line = words; }),
            keepNote: keepWords && (() => { keep = true; }),
            alertFamily: raise,
          }, all);
          show();
          return outcome;
        },
      });
      before.push(contents);
      return text;
    };

    let text: string, byAtheer = true;
    try {
      text = await watchOver(question, alert, raise => withTools(raise).catch(err => {
        if (err.status !== 404) throw err;
        // The page is newer than the server, whose AI can't ask for anything. It gets the schedule, and no more.
        const { context, hands } = latest.current;
        return answerOnly(question, { ...context, language, ...hands.look.schedule?.() }, raise);
      }));
    } catch (err) {
      console.error('No answer from Atheer:', err);
      byAtheer = false;
      if (all.length === from) {
        tell(false);
        const kept = note && await Promise.race([note.then(() => true, () => false), wait(2000, false)]);
        if (!current()) return;
        setProblem(kept ? 'kept' : 'unreachable');
        return setState('ready');
      }
      const { alerted, did } = WORDS[voiceLang].talk;
      text = all.slice(from).some(d => d.deed.kind === 'alert') ? alerted : did; // it did get something done
    }

    const did = all.slice(from).map(d => d.deed), alerted = did.some(d => d.kind === 'alert');
    tell(alerted);
    // It was a request, and it has been carried out. The family doesn't need to read that among the notes.
    if (did.length > 0 && !alerted && !keep) note?.then(kept => kept.undo()).catch(err => console.error('Could not take the note back:', err));

    const entry = doc(collection(db, 'families', profile.familyId, 'voiceHistory'));
    setDoc(entry, {
      userId: profile.uid, userText: question, aiResponse: text, timestamp: new Date().toISOString(), language,
      ...(did.length ? { did } : {}), ...(seen.size ? { looked: [...seen] } : {}),
    }).catch(err => console.error('Could not save the conversation:', err));

    if (!current()) return;
    setAnswer({ id: entry.id, text });
    setState('ready');
    if (!aloud && !alerted) return;
    if (byAtheer) say(text, current);
    else speak(text);
  };

  /** A new question: whatever was on screen or being said makes way. Gives back whether that is still the latest one. */
  const begin = () => {
    hush();
    const mine = turn.current;
    setHeard('');
    setAnswer(null);
    setDeeds([]);
    setLooked([]);
    setProblem('');
    try {
      player.current ??= new (window.AudioContext || (window as any).webkitAudioContext)() as AudioContext;
      player.current.resume().catch(() => {});
    } catch (err) {
      console.error('No sound on this device:', err); // a call for help must not depend on it
    }
    return () => turn.current === mine;
  };

  /** A question in writing. The answer is only written too, unless someone needs help. */
  const write = (text: string) => {
    const current = begin();
    setHeard(text);
    setState('thinking');
    send(text, current, false);
  };

  /** Call it from a click, or browsers don't allow the sound of the answer. */
  const start = async () => {
    const current = begin();
    const end = (why: TalkProblem | '') => { closeMicrophone(); setProblem(why); setState('ready'); };

    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) return end('unsupported');
    setState('waiting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!current()) return stream.getTracks().forEach(track => track.stop());
      microphone.current = stream;

      let done = false; // a question was sent, or something went wrong and is on screen
      const r = recognition.current = new Recognition();
      r.continuous = false;
      r.interimResults = true;
      r.lang = voiceLang === 'ar' ? 'ar-SA' : 'en-US';
      r.onstart = () => { if (current()) setState('listening'); };
      r.onresult = (event: any) => {
        if (!current() || done) return;
        const result = event.results[event.resultIndex], text = result[0].transcript.trim();
        setHeard(text);
        if (!result.isFinal || !text) return;
        done = true;
        closeMicrophone();
        setState('thinking');
        send(text, current, true);
      };
      r.onerror = (event: any) => {
        if (!current() || done || event.error === 'aborted') return;
        console.error('Microphone:', event.error);
        done = true;
        end(PROBLEMS[event.error] || 'failed');
      };
      r.onend = () => { if (current() && !done) end(''); };
      r.start();
    } catch (err: any) {
      console.error('Could not start the microphone:', err);
      if (current()) end(err.name === 'NotAllowedError' ? 'blocked' : 'failed');
    }
  };

  /**
   * Atheer speaks first: it asks how someone is, out loud, and then listens if the microphone was allowed before.
   * `usual` is what it asks if the AI does not come up with a question that fits.
   */
  const ask = async (usual: string) => {
    const current = begin();
    said.current = [];
    done.current = [];
    setAsked('');
    setState('thinking');

    let words = usual, turns: Content[] = [{ role: 'user', parts: [{ text: CUE }] }, { role: 'model', parts: [{ text: usual }] }];
    try {
      // It can look, but there is nothing to do yet
      const looking = { ...latest.current.hands, addReminder: undefined, sendMessage: undefined, reminders: [], looked: () => {}, alertFamily: () => {} };
      const opening = await Promise.race([converse({ question: CUE, before: [], ask: model(), act: call => act(call, looking, []) }), wait(OPENING_MS, null)]);
      if (opening) ({ text: words, contents: turns } = opening);
    } catch (err) {
      console.error('The AI has no question, asking the usual one:', err);
    }
    if (!current()) return;
    said.current.push(turns); // so that "it is better now" makes sense to it
    setAsked(words);
    setState('ready');

    await say(words, current);
    if (!current()) return;
    const microphone = await navigator.permissions?.query({ name: 'microphone' as PermissionName }).catch(() => null);
    if (current() && microphone?.state === 'granted') start(); // nobody should have to tap to answer
  };

  // The language was changed while it listens: listen again, in that language
  useEffect(() => { if (state === 'listening' || state === 'waiting') start(); }, [voiceLang]);

  /** Stops listening. What was said so far may still be understood and answered. */
  const stop = () => {
    if (state === 'waiting') hush();
    else recognition.current?.stop();
    closeMicrophone();
    setState('ready');
  };

  /** Takes back something Atheer did. Throws if that didn't work. */
  const undo = async (id: string) => {
    const all = done.current;
    const outcome = await act({ name: 'take_back', args: { action_id: id } }, { ...latest.current.hands, looked: () => {}, alertFamily: () => {} }, all);
    if (done.current === all) setDeeds(all.slice(first.current));
    if (!outcome.ok) throw new Error(String(outcome.error));
  };

  const close = () => {
    hush();
    said.current = [];
    done.current = [];
    setState('ready');
    setHeard('');
    setAnswer(null);
    setDeeds([]);
    setLooked([]);
    setAsked('');
    setProblem('');
  };

  return { state, problem, asked, heard, answer, deeds, looked, ask, start, stop, write, undo, close };
}
