import { ReactNode, useEffect, useRef, useState } from 'react';
import { useCareWatch } from '../hooks/useCareWatch';
import { useCheckIn } from '../hooks/useCheckIn';
import { useDeviceAlerts, useNow } from '../hooks/useDeviceAlerts';
import { useFamily } from '../hooks/useFamily';
import { useHelpCall } from '../hooks/useHelpCall';
import { useLiveLocation } from '../hooks/useLiveLocation';
import { usePhone } from '../hooks/usePhone';
import { useOnScreen } from '../hooks/useOnScreen';
import { useReminderAlarm } from '../hooks/useReminderAlarm';
import { useVoice } from '../hooks/useVoice';
import { useWeek, WeekView } from '../hooks/useWeek';
import {
  addHealthLog, addReminder, addReminders, addStock, completeReminder, DEFAULT_EMERGENCY_NUMBER, deleteHealthLog, deleteReminder, EMERGENCY_CALLS, keepTime, moveCheckIn,
  moveReminder, removeReminder, sendMessage, setBuying, setChecking, setStock, undoReminder,
} from '../lib/actions';
import { wakeServer } from '../lib/api';
import { addDays, careClock, deviceTimeZone, needsSomeone, Person, ReminderView, viewReminders, whereEveryoneIs } from '../lib/care';
import { weekOf } from '../lib/doses';
import { useLanguage } from '../lib/language';
import * as looks from '../lib/looks';
import { chime, clearNotifications, showNotification, speak } from '../lib/notify';
import { disconnectPhone, needsHomeScreen } from '../lib/push';
import { Box, boxesOf, medicineOf } from '../lib/stock';
import { COUNTED_SINCE } from '../lib/tools';
import { inSample, leaveSample } from '../lib/trySample';
import { checkerOf, inNeed, overdue } from '../lib/watch';
import { EmergencyAlert, HealthLog, UserProfile, UserRole } from '../types';
import { useAsk } from './Ask';
import ElderHome from './ElderHome';
import HelpDialog, { Coming, helpTitle } from './EmergencyPanel';
import FamilyChat from './FamilyChat';
import FamilyHome from './FamilyHome';
import FamilyPanel from './FamilyPanel';
import { useFirebase } from './FirebaseProvider';
import { Loading } from './Frame';
import { MapPanel } from './MapCoordination';
import { NoteForm, NotesPanel } from './Notes';
import PhotoReminders from './PhotoReminders';
import ReminderAlerts from './ReminderAlerts';
import ReminderForm from './ReminderForm';
import SampleStrip from './SampleStrip';
import { ReminderActions } from './Schedule';
import { Initial } from './ui';
import VoiceAssistant from './VoiceAssistant';
import { WeekActions, WeekPanel } from './Week';

type PanelName = 'chat' | 'talk' | 'write' | 'checkIn' | 'family' | 'map' | 'notes' | 'note' | 'add' | 'photo' | 'week';

/** Seeing to what was missed and what runs low */
export interface CareActions {
  check: (rs: ReminderView[], on: boolean) => Promise<boolean>;
  buy: (box: Box, on: boolean) => Promise<boolean>;
  // These two fail when they could not be saved: the dialog says so itself
  bought: (box: Box, count: number) => Promise<void>;
  /** Of the medicine that `r` is one time of. Without `each`, every time keeps its own */
  count: (r: ReminderView, count: number, each?: number) => Promise<void>;
}

/** What both home screens are drawn from */
export interface HomeProps {
  profile: UserProfile;
  /** The person this screen is about. Nobody, until they have joined the family. */
  caredFor?: UserProfile;
  members: UserProfile[];
  people: Person[];
  reminders: ReminderView[];
  /** Those of `reminders` that nobody marked for an hour */
  overdue: ReminderView[];
  /** The tablets of the person this screen is about */
  boxes: Box[];
  care: CareActions;
  logs: HealthLog[];
  alerts: EmergencyAlert[];
  loaded: boolean;
  /** The days that have passed */
  week: WeekView;
  weekActions: WeekActions;
  now: Date;
  location: ReturnType<typeof useLiveLocation>;
  actions: ReminderActions;
  familyTitle: string;
  /** The round initial at the top, which opens the family panel */
  avatar: ReactNode;
  open: (panel: PanelName) => void;
  talk: () => void;
}

