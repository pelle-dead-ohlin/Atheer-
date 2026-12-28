import { deleteApp } from 'firebase/app';
import { browserSessionPersistence, createUserWithEmailAndPassword, setPersistence, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, doc, getDoc, writeBatch } from 'firebase/firestore';
import { auth, openFirebase } from '../components/FirebaseProvider';
import { UserRole } from '../types';
import { createFamily, joinFamily } from './actions';
import { deviceTimeZone } from './care';
import { SAMPLE_NAMES, sampleData, SampleIds } from './sample';

// "Try it" without an account of one's own. The made-up people are real accounts of a real family, so everything works
// as it does for everyone. Their passwords stay in this tab, and are gone when it closes.

type Who = keyof SampleIds;
interface Account { email: string; password: string }

const KEY = 'atheer_sample';
const PEOPLE: Record<Who, { role: UserRole; lat: number; lng: number }> = {
  sara: { role: UserRole.FAMILY_MEMBER, lat: 25.2084, lng: 55.2719 },
  omar: { role: UserRole.FAMILY_MEMBER, lat: 25.2285, lng: 55.2867 },
  fatima: { role: UserRole.ELDERLY, lat: 25.2048, lng: 55.2654 },
};

function accounts(): Record<Who, Account> | null {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
/** Whether this tab is showing the sample family */
export const inSample = () => !!accounts();

const random = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');

/** Makes a new sample family and opens it as Sara */
export async function startSample() {
  const id = random(), who: Who[] = ['sara', 'omar', 'fatima'];
  const people = await Promise.all(who.map(async name => {
    const account = { email: `sample-${id}-${name}@username.invalid`, password: random() }, firebase = openFirebase(`sample ${id} ${name}`);
    const { user } = await createUserWithEmailAndPassword(firebase.auth, account.email, account.password);
    return { name, account, uid: user.uid, ...firebase };
  }));
  const [sara, omar, fatima] = people.map(p => p.uid);
  const { reminders, healthLogs, alerts, messages, talks } = sampleData(new Date(), { sara, omar, fatima });

  // One after the other, because each adds only themselves to the family, and nobody can write in someone else's name
  let familyId = '', code = '';
  for (const { name, uid, app, db } of people) {
    const { role, lat, lng } = PEOPLE[name];
    const profile = { uid, displayName: SAMPLE_NAMES[name], role, preferences: { timeZone: deviceTimeZone() }, lastLocation: { lat, lng, updatedAt: new Date().toISOString() } };
    const what: Record<string, object[]> = { messages: messages.filter(m => m.senderId === uid), voiceHistory: talks.filter(t => t.userId === uid) };
    if (name === 'sara') {
      ({ familyId } = await createFamily(profile, `${SAMPLE_NAMES.fatima}’s family (sample)`, db, true));
      code = (await getDoc(doc(db, 'families', familyId))).data()!.code;
      Object.assign(what, { reminders, healthLogs, emergencyAlerts: alerts.map(a => ({ ...a, familyId, priority: 'critical' })) });
    } else await joinFamily(profile, code, db);

    const batch = writeBatch(db);
    for (const [where, entries] of Object.entries(what)) for (const entry of entries) batch.set(doc(collection(db, 'families', familyId, where)), entry);
    await batch.commit();
    await deleteApp(app);
  }

  sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(people.map(p => [p.name, p.account]))));
  await setPersistence(auth, browserSessionPersistence); // for this tab only, so that another one can be somebody else
  await become('sara');
}

/** Looks through the eyes of someone else in the sample family */
export async function become(who: Who) {
  const { email, password } = accounts()![who];
  await signInWithEmailAndPassword(auth, email, password);
}

const HASH = '#as-';
/** Their screen in a tab of its own, beside this one */
export const openBeside = (who: Who) => { window.open(`${location.pathname}${HASH}${who}`); };

/** In that new tab, which starts as whoever this one was */
export function becomeAsked() {
  const who = location.hash.startsWith(HASH) ? location.hash.slice(HASH.length) as Who : undefined;
  if (!who || !accounts()?.[who]) return;
  history.replaceState(null, '', location.pathname);
  become(who).catch(err => console.error('Could not open the other screen:', err));
}

/** After signing out. The page starts again, so that a real account is remembered as usual. */
export function leaveSample() {
  sessionStorage.removeItem(KEY);
  location.reload();
}
