import {
  addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { AlertType, EmergencyAlert, Family, Reminder, Stock, Summary, Taker, UserProfile, UserRole } from '../types';
import { CareClock, firstDay, ReminderView } from './care';
import type { Line } from './checkin';
import { lastMark } from './doses';
import { ring } from './push';
import type { Wrote } from './shown';
import { Box, buyerOf, buying, newStocks, recounted, refilled, uncounted, warned } from './stock';
import { Missed, stillOpen } from './watch';

/** Off: asking for help alerts the family and phones nobody. Set to true to bring the call button back. */
export const EMERGENCY_CALLS: boolean = false;

/** Ambulance in the UAE. With calls on, each family can change it from the family menu. */
export const DEFAULT_EMERGENCY_NUMBER = '998';

// ---- Families ------------------------------------------------------------------

// No 0/O or 1/I, so codes can be read out over the phone.
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function newFamilyCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

type NewProfile = Omit<UserProfile, 'familyId'>;

/** `store`: another connection to the database, for someone who is not the one signed in on this page */
export async function createFamily(profile: NewProfile, name: string, store = db, sample = false): Promise<UserProfile> {
  const familyRef = doc(collection(store, 'families'));
  const code = newFamilyCode();
  const createdAt = new Date().toISOString();
  const fullProfile: UserProfile = { ...profile, familyId: familyRef.id };

  const batch = writeBatch(store);
  batch.set(familyRef, { name: name || 'Our Care Circle', code, members: [profile.uid], createdAt, ...(sample ? { sample } : {}) });
  batch.set(doc(store, 'familyCodes', code), { familyId: familyRef.id, createdAt });
  batch.set(doc(store, 'profiles', profile.uid), fullProfile);
  await batch.commit();
  return fullProfile;
}

export async function joinFamily(profile: NewProfile, rawCode: string, store = db): Promise<UserProfile> {
  const code = rawCode.trim().toUpperCase();
  const lookup = /^[A-Z0-9]{6,8}$/.test(code) ? await getDoc(doc(store, 'familyCodes', code)) : null;
  if (!lookup?.exists()) {
    throw Object.assign(new Error('Family code not found'), { code: 'atheer/code-not-found' });
  }

  const familyId: string = lookup.data().familyId;
  const fullProfile: UserProfile = { ...profile, familyId };

  const batch = writeBatch(store);
  batch.set(doc(store, 'families', familyId, 'joinProofs', profile.uid), { code, createdAt: new Date().toISOString() });
  batch.update(doc(store, 'families', familyId), { members: arrayUnion(profile.uid) });
  batch.set(doc(store, 'profiles', profile.uid), fullProfile);
  await batch.commit();
  return fullProfile;
}

/** Families created before codes had their own lookup need one, or nobody can join them. */
export async function ensureCodeLookup(familyId: string, code: string) {
  const ref = doc(db, 'familyCodes', code);
  if (!(await getDoc(ref)).exists()) {
    await setDoc(ref, { familyId, createdAt: new Date().toISOString() });
  }
}

/** Replaces the join code; the old one stops working straight away. */
export async function replaceFamilyCode(familyId: string, oldCode: string) {
  await ensureCodeLookup(familyId, oldCode); // the rules only let a registered code be removed
  const code = newFamilyCode();
  const batch = writeBatch(db);
  batch.update(doc(db, 'families', familyId), { code });
  batch.set(doc(db, 'familyCodes', code), { familyId, createdAt: new Date().toISOString() });
  batch.delete(doc(db, 'familyCodes', oldCode));
  await batch.commit();
}

export const updateFamily = (familyId: string, changes: Partial<Pick<Family, 'emergencyNumber'>>) =>
  updateDoc(doc(db, 'families', familyId), changes);

// ---- Emergency alerts ------------------------------------------------------------

/**
 * `said` are the words that raised it, if any. `saved` resolves once the alert has arrived.
 * With an `id` of its own, it stays one alert, however many devices raise it.
 */
export function createAlert(profile: UserProfile, type: AlertType, elderlyId: string, said = '', id?: string): { id: string; saved: Promise<void> } {
  const alerts = collection(db, 'families', profile.familyId, 'emergencyAlerts'), ref = id ? doc(alerts, id) : doc(alerts);
  const saved = setDoc(ref, {
    elderlyId,
    familyId: profile.familyId,
    raisedBy: profile.uid,
    ...(said ? { said } : {}),
    type,
    status: 'active',
    priority: type === 'manual_sos' ? 'high' : 'critical',
    timestamp: new Date().toISOString(),
  }).then(() => {
    // Add where they are, if the device will say. The alert itself never waits for this.
    if (profile.role !== UserRole.ELDERLY || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        updateDoc(ref, {
          location: { lat: coords.latitude, lng: coords.longitude, updatedAt: new Date().toISOString() },
        }).catch(err => console.error('Could not add location to alert:', err));
      },
      err => console.warn('No location for alert:', err.message),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    );
  });
  return { id: ref.id, saved };
}

