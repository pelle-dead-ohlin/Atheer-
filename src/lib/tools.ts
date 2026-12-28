import type { NewReminder } from './actions';
import type { Call, Outcome } from './agent';
import { addDays, canMarkDone, CareClock, firstDay, ReminderView } from './care';
import type { Line } from './checkin';

// What Atheer can do, and what it may not. The model only knows these by name (server/agent.ts describes them to it).
// What it asks for is checked here first, because it can get a time or a name wrong. Answers are for the model, in English.

/** Something Atheer did, as it is shown and kept */
export type Deed =
  | { kind: 'reminder'; title: string; time: string; repeat: 'daily' | 'once'; day: string } // `day`: the first or only one
  | { kind: 'done'; title: string }
  | { kind: 'message'; text: string }
  | { kind: 'note'; text: string }
  | { kind: 'alert' }
  | { kind: 'back'; deed: Deed }; // taken back

export type Undo = () => Promise<unknown>;
export interface Done {
  id: string;
  deed: Deed;
  /** Gone once it has been used. A message or an alert never has it. */
  undo?: Undo;
}

/** What Atheer looks at, one at a time, when it needs it for an answer. It starts with nothing but a name, the day and the time. */
export type Look = 'schedule' | 'notes' | 'week' | 'family';

/** What Atheer can reach. Every save resolves once it has arrived. What this person can't do is left out. */
export interface Hands {
  /** Where the person being cared for lives */
  clock: CareClock;
  reminders: ReminderView[];
  look: Partial<Record<Look, () => object>>;
  looked: (what: Look) => void;
  /** Only while Atheer is asking how they are */
  tellFamily?: (line: Line) => void;
  addReminder?: (r: NewReminder) => Promise<Undo>;
  markDone: (r: ReminderView) => Promise<Undo>;
  sendMessage?: (text: string) => Promise<unknown>;
  addNote?: (text: string) => Promise<Undo>;
  keepNote?: () => void;
  alertFamily: () => void;
}

const no = (error: string): Outcome => ({ ok: false, error });
const words = (value: unknown, most: number) => (typeof value === 'string' ? value.trim().slice(0, most) : '');

const SLOW_MS = 8000;
const SLOW = Symbol();
/** Without a connection a save doesn't fail, it waits. Nobody should have to wait for that. */
const inTime = <T>(save: Promise<T>) => {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<typeof SLOW>(resolve => { timer = setTimeout(resolve, SLOW_MS, SLOW); });
  return Promise.race([save, late]).finally(() => clearTimeout(timer));
};
const slow = () => no('The connection is slow, so it is not certain that this was saved. Say so.');

const isDay = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(`${date}T00:00:00Z`)) && addDays(date, 0) === date;

/** Does one thing, and adds it to `done`, which lasts as long as the conversation. */
export async function act({ name, args }: Call, hands: Hands, done: Done[]): Promise<Outcome> {
  const { clock } = hands;
  const did = (deed: Deed, undo?: Undo): Outcome => {
    const id = String(done.length + 1);
    done.push({ id, deed, undo });
    return undo ? { ok: true, action_id: id } : { ok: true };
  };

  if (name.startsWith('read_')) {
    const what = name.slice('read_'.length) as Look;
    if (!Object.hasOwn(hands.look, what)) return no('There is nothing to look at.');
    hands.looked(what);
    return { ok: true, ...hands.look[what]!() };
  }

  switch (name) {
    case 'add_reminder': {
      if (!hands.addReminder) return no('Nobody is being cared for in this family yet, so there is no schedule.');
      const title = words(args.title, 200), time = words(args.time, 5), wanted = words(args.date, 10);
      const type = (['medication', 'appointment', 'check-in'] as const).find(kind => kind === args.kind) || 'check-in';
      const repeat = args.repeat === 'once' ? 'once' : 'daily';
      if (!title) return no('Ask what the reminder is for.');
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return no('Ask at what time. Then give it as HH:mm.');

      const day = repeat === 'once' && wanted ? wanted : firstDay(time, clock);
      if (!isDay(day)) return no('That day does not exist. Ask which day.');
      if (day < clock.date || (day === clock.date && time < clock.time)) return no('That moment has already passed. Ask which day they mean.');
      const same = hands.reminders.some(r => r.title.trim().toLowerCase() === title.toLowerCase() && r.time === time
        && (r.repeat !== 'once' || (repeat === 'once' && r.date === day)));
      if (same) return no('This is already in the schedule.');
      const asks = type === 'check-in' && repeat === 'daily' && args.atheer_asks === true;
      const already = asks && hands.reminders.find(r => r.asks);
      if (already) return no(`Atheer already asks every day at ${already.time}. A family member can change that time under the schedule.`);

      const undo = await inTime(hands.addReminder({ title, time, type, repeat, ...(repeat === 'once' ? { date: day } : {}), ...(asks ? { asks } : {}) }));
      if (undo === SLOW) return slow();
      const first_day = day === clock.date ? 'today' : day === addDays(clock.date, 1) ? 'tomorrow' : day;
      const passed = day !== clock.date && !(repeat === 'once' && wanted);
      return { ...did({ kind: 'reminder', title, time, repeat, day }, undo), first_day, ...(passed ? { tell: 'Today that time has already passed, so the first time is tomorrow. Say so.' } : {}) };
    }

    case 'mark_done': {
      const r = hands.reminders.find(one => one.id === args.reminder_id);
      if (!r) return no('There is no reminder with this id. Look in the schedule.');
      if (r.state === 'done') return no('This was already marked as done.');
      if (!canMarkDone(r)) return no(`This is for ${r.day}, not for today.`);
      const undo = await inTime(hands.markDone(r));
      return undo === SLOW ? slow() : did({ kind: 'done', title: r.title }, undo);
    }

    case 'send_message': {
      const text = words(args.text, 2000);
      if (!hands.sendMessage) return no('Nobody else has joined the family yet, so nobody would read it.');
      if (!text) return no('Ask what the message should say.');
      return await inTime(hands.sendMessage(text)) === SLOW ? slow() : did({ kind: 'message', text });
    }

    case 'add_note': {
      const text = words(args.text, 2000);
      if (!hands.addNote) break;
      if (!text) return no('Ask what the note should say.');
      const undo = await inTime(hands.addNote(text));
      return undo === SLOW ? slow() : did({ kind: 'note', text }, undo);
    }

    case 'keep_note':
      if (!hands.keepNote) break;
      hands.keepNote();
      return { ok: true };

    case 'tell_family': {
      const en = words(args.english, 300), ar = words(args.arabic, 300);
      if (!hands.tellFamily) break;
      if (!en || !ar) return no('Give the line in both languages.');
      hands.tellFamily({ en, ar });
      return { ok: true };
    }

    case 'alert_family':
      hands.alertFamily();
      return { ok: true, note: 'It is on its way, but it is not certain that anyone has seen it. The screen shows whether it arrived.' };

    case 'take_back': {
      const one = done.find(d => d.id === args.action_id), undo = one?.undo;
      if (!undo) return no('This cannot be taken back.');
      one.undo = undefined; // before waiting for it, or a second tap would do it twice
      try {
        if (await inTime(undo()) === SLOW) return slow();
      } catch (err) {
        one.undo = undo;
        throw err;
      }
      return did({ kind: 'back', deed: one.deed });
    }
  }
  return no('Atheer cannot do this.');
}
