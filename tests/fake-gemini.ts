import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import express, { RequestHandler } from 'express';
import type { GenerateContentParameters } from '@google/genai';

/** Runs one route of the server with a stand-in for Gemini, which gives these answers one after the other. `given` is what it was asked. */
export async function serve(t: TestContext, route: (ai: never) => RequestHandler, ...answers: (object | Error)[]) {
  const given: GenerateContentParameters[] = [];
  const ai = { models: { generateContent: async (params: GenerateContentParameters) => {
    given.push(params);
    const next = answers.shift();
    if (next instanceof Error) throw next;
    return next;
  } } };
  const listening = express().use(express.json({ limit: '10mb' })).post('/', route(ai as never)).listen(0);
  t.after(() => listening.close());
  const post = (body: unknown) => fetch(`http://127.0.0.1:${(listening.address() as AddressInfo).port}/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  return { given, post };
}

/** One answer of the model */
export const turn = (...parts: object[]) => ({ candidates: [{ content: { role: 'model', parts } }] });
export const json = (value: unknown) => turn({ text: JSON.stringify(value) });
