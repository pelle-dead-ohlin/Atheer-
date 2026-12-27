import { useState, useEffect, useRef, Component, ReactNode } from 'react';
import { useFirebase, db, OperationType, handleFirestoreError } from './components/FirebaseProvider';
import { UserRole, Reminder, HealthLog, EmergencyAlert, UserProfile, AlertType, Family } from './types';
import { collection, query, where, orderBy, onSnapshot, doc, limit } from 'firebase/firestore';
import SignIn, { accountName } from './components/SignIn';
import VoiceAssistant from './components/VoiceAssistant';
import MapCoordination, { ClosestResponder } from './components/MapCoordination';
import FamilyChat from './components/FamilyChat';
import VoiceHistory from './components/VoiceHistory';
import ReminderAlerts from './components/ReminderAlerts';
import ReminderForm from './components/ReminderForm';
import EmergencyPanel, { AlertProgress, NoCallNote } from './components/EmergencyPanel';
import { useLiveLocation } from './hooks/useLiveLocation';
import { useDeviceAlerts, useNow } from './hooks/useDeviceAlerts';
import {
  DEFAULT_EMERGENCY_NUMBER, EMERGENCY_CALLS, addHealthLog, addReminder, completeReminder, createAlert,
  createFamily, deleteReminder, ensureCodeLookup, joinFamily, replaceFamilyCode, resolveAlert, undoReminder, updateFamily
} from './lib/actions';
import { ReminderView, canMarkDone, careClock, deviceTimeZone, isFresh, isSelfLog, todayProgress, viewReminders } from './lib/care';
import { chime, showNotification } from './lib/notify';
import {
  Heart,
  Plus,
  Bell,
  LogOut,
  Users,
  Phone,
  MapPin,
  MessageSquare,
  Trash2,
  X,
  Loader2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format, formatDistanceToNow } from 'date-fns';

const ALERT_LABELS: Record<AlertType, string> = {
  emergency_services: 'Emergency services needed',
  manual_sos: 'Asked for family help',
  voice_emergency: 'Possible emergency heard by Atheer',
  fall: 'Fall',
  missed_medication: 'Missed medication',
  unresponsive: 'Possible emergency heard by Atheer' // how older versions saved voice alerts
};

