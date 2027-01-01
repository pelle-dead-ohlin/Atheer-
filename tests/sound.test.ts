import assert from 'node:assert/strict';
import { test } from 'node:test';
import { play } from '../src/lib/sound';

// Playing sound while the rest of it is still on its way.

const RATE = 24000, SECOND = RATE * 2; // bytes

/** A loudspeaker that only writes down what it is told to play. Everything ends at once, unless it `goesOn`. */
function loudspeaker(goesOn = false) {
  const played: { at: number; samples: number[]; stopped: boolean }[] = [];
  const out = {
    currentTime: 10, destination: {}, decoded: 0,
    createBuffer: (_: number, length: number, rate: number) => {
      const data = new Float32Array(length);
      return { duration: length / rate, getChannelData: () => data, data };
    },
    createBufferSource: () => {
      const one = { at: -1, samples: [] as number[], stopped: false };
      const source = {
        buffer: null as { data: Float32Array } | null, onended: null as null | (() => void), connect() {},
        start(at = out.currentTime) { one.at = at; one.samples = [...source.buffer!.data]; played.push(one); if (!goesOn) setTimeout(() => source.onended?.(), 0); },
        stop() { one.stopped = true; },
      };
      return source;
    },
    decodeAudioData: async (all: ArrayBuffer) => { out.decoded = all.byteLength; return out.createBuffer(1, RATE, RATE); },
  };
  return { out: out as never as AudioContext & { currentTime: number; decoded: number }, played };
}
/** An answer of the server that arrives in these pieces, whenever the test sends them */
function arriving(type = 'audio/l16; rate=24000; channels=1') {
  let to!: ReadableStreamDefaultController<Uint8Array>;
  const res = new Response(new ReadableStream<Uint8Array>({ start(controller) { to = controller; } }), { headers: { 'Content-Type': type } });
  const soon = () => new Promise(resolve => setTimeout(resolve, 5));
  return { res, send: async (bytes: Uint8Array) => { to.enqueue(bytes); await soon(); }, end: async () => { to.close(); await soon(); }, fail: async () => { to.error(new Error('cut off')); await soon(); } };
}
const listening = () => new AbortController().signal;
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.001, `${a} is not ${b}`);

test('starts with the first piece, and puts the next one right behind it', async () => {
  const { out, played } = loudspeaker(), { res, send, end } = arriving();
  const heard = play(out, res, listening());
  await send(new Uint8Array(SECOND));
  assert.equal(played.length, 1, 'before the rest has arrived');
  assert.ok(played[0].at > 10 && played[0].at < 10.3, 'almost at once');
  out.currentTime = 10.5;
  await send(new Uint8Array(SECOND / 2));
  near(played[1].at, played[0].at + 1);
  await end();
  await heard;
});

test('reads the numbers as they are sent, also when one is cut in half', async () => {
  const { out, played } = loudspeaker(), { res, send, end } = arriving();
  const heard = play(out, res, listening());
  const all = new Uint8Array(SECOND);
  new DataView(all.buffer).setInt16(0, 16384, true);
  new DataView(all.buffer).setInt16(20_000, -32768, true);
  await send(all.slice(0, 20_001));
  await send(all.slice(20_001));
  await end();
  await heard;
  const samples = played.flatMap(p => p.samples);
  assert.equal(samples.length, RATE);
  assert.equal(samples[0], 0.5);
  assert.equal(samples[10_000], -1);
});

test('when the next piece comes too late there is a pause, and nothing is played twice or at the same time', async () => {
  const { out, played } = loudspeaker(), { res, send, end } = arriving();
  const heard = play(out, res, listening());
  await send(new Uint8Array(SECOND));
  out.currentTime = 15;
  await send(new Uint8Array(SECOND));
  assert.ok(played[1].at > 15 && played[1].at < 15.3);
  await end();
  await heard;
});

test('crumbs are put together before they are played, and the last ones are not forgotten', async () => {
  const { out, played } = loudspeaker(), { res, send, end } = arriving();
  const heard = play(out, res, listening());
  for (let i = 0; i < 4; i++) await send(new Uint8Array(200));
  assert.equal(played.length, 0);
  await end();
  await heard;
  assert.equal(played.length, 1);
  assert.equal(played[0].samples.length, 400);
});

test('is silent at once when it has to be', async () => {
  const { out, played } = loudspeaker(true), { res, send } = arriving(), stop = new AbortController();
  const heard = play(out, res, stop.signal);
  await send(new Uint8Array(SECOND));
  stop.abort();
  await assert.rejects(heard);
  assert.equal(played.length, 1);
  assert.ok(played.every(p => p.stopped));
});

test('a file is played as a whole', async () => {
  const { out, played } = loudspeaker(), { res, send, end } = arriving('audio/wav');
  const heard = play(out, res, listening());
  await send(new Uint8Array(30));
  await send(new Uint8Array(14));
  assert.equal(played.length, 0);
  await end();
  await heard;
  assert.equal(out.decoded, 44);
  assert.equal(played.length, 1);
});

test('if it is cut off after it began, what there is can still be heard', async t => {
  t.mock.method(console, 'warn', () => {});
  const { out, played } = loudspeaker(), { res, send, fail } = arriving();
  const heard = play(out, res, listening());
  await send(new Uint8Array(SECOND));
  await fail();
  await heard;
  assert.equal(played.length, 1);
});

test('but with nothing to hear, it says so', async () => {
  for (const how of ['end', 'fail'] as const) {
    const { out } = loudspeaker(), answer = arriving();
    const heard = play(out, answer.res, listening());
    heard.catch(() => {});
    await answer[how]();
    await assert.rejects(heard, how);
  }
});
