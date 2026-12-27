import { useEffect, useRef, useState } from 'react';
import { collection, doc, setDoc } from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { postAsUser } from '../lib/api';
import { useLanguage } from '../lib/language';
import { speak } from '../lib/notify';
import { UserProfile } from '../types';

export type TalkState = 'ready' | 'waiting' | 'listening' | 'thinking';
export type TalkProblem = 'noSpeech' | 'blocked' | 'offline' | 'failed' | 'unsupported' | 'unreachable';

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

interface Options {
  profile: UserProfile;
  /** What Atheer needs to know to answer */
  context: object;
  /** What the person said, in their own words */
  onHeard: (text: string) => void;
  onEmergency: () => void;
}

/** Listening to a question, asking Atheer, and saying the answer out loud. */
export function useVoice({ profile, context, onHeard, onEmergency }: Options) {
  const { voiceLang } = useLanguage();
  const [state, setState] = useState<TalkState>('ready');
  const [problem, setProblem] = useState<TalkProblem | ''>('');
  const [heard, setHeard] = useState('');
  const [answer, setAnswer] = useState<{ id: string; text: string } | null>(null);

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

  const say = async (text: string, current: () => boolean) => {
    try {
      const { audio, mimeType } = await postAsUser<{ audio?: string; mimeType?: string }>('/api/gemini/tts', { text });
      if (!audio) throw new Error('No audio in reply');
      const sound = await decode(player.current!, audio, mimeType);
      if (!current()) return;
      const source = player.current!.createBufferSource();
      source.buffer = sound;
      source.connect(player.current!.destination);
      source.start();
      playing.current = source;
    } catch (err) {
      console.error('No voice from the server, using the device’s own:', err);
      if (current()) speak(text);
    }
  };

  // Once asked, an answer is always saved, and an emergency in it always raised, even if the panel has been closed since
  const send = async (question: string, current: () => boolean) => {
    const language = voiceLang === 'ar' ? 'ar-SA' : 'en-US';
    onHeard(question);
    try {
      const reply = await postAsUser<{ text?: string }>('/api/gemini/chat', { message: question, context: { ...context, language } });
      if (!reply.text) throw new Error('Empty reply');
      if (reply.text.includes('EMERGENCY_DETECTED')) onEmergency();
      const text = reply.text.replace(/EMERGENCY_DETECTED:?\s*/g, '').trim();

      const entry = doc(collection(db, 'families', profile.familyId, 'voiceHistory'));
      setDoc(entry, { userId: profile.uid, userText: question, aiResponse: text, timestamp: new Date().toISOString(), language })
        .catch(err => console.error('Could not save the conversation:', err));

      if (!current()) return;
      setAnswer({ id: entry.id, text });
      setState('ready');
      say(text, current);
    } catch (err) {
      console.error('No answer from Atheer:', err);
      if (!current()) return;
      setProblem('unreachable');
      setState('ready');
    }
  };

  /** Call it from a click, or browsers don't allow the sound of the answer. */
  const start = async () => {
    hush();
    const mine = turn.current, current = () => turn.current === mine;
    const end = (why: TalkProblem | '') => { closeMicrophone(); setProblem(why); setState('ready'); };
    setHeard('');
    setAnswer(null);
    setProblem('');

    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) return end('unsupported');
    setState('waiting');
    try {
      player.current ??= new (window.AudioContext || (window as any).webkitAudioContext)() as AudioContext;
      player.current.resume().catch(() => {});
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
        send(text, current);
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

  // The language was changed while it listens: listen again, in that language
  useEffect(() => { if (state === 'listening' || state === 'waiting') start(); }, [voiceLang]);

  /** Stops listening. What was said so far may still be understood and answered. */
  const stop = () => {
    if (state === 'waiting') hush();
    else recognition.current?.stop();
    closeMicrophone();
    setState('ready');
  };

  const close = () => {
    hush();
    setState('ready');
    setHeard('');
    setAnswer(null);
    setProblem('');
  };

  return { state, problem, heard, answer, start, stop, close };
}