/** Runs a save and tells the person if it didn't work. */
async function save(action: () => Promise<unknown>, failure: string) {
  try {
    await action();
    return true;
  } catch (err) {
    console.error(failure, err);
    alert(`${failure} Please try again.`);
    return false;
  }
}

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export default function App() {
  const { user, profile, loading, signOut, updateProfile, adoptProfile } = useFirebase();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthLog[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [familyMembers, setFamilyMembers] = useState<UserProfile[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isFamilyMenuOpen, setIsFamilyMenuOpen] = useState(false);
  const [familyData, setFamilyData] = useState<Family | null>(null);
  const [emergency, setEmergency] = useState<{ type: AlertType; progress: AlertProgress } | null>(null);
  const location = useLiveLocation(profile);
  const now = useNow();
  const isElderly = profile?.role === UserRole.ELDERLY;
  const deviceAlerts = useDeviceAlerts(isElderly);
  const seenAlerts = useRef(new Set<string>());

  // Who this screen is about: the elderly person using it, or the one a family member picked
  const [caringFor, setCaringFor] = useState<string | null>(null);
  const elderlyMembers = familyMembers.filter(m => m.role === UserRole.ELDERLY);
  const elderly = isElderly ? profile : elderlyMembers.find(m => m.uid === caringFor) || elderlyMembers[0];
  const careZone = elderly?.preferences?.timeZone;
  const clock = careClock(now, careZone);
  // A family can have two elderly people: never show, or sound, one person's medicine as the other's
  const reminderViews = viewReminders(reminders.filter(r => r.elderlyId === elderly?.uid), clock, careZone);
  const careLogs = healthLogs.filter(l => l.elderlyId === elderly?.uid);
  // No number, no call: every call button, and the setting for the number, depends on this
  const emergencyNumber = EMERGENCY_CALLS ? familyData?.emergencyNumber || DEFAULT_EMERGENCY_NUMBER : undefined;

  useEffect(() => {
    if (!profile?.familyId) return;

    const familySub = onSnapshot(doc(db, 'families', profile.familyId), (snap) => {
      if (snap.exists()) setFamilyData(snap.data() as Family);
    }, (err) => console.error('Could not load family:', err));

    const remindersSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'reminders')),
      (snap) => setReminders(snap.docs.map(d => ({ id: d.id, ...d.data() } as Reminder))),
      (err) => handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/reminders`)
    );

    const logsSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'healthLogs'), orderBy('timestamp', 'desc'), limit(100)),
      (snap) => setHealthLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as HealthLog))),
      (err) => handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/healthLogs`)
    );

    const alertsSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'emergencyAlerts'), where('status', '==', 'active')),
      (snap) => setAlerts(
        snap.docs
          .map(d => ({ id: d.id, ...d.data() } as EmergencyAlert))
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      ),
      (err) => handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/emergencyAlerts`)
    );

    const membersSub = onSnapshot(
      query(collection(db, 'profiles'), where('familyId', '==', profile.familyId)),
      (snap) => setFamilyMembers(snap.docs.map(d => d.data() as UserProfile)),
      (err) => handleFirestoreError(err, OperationType.GET, 'profiles')
    );

    return () => {
      remindersSub();
      logsSub();
      alertsSub();
      membersSub();
      familySub();
      // Someone else may sign in on this device next: leave nothing of this family behind
      setReminders([]);
      setHealthLogs([]);
      setAlerts([]);
      setFamilyMembers([]);
      setFamilyData(null);
      setCaringFor(null);
      setEmergency(null);
      setIsChatOpen(false);
      setIsFamilyMenuOpen(false);
    };
  }, [profile?.familyId]);

  // Family codes from before the lookup existed can't be joined until a member adds it
  useEffect(() => {
    if (!profile?.familyId || !familyData?.code) return;
    ensureCodeLookup(profile.familyId, familyData.code)
      .catch(err => console.error('Could not register family code:', err));
  }, [profile?.familyId, familyData?.code]);

  // The elderly person's device decides which time zone reminder times are in
  useEffect(() => {
    if (!profile || !isElderly || profile.preferences?.timeZone === deviceTimeZone()) return;
    updateProfile({ preferences: { ...profile.preferences, timeZone: deviceTimeZone() } })
      .catch(err => console.error('Could not save time zone:', err));
  }, [profile, isElderly]);

  // Sound and notify family devices about new alerts
  useEffect(() => {
    if (!profile || isElderly) return;
    for (const a of alerts) {
      if (seenAlerts.current.has(a.id)) continue;
      seenAlerts.current.add(a.id);
      chime(true);
      showNotification('Atheer: help needed', ALERT_LABELS[a.type] || 'Emergency alert', `alert-${a.id}`);
    }
  }, [alerts, isElderly, profile?.uid]);

  if (loading) return <div className="h-screen flex items-center justify-center">Loading Atheer...</div>;

  if (!user) {
    return (
      <div className="min-h-screen bg-editorial-bg flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-6 sm:p-12 rounded-[48px] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.1)] max-w-md w-full text-center border border-editorial-accent/5"
        >
          <div className="w-24 h-24 bg-editorial-accent rounded-full flex items-center justify-center mx-auto mb-6 shadow-xl overflow-hidden group">
            <motion.div
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ repeat: Infinity, duration: 3 }}
            >
              <Heart className="text-white w-12 h-12" />
            </motion.div>
          </div>
          <h1 className="text-5xl font-serif italic text-editorial-ink mb-3 tracking-tighter">Atheer</h1>
          <p className="text-gray-500 mb-8 font-serif text-lg">Sophisticated Family Caregiving</p>
          <SignIn />
          <p className="mt-8 text-[11px] editorial-caps text-editorial-accent opacity-50">Secure • Multilingual • Intelligent</p>
        </motion.div>
      </div>
    );
  }

  const completeOnboarding = async ({ displayName, role, action, familyName, familyCode }: OnboardingResult) => {
    const base = { uid: user.uid, displayName, role };
    try {
      adoptProfile(action === 'create' ? await createFamily(base, familyName) : await joinFamily(base, familyCode));
    } catch (error: any) {
      console.error('Setup failed:', error);
      alert(error.code === 'permission-denied'
        ? "Atheer couldn't save this. Check the code and try again."
        : error.message || "Failed to complete setup");
      throw error;
    }
  };

  if (!profile) {
    return <Onboarding account={accountName(user.email)} onComplete={completeOnboarding} onSignOut={signOut} />;
  }

  const callForHelp = async (type: AlertType) => {
    setEmergency({ type, progress: 'sending' });
    try {
      await createAlert(profile, type, elderly?.uid || profile.uid);
      setEmergency(e => e && { ...e, progress: 'sent' });
    } catch (err) {
      console.error('Could not send alert:', err);
      setEmergency(e => e && { ...e, progress: 'failed' });
    }
  };

  const markDone = async (r: ReminderView) => {
    await save(() => completeReminder(profile, r.id, r.day), 'Could not mark this as done.');
  };

  const handleSignOut = async () => {
    await location.stop();
    await signOut();
  };

  const handleReplaceCode = () => {
    if (!familyData || !confirm('Make a new family code? The current one will stop working. Existing members stay.')) return;
    save(() => replaceFamilyCode(profile.familyId, familyData.code), 'Could not change the code.');
  };

  const handleEmergencyNumber = () => {
    const entered = prompt('Which number should the emergency button call?', emergencyNumber);
    if (entered === null) return;
    const number = entered.replace(/[\s()-]/g, '');
    if (!/^\+?[0-9]{2,15}$/.test(number)) {
      alert('Please enter a phone number, for example 998.');
      return;
    }
    save(() => updateFamily(profile.familyId, { emergencyNumber: number }), 'Could not change the number.');
  };

  return (
    <div className="min-h-screen bg-editorial-bg text-editorial-ink pb-32">
      <header className="h-20 border-b border-editorial-accent/20 flex items-center justify-between px-4 sm:px-10 bg-editorial-bg sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-editorial-accent rounded-full flex items-center justify-center text-white">
             <Heart className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-medium tracking-tight">
            Atheer <span className="text-editorial-accent font-serif italic">Family Care</span>
          </h1>
        </div>
        <div className="flex items-center gap-8">
          <div className="text-right hidden sm:block">
            <p className="editorial-caps text-editorial-accent text-[10px]">Family Status</p>
            <p className="text-sm flex items-center gap-2 justify-end font-medium">
              {alerts.length > 0 ? `${alerts.length} open alert${alerts.length > 1 ? 's' : ''}` : 'No open alerts'}
              <span className={`w-2 h-2 rounded-full ${alerts.length > 0 ? 'bg-red-600' : 'bg-green-500'}`}></span>
            </p>
          </div>
          <div className="h-10 w-px bg-editorial-accent/10"></div>
          <div className="flex items-center gap-4 relative">
             <button
               onClick={() => setIsFamilyMenuOpen(!isFamilyMenuOpen)}
               className="w-10 h-10 rounded-full bg-editorial-accent flex items-center justify-center text-sm font-bold text-white shadow-md hover:scale-105 transition"
             >
               {profile?.displayName?.[0] || '?'}
             </button>

             {isFamilyMenuOpen && (
               <div className="fixed inset-0 z-45" onClick={() => setIsFamilyMenuOpen(false)}></div>
             )}

             <AnimatePresence>
               {isFamilyMenuOpen && (
                 <motion.div
                   key="family-menu-dropdown"
                   initial={{ opacity: 0, y: 10, scale: 0.95 }}
                   animate={{ opacity: 1, y: 0, scale: 1 }}
                   exit={{ opacity: 0, y: 10, scale: 0.95 }}
                   className="absolute top-14 right-0 w-64 bg-white rounded-3xl shadow-2xl border border-editorial-accent/10 p-6 z-50"
                 >
                     <div className="mb-6">
                        <p className="editorial-caps text-editorial-accent text-[10px] mb-1">Family Circle</p>
                        <h4 className="font-serif italic text-lg">{familyData?.name || 'Atheer Family'}</h4>
                        {familyData?.code && (
                          <div className="mt-2 p-2 bg-editorial-bg rounded-lg flex items-center justify-between border border-editorial-accent/5">
                            <code className="text-xs font-mono font-bold">{familyData.code}</code>
                            <button
                              onClick={() => navigator.clipboard.writeText(familyData.code)}
                              className="text-[10px] font-bold text-editorial-accent hover:underline"
                            >
                              Copy
                            </button>
                          </div>
                        )}
                        <button onClick={handleReplaceCode} className="mt-2 text-[11px] font-bold text-editorial-accent hover:underline">
                          Make a new code
                        </button>
                        {emergencyNumber && (
                          <p className="mt-3 text-xs">
                            Emergency number: <strong>{emergencyNumber}</strong>{' '}
                            <button onClick={handleEmergencyNumber} className="font-bold text-editorial-accent hover:underline">Change</button>
                          </p>
                        )}
                        {!isElderly && !deviceAlerts.enabled && (
                          <button onClick={deviceAlerts.enable} className="mt-3 w-full py-2 flex items-center justify-center gap-2 text-xs font-bold bg-editorial-accent text-white rounded-lg">
                            <Bell className="w-4 h-4" /> Turn on alert sound
                          </button>
                        )}
                     </div>

                     <div className="mb-6">
                        <p className="editorial-caps text-editorial-accent text-[10px] mb-3">Members ({familyMembers?.length || 0})</p>
                        <div className="space-y-3 max-h-48 overflow-y-auto pr-2">
                           {familyMembers?.map((m: any, i: number) => (
                             <div key={i} className="flex items-center gap-3">
                               <div className="w-8 h-8 rounded-full bg-editorial-bg border border-editorial-accent/10 flex items-center justify-center text-[10px] font-bold">
                                 {m.displayName?.[0] || '?'}
                               </div>
                               <div>
                                 <p className="text-xs font-bold leading-tight">{m.displayName || 'Unnamed Member'}</p>
                                 <p className="text-[10px] text-gray-500 capitalize">{m.role?.replace('_', ' ') || 'Member'}</p>
                               </div>
                             </div>
                           ))}
                        </div>
                     </div>

                     <div className="pt-4 border-t border-editorial-accent/5 space-y-2">
                        <button
                          onClick={handleSignOut}
                          className="w-full py-2 flex items-center gap-2 text-xs font-bold text-red-600 hover:bg-red-50 rounded-lg px-2 transition"
                        >
                          <LogOut className="w-4 h-4" />
                          Sign Out
                        </button>
                     </div>
                   </motion.div>
               )}
             </AnimatePresence>
          </div>
        </div>
      </header>

      <main>
        {profile.role === UserRole.ELDERLY ? (
          <div className="max-w-7xl mx-auto px-6 py-8">
            <ElderlyDashboard
              profile={profile}
              reminders={reminderViews}
              healthLogs={careLogs}
              alerts={alerts.filter(a => (a.raisedBy || a.elderlyId) === profile.uid)}
              familyMembers={familyMembers}
              clock={clock}
              location={location}
              deviceAlerts={deviceAlerts}
              emergencyNumber={emergencyNumber}
              onCallForHelp={callForHelp}
              onDone={markDone}
            />
          </div>
        ) : (
          <CaregiverDashboard
            profile={profile}
            familyMembers={familyMembers}
            elderly={elderly}
            elderlyMembers={elderlyMembers}
            onCareFor={setCaringFor}
            reminders={reminderViews}
            logs={careLogs}
            alerts={alerts}
            location={location}
            familyData={familyData}
            clock={clock}
            now={now}
            onDone={markDone}
          />
        )}
      </main>

      <button
        onClick={() => setIsChatOpen(true)}
        className="fixed bottom-24 right-4 sm:bottom-36 sm:right-8 w-14 h-14 sm:w-16 sm:h-16 bg-editorial-ink text-white rounded-full flex items-center justify-center shadow-2xl hover:scale-110 transition-transform z-40"
      >
        <MessageSquare className="w-7 h-7 sm:w-8 sm:h-8" />
      </button>

      <AnimatePresence>
        {isChatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 100, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 100, scale: 0.95 }}
            className="fixed bottom-0 right-0 sm:bottom-8 sm:right-8 w-full sm:w-[400px] h-[100dvh] sm:h-[600px] bg-white rounded-t-[32px] sm:rounded-[40px] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.2)] border border-editorial-accent/10 flex flex-col z-[51] overflow-hidden"
          >
            <div className="absolute top-6 right-6 z-50">
              <button
                onClick={() => setIsChatOpen(false)}
                className="p-2 hover:bg-black/5 rounded-full transition"
              >
                <X className="w-5 h-5 text-editorial-accent" />
              </button>
            </div>
            <FamilyChat familyId={profile.familyId} profile={profile} />
          </motion.div>
        )}
      </AnimatePresence>

      <VoiceAssistant
        profile={profile}
        context={{
          user: { name: profile.displayName, role: profile.role },
          familyMembers: familyMembers.map(m => ({ name: m.displayName, role: m.role })),
          today: clock,
          reminders: reminderViews.slice(0, 40).map(({ title, type, time, date, state }) => ({ title, type, time, date, state })),
          recentLogs: careLogs.slice(0, 15).map(l => ({ when: l.timestamp, text: String(l.data?.transcript || l.summary || '').slice(0, 300) }))
        }}
        onEmergency={() => callForHelp('voice_emergency')}
        onTranscript={(text) => {
          if (!isElderly) return;
          addHealthLog(profile, profile.uid, text).catch(err => console.error('Could not save voice log:', err));
        }}
      />

      {isElderly && <ReminderAlerts reminders={reminderViews} now={now} onDone={markDone} onHelp={() => callForHelp('manual_sos')} />}

      {emergency && (
        <EmergencyPanel
          progress={emergency.progress}
          emergencyNumber={emergencyNumber}
          onRetry={() => callForHelp(emergency.type)}
          onClose={() => setEmergency(null)}
        />
      )}
    </div>
  );
}

interface OnboardingResult {
  displayName: string;
  role: UserRole;
  action: 'create' | 'join';
  familyName: string;
  familyCode: string;
}

function Onboarding({ account, onComplete, onSignOut }: {
  account?: string;
  onComplete: (r: OnboardingResult) => Promise<void>;
  onSignOut: () => void;
}) {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<UserRole | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [familyCode, setFamilyCode] = useState("");
  const [familyAction, setFamilyAction] = useState<'create' | 'join' | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleComplete = async () => {
    if (!role || !familyAction) return;
    setIsCreating(true);
    try {
      await onComplete({ displayName, role, action: familyAction, familyName, familyCode });
    } catch (e) {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen sm:h-screen bg-editorial-bg flex items-center justify-center p-4 py-8 sm:py-0">
      <div className="bg-white p-6 sm:p-12 rounded-3xl sm:rounded-[40px] shadow-2xl max-w-lg w-full border border-editorial-accent/5 overflow-hidden">
        <AnimatePresence mode="wait">
          {step === 1 ? (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <div className="text-center mb-12">
                 <h2 className="text-4xl font-serif italic mb-3">Welcome to Atheer</h2>
                 <p className="text-gray-500 font-serif">Setup your identity</p>
              </div>
              <div className="space-y-8">
                <div>
                  <label className="editorial-caps text-editorial-accent block mb-3">Your Full Name</label>
                  <input
                    className="w-full p-5 bg-editorial-bg border-none rounded-2xl focus:ring-2 focus:ring-editorial-accent transition-all font-serif text-lg"
                    placeholder="e.g. Ibrahim Al-Maktoum"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-6">
                  <button
                    onClick={() => setRole(UserRole.FAMILY_MEMBER)}
                    className={`p-8 border-2 rounded-[32px] transition-all flex flex-col items-center gap-4 ${role === UserRole.FAMILY_MEMBER ? 'border-editorial-accent bg-editorial-bg shadow-inner' : 'border-editorial-accent/10 hover:border-editorial-accent/30'}`}
                  >
                    <Users className={`w-10 h-10 ${role === UserRole.FAMILY_MEMBER ? 'text-editorial-accent' : 'text-gray-400'}`} />
                    <span className="font-bold text-sm uppercase tracking-widest text-center leading-tight">Family Member</span>
                  </button>
                  <button
                    onClick={() => setRole(UserRole.ELDERLY)}
                    className={`p-8 border-2 rounded-[32px] transition-all flex flex-col items-center gap-4 ${role === UserRole.ELDERLY ? 'border-editorial-accent bg-editorial-bg shadow-inner' : 'border-editorial-accent/10 hover:border-editorial-accent/30'}`}
                  >
                    <Heart className={`w-10 h-10 ${role === UserRole.ELDERLY ? 'text-editorial-accent' : 'text-gray-400'}`} />
                    <span className="font-bold text-sm uppercase tracking-widest text-center leading-tight">Elderly</span>
                  </button>
                </div>
                <button
                  disabled={!role || !displayName}
                  onClick={() => setStep(2)}
                  className="w-full py-6 bg-editorial-ink text-white rounded-full font-bold mt-8 shadow-xl text-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  Next Step
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
            >
              <button
                onClick={() => setStep(1)}
                className="text-xs editorial-caps text-gray-400 mb-6 flex items-center gap-1 hover:text-editorial-accent transition"
              >
                Back to Profile
              </button>
              <div className="text-center mb-10">
                 <h2 className="text-4xl font-serif italic mb-3">Family Network</h2>
                 <p className="text-gray-500 font-serif">Create or join a family circle</p>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-8">
                <button
                  onClick={() => setFamilyAction('create')}
                  className={`py-4 rounded-xl border-2 transition-all font-bold text-xs uppercase tracking-widest ${familyAction === 'create' ? 'border-editorial-accent bg-editorial-bg' : 'border-editorial-accent/10'}`}
                >
                  Create New
                </button>
                <button
                  onClick={() => setFamilyAction('join')}
                  className={`py-4 rounded-xl border-2 transition-all font-bold text-xs uppercase tracking-widest ${familyAction === 'join' ? 'border-editorial-accent bg-editorial-bg' : 'border-editorial-accent/10'}`}
                >
                  Join Existing
                </button>
              </div>

              <div className="space-y-6">
                {familyAction === 'create' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="editorial-caps text-editorial-accent block mb-2">Family Name</label>
                    <input
                      disabled={isCreating}
                      className="w-full p-4 bg-editorial-bg border-none rounded-2xl focus:ring-2 focus:ring-editorial-accent transition-all font-serif text-lg"
                      placeholder="e.g. Al-Maktoum Residence"
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                    />
                  </motion.div>
                )}

                {familyAction === 'join' && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
                    <label className="editorial-caps text-editorial-accent block mb-2">Family Code</label>
                    <input
                      disabled={isCreating}
                      maxLength={8}
                      className="w-full p-5 bg-editorial-bg border-none rounded-2xl focus:ring-2 focus:ring-editorial-accent transition-all font-mono text-2xl font-bold tracking-[0.3em] text-center uppercase"
                      placeholder="ABCD2345"
                      value={familyCode}
                      onChange={(e) => setFamilyCode(e.target.value.toUpperCase())}
                    />
                  </motion.div>
                )}

                {familyAction && (
                  <button
                    disabled={(familyAction === 'create' && !familyName) || (familyAction === 'join' && familyCode.length < 6) || isCreating}
                    onClick={handleComplete}
                    className="w-full py-6 bg-editorial-ink text-white rounded-full font-bold mt-8 shadow-xl text-lg flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isCreating ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Finishing Setup...
                      </>
                    ) : familyAction === 'create' ? "Start New Family" : "Join Family Circle"}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        <p className="mt-6 text-center text-sm text-gray-500">
          Signed in{account && ` as ${account}`}.{' '}
          <button onClick={onSignOut} className="font-bold text-editorial-accent hover:underline">Use another account</button>
        </p>
      </div>
    </div>
  );
}

function greeting(time: string) {
  const hour = Number(time.slice(0, 2));
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

const STATE_LABELS: Partial<Record<ReminderView['state'], string>> = {
  due: 'Due now',
  missed: 'Not marked done',
  skipped: 'Starts tomorrow'
};

function ElderlyDashboard({ profile, reminders, healthLogs, alerts, familyMembers, clock, location, deviceAlerts, emergencyNumber, onCallForHelp, onDone }: {
  profile: UserProfile;
  reminders: ReminderView[];
  healthLogs: HealthLog[];
  alerts: EmergencyAlert[];
  familyMembers: UserProfile[];
  clock: { date: string; time: string };
  location: ReturnType<typeof useLiveLocation>;
  deviceAlerts: ReturnType<typeof useDeviceAlerts>;
  emergencyNumber?: string;
  onCallForHelp: (type: AlertType) => void;
  onDone: (r: ReminderView) => Promise<void>;
}) {
  const [wellbeingNote, setWellbeingNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showAssistanceOptions, setShowAssistanceOptions] = useState(false);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'history'>('schedule');
  const progress = todayProgress(reminders);
  const lastCheckIn = healthLogs.find(isSelfLog);

  const handleWellnessLog = async () => {
    if (!wellbeingNote.trim()) return;
    setIsSaving(true);
    if (await save(() => addHealthLog(profile, profile.uid, wellbeingNote), 'Could not save your note.')) setWellbeingNote("");
    setIsSaving(false);
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-px bg-editorial-accent/10 border border-editorial-accent/15 rounded-3xl overflow-hidden shadow-sm lg:-mx-6 lg:-mt-8 lg:h-[calc(100vh-80px)] lg:overflow-hidden lg:border-b pb-16 lg:pb-0">
      <section className="col-span-12 lg:col-span-4 bg-white p-6 md:p-12 flex flex-col lg:overflow-y-auto">
        <div className="mb-12">
          <h2 className="text-[52px] leading-none font-serif italic mb-2 tracking-tight">أهلاً، {profile.displayName}</h2>
          <p className="text-lg text-gray-500 font-serif">{greeting(clock.time)}, {profile.displayName}.</p>
        </div>

        <div className="flex bg-editorial-bg p-1 rounded-2xl mb-8 border border-editorial-accent/5">
          <button
            onClick={() => setActiveTab('schedule')}
            className={`flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${activeTab === 'schedule' ? 'bg-white shadow-sm text-editorial-accent' : 'text-gray-400 hover:text-editorial-accent'}`}
          >
            Schedule
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${activeTab === 'history' ? 'bg-white shadow-sm text-editorial-accent' : 'text-gray-400 hover:text-editorial-accent'}`}
          >
            History
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto pr-2">
          {activeTab === 'schedule' ? (
            <>
              <div className="flex items-center justify-between">
                <h3 className="editorial-caps text-editorial-accent">Daily Schedule</h3>
                <button
                  onClick={() => setIsAddingTask(true)}
                  className="p-2 bg-editorial-accent text-white rounded-full hover:bg-black transition-all shadow-md"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {!(deviceAlerts.enabled && deviceAlerts.soundOn) && (
                <button onClick={deviceAlerts.enable} className="w-full p-5 rounded-[24px] bg-amber-50 border border-amber-200 text-left flex items-center gap-4">
                  <Bell className="w-7 h-7 text-amber-700 flex-shrink-0" />
                  <span>
                    <span className="block font-bold">
                      {deviceAlerts.enabled ? 'Tap to switch sound back on / اضغط لتشغيل الصوت' : 'Turn on reminders / تشغيل التذكير'}
                    </span>
                    <span className="block text-sm text-gray-600">
                      {deviceAlerts.enabled
                        ? 'Needed once each time Atheer is opened.'
                        : 'Plays a sound and keeps the screen on. Leave Atheer open to hear them.'}
                    </span>
                  </span>
                </button>
              )}

              <div className="space-y-4">
                {reminders.map((r) => (
                  <div key={r.id} className={`p-6 rounded-[24px] border ${r.state === 'done' ? 'bg-editorial-bg/30 opacity-60' : r.state === 'due' || r.state === 'missed' ? 'bg-amber-50 border-amber-300 shadow-sm' : 'bg-editorial-bg border-editorial-accent/5 shadow-sm'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xl font-serif text-editorial-highlight">{r.state === 'scheduled' && `${r.date} `}{r.time}</span>
                      <span className={`text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full ${
                        r.type === 'medication' ? 'bg-red-50 text-red-600' :
                        r.type === 'appointment' ? 'bg-blue-50 text-blue-600' : 'bg-green-50 text-green-600'
                      }`}>
                        {r.type}
                      </span>
                    </div>
                    <p className="font-medium text-lg text-editorial-ink">{r.title}</p>
                    {STATE_LABELS[r.state] && <p className="text-sm text-amber-800 font-bold">{STATE_LABELS[r.state]}</p>}
                    {r.state === 'done' && <p className="text-sm">Done{r.completedByName ? ` by ${r.completedByName}` : ''}</p>}
                    <div className="mt-3"><ReminderActions familyId={profile.familyId} reminder={r} onDone={onDone} /></div>
                  </div>
                ))}
                {reminders.length === 0 && (
                  <p className="text-center font-serif italic text-gray-400 py-12">No tasks scheduled for today.</p>
                )}
              </div>
            </>
          ) : (
            <div className="h-full">
              <h3 className="editorial-caps text-editorial-accent mb-6">Voice Interaction History</h3>
              <VoiceHistory familyId={profile.familyId} />
            </div>
          )}
        </div>

        <AnimatePresence>
          {isAddingTask && (
            <ReminderForm
              today={clock.date}
              onClose={() => setIsAddingTask(false)}
              onAdd={async (r) => { await addReminder(profile.familyId, profile.uid, r); }}
            />
          )}
        </AnimatePresence>

        <div className="mt-auto pt-8">
          {alerts.map((a) => (
            <p key={a.id} className="mb-3 p-4 rounded-2xl bg-red-50 text-red-900 text-sm">
              Your alert from {format(new Date(a.timestamp), 'p')} is open. A family member closes it once they have dealt with it.
            </p>
          ))}
          <AnimatePresence mode="wait">
            {!showAssistanceOptions ? (
              <motion.button
                key="main-btn"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onClick={() => setShowAssistanceOptions(true)}
                className="w-full py-6 px-4 rounded-full bg-editorial-ink text-white flex flex-wrap items-center justify-center gap-x-3 hover:bg-black/90 transition-all transform active:scale-95 shadow-xl"
              >
                <span className="text-lg font-medium">I need assistance</span>
                <span className="font-serif italic text-lg opacity-70">أحتاج مساعدة</span>
              </motion.button>
            ) : (
              <motion.div
                key="options"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="space-y-4"
              >
                {emergencyNumber && (
                  <a
                    href={`tel:${emergencyNumber}`}
                    onClick={() => { setShowAssistanceOptions(false); onCallForHelp('emergency_services'); }}
                    className="w-full py-5 rounded-full bg-red-600 text-white flex items-center justify-center gap-3 hover:bg-red-700 transition-all transform active:scale-95 shadow-xl"
                  >
                    <Phone className="w-5 h-5" />
                    <span className="text-lg font-bold">Call {emergencyNumber}</span>
                    <span className="font-serif italic text-sm opacity-80">(اتصل بالطوارئ)</span>
                  </a>
                )}
                <button
                  onClick={() => { setShowAssistanceOptions(false); onCallForHelp('manual_sos'); }}
                  className="w-full py-5 rounded-full bg-editorial-ink text-white flex items-center justify-center gap-3 hover:bg-black transition-all transform active:scale-95 shadow-xl"
                >
                  <Users className="w-5 h-5" />
                  <span className="text-lg font-bold">Alert Family</span>
                  <span className="font-serif italic text-sm opacity-80">(تنبيه العائلة)</span>
                </button>
                <p className="text-center text-xs text-gray-500">
                  {emergencyNumber ? 'Both also alert your family' : 'Your family gets an alert in Atheer'}, with your location if this device allows it.
                </p>
                {!emergencyNumber && <NoCallNote />}
                <button
                  onClick={() => setShowAssistanceOptions(false)}
                  className="w-full text-xs editorial-caps text-gray-400 py-2 hover:text-editorial-accent transition-colors"
                >
                  Cancel / إلغاء
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className="col-span-12 lg:col-span-5 bg-editorial-soft p-6 md:p-12 flex flex-col items-center justify-center text-center lg:overflow-y-auto border-y lg:border-y-0 lg:border-x border-editorial-accent/10">
        <div className="flex-1 flex flex-col justify-center items-center w-full max-w-md mx-auto">
          <div className="relative mb-12">
            <div className="w-64 h-64 rounded-full border border-editorial-accent/20 animate-pulse"></div>
            <div className="absolute inset-8 rounded-full bg-editorial-accent/5 flex items-center justify-center">
              <div className="w-16 h-16 bg-editorial-accent rounded-2xl flex items-center justify-center shadow-lg">
                <Heart className="text-white w-8 h-8" />
              </div>
            </div>
          </div>
          <p className="text-3xl font-serif italic text-editorial-accent mb-4">"How are you feeling today?"</p>
          <p className="text-2xl font-serif text-editorial-ink mb-12">"كيف تشعر اليوم؟"</p>

          <div className="w-full space-y-4">
            <textarea
               value={wellbeingNote}
               onChange={(e) => setWellbeingNote(e.target.value)}
               placeholder="Write or speak your feelings..."
               className="w-full p-6 rounded-3xl bg-white/80 border border-editorial-accent/10 focus:ring-2 focus:ring-editorial-accent transition-all font-serif italic text-lg"
               rows={3}
            />
            <button
              disabled={isSaving || !wellbeingNote.trim()}
              onClick={handleWellnessLog}
              className="w-full py-4 bg-editorial-accent text-white rounded-full font-bold shadow-lg hover:bg-editorial-ink transition disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Log Wellbeing"}
            </button>
          </div>
        </div>

        <div className="w-full h-40 bg-white rounded-[32px] p-8 border border-editorial-accent/5 shadow-sm overflow-y-auto text-left mt-8 mb-44 flex-shrink-0">
           <h3 className="editorial-caps text-gray-400 mb-4">Atheer Insights</h3>
           <p className="text-lg leading-relaxed text-gray-600 font-serif italic">
             {healthLogs && healthLogs.length > 0
               ? `Last logged: ${healthLogs[0].data?.transcript || healthLogs[0].summary}`
               : "No wellness logs yet. Use the note box or voice assistant to share how you feel."}
           </p>
        </div>
      </section>

      <section className="col-span-12 lg:col-span-3 bg-white p-6 md:p-12 flex flex-col lg:overflow-y-auto">
        <h3 className="editorial-caps text-editorial-accent mb-12">Family Coordination</h3>

        <div className="space-y-12">
          <div>
            <div className="flex items-center justify-between mb-6">
              <p className="text-xs font-bold uppercase tracking-widest">Family Circle</p>
              <span className="text-[10px] text-editorial-highlight font-bold bg-amber-50 px-3 py-1 rounded-full border border-amber-100">{familyMembers.length} {familyMembers.length === 1 ? 'member' : 'members'}</span>
            </div>

            <div className="space-y-4">
               {familyMembers.filter(m => m.uid !== profile.uid).length > 0 ? (
                 familyMembers.filter(m => m.uid !== profile.uid).map((member, idx) => (
                   <div key={idx} className="flex items-center gap-5">
                    <div className="w-14 h-14 rounded-full bg-editorial-bg border border-editorial-accent/10 flex items-center justify-center text-xl font-serif text-editorial-accent">
                      {member.displayName?.[0] || '?'}
                    </div>
                    <div>
                      <p className="font-bold text-lg">{member.displayName || 'Unnamed Member'}</p>
                      <p className="text-sm text-green-600 font-medium capitalize">{member.role?.replace('_', ' ') || ''}</p>
                    </div>
                  </div>
                 ))
               ) : (
                 <p className="text-xs font-serif italic text-gray-400">Invite family members using your code.</p>
               )}
            </div>
          </div>

          <div className="space-y-6">
            <p className="text-xs font-bold uppercase tracking-widest">Share my location / مشاركة موقعي</p>
            <button
              role="switch"
              aria-checked={location.isActive}
              onClick={location.toggleActive}
              className={`w-full p-5 rounded-[24px] flex items-center gap-4 text-left border-2 ${location.isActive ? 'bg-green-50 border-green-600' : 'bg-editorial-bg border-transparent'}`}
            >
              <MapPin className={`w-7 h-7 flex-shrink-0 ${location.isActive ? 'text-green-700' : 'text-gray-500'}`} />
              <span>
                <span className="block font-bold">{location.isActive ? 'On' : 'Off'}</span>
                <span className="block text-sm text-gray-600">
                  {location.isActive ? 'Your family can see where you are while Atheer is open.' : 'Tap to let your family see where you are.'}
                </span>
              </span>
            </button>
            {location.error && <p role="alert" className="text-sm text-red-700">{location.error}</p>}
          </div>

          <div className="mt-auto pt-12 border-t border-editorial-accent/10">
             <div className="bg-editorial-accent p-8 rounded-[32px] text-white shadow-xl">
               <p className="editorial-caps opacity-60 mb-4">Today</p>
               <ul className="text-lg leading-snug font-serif space-y-3">
                 <li>{progress.total === 0 ? 'No reminders today.' : `${progress.done} of ${progress.total} reminders done.`}</li>
                 {progress.due > 0 && <li>{progress.due} waiting for you now.</li>}
                 {progress.missed > 0 && <li>{progress.missed} not marked done.</li>}
                 <li>{lastCheckIn ? `Last check-in ${formatDistanceToNow(new Date(lastCheckIn.timestamp), { addSuffix: true })}.` : 'No check-ins yet.'}</li>
               </ul>
             </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ReminderActions({ familyId, reminder, onDone }: {
  familyId: string;
  reminder: ReminderView;
  onDone: (r: ReminderView) => Promise<void>;
}) {
  const link = 'text-xs font-bold text-editorial-accent underline hover:text-black transition';
  return (
    <div className="flex items-center gap-5">
      {canMarkDone(reminder) && <button onClick={() => onDone(reminder)} className={link}>Mark as done</button>}
      {reminder.state === 'done' && (
        <button onClick={() => save(() => undoReminder(familyId, reminder.id), 'Could not undo this.')} className={link}>Undo</button>
      )}
      <RemoveReminder familyId={familyId} reminder={reminder} />
    </div>
  );
}

function RemoveReminder({ familyId, reminder }: { familyId: string; reminder: ReminderView }) {
  return (
    <button
      aria-label={`Remove ${reminder.title}`}
      title="Remove"
      onClick={() => {
        if (confirm(`Remove "${reminder.title}" from the schedule?`)) {
          save(() => deleteReminder(familyId, reminder.id), 'Could not remove this.');
        }
      }}
      className="p-1 text-gray-400 hover:text-red-600 transition"
    >
      <Trash2 className="w-4 h-4" />
    </button>
  );
}

function CaregiverDashboard({ profile, familyMembers, elderly, elderlyMembers, onCareFor, reminders, logs, alerts, location, familyData, clock, now, onDone }: {
  profile: UserProfile;
  familyMembers: UserProfile[];
  elderly?: UserProfile;
  elderlyMembers: UserProfile[];
  onCareFor: (uid: string) => void;
  reminders: ReminderView[];
  logs: HealthLog[];
  alerts: EmergencyAlert[];
  location: ReturnType<typeof useLiveLocation>;
  familyData: Family | null;
  clock: { date: string; time: string };
  now: Date;
  onDone: (r: ReminderView) => Promise<void>;
}) {
  const { isActive: isSharing, liveLocations, toggleActive: onToggleSharing } = location;
  const others = familyMembers.filter(m => m.uid !== elderly?.uid);
  const otherLocations = liveLocations.filter(l => others.some(m => m.uid === l.userId));
  const responders = otherLocations.filter(l => others.some(m => m.uid === l.userId && m.role === UserRole.FAMILY_MEMBER));

  // Newest of: shared location, or the one sent with a call for help
  const elderlyLocation = elderly && [
    ...liveLocations.filter(l => l.userId === elderly.uid),
    ...alerts.filter(a => a.elderlyId === elderly.uid && a.location).map(a => a.location!)
  ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const elderlyIsLive = !!elderlyLocation && isFresh(elderlyLocation.updatedAt, now);

  const [logText, setLogText] = useState("");
  const [isAddingReminder, setIsAddingReminder] = useState(false);
  const [clearing, setClearing] = useState<string | null>(null);
  const [rightSidebarTab, setRightSidebarTab] = useState<'schedule' | 'history'>('schedule');
  const [showCode, setShowCode] = useState(false);

  const handleManualLog = async () => {
    if (!logText.trim() || !elderly) return;
    if (await save(() => addHealthLog(profile, elderly.uid, logText, `Family Member manual log: ${logText}`), 'Could not save the log.')) setLogText("");
  };

  const handleClearAlert = async (id: string) => {
    setClearing(id);
    await save(() => resolveAlert(profile, id), 'Could not clear the alert.');
    setClearing(null);
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-px bg-editorial-accent/10 border-b border-editorial-accent/10 lg:h-[calc(100vh-80px)] lg:overflow-hidden pb-16 lg:pb-0">
      <section className="col-span-12 lg:col-span-3 bg-white p-6 lg:p-8 flex flex-col lg:overflow-y-auto">
        <div className="mb-8">
          <h2 className="text-3xl font-serif mb-2 tracking-tight">Family Overview</h2>
          <p className="text-sm text-gray-500">Care coordination hub</p>
          {elderlyMembers.length > 1 && (
            <label className="mt-4 block">
              <span className="text-[10px] uppercase font-bold text-editorial-accent tracking-widest">Caring for</span>
              <select
                value={elderly?.uid}
                onChange={(e) => onCareFor(e.target.value)}
                className="mt-1 w-full p-3 bg-editorial-bg border border-editorial-accent/10 rounded-xl font-bold"
              >
                {elderlyMembers.map(m => <option key={m.uid} value={m.uid}>{m.displayName}</option>)}
              </select>
            </label>
          )}
          {familyData && (
            <div className="mt-4 p-3 bg-editorial-bg border border-editorial-accent/10 rounded-xl">
              <p className="text-[10px] uppercase font-bold text-editorial-accent tracking-widest mb-1">Family Code</p>
              <div className="flex items-center justify-between">
                <p className="font-mono text-lg font-bold">{showCode ? familyData.code : '••••••'}</p>
                <button onClick={() => setShowCode(!showCode)} className="text-[10px] font-bold underline">
                  {showCode ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-8 flex-1">
          <div className="p-6 rounded-[24px] bg-editorial-bg border border-editorial-accent/5">
            <h3 className="editorial-caps text-editorial-accent mb-4 italic">Log Event</h3>
            <div className="space-y-3">
              <textarea
                value={logText}
                onChange={(e) => setLogText(e.target.value)}
                placeholder="Medicine given, meal eaten..."
                className="w-full p-3 bg-white border border-editorial-accent/10 rounded-xl text-sm focus:ring-1 focus:ring-editorial-accent min-h-[80px]"
              />
              <button
                onClick={handleManualLog}
                disabled={!elderly || !logText.trim()}
                className="w-full py-2 bg-editorial-accent text-white rounded-lg text-xs font-bold hover:bg-black transition disabled:opacity-50"
              >
                Save Family Log Entry
              </button>
              {!elderly && <p className="text-xs text-gray-500">Available once the person you care for joins with the family code.</p>}
            </div>
          </div>

          {alerts.length > 0 && (
            <div className="space-y-4">
              <h3 className="editorial-caps text-red-600">Priority Alerts</h3>
              {alerts.map((a) => (
                <div key={a.id} className="p-5 bg-red-50 border border-red-100 rounded-[24px]">
                  <p className="font-bold text-red-900">{ALERT_LABELS[a.type] || 'Emergency'}</p>
                  <p className="text-xs text-red-600 mt-1">{familyMembers.find(m => m.uid === (a.raisedBy || a.elderlyId))?.displayName}, {format(new Date(a.timestamp), 'MMM d, p')}</p>
                  {a.location && (
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${a.location.lat},${a.location.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 block text-sm font-bold text-red-800 underline"
                    >
                      Open their location in Maps
                    </a>
                  )}
                  <button
                    onClick={() => handleClearAlert(a.id)}
                    disabled={clearing === a.id}
                    className="mt-4 w-full py-2 bg-red-600 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                  >
                    {clearing === a.id ? 'Clearing...' : 'Clear Alert'}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="p-6 rounded-[24px] bg-editorial-bg border border-editorial-accent/5">
            <h3 className="editorial-caps text-editorial-accent mb-4">Closest Responder</h3>
            <ClosestResponder target={elderlyLocation} liveLocations={responders} now={now} />
          </div>

          <div className="p-6 rounded-[24px] border border-editorial-accent/10">
            <h3 className="editorial-caps text-editorial-accent mb-6">Family Network</h3>
            <div className="space-y-4">
              {familyMembers.map((m: any) => (
                <div key={m.uid} className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-editorial-accent flex items-center justify-center text-xs text-white font-serif italic">
                    {m.displayName?.[0] || '?'}
                  </div>
                  <div>
                <p className="text-sm font-bold">{m.displayName || 'Unnamed Member'}</p>
                <p className="text-[10px] uppercase text-gray-400 tracking-wider transition-all">{m.role?.replace('_', ' ') || 'Member'}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="col-span-12 lg:col-span-6 bg-editorial-soft flex flex-col border-y lg:border-y-0 lg:border-x border-editorial-accent/10 relative min-h-[460px] lg:min-h-0 lg:h-full">
        <div className="p-8 border-b border-editorial-accent/10 bg-white/50 backdrop-blur-md flex justify-between items-center">
           <div>
             <h3 className="editorial-caps text-editorial-accent">Family Map</h3>
             <p className="text-xs font-serif italic text-gray-500">Where people sharing their location are</p>
           </div>
           <div className="flex items-center gap-4">
             <div className="flex items-center gap-2">
                <span className={`text-[10px] font-bold uppercase tracking-wider ${isSharing ? 'text-amber-600' : 'text-gray-400'}`}>
                  {isSharing ? 'Sharing Location' : 'Location Hidden'}
                </span>
                <button
                  onClick={onToggleSharing}
                  className={`w-12 h-6 rounded-full transition-colors relative ${isSharing ? 'bg-amber-500' : 'bg-gray-200'}`}
                >
                  <motion.div
                    animate={{ x: isSharing ? 24 : 4 }}
                    className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-sm"
                  />
                </button>
             </div>
             <span className={`text-[10px] px-3 py-1 rounded-full font-bold ${elderlyIsLive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
               {elderlyIsLive ? 'LIVE' : elderlyLocation ? 'LAST SEEN' : 'NO LOCATION'}
             </span>
           </div>
        </div>
        {location.error && <p role="alert" className="px-8 py-3 text-sm text-red-700 bg-white">{location.error}</p>}
        <div className="flex-1 relative">
           <ErrorBoundary fallback={
             <div className="h-full min-h-[400px] bg-editorial-bg p-6 flex flex-col items-center justify-center border border-dashed border-red-200 rounded-2xl text-center">
               <AlertCircle className="w-8 h-8 text-red-600 mb-2" />
               <h3 className="font-serif italic text-lg mb-1">Maps Interface Unavailable</h3>
               <p className="text-xs text-red-700 max-w-sm">
                 An unexpected error occurred while loading Google Maps integration. This might occur due to an invalid or deactivated API key.
               </p>
             </div>
           }>
             <MapCoordination
                elderlyLocation={elderlyLocation}
                elderlyName={elderly?.displayName}
                familyMembers={others}
                liveLocations={otherLocations}
                now={now}
              />
           </ErrorBoundary>
        </div>
      </section>

      <section className="col-span-12 lg:col-span-3 bg-white p-6 lg:p-8 flex flex-col lg:overflow-y-auto">
        <div className="flex bg-editorial-bg p-1 rounded-2xl mb-8 border border-editorial-accent/5">
          <button
            onClick={() => setRightSidebarTab('schedule')}
            className={`flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${rightSidebarTab === 'schedule' ? 'bg-white shadow-sm text-editorial-accent' : 'text-gray-400 hover:text-editorial-accent'}`}
          >
            Care
          </button>
          <button
            onClick={() => setRightSidebarTab('history')}
            className={`flex-1 py-3 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${rightSidebarTab === 'history' ? 'bg-white shadow-sm text-editorial-accent' : 'text-gray-400 hover:text-editorial-accent'}`}
          >
            Voice History
          </button>
        </div>

        <div className="space-y-12">
          {rightSidebarTab === 'schedule' ? (
            <>
              <div>
                <div className="flex items-center justify-between mb-6">
                  <h3 className="editorial-caps text-editorial-accent">Care Schedule</h3>
                  <button
                    onClick={() => setIsAddingReminder(true)}
                    disabled={!elderly}
                    aria-label="Add reminder"
                    className="p-1.5 bg-editorial-accent text-white rounded-lg hover:bg-black transition shadow-sm disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {elderly?.preferences?.timeZone && elderly.preferences.timeZone !== deviceTimeZone() && (
                  <p className="text-xs text-gray-600 mb-4">Times are {elderly.displayName}'s local time, now {clock.time}.</p>
                )}
                <div className="space-y-6">
                  {reminders.length === 0 && <p className="text-sm font-serif italic text-gray-400">Nothing scheduled.</p>}
                  {reminders.map((r) => (
                    <div key={r.id} className={`flex items-start gap-4 transition-all ${r.state === 'done' ? 'opacity-60 grayscale' : ''}`}>
                      <div className={`mt-1.5 w-3 h-3 rounded-full flex-shrink-0 ${r.state === 'done' ? 'bg-editorial-accent' : 'bg-editorial-highlight shadow-[0_0_8px_rgba(217,119,6,0.4)]'}`}></div>
                      <div className="flex-1">
                        <p className="font-bold text-sm">{r.title}</p>
                        <p className="text-[10px] text-gray-400 uppercase tracking-widest">{r.state === 'scheduled' && `${r.date} `}{r.time}</p>
                        {STATE_LABELS[r.state] && (
                          <p className={`text-xs font-bold ${r.state === 'missed' ? 'text-red-700' : 'text-amber-800'}`}>{STATE_LABELS[r.state]}</p>
                        )}
                        {r.state === 'done' && <p className="text-xs">Done{r.completedByName ? ` by ${r.completedByName}` : ''}</p>}
                        <div className="mt-1"><ReminderActions familyId={profile.familyId} reminder={r} onDone={onDone} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                 <h3 className="editorial-caps text-editorial-accent mb-6">Activity Timeline</h3>
                 <div className="space-y-6 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-editorial-accent/10">
                   {logs.slice(0, 8).map((log) => (
                     <div key={log.id} className="relative pl-8">
                       <div className="absolute left-0 top-1.5 w-6 h-6 rounded-full bg-white border border-editorial-accent/20 flex items-center justify-center">
                         <div className="w-1.5 h-1.5 rounded-full bg-editorial-accent"></div>
                       </div>
                       <p className="text-xs font-bold leading-tight">{log.data?.transcript || log.summary || "Routine Check-in"}</p>
                       <p className="text-[9px] text-gray-400 uppercase tracking-wider mt-1">{log.timestamp ? format(new Date(log.timestamp), 'MMM d, p') : ''}{isSelfLog(log) ? '' : ', family note'}</p>
                     </div>
                   ))}
                 </div>
              </div>

              <div className="mt-auto">
                 <div className="p-6 bg-editorial-accent rounded-[32px] text-white">
                   <h4 className="editorial-caps opacity-60 mb-2">Family Tip</h4>
                   <p className="text-sm font-serif italic">Consistent routine helps reduce anxiety. Ensure afternoon medications are taken with water.</p>
                 </div>
              </div>
            </>
          ) : (
            <div className="h-full">
               <h3 className="editorial-caps text-editorial-accent mb-8">Voice Interaction History</h3>
               <VoiceHistory familyId={profile.familyId} />
            </div>
          )}
        </div>
      </section>

      <AnimatePresence>
        {isAddingReminder && elderly && (
          <ReminderForm
            today={clock.date}
            forName={elderly.displayName}
            onClose={() => setIsAddingReminder(false)}
            onAdd={async (r) => { await addReminder(profile.familyId, elderly.uid, r); }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
