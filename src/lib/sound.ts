// Sound that starts to play while the rest of it is still on its way.

const LEAD = 0.12; // seconds before the first piece is heard, so that the next one is there in time
const LEAST = 0.1; // seconds of sound that are worth playing on their own
const QUIET_MS = 10_000; // when nothing more has come for this long, it won't

/** Rejects when nothing has happened for so long */
function inTime<T>(ms: number, ...waitingFor: Promise<T>[]): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(reject, ms, new Error('The rest of the sound did not come')); });
  return Promise.race([...waitingFor, late]).finally(() => clearTimeout(timer));
}

/**
 * Plays an answer of our server: raw sound from its first piece on, and a file as soon as it is complete. Resolves when
 * all of it has been heard. Rejects if there was nothing to hear, or when `signal` says that it has to be silent.
 */
export async function play(out: AudioContext, res: Response, signal: AbortSignal): Promise<void> {
  const type = res.headers.get('Content-Type') || '', rate = Number(/rate=(\d+)/.exec(type)?.[1]) || 24_000;
  const playing = new Set<AudioBufferSourceNode>();
  let ends = 0, quiet = () => {}; // `ends`: when everything so far will have been heard, on the clock of `out`

  const silenced = new Promise<never>((_, reject) => {
    signal.addEventListener('abort', () => {
      for (const source of playing) try { source.stop(); } catch { /* it had already ended */ }
      reject(signal.reason);
    }, { once: true });
  });
  silenced.catch(() => {}); // when it comes after the end, nobody waits for it

  const add = (sound: AudioBuffer) => {
    const source = out.createBufferSource(), at = ends > out.currentTime ? ends : out.currentTime + LEAD;
    source.buffer = sound;
    source.connect(out.destination);
    source.onended = () => { playing.delete(source); if (playing.size === 0) quiet(); };
    source.start(at);
    playing.add(source);
    ends = at + sound.duration;
  };

  if (/l16|pcm/i.test(type)) {
    let waiting = new Uint8Array(0); // not played yet: less than it is worth, or half a number
    const playWaiting = () => {
      const numbers = Math.floor(waiting.length / 2);
      if (numbers === 0) return;
      const sound = out.createBuffer(1, numbers, rate), samples = sound.getChannelData(0), from = new DataView(waiting.buffer);
      for (let i = 0; i < numbers; i++) samples[i] = from.getInt16(i * 2, true) / 32768;
      waiting = waiting.slice(numbers * 2);
      add(sound);
    };
    const reader = res.body!.getReader();
    try {
      for (;;) {
        const { done, value } = await inTime(QUIET_MS, reader.read(), silenced);
        if (done) break;
        const all = new Uint8Array(waiting.length + value.length);
        all.set(waiting);
        all.set(value, waiting.length);
        waiting = all;
        if (waiting.length >= LEAST * rate * 2) playWaiting();
      }
    } catch (err) {
      if (signal.aborted || ends === 0) throw err;
      console.warn('The voice broke off:', err);
    }
    playWaiting();
  } else {
    add(await out.decodeAudioData(await inTime(QUIET_MS, res.arrayBuffer(), silenced)));
  }

  if (ends === 0) throw new Error('Nothing to hear');
  if (playing.size === 0) return;
  const heard = new Promise<void>(resolve => {
    quiet = resolve;
    setTimeout(resolve, (ends - out.currentTime) * 1000 + 1000); // it never ends while the sound is switched off
  });
  await Promise.race([heard, silenced]);
}