/** Tells everyone, and above all the person who needs help, that this person is coming. Or that they can't, after all. */
export const setGoing = (profile: UserProfile, alertId: string, going: boolean) =>
  updateDoc(doc(db, 'families', profile.familyId, 'emergencyAlerts', alertId), {
    [`going.${profile.uid}`]: going ? { name: profile.displayName, at: new Date().toISOString() } : deleteField(),
  });

export const resolveAlert = (profile: UserProfile, alertId: string) =>
  updateDoc(doc(db, 'families', profile.familyId, 'emergencyAlerts', alertId), {
    status: 'resolved',
    resolvedBy: profile.uid,
    resolvedByName: profile.displayName,
    resolvedAt: new Date().toISOString(),
  });

/** Every call for help about this person since then, also the ones that have been cleared */
export async function callsSince(familyId: string, elderlyId: string, since: Date): Promise<EmergencyAlert[]> {
  const found = await getDocs(query(collection(db, 'families', familyId, 'emergencyAlerts'), where('timestamp', '>=', since.toISOString())));
  return found.docs.map(d => ({ id: d.id, ...d.data() }) as EmergencyAlert)
    .filter(a => a.elderlyId === elderlyId)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

// ---- Reminders ---------------------------------------------------------------------

export type NewReminder = Pick<Reminder, 'title' | 'time' | 'type' | 'asks' | 'ends'> & { repeat: 'daily' | 'once'; date?: string; stock?: { count?: number; each: number } };

const reminder = (familyId: string, id: string) => doc(db, 'families', familyId, 'reminders', id);

/** `clock`: the day and the time where they live */
const newReminder = (elderlyId: string, r: NewReminder, clock: CareClock, stock?: Stock) => ({
  elderlyId,
  title: r.title.trim(),
  time: r.time,
  type: r.type,
  repeat: r.repeat,
  ...(r.repeat === 'once' ? { date: r.date } : {}),
  ...(r.asks ? { asks: true } : {}),
  ...(r.ends ? { ends: r.ends } : {}),
  ...(stock ? { stock } : {}),
  starts: r.repeat === 'once' ? r.date : firstDay(r.time, clock),
  status: 'pending',
  voiceNotice: true,
  timestamp: new Date().toISOString(),
});

/** All of them, or none. `theirs`: the reminders of this person as they are saved, because a medicine shares its box with those */
export async function addReminders(familyId: string, elderlyId: string, reminders: NewReminder[], clock: CareClock, theirs: Reminder[]): Promise<string[]> {
  const batch = writeBatch(db), { stocks, changed } = newStocks(elderlyId, reminders, theirs, clock.date);
  const refs = reminders.map(() => doc(collection(db, 'families', familyId, 'reminders')));
  reminders.forEach((r, i) => batch.set(refs[i], newReminder(elderlyId, r, clock, stocks[i])));
  for (const { id, stock } of changed) batch.update(reminder(familyId, id), { stock });
  await batch.commit();
  return refs.map(ref => ref.id);
}

/** Gives back its id */
export const addReminder = async (familyId: string, elderlyId: string, r: NewReminder, clock: CareClock, theirs: Reminder[]) =>
  (await addReminders(familyId, elderlyId, [r], clock, theirs))[0];

/** Marks it as done for `r.day`, which just after midnight can be yesterday. Every mark is kept. */
export function completeReminder(profile: UserProfile, r: ReminderView) {
  const at = new Date().toISOString(), by = profile.displayName;
  return updateDoc(reminder(profile.familyId, r.id), {
    lastCompletedDate: r.day,
    completedAt: at,
    completedByName: by,
    [`history.${r.day}`]: { at, by, time: r.time || '', ...(profile.uid === r.elderlyId ? { own: true } : {}) },
  });
}

/** As it was before it was marked for `day` */
function unmarked(r: Reminder, day: string) {
  const last = lastMark(r, day);
  return {
    lastCompletedDate: last?.day || deleteField(),
    completedAt: last?.mark.at || deleteField(),
    completedByName: last?.mark.by || deleteField(),
  };
}

export const undoReminder = (familyId: string, r: ReminderView) =>
  updateDoc(reminder(familyId, r.id), { ...unmarked(r, r.day), [`history.${r.day}`]: deleteField() });

/** From now on at another time. What is waiting today still is. */
export const moveReminder = (familyId: string, r: Reminder, time: string) => updateDoc(reminder(familyId, r.id), { time });

/** The daily check-in at another time. If that is still ahead today Atheer asks today, also when it has asked before. If not, tomorrow. */
export const moveCheckIn = (familyId: string, r: Reminder, time: string, title: string, clock: CareClock) =>
  updateDoc(reminder(familyId, r.id), {
    time, title, timestamp: new Date().toISOString(),
    ...(time >= clock.time && r.lastCompletedDate === clock.date ? unmarked(r, clock.date) : {}),
  });

/** Someone in the family has looked at the better time that Atheer suggests, and keeps this one */
export const keepTime = (familyId: string, r: Reminder, today: string) => updateDoc(reminder(familyId, r.id), { keptOn: today });

/** Takes it out of the schedule. What is known about a medicine stays, or last week would look different tomorrow. */
export const removeReminder = (familyId: string, r: Reminder, today: string) =>
  (r.type === 'medication' && (r.history || (r.starts || today) < today) ? updateDoc(reminder(familyId, r.id), { removedOn: today }) : deleteReminder(familyId, r.id));

export const deleteReminder = (familyId: string, id: string) => deleteDoc(reminder(familyId, id));

// ---- Missed and low medicine ----------------------------------------------------------

type Fields = Partial<Pick<Reminder, 'stock' | 'watch'>>;
type Update = (id: string, field: keyof Fields, value: Fields[keyof Fields]) => void;

/**
 * These reminders as the database has them now, or nothing for one that is gone. Then `change` writes, all of it or none,
 * and `wrote` is what. Without a value the field goes.
 */
const withFresh = <T>(familyId: string, ids: string[], change: (fresh: (Reminder | undefined)[], update: Update) => T): Promise<{ given: T; wrote: Wrote[] }> =>
  runTransaction(db, async t => {
    const found = await Promise.all(ids.map(id => t.get(reminder(familyId, id))));
    const fresh = found.map(d => (d.exists() ? { id: d.id, ...d.data() } as Reminder : undefined)), wrote: Wrote[] = [];
    const given = change(fresh, (id, field, is) => {
      t.update(reminder(familyId, id), { [field]: is || deleteField() });
      wrote.push({ id, field, was: fresh.find(r => r?.id === id)?.[field], is });
    });
    return { given, wrote };
  });

/** The same for every reminder that takes from a box, also those that this device does not know of yet, and removed ones. And for `others` */
async function withBox<T>(familyId: string, box: string, change: (fresh: Reminder[], update: Update) => T, others: string[] = []): Promise<{ given: T; wrote: Wrote[] }> {
  const { docs } = await getDocs(query(collection(db, 'families', familyId, 'reminders'), where('stock.box', '==', box)));
  return withFresh(familyId, [...new Set([...docs.map(d => d.id), ...others])], (fresh, update) => change(fresh.filter(r => !!r), update));
}

const takerNow = (profile: UserProfile): Taker => ({ uid: profile.uid, name: profile.displayName, at: new Date().toISOString() });

/** Of several devices that want to tell the family, one gets the reminders back. The others get what is left, usually nothing. */
export const claimMissed = async (familyId: string, m: Missed): Promise<ReminderView[]> =>
  (await withFresh(familyId, m.reminders.map(r => r.id), (fresh, update) => m.reminders.filter((r, i) => {
    const one = fresh[i];
    if (!one || !stillOpen(one, m.day, m.time)) return false;
    const taker = one.watch?.day === m.day && one.watch.taker;
    update(r.id, 'watch', { day: m.day, told: new Date().toISOString(), ...(taker ? { taker } : {}) });
    return true;
  }))).given;

/** The same for a box. Nothing if somebody has counted or bought more in the meantime. */
export const claimLow = async (familyId: string, box: Box): Promise<'low' | 'last' | undefined> =>
  (await withBox(familyId, box.box, (fresh, update) => {
    const mine = warned(box, fresh);
    for (const { id, stock } of mine) update(id, 'stock', stock);
    return mine.length > 0 ? box.level : undefined;
  })).given;

/**
 * This person will check on them, or can't after all. Read first: another device may just have told the family, and
 * writing over that would tell them twice. `given` is who was checking on each before. With that as `before`, whoever
 * this person took over from has it again.
 */
export const setChecking = (profile: UserProfile, rs: ReminderView[], on: boolean, before: (Taker | undefined)[] = []) =>
  withFresh(profile.familyId, rs.map(r => r.id), (fresh, update) => rs.map((r, i): Taker | undefined => {
    const one = fresh[i];
    if (!one) return undefined;
    const { taker, ...watch } = one.watch?.day === r.day ? one.watch : { day: r.day, taker: undefined };
    const next = on ? takerNow(profile) : before[i];
    if (on || taker?.uid === profile.uid) update(r.id, 'watch', { ...watch, ...(next ? { taker: next } : {}) });
    return taker;
  }));

/** The same for buying more. Nothing is written if somebody has counted or bought more in the meantime. */
export const setBuying = (profile: UserProfile, box: Box, on: boolean, before?: Taker) =>
  withBox(profile.familyId, box.box, (fresh, update): Taker | undefined => {
    const taker = buyerOf(box, fresh);
    if (!on && taker?.uid !== profile.uid) return taker;
    for (const { id, stock } of buying(box, fresh, on ? takerNow(profile) : before)) update(id, 'stock', stock);
    return taker;
  });

/**
 * Saves a new count, and gives back how to undo it: every reminder as it was in `before`. If somebody has counted since,
 * undo leaves that, and gives it back as `wrote`, so that this device can wait until it shows it.
 */
async function saveCount(familyId: string, before: Reminder[], written: { id: string; stock: Stock }[]) {
  const batch = writeBatch(db);
  for (const { id, stock } of written) batch.update(reminder(familyId, id), { stock });
  await batch.commit();
  return {
    wrote: written.map(({ id, stock }): Wrote => ({ id, field: 'stock', was: before.find(r => r.id === id)?.stock, is: stock })),
    undo: async () => {
      const { given: since, wrote } = await withBox(familyId, written[0].stock.box, (fresh, update) => {
        const back = uncounted(before, written, fresh);
        for (const { id, stock } of back || []) update(id, 'stock', stock);
        return back ? undefined : fresh;
      }, written.map(r => r.id));
      return {
        refused: !!since,
        wrote: since ? since.map((r): Wrote => ({ id: r.id, field: 'stock', was: written.find(one => one.id === r.id)?.stock, is: r.stock })) : wrote,
      };
    },
  };
}

/** Somebody has counted the tablets that all of these are taken from. Without `each`, every one keeps its own. */
export const setStock = (familyId: string, rs: Reminder[], count: number, each?: number) =>
  saveCount(familyId, rs, recounted(rs, count, each));

/** Somebody has bought more */
export const addStock = (familyId: string, box: Box, all: Reminder[], bought: number) =>
  saveCount(familyId, all, refilled(box, all, bought));

// ---- Health logs ---------------------------------------------------------------------

export const addHealthLog = (profile: UserProfile, elderlyId: string, transcript: string, summary?: string) =>
  addDoc(collection(db, 'families', profile.familyId, 'healthLogs'), {
    elderlyId,
    authorId: profile.uid,
    type: 'wellness',
    data: { transcript },
    ...(summary ? { summary } : {}),
    timestamp: new Date().toISOString(),
  });

/** Adds to the answer to a check-in what the family gets to read about it */
export const addLine = (familyId: string, logId: string, line: Line) =>
  updateDoc(doc(db, 'families', familyId, 'healthLogs', logId), { 'data.line': line, summary: line.en });

/** One summary for each last day, so that two devices don't make two */
export const saveSummary = (profile: UserProfile, elderlyId: string, week: Summary) =>
  setDoc(doc(db, 'families', profile.familyId, 'healthLogs', `week-${elderlyId}-${week.to}`), {
    elderlyId,
    authorId: profile.uid,
    type: 'weekly',
    data: { week },
    summary: week.family.en,
    timestamp: new Date().toISOString(),
  });

export const deleteHealthLog = (familyId: string, logId: string) =>
  deleteDoc(doc(db, 'families', familyId, 'healthLogs', logId));

// ---- Messages ---------------------------------------------------------------------------

/** `via`: said to Atheer, which passed it on */
export async function sendMessage(profile: UserProfile, members: UserProfile[], text: string, via?: 'atheer') {
  await addDoc(collection(db, 'families', profile.familyId, 'messages'), {
    senderId: profile.uid,
    senderName: profile.displayName,
    text,
    ...(via ? { via } : {}),
    timestamp: new Date().toISOString(),
  });
  ring(members, profile.uid, () => ({ title: profile.displayName, body: text }), { tag: 'chat' }); // the message has arrived, so nobody waits for this
}
