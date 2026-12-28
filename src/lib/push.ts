import { deleteField, doc, updateDoc } from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { Phone, UserProfile } from '../types';
import { postAsUser } from './api';
import { recall, remember } from './store';
import { Lang, Words, WORDS } from './words';

// Notifications that arrive while Atheer is closed. Each device gets an address from its browser and keeps it in its
// owner's profile, where the family can read it. Whoever has something to say sends it there through our server
// (server/push.ts), and public/sw.js shows it.

const DEVICE = 'atheer_device'; // tells the devices of one person apart

/** What this device can get. The words for each are in lib/words.ts. */
export type Reach =
  | 'closed' // everything, also while Atheer is closed
  | 'open' // only while it is open
  | 'homeScreen' // the same, until Atheer is on the home screen of this iPhone or iPad
  | 'blocked'; // the same, because this browser was told not to show notifications

const canReceive = () => 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
/** Apple only lets web apps on the home screen receive anything */
export const needsHomeScreen = () => !canReceive()
  && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

const toBytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/** This device's address, made for the key that our server has now */
async function address(): Promise<Omit<Phone, 'lang'>> {
  const { key } = await postAsUser<{ key: string }>('/api/push/key', {});
  const server = toBytes(key);
  const registration = await navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js');
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  const madeFor = new Uint8Array(subscription?.options.applicationServerKey || []);
  if (subscription && String(madeFor) !== String(server)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: server });
  const { endpoint, keys } = subscription.toJSON();
  return { endpoint: endpoint!, keys: { p256dh: keys!.p256dh, auth: keys!.auth } };
}

/** Makes sure that the family can reach this device while Atheer is closed, if that is possible. */
export async function connectPhone(profile: UserProfile, lang: Lang, save: (phones: Record<string, Phone>) => Promise<void>): Promise<Reach> {
  if (needsHomeScreen()) return 'homeScreen';
  if (!canReceive() || Notification.permission === 'default') return 'open';
  if (Notification.permission === 'denied') return 'blocked';
  try {
    const phone: Phone = { ...await address(), lang };
    const id = recall(DEVICE) || crypto.randomUUID().slice(0, 8), known = profile.preferences?.phones?.[id];
    remember(DEVICE, id);
    if (known?.endpoint !== phone.endpoint || known.keys?.auth !== phone.keys.auth || known.lang !== lang) await save({ [id]: phone });
    return 'closed';
  } catch (err) {
    console.error('No notifications while Atheer is closed:', err);
    return 'open';
  }
}

/** For signing out: whoever uses this device next must not get this family's calls for help. */
export async function disconnectPhone(uid: string) {
  const id = recall(DEVICE);
  if (!id) return;
  const registration = await navigator.serviceWorker?.getRegistration();
  await Promise.allSettled([
    updateDoc(doc(db, 'profiles', uid), { [`preferences.phones.${id}`]: deleteField() }),
    registration?.pushManager?.getSubscription().then(subscription => subscription?.unsubscribe()),
  ]);
}

/**
 * Sends a notification to the devices of everyone in the family but `me`, each in its own language.
 * Gives back the names of those it was sent to. Never fails: the message itself is in the family's data already.
 */
export async function ring(members: UserProfile[], me: string, message: (w: Words) => { title: string; body: string }, { tag, urgent = false }: { tag: string; urgent?: boolean }): Promise<string[]> {
  try {
    const phones = members.filter(m => m.uid !== me)
      .flatMap(m => Object.values(m.preferences?.phones || {}).map(phone => ({ name: m.displayName, phone })))
      .filter(({ phone }) => phone?.endpoint && phone.keys);
    if (phones.length === 0) return [];
    const { reached } = await postAsUser<{ reached: boolean[] }>('/api/push/send', {
      tag, urgent, to: phones.map(({ phone: { endpoint, keys, lang } }) => ({ endpoint, keys, ...message(lang === 'ar' ? WORDS.ar : WORDS.en) })),
    });
    return [...new Set(phones.filter((_, i) => reached[i]).map(p => p.name))];
  } catch (err) {
    console.error('Could not reach the family’s phones:', err);
    return [];
  }
}
