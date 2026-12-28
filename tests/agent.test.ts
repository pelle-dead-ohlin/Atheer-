import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Content } from '@google/genai';
import { converse } from '../src/lib/agent';

/** Answers from the model, in order. Remembers what it was given each time. */
function model(...answers: (Content | Error)[]) {
  const given: Content[][] = [];
  const ask = async (contents: Content[]) => {
    given.push(structuredClone(contents));
    const next = answers.shift();
    if (!next) throw new Error('asked more often than expected');
    if (next instanceof Error) throw next;
    return next;
  };
  return { ask, given };
}
const says = (text: string): Content => ({ role: 'model', parts: [{ text }] });
const wants = (...calls: { name: string; args?: Record<string, unknown>; id?: string }[]): Content =>
  ({ role: 'model', parts: calls.map((functionCall, i) => ({ functionCall, ...(i === 0 ? { thoughtSignature: 'c2lnbmVk' } : {}) })) });
const never = async () => { throw new Error('nothing to do here'); };

test('answers a question', async () => {
  const { ask, given } = model(says('It is Monday.'));
  const { text, contents } = await converse({ question: 'What day is it?', before: [], ask, act: never });
  assert.equal(text, 'It is Monday.');
  assert.deepEqual(given, [[{ role: 'user', parts: [{ text: 'What day is it?' }] }]]);
  assert.deepEqual(contents.at(-1), says('It is Monday.'));
});

test('does what the model wants, tells it what came of it, and passes on its last words', async () => {
  const wish = wants({ name: 'add_reminder', args: { title: 'Tablet', time: '08:00' }, id: 'call-1' });
  const { ask, given } = model(wish, says('I will remind you every day at eight.'));
  const done: unknown[] = [];
  const { text } = await converse({
    question: 'Remind me to take my tablet at eight', before: [], ask,
    act: async call => { done.push(call); return { ok: true, action_id: 'a1' }; },
  });
  assert.equal(text, 'I will remind you every day at eight.');
  assert.deepEqual(done, [{ name: 'add_reminder', args: { title: 'Tablet', time: '08:00' } }]);
  // The model's own turn has to go back exactly as it came, signature included, or Gemini refuses it
  assert.deepEqual(given[1][1], wish);
  assert.deepEqual(given[1][2], { role: 'user', parts: [{ functionResponse: { name: 'add_reminder', id: 'call-1', response: { ok: true, action_id: 'a1' } } }] });
});

test('does several things one after the other, in the order they were asked for', async () => {
  const { ask, given } = model(wants({ name: 'take_back' }, { name: 'add_reminder' }), says('Changed to nine.'));
  const order: string[] = [];
  await converse({
    question: 'No, at nine', before: [], ask,
    act: async ({ name }) => {
      order.push(`${name} starts`);
      await new Promise(r => setTimeout(r, name === 'take_back' ? 20 : 0));
      order.push(`${name} ends`);
      return { ok: true, name };
    },
  });
  assert.deepEqual(order, ['take_back starts', 'take_back ends', 'add_reminder starts', 'add_reminder ends']);
  assert.deepEqual(given[1][2].parts!.map(p => p.functionResponse!.name), ['take_back', 'add_reminder']);
});

test('tells the model when something could not be done', async t => {
  t.mock.method(console, 'error', () => {});
  const { ask, given } = model(wants({ name: 'send_message' }), says('I could not send it.'));
  const { text } = await converse({ question: 'Tell Sara', before: [], ask, act: async () => { throw new Error('no connection'); } });
  assert.equal(text, 'I could not send it.');
  assert.deepEqual(given[1][2].parts![0].functionResponse!.response, { ok: false, error: 'It did not work.' });
});

test('goes on from what was said before', async () => {
  const before = [{ role: 'user', parts: [{ text: 'Who is Sara?' }] }, says('Your daughter.')];
  const { ask, given } = model(says('At five.'));
  const { contents } = await converse({ question: 'When is she coming?', before, ask, act: never });
  assert.deepEqual(given[0].slice(0, 2), before);
  assert.equal(contents.length, 2, 'only this question and its answer are new');
});

test('keeps the model’s thoughts to itself', async () => {
  const { ask } = model({ role: 'model', parts: [{ text: 'She sounds tired.', thought: true }, { text: 'Good ' }, { text: 'night.' }] });
  assert.equal((await converse({ question: 'Good night', before: [], ask, act: never })).text, 'Good night.');
});

test('fails when the model cannot be reached, also halfway', async () => {
  await assert.rejects(converse({ question: 'Hello', before: [], ask: model(new Error('offline')).ask, act: never }), /offline/);
  const halfway = model(wants({ name: 'mark_done' }), new Error('offline'));
  await assert.rejects(converse({ question: 'Done', before: [], ask: halfway.ask, act: async () => ({ ok: true }) }), /offline/);
});

test('an answer without words is a failure', async () => {
  await assert.rejects(converse({ question: 'Hello', before: [], ask: model({ role: 'model' }).ask, act: never }), /empty/i);
});

test('does not go on forever', async () => {
  let done = 0;
  const ask = async () => wants({ name: 'mark_done' });
  await assert.rejects(converse({ question: 'Hello', before: [], ask, act: async () => { done++; return { ok: true }; } }), /too many/i);
  assert.ok(done <= 6, `it did ${done} things`);
});

// ---- Words that come along with an action

const both = (text: string, ...names: string[]): Content => ({ role: 'model', parts: [{ text }, ...names.map(name => ({ functionCall: { name, args: {} } }))] });
const once = async (turn: Content, outcome: object | Error) => {
  const { ask, given } = model(turn, says('Second thoughts.'));
  const result = await converse({ question: 'I took my tablet', before: [], ask, act: async () => { if (outcome instanceof Error) throw outcome; return { ...outcome }; } });
  return { ...result, trips: given.length };
};

test('words that come with an action are the answer once it has worked, without asking again', async () => {
  const { text, contents, trips } = await once(both('Well done, I marked it.', 'mark_done'), { ok: true, action_id: '1' });
  assert.equal(text, 'Well done, I marked it.');
  assert.equal(trips, 1);
  assert.deepEqual(contents.map(c => c.role), ['user', 'model', 'user', 'model'], 'so that the next question can follow');
  assert.deepEqual(contents[1], both('Well done, I marked it.', 'mark_done'), 'its own turn stays as it came');
  assert.deepEqual(contents[3], says('Well done, I marked it.'));
});

test('but it is never said that something is done when it is not', async t => {
  t.mock.method(console, 'error', () => {});
  for (const outcome of [{ ok: false, error: 'That day does not exist.' }, {}, new Error('no connection')]) {
    const { text, trips } = await once(both('I marked it.', 'mark_done'), outcome);
    assert.equal(text, 'Second thoughts.');
    assert.equal(trips, 2);
  }
});

test('nor when it first had to look, or when there is something it could not know', async () => {
  assert.equal((await once(both('Let me see.', 'read_schedule'), { ok: true, reminders: [] })).trips, 2);
  assert.equal((await once(both('Let me see.', 'mark_done', 'read_schedule'), { ok: true })).trips, 2);
  assert.equal((await once(both('Every day at eight, from today.', 'add_reminder'), { ok: true, tell: 'It starts tomorrow.' })).trips, 2);
});

test('its thoughts are not an answer', async () => {
  const turn: Content = { role: 'model', parts: [{ text: 'They took it, so mark it.', thought: true }, { functionCall: { name: 'mark_done', args: {} } }] };
  assert.equal((await once(turn, { ok: true })).text, 'Second thoughts.');
});