const DOUBLE_TAP_MS = 600;
const IN_USE_MS = 2 * 60_000; // someone who opened a panel this short ago is probably busy with it
const HELP_MS = 60 * 60_000; // for this long after a call for help, "how are you?" is the wrong question

/** Everything for someone who is signed in and in a family: their data, their home screen, and what opens over it. */
export default function Home({ profile, deviceAlerts }: { profile: UserProfile; deviceAlerts: ReturnType<typeof useDeviceAlerts> }) {
  const { signOut, updateProfile } = useFirebase();
  const { w } = useLanguage();
  const { ask, save, tell } = useAsk();
  const now = useNow();
  const location = useLiveLocation(profile);
  const { family, members, reminders: allReminders, logs: allLogs, alerts, loaded, logsLoaded } = useFamily(profile.familyId);
  const saved = useOnScreen(allReminders);
  const [panel, setPanel] = useState<{ name: PanelName; openedAt: number } | null>(null);
  const [chosen, setChosen] = useState('');

  // Who this screen is about: the elderly person using it, or the one a family member picked
  const isElderly = profile.role === UserRole.ELDERLY;
  const elders = members.filter(m => m.role === UserRole.ELDERLY);
  const caredFor = isElderly ? profile : elders.find(m => m.uid === chosen) || elders[0];
  const zone = isElderly ? deviceTimeZone() : caredFor?.preferences?.timeZone;
  const clock = careClock(now, zone);
  // A family can have two elderly people: never show, or sound, one person's medicine as the other's
  const theirs = allReminders.filter(r => r.elderlyId === caredFor?.uid), theirLogs = allLogs.filter(l => l.elderlyId === caredFor?.uid);
  const reminders = viewReminders(theirs, clock, zone)
    .map(r => (r.asks ? { ...r, title: w.checkIn.title(Number(r.time.slice(0, 2))) } : r)); // not in the language of whoever set it
  const watch = useCareWatch({ profile, members, reminders: allReminders, now, loaded });
  const logs = theirLogs.filter(l => l.type !== 'weekly');
  const people = whereEveryoneIs(isElderly && !members.length ? [profile] : members, location.liveLocations, alerts, now, profile.uid);

  const open = (name: PanelName) => {
    if (name === 'talk' || name === 'write') wakeServer();
    setPanel({ name, openedAt: Date.now() });
  };
  const close = () => setPanel(null);

  // ---- Reminders --------------------------------------------------------------------------------
  // After a tap something else stands where the button was: the next reminder, or Undo. The second tap of a
  // shaky hand would mark a medicine nobody took, or take back what was just marked.
  const lastDone = useRef(0);
  const sameTap = () => Date.now() - lastDone.current < DOUBLE_TAP_MS;
  const unmark = async (r: ReminderView) => {
    await undoReminder(profile.familyId, r);
    watch.unmarked(r);
  };
  const actions: ReminderActions = {
    add: () => open('add'),
    complete: r => {
      if (sameTap()) return;
      lastDone.current = Date.now();
      if (r.asks && isElderly) return checkIn.ask();
      save(async () => {
        const at = new Date();
        await completeReminder(profile, r);
        watch.marked(r, at);
      }, w.fail.done);
    },
    undo: r => { if (!sameTap()) save(() => unmark(r), w.fail.undo); },
    remove: async r => {
      if (await ask(`${w.removeAsk(r.title)}${r.type === 'medication' && r.history ? ` ${w.removeKeeps}` : ''}`, w.removeYes)) save(() => removeReminder(profile.familyId, r, clock.date), w.fail.remove);
    },
  };

  const care: CareActions = {
    // After a tap here the buttons change too
    check: async (rs, on) => {
      if (sameTap()) return false;
      lastDone.current = Date.now();
      return save(() => setChecking(profile, rs, on), w.fail.save);
    },
    buy: async (box, on) => {
      if (sameTap()) return false;
      lastDone.current = Date.now();
      return save(() => setBuying(profile, box, on), w.fail.save);
    },
    // Not from `reminders`, which leaves some out: everything that takes from a box has to get the same count
    bought: async (box, count) => {
      lastDone.current = Date.now();
      await addStock(profile.familyId, box, theirs, count);
      lastDone.current = Date.now(); // the dialog closes, and "Taken" can be behind it
    },
    count: async (r, count, each) => { await setStock(profile.familyId, medicineOf(r, theirs), count, each); },
  };

  const boxes = boxesOf(theirs, clock.date);

  const things = reminders.filter(r => !r.asks); // a check-in doesn't ring: Atheer asks
  const week = useWeek({ profile, elderlyId: isElderly ? undefined : caredFor?.uid, reminders: theirs, logs: theirLogs, loaded: loaded && logsLoaded, today: clock.date, zone });
  const weekActions: WeekActions = {
    move: (r, time) => save(() => moveReminder(profile.familyId, r, time), w.fail.save),
    keep: r => save(() => keepTime(profile.familyId, r, clock.date), w.fail.save),
  };

  const alarm = useReminderAlarm(isElderly ? things : [], now);
  const waiting = [...alarm.ringing, ...needsSomeone(things).filter(r => !alarm.ringing.includes(r))];
  useEffect(() => { if (alarm.rangAt) window.scrollTo({ top: 0 }); }, [alarm.rangAt]);
  const [hiddenAt, setHiddenAt] = useState(0);

  // The elderly person's device decides which time zone reminder times are in
  useEffect(() => {
    if (!isElderly || profile.preferences?.timeZone === deviceTimeZone()) return;
    updateProfile({ preferences: { timeZone: deviceTimeZone() } })
      .catch(err => console.error('Could not save time zone:', err));
  }, [profile, isElderly]);

  const [photo, setPhoto] = useState<File>();
  const readPhoto = (one: File) => { setPhoto(one); open('photo'); };

  // ---- Asking for help ----------------------------------------------------------------------------
  const help = useHelpCall(profile, caredFor?.uid || profile.uid, members);
  // No number, no call: every call button, and the setting for the number, depends on this
  const number = EMERGENCY_CALLS ? family?.emergencyNumber || DEFAULT_EMERGENCY_NUMBER : undefined;
  const urgent = !isElderly && alerts.length > 0 ? helpTitle(w, alerts[0], members) : undefined;

  const announced = useRef(new Set<string>());
  useEffect(() => {
    if (isElderly || !loaded) return; // with the members loaded, it can say who
    for (const id of announced.current) if (!alerts.some(a => a.id === id)) clearNotifications(`alert-${id}`); // someone has cleared it
    const fresh = alerts.filter(a => !announced.current.has(a.id));
    if (fresh.length === 0) return;
    chime(true);
    for (const a of fresh) {
      announced.current.add(a.id);
      showNotification(w.helpNeeded, helpTitle(w, a, members), `alert-${a.id}`);
    }
    window.scrollTo({ top: 0 });
  }, [alerts, loaded]);

  // Whoever needs help may not be able to see the screen: say it out loud when someone is coming
  const mine = alerts.filter(a => isElderly && (a.raisedBy || a.elderlyId) === profile.uid);
  const coming = mine.flatMap(a => Object.entries(a.going || {}).map(([uid, { name }]) => ({ key: `${a.id} ${uid}`, name })));
  const told = useRef(new Set<string>());
  useEffect(() => {
    for (const { key, name } of coming.filter(c => !told.current.has(c.key))) {
      told.current.add(key);
      chime();
      speak(w.going(name));
    }
  }, [coming.map(c => c.key).join()]);

  // ---- This device ----------------------------------------------------------------------------------
  const reach = usePhone(profile, deviceAlerts);
  const turnOnAlerts = async () => {
    await deviceAlerts.enable();
    if (needsHomeScreen()) tell(w.reach.homeScreen);
  };

  // ---- Talking to Atheer ----------------------------------------------------------------------------
  const { familyId } = profile;
  const addNote = async (elderlyId: string, text: string, summary?: string) => {
    const { id } = await addHealthLog(profile, elderlyId, text, summary);
    return { id, undo: () => deleteHealthLog(familyId, id) };
  };
  const addFamilyNote = (text: string) => addNote(caredFor!.uid, text, `Family Member manual log: ${text}`);
  const voice = useVoice({
    profile,
    context: { user: { name: profile.displayName, role: profile.role }, caredFor: caredFor?.displayName, today: clock },
    checkIn: () => checkIn.answer,
    hands: {
      me: profile.uid,
      clock,
      reminders,
      boxes,
      look: {
        schedule: () => looks.schedule(reminders, boxes),
        notes: () => looks.notes(logs, zone),
        week: () => looks.week(weekOf(theirs, clock.date, zone), weekOf(theirs, addDays(clock.date, -7), zone)),
        family: () => looks.family(members),
      },
      addReminder: caredFor && (async r => {
        const id = await addReminder(familyId, caredFor.uid, r, clock, theirs);
        return () => deleteReminder(familyId, id);
      }),
      markDone: async r => {
        const at = new Date();
        await completeReminder(profile, r);
        watch.marked(r, at);
        return () => unmark(r);
      },
      takeOn: isElderly ? undefined : async (what, r) => {
        if (what === 'check') {
          const missed = overdue(reminders, clock).filter(one => checkerOf(one)?.uid !== profile.uid);
          const { given: before } = await saved(() => setChecking(profile, missed, true));
          return () => saved(() => setChecking(profile, missed, false, before));
        }
        const box = boxes.find(b => b.ids.includes(r!.id))!, { given: before, wrote } = await saved(() => setBuying(profile, box, true));
        if (wrote.length === 0) throw new Error('Somebody has just counted these tablets');
        return () => saved(() => setBuying(profile, box, false, before));
      },
      addStock: async (r, given) => {
        const { undo } = await saved(() => ('total' in given
          ? setStock(familyId, medicineOf(r, theirs), given.total)
          : addStock(familyId, boxes.find(b => b.ids.includes(r.id))!, theirs, given.bought)));
        return async () => { if ((await saved(undo)).refused) throw new Error(COUNTED_SINCE); };
      },
      sendMessage: members.length > 1 ? text => sendMessage(profile, members, text, 'atheer') : undefined,
      addNote: !isElderly && caredFor ? async text => (await addFamilyNote(text)).undo : undefined,
    },
    keepWords: isElderly ? text => addNote(profile.uid, text) : undefined,
    onEmergency: said => help.send('voice_emergency', said),
  });
  const talk = () => { open('talk'); voice.start(); }; // started inside the tap, or browsers don't allow the sound
  const hangUp = () => { voice.close(); close(); };

  // ---- The daily check-in ----------------------------------------------------------------------------
  const inUse = !!panel && panel.name !== 'checkIn' && now.getTime() - panel.openedAt < IN_USE_MS;
  // Not for longer: an alert that nobody cleared must not keep Atheer from asking tomorrow
  const needsHelp = !!help.state || mine.some(a => a.type !== 'unresponsive' && now.getTime() - Date.parse(a.timestamp) < HELP_MS);
  const checkIn = useCheckIn({
    profile, members, now,
    reminder: isElderly && loaded ? reminders.find(r => r.asks) : undefined,
    busy: needsHelp || inUse || voice.state !== 'ready' || now.getTime() - alarm.rangAt < 10_000, // or it would talk while a reminder is read out
    onAsk: usual => { open('checkIn'); voice.ask(usual); },
    onOver: () => { if (panel?.name === 'checkIn') hangUp(); },
  });
  /** On the family's screens: at what time Atheer asks, or null for not at all */
  const setCheckIn = async (time: string | null) => {
    const old = reminders.find(r => r.asks), title = time ? w.checkIn.title(Number(time.slice(0, 2))) : '';
    if (time && old) await moveCheckIn(familyId, old, time, title, clock);
    else if (time) await addReminder(familyId, caredFor!.uid, { title, time, type: 'check-in', repeat: 'daily', asks: true }, clock, theirs);
    else if (old) await deleteReminder(familyId, old.id);
  };

  const leave = async () => {
    // Without a connection these can't be switched off, but signing out has to work
    await Promise.race([Promise.all([location.stop(), disconnectPhone(profile.uid)]), new Promise(done => setTimeout(done, 4000))]);
    await signOut();
    if (inSample()) leaveSample();
  };

  if (!isElderly && !loaded) return <Loading />;

  const familyTitle = isElderly || !caredFor ? w.myFamily : w.familyOf(caredFor.displayName);
  const home: HomeProps = {
    profile, caredFor, members, people, reminders, overdue: overdue(reminders, clock), boxes, care, logs, alerts, loaded, week, weekActions, now, location, actions, familyTitle, open, talk,
    avatar: (
      <button type="button" aria-label={familyTitle} title={familyTitle} onClick={() => open('family')} className="shrink-0 rounded-full">
        <Initial name={profile.displayName} className="size-[46px] border-olive! bg-olive! font-sans! t-18 font-semibold! text-on-olive!" />
      </button>
    ),
  };
  const shared = { urgent, onClose: close, now };
  const card = { waiting, alarm, me: profile.displayName, actions };

  return (
    <>
      {inSample() && <SampleStrip profile={profile} onLeave={leave} />}
      {isElderly
        ? <ElderHome home={home} waiting={waiting} alarm={alarm} deviceAlerts={deviceAlerts} onHelp={help.ask} />
        : (
          <FamilyHome
            home={home} elders={elders} others={inNeed(allReminders, elders.filter(m => m !== caredFor), now)} onCareFor={setChosen} onCheckIn={setCheckIn} turnOnAlerts={deviceAlerts.enabled ? undefined : turnOnAlerts}
            zoneNote={caredFor && zone && clock.time !== careClock(now).time ? w.localTime(caredFor.displayName, clock.time) : undefined}
          />
        )}

      {panel?.name === 'chat' && <FamilyChat {...shared} profile={profile} members={members} />}
      {(panel?.name === 'talk' || panel?.name === 'write' || panel?.name === 'checkIn') && (
        <VoiceAssistant
          {...shared} key={panel.openedAt} voice={voice} asks={panel.name === 'write' ? w.feel : undefined} profile={profile} members={members}
          checkIn={checkIn.answering ? { told: checkIn.alarmed, onFine: checkIn.fine, onHelp: () => { checkIn.touched(); help.ask(); }, touched: checkIn.touched } : undefined}
          onClose={() => { if (checkIn.answering) checkIn.later(); hangUp(); }}
        />
      )}
      {panel?.name === 'map' && <MapPanel {...shared} people={people} caredFor={caredFor?.uid} location={location} />}
      {panel?.name === 'notes' && <NotesPanel {...shared} logs={logs} members={members} me={profile.uid} />}
      {panel?.name === 'week' && caredFor && <WeekPanel {...shared} key={caredFor.uid} view={week} actions={weekActions} person={caredFor} members={members} zone={zone} />}
      {panel?.name === 'family' && (
        <FamilyPanel
          {...shared} title={familyTitle} familyId={profile.familyId} family={family} people={people} sharing={location.isActive} onSignOut={leave}
          sound={isElderly ? undefined : { on: deviceAlerts.enabled && deviceAlerts.soundOn && deviceAlerts.permission !== 'default', reach, turnOn: turnOnAlerts }}
        />
      )}
      {panel?.name === 'add' && caredFor && (
        <ReminderForm today={clock.date} forName={isElderly ? undefined : caredFor.displayName} onAdd={r => addReminder(profile.familyId, caredFor.uid, r, clock, theirs)} onPhoto={isElderly ? undefined : readPhoto} onClose={close} />
      )}
      {panel?.name === 'photo' && photo && caredFor && (
        <PhotoReminders
          {...shared} key={panel.openedAt} photo={photo} today={clock.date} onAnother={readPhoto} onByHand={() => open('add')}
          onAdd={list => addReminders(profile.familyId, caredFor.uid, list, clock, theirs)}
        />
      )}
      {panel?.name === 'note' && caredFor && <NoteForm onSave={addFamilyNote} onClose={close} />}

      {/* On the home screen the amber card is enough. Over anything else, a reminder that rings has to come up by itself. */}
      {panel && !help.state && alarm.ringing.length > 0 && alarm.rangAt > Math.max(panel.openedAt, hiddenAt) && (
        <ReminderAlerts {...card} onHelp={help.ask} onHide={() => setHiddenAt(Date.now())} />
      )}
      {help.state && (
        <HelpDialog state={help.state} number={number} reached={help.reached} onAlert={() => help.send('manual_sos')} onCall={() => help.send('emergency_services')} onAgain={help.again} onClose={help.close}>
          {mine.map(a => <Coming key={a.id} alert={a} people={people} className="mb-2 t-22" />)}
        </HelpDialog>
      )}
    </>
  );
}
