import type { Content } from '@google/genai';

// How Atheer gets something done: it asks the model, does what the model wants, tells it what came of that,
// and goes on until there is an answer. The model is on the server and can't touch the family's data. Whatever
// happens is done here, as the person who is signed in, so Atheer can never do more than they could themselves.

/** One thing the model wants done */
export interface Call {
  name: string;
  args: Record<string, unknown>;
}
/** What came of it, in words the model can use. `tell` is something it could not know, and has to say. */
export type Outcome = Record<string, unknown>;

const MOST_ROUNDS = 6;

export async function converse({ question, before, ask, act }: {
  question: string;
  /** What was said and done before, exactly as it was then */
  before: Content[];
  /** One turn of the model */
  ask: (contents: Content[]) => Promise<Content>;
  act: (call: Call) => Promise<Outcome>;
}): Promise<{ text: string; contents: Content[] }> {
  const contents: Content[] = [{ role: 'user', parts: [{ text: question }] }];

  for (let round = 0; round < MOST_ROUNDS; round++) {
    const turn = await ask([...before, ...contents]);
    contents.push(turn); // unchanged: it carries a signature that Gemini wants back
    const parts = turn.parts || [], calls = parts.flatMap(p => p.functionCall || []);
    const text = parts.filter(p => !p.thought).map(p => p.text || '').join('').trim();

    if (calls.length === 0) {
      if (!text) throw new Error('Empty reply');
      return { text, contents };
    }

    const answers = [];
    for (const { id, name = '', args = {} } of calls) { // in order: "not at eight, at nine" takes one back before it adds the other
      const response = await act({ name, args }).catch((err): Outcome => {
        console.error(`Atheer could not do ${name}:`, err);
        return { ok: false, error: 'It did not work.' };
      });
      answers.push({ functionResponse: { ...(id ? { id } : {}), name, response } });
    }
    contents.push({ role: 'user', parts: answers });

    // The words that came along were meant for when it has worked. Then there is nothing left to ask the model.
    const worked = answers.every(({ functionResponse: { name, response } }) => response.ok === true && !response.tell && !name.startsWith('read_'));
    if (text && worked) {
      contents.push({ role: 'model', parts: [{ text }] });
      return { text, contents };
    }
  }
  throw new Error('Too many rounds');
}
