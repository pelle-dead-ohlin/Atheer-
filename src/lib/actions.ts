import {
  addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch,
} from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { AlertType, EmergencyAlert, Family, Reminder, Summary, UserProfile, UserRole } from '../types';
import { CareClock, firstDay, ReminderView } from './care';
import type { Line } from './checkin';
import { lastMark } from './doses';
import { ring } from './push';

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

export type NewReminder = Pick<Reminder, 'title' | 'time' | 'type' | 'asks' | 'ends'> & { repeat: 'daily' | 'once'; date?: string };

const reminder = (familyId: string, id: string) => doc(db, 'families', familyId, 'reminders', id);

/** `clock`: the day and the time where they live */
const newReminder = (elderlyId: string, r: NewReminder, clock: CareClock) => ({
  elderlyId,
  title: r.title.trim(),
  time: r.time,
  type: r.type,
  repeat: r.repeat,
  ...(r.repeat === 'once' ? { date: r.date } : {}),
  ...(r.asks ? { asks: true } : {}),
  ...(r.ends ? { ends: r.ends } : {}),
  starts: r.repeat === 'once' ? r.date : firstDay(r.time, clock),
  status: 'pending',
  voiceNotice: true,
  timestamp: new Date().toISOString(),
});

export const addReminder = (familyId: string, elderlyId: string, r: NewReminder, clock: CareClock) =>
  addDoc(collection(db, 'families', familyId, 'reminders'), newReminder(elderlyId, r, clock));

/** All of them, or none */
export function addReminders(familyId: string, elderlyId: string, reminders: NewReminder[], clock: CareClock) {
  const batch = writeBatch(db);
  for (const r of reminders) batch.set(doc(collection(db, 'families', familyId, 'reminders')), newReminder(elderlyId, r, clock));
  return batch.commit();
}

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
