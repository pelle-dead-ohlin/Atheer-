import { useEffect, useRef } from 'react';
import { claimLow, claimMissed } from '../lib/actions';
import { careClock, deviceTimeZone, ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { chime, clearNotifications, showNotification } from '../lib/notify';
import { ring } from '../lib/push';
import { Box } from '../lib/stock';
import { answer, Missed, news, openAgain, reopened, settled, toClaim, toldSoFar } from '../lib/watch';
import { Words } from '../lib/words';
import { Reminder, UserProfile, UserRole } from '../types';

type Message = (w: Words) => { title: string; body: string };

/** The same for everything due together, so that who marked it takes the place of the first message */
const missedTag = (elderUid: string, day: string, time: string) => `missed-${elderUid}-${day}-${time}`;
const lowTag = (box: Box) => `low-${box.box}`;

const missedMessage = (elder: UserProfile, rs: ReminderView[]): Message => w =>
  ({ title: w.care.missedTitle, body: w.care.missedPush(elder.displayName, rs[0].time, rs.map(r => r.title).join(w.comma)) });
const markedMessage = (title: string, by: string, at: Date, elder: UserProfile): Message => w =>
  ({ title, body: w.care.markedBy(by, careClock(at, elder.preferences?.timeZone).time) });
const lowMessage = (box: Box): Message => w => ({ title: w.care.lowTitle, body: w.care.lowText(box.title, box.days) });

/**
 * Tells the family about medicines that nobody marked and tablets that run low. Every open device looks, also that of
 * the person being cared for. The first to claim a message in the database is the one that sends it to the phones.
 * Then every open device of the family shows it, because not all of them can get what is sent.
 */
export function useCareWatch({ profile, members, reminders, now, loaded }: {
  profile: UserProfile;
  members: UserProfile[];
  /** All of the family's, not only those of the person on screen */
  reminders: Reminder[];
  now: Date;
  loaded: boolean;
}) {
  const { w } = useLanguage();
  const isElderly = profile.role === UserRole.ELDERLY;
  const elders = isElderly
    ? [{ ...profile, preferences: { ...profile.preferences, timeZone: deviceTimeZone() } }] // as Home does: the saved one can be from before a journey
    : members.filter(m => m.role === UserRole.ELDERLY);
  const family = members.filter(m => m.role !== UserRole.ELDERLY);

  const running = useRef(new Set<string>()); // the claims without an answer yet, by tag
  /** `claim` gives back the message, if this device is the one to send it */
  const tell = async (tag: string, claim: () => Promise<Message | undefined>) => {
    if (running.current.has(tag)) return;
    running.current.add(tag);
    try {
      const message = await claim();
      if (message) ring(family, '', message, { tag }); // to this person's own phones too
    } catch (err) {
      console.error('Could not claim a message to the family:', err); // `now` comes again soon
    } finally {
      running.current.delete(tag);
    }
  };

  useEffect(() => {
    if (!loaded) return;
    const { missed, low } = toClaim(reminders, elders, family, now);
    for (const m of missed) {
      tell(missedTag(m.elder.uid, m.day, m.time), async () => {
        const mine = await claimMissed(profile.familyId, m);
        return mine.length > 0 ? missedMessage(m.elder, mine) : undefined;
      });
    }
    for (const box of low) tell(lowTag(box), async () => (await claimLow(profile.familyId, box)) && lowMessage(box));
  }, [now, loaded, family.length > 0]);

  // On the family's devices: what is told while this one is open, by whichever device
  const seen = useRef<Set<string>>(undefined);
  /** About missed medicines, by tag. `names`: the ids it names now, none once it says who marked them. `onScreen`: whether this device could show it */
  const shown = useRef(new Map<string, { missed: Missed; names: string[]; onScreen: Promise<boolean> }>());
  useEffect(() => {
    if (!loaded || isElderly) return;
    const { missed, low } = seen.current ? news(seen.current, reminders, elders, new Date()) : { missed: [], low: [] };
    seen.current = new Set([...(seen.current || []), ...toldSoFar(reminders)]);
    if (missed.length + low.length > 0) chime();
    // With the tag of what is sent, so a device that gets both shows one
    const show = (tag: string, message: Message, silent = false) => {
      const { title, body } = message(w);
      return showNotification(title, body, tag, silent);
    };
    for (const m of missed) {
      const tag = missedTag(m.elder.uid, m.day, m.time), showing = show(tag, missedMessage(m.elder, m.reminders)), before = shown.current.get(tag);
      const all = [...(before?.missed.reminders || []), ...m.reminders];
      shown.current.set(tag, {
        missed: { ...m, reminders: all },
        names: all.map(r => r.id),
        onScreen: Promise.all([before?.onScreen, showing]).then(all => all.includes(true)),
      });
    }
    for (const box of low) show(lowTag(box), lowMessage(box));

    for (const [tag, one] of shown.current) {
      const { missed: m, onScreen } = one, done = answer(m, reminders);
      if (!done) {
        // A mark was taken back, on this device or another
        const open = openAgain(m, reminders, new Date());
        if (open.every(r => one.names.includes(r.id))) continue;
        one.names = open.map(r => r.id);
        onScreen.then(yes => { if (yes) show(tag, missedMessage(m.elder, open), true); });
        continue;
      }
      if (done === 'removed') shown.current.delete(tag);
      else if (one.names.length === 0) continue; // it says so already
      one.names = [];
      onScreen.then(yes => {
        if (!yes) return;
        if (done === 'removed' || done.mark.by === profile.displayName) clearNotifications(tag); // nothing to say, or they know
        else show(tag, markedMessage(done.title, done.mark.by, new Date(done.mark.at), m.elder), true);
      });
    }
  }, [reminders, loaded]);

  // For an undo by voice, which is from the render in which it was marked
  const latest = useRef({ reminders, elders, family });
  latest.current = { reminders, elders, family };

  return {
    /** Call it once `r`, as it was before, has been saved as done on this device. `at`: when it was marked, because without a connection saving can take hours */
    marked: (r: ReminderView, at: Date) => {
      const elder = elders.find(e => e.uid === r.elderlyId);
      if (!elder || !settled(r, reminders, elder, at)) return;
      const tag = missedTag(elder.uid, r.day, r.time);
      clearNotifications(tag); // here nothing may arrive to take its place
      ring(family, '', markedMessage(r.title, profile.displayName, at, elder), { tag });
    },
    /** Call it once the mark of `r` has been taken back. Who marked it must not stay on the phones. */
    unmarked: (r: ReminderView) => {
      const { reminders, elders, family } = latest.current, elder = elders.find(e => e.uid === r.elderlyId);
      const open = elder ? reopened(r, reminders, elder, new Date()) : [];
      if (open.length > 0) ring(family, '', missedMessage(elder!, open), { tag: missedTag(elder!.uid, r.day, open[0].time) });
    },
  };
}
