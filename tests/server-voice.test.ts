import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test, TestContext } from 'node:test';
import { GoogleGenAI } from '@google/genai';
import express from 'express';
import { wake } from '../server/gemini';
import { voiceRoute } from '../server/voice';

// Atheer's voice, passed on while it is still being made.

const PCM = 'audio/l16; rate=24000; channels=1';
const piece = (bytes: number[], mimeType = PCM) => ({ candidates: [{ content: { parts: [{ inlineData: { data: Buffer.from(bytes).toString('base64'), mimeType } }] } }] });

/** The route with a voice that gives these pieces. A function is waited for, or thrown out of. */
async function serve(t: TestContext, ...pieces: (object | (() => Promise<unknown>))[]) {
  const given: { contents: unknown; config: { abortSignal: AbortSignal } }[] = [];
  const ai = { models: { generateContentStream: async (params: never) => {
    given.push(params);
    return (async function* () { for (const one of pieces) if (typeof one === 'function') await one(); else yield one; })();
  } } };
  const listening = express().use(express.json(), wake).post('/', voiceRoute(ai as never)).listen(0);
  t.after(() => { listening.closeAllConnections(); listening.close(); });
  const post = (body: unknown, signal?: AbortSignal) => fetch(`http://127.0.0.1:${(listening.address() as AddressInfo).port}/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  return { given, post };
}
const bytes = async (res: Response) => [...new Uint8Array(await res.arrayBuffer())];

test('gives the first piece away before the last one is made', async t => {
  let finish = () => {};
  const { given, post } = await serve(t, piece([1, 2, 3, 4]), () => new Promise<void>(resolve => { finish = resolve; }), piece([5, 6]));
  const res = await post({ text: 'Good morning.' });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type')!, /l16.*rate=24000/);
  const reader = res.body!.getReader();
  assert.deepEqual([...(await reader.read()).value!], [1, 2, 3, 4], 'while the rest is still being made');
  finish();
  assert.deepEqual([...(await reader.read()).value!], [5, 6]);
  assert.equal((await reader.read()).done, true);
  assert.match(JSON.stringify(given[0].contents), /Good morning\./);
});

test('says which format it is when it is not raw sound', async t => {
  const { post } = await serve(t, piece([82, 73, 70, 70], 'audio/wav'));
  const res = await post({ text: 'Hello' });
  assert.equal(res.headers.get('content-type'), 'audio/wav');
  assert.deepEqual(await bytes(res), [82, 73, 70, 70]);
});

test('says so when there is nothing to hear', async t => {
  t.mock.method(console, 'error', () => {});
  const silent = { candidates: [{ content: { parts: [{ text: 'no' }] } }] };
  for (const pieces of [[], [silent], [() => Promise.reject(new Error('busy'))]]) {
    const { post } = await serve(t, ...pieces);
    const res = await post({ text: 'Hello' });
    assert.equal(res.status, 502);
    assert.equal(typeof (await res.json()).error, 'string');
  }
});

test('when it breaks off in the middle, the page can tell', async t => {
  t.mock.method(console, 'error', () => {});
  const { post } = await serve(t, piece([1, 2]), () => new Promise(resolve => setTimeout(resolve, 30)), () => Promise.reject(new Error('gone')));
  const res = await post({ text: 'Hello' });
  assert.equal(res.status, 200);
  await assert.rejects(res.arrayBuffer());
});

test('stops when nobody is listening any more', async t => {
  const { given, post } = await serve(t, piece([1, 2]), () => new Promise(() => {}));
  const closed = new AbortController(), res = await post({ text: 'A long story' }, closed.signal);
  await res.body!.getReader().read();
  assert.equal(given[0].config.abortSignal.aborted, false);
  closed.abort();
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(given[0].config.abortSignal.aborted, true);
});

test('with Google’s own library, against a stand-in for its server', async t => {
  let asked: { url: string; body: any } | undefined, finish = () => {}, left = false;
  const google = express().use(express.json()).use((req, res) => {
    asked = { url: req.originalUrl, body: req.body };
    res.on('close', () => { left = true; });
    res.set('Content-Type', 'text/event-stream');
    const send = (one: object) => res.write(`data: ${JSON.stringify(one)}\r\n\r\n`);
    send(piece([1, 2, 3, 4]));
    finish = () => { send(piece([5, 6])); res.end(); };
  }).listen(0);
  const ai = new GoogleGenAI({ apiKey: 'not-a-key', httpOptions: { baseUrl: `http://127.0.0.1:${(google.address() as AddressInfo).port}` } });
  const ours = express().use(express.json()).post('/', voiceRoute(ai)).listen(0);
  t.after(() => { for (const one of [google, ours]) { one.closeAllConnections(); one.close(); } });
  const post = (signal?: AbortSignal) => fetch(`http://127.0.0.1:${(ours.address() as AddressInfo).port}/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'صباح الخير' }), signal,
  });

  const reader = (await post()).body!.getReader();
  assert.deepEqual([...(await reader.read()).value!], [1, 2, 3, 4], 'while Google is still sending');
  finish();
  assert.deepEqual([...(await reader.read()).value!], [5, 6]);
  assert.match(asked!.url, /gemini-3\.8-flash-tts:streamGenerateContent\?alt=sse/);
  assert.equal(asked!.body.contents[0].parts[0].text, 'صباح الخير');
  assert.deepEqual(asked!.body.generationConfig, { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } } });

  left = false;
  const closed = new AbortController();
  await (await post(closed.signal)).body!.getReader().read();
  closed.abort();
  await new Promise(resolve => setTimeout(resolve, 150));
  assert.equal(left, true, 'Google is not kept waiting when nobody listens any more');
});

test('waking the server asks the AI for nothing', async t => {
  const { given, post } = await serve(t, piece([1, 2]));
  assert.equal((await post({ wake: true })).status, 204);
  assert.equal(given.length, 0);
});

for (const [what, wrong] of Object.entries({ 'nothing': {}, 'only spaces': { text: '  ' }, 'no words': { text: 5 }, 'far too much': { text: 'x'.repeat(4001) } })) {
  test(`refuses ${what}`, async t => {
    const { given, post } = await serve(t, piece([1, 2]));
    assert.equal((await post(wrong)).status, 400);
    assert.equal(given.length, 0);
  });
}
