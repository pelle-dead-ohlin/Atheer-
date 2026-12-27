import { useState, useEffect, Component, ReactNode, ErrorInfo } from 'react';
import { useFirebase, db, OperationType, handleFirestoreError } from './components/FirebaseProvider';
import { UserRole, Reminder, HealthLog, EmergencyAlert, UserProfile } from './types';
import { collection, query, where, onSnapshot, addDoc, getDocs, doc, getDoc, setDoc, arrayUnion, limit } from 'firebase/firestore';
import VoiceAssistant from './components/VoiceAssistant';
import MapCoordination, { DistanceCalculator } from './components/MapCoordination';
import FamilyChat from './components/FamilyChat';
import VoiceHistory from './components/VoiceHistory';
import { useLiveLocation } from './hooks/useLiveLocation';
import { 
  Heart, 
  Map as MapIcon, 
  Clock, 
  Calendar, 
  AlertTriangle, 
  Settings, 
  Plus, 
  CheckCircle2,
  Bell,
  Activity,
  ShieldAlert,
  ChevronRight,
  LogOut,
  User,
  Stethoscope,
  Users,
  Phone,
  MessageSquare,
  X,
  Loader2,
  History,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';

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
  const { user, profile, loading, signInWithGoogle, signOut, updateProfile } = useFirebase();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [healthLogs, setHealthLogs] = useState<HealthLog[]>([]);
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [familyMembers, setFamilyMembers] = useState<UserProfile[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isFamilyMenuOpen, setIsFamilyMenuOpen] = useState(false);
  const [familyData, setFamilyData] = useState<any>(null);
  const { isActive, liveLocations, toggleActive } = useLiveLocation(profile);

  useEffect(() => {
    if (!profile?.familyId) return;

    const familySub = onSnapshot(doc(db, 'families', profile.familyId), (snap) => {
      if (snap.exists()) setFamilyData(snap.data());
    });

    const remindersSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'reminders')),
      (snap) => setReminders(snap.docs.map(d => ({ id: d.id, ...d.data() } as Reminder))),
      (err) => handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/reminders`)
    );

    const logsSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'healthLogs')),
      (snap) => setHealthLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as HealthLog))),
      (err) => handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/healthLogs`)
    );

    const alertsSub = onSnapshot(
      query(collection(db, 'families', profile.familyId, 'emergencyAlerts'), where('status', '==', 'active')),
      (snap) => setAlerts(snap.docs.map(d => ({ id: d.id, ...d.data() } as EmergencyAlert))),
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
    };
  }, [profile?.familyId]);

  if (loading) return <div className="h-screen flex items-center justify-center">Loading Atheer...</div>;

  if (!user) {
    return (
      <div className="h-screen bg-editorial-bg flex items-center justify-center p-4">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white p-12 rounded-[48px] shadow-[0_32px_64px_-12px_rgba(0,0,0,0.1)] max-w-md w-full text-center border border-editorial-accent/5"
        >
          <div className="w-24 h-24 bg-editorial-accent rounded-full flex items-center justify-center mx-auto mb-10 shadow-xl overflow-hidden group">
            <motion.div 
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ repeat: Infinity, duration: 3 }}
            >
              <Heart className="text-white w-12 h-12" />
            </motion.div>
          </div>
          <h1 className="text-5xl font-serif italic text-editorial-ink mb-3 tracking-tighter">Atheer</h1>
          <p className="text-gray-500 mb-12 font-serif text-lg">Sophisticated Family Caregiving</p>
          <button 
            onClick={signInWithGoogle}
            className="w-full py-5 bg-editorial-ink text-white rounded-full font-bold text-lg hover:bg-black transition-all shadow-2xl active:scale-95"
          >
            Enter Family Hub
          </button>
          <p className="mt-8 text-[11px] editorial-caps text-editorial-accent opacity-50">Secure • Multilingual • Intelligent</p>
        </motion.div>
      </div>
    );
  }

  const updateProfileAndEnsureFamily = async (payload: { profileUpdates: any; familyData: { name?: string; code?: string; type: 'create' | 'join' } }) => {
    if (!user) return;
    const { profileUpdates, familyData } = payload;
    
    try {
      let finalFamilyId = '';
      let familyUpdatePromise: Promise<any> | null = null;

      if (familyData.type === 'create') {
        const newFamilyRef = doc(collection(db, 'families'));
        finalFamilyId = newFamilyRef.id;
        const code = Math.random().toString(36).substring(2, 8).toUpperCase();
        
        familyUpdatePromise = setDoc(newFamilyRef, {
          name: familyData.name || "Our Care Circle",
          code,
          members: [user.uid],
          createdAt: new Date().toISOString()
        });
      } else {
        // Search for family by code
        const q = query(collection(db, 'families'), where('code', '==', familyData.code), limit(1));
        const qSnap = await getDocs(q);
        
        if (qSnap.empty) {
          throw new Error("Family code not found. Please check and try again.");
        }
        
        const familyDoc = qSnap.docs[0];
        finalFamilyId = familyDoc.id;
        
        familyUpdatePromise = setDoc(doc(db, 'families', finalFamilyId), {
          members: arrayUnion(user.uid)
        }, { merge: true });
      }

      const profileRef = doc(db, 'profiles', user.uid);
      const fullProfile = { ...profileUpdates, familyId: finalFamilyId, uid: user.uid };
      const profilePromise = setDoc(profileRef, fullProfile);
      
      await Promise.all([familyUpdatePromise, profilePromise].filter(Boolean));
      updateProfile(fullProfile);
    } catch (error: any) {
      alert(error.message || "Failed to complete setup");
      throw error;
    }
  };

  if (!profile) {
    return <Onboarding onComplete={updateProfileAndEnsureFamily} uid={user.uid} />;
  }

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
              Care Active <span className={`w-2 h-2 rounded-full ${familyMembers.length > 0 ? 'bg-green-500' : 'bg-amber-500'}`}></span>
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
                          onClick={signOut}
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
            <ElderlyDashboard profile={profile} reminders={reminders} logs={healthLogs} alerts={alerts} familyMembers={familyMembers} />
          </div>
        ) : (
          <CaregiverDashboard 
            profile={profile} 
            familyMembers={familyMembers} 
            reminders={reminders} 
            logs={healthLogs} 
            alerts={alerts} 
            liveLocations={liveLocations} 
            isSharing={isActive} 
            onToggleSharing={toggleActive} 
            familyData={familyData}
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
        context={{ reminders, healthLogs }}
        onCommand={async (cmd) => {
        // Here we'd log the voice interaction
        if (cmd === "EMERGENCY") {
           const path = `families/${profile.familyId}/emergencyAlerts`;
           try {
             await addDoc(collection(db, 'families', profile.familyId, 'emergencyAlerts'), {
               elderlyId: profile.uid,
               familyId: profile.familyId,
               type: 'unresponsive', // or detected issue
               status: 'active',
               timestamp: new Date().toISOString()
             });
           } catch (err) {
             handleFirestoreError(err, OperationType.CREATE, path);
           }
           return;
        }

        if (profile.role === UserRole.ELDERLY) {
           const path = `families/${profile.familyId}/healthLogs`;
           try {
             await addDoc(collection(db, 'families', profile.familyId, 'healthLogs'), {
               elderlyId: profile.uid,
               type: 'wellness',
               data: { transcript: cmd },
               timestamp: new Date().toISOString()
             });
           } catch (err) {
             handleFirestoreError(err, OperationType.CREATE, path);
           }
        }
      }} />
    </div>
  );
}

function Onboarding({ onComplete, uid }: { onComplete: (p: any) => Promise<void>, uid: string }) {
  const [step, setStep] = useState(1);
  const [role, setRole] = useState<UserRole | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [familyCode, setFamilyCode] = useState("");
  const [familyAction, setFamilyAction] = useState<'create' | 'join' | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const handleComplete = async () => {
    setIsCreating(true);
    try {
      await onComplete({ 
        profileUpdates: { uid, displayName, role }, 
        familyData: { 
          type: familyAction, 
          name: familyName, 
          code: familyCode.toUpperCase() 
        } 
      });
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
                    <label className="editorial-caps text-editorial-accent block mb-2">6-Digit Family Code</label>
                    <input 
                      disabled={isCreating}
                      maxLength={6}
                      className="w-full p-5 bg-editorial-bg border-none rounded-2xl focus:ring-2 focus:ring-editorial-accent transition-all font-mono text-3xl font-bold tracking-[0.5em] text-center uppercase"
                      placeholder="ABCDEF"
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
      </div>
    </div>
  );
}

function ElderlyDashboard({ profile, reminders, healthLogs, alerts, familyMembers }: any) {
  const activeReminders = reminders.filter((r: any) => r.status === 'pending');
  const [wellbeingNote, setWellbeingNote] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showAssistanceOptions, setShowAssistanceOptions] = useState(false);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', time: '12:00', type: 'medication' });
  const [activeTab, setActiveTab] = useState<'schedule' | 'history'>('schedule');

  const handleAddTask = async () => {
    if (!newTask.title.trim()) return;
    const path = `families/${profile.familyId}/reminders`;
    try {
      await addDoc(collection(db, 'families', profile.familyId, 'reminders'), {
        elderlyId: profile.uid,
        title: newTask.title,
        time: newTask.time,
        type: newTask.type,
        status: 'pending',
        voiceNotice: true,
        timestamp: new Date().toISOString()
      });
      setIsAddingTask(false);
      setNewTask({ title: '', time: '12:00', type: 'medication' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleAssistance = async (type: 'emergency_services' | 'family') => {
    const path = `families/${profile.familyId}/emergencyAlerts`;
    try {
      await addDoc(collection(db, 'families', profile.familyId, 'emergencyAlerts'), {
        elderlyId: profile.uid,
        familyId: profile.familyId,
        type: type === 'emergency_services' ? 'emergency_services' : 'manual_sos',
        status: 'active',
        priority: type === 'emergency_services' ? 'critical' : 'high',
        timestamp: new Date().toISOString()
      });
      setShowAssistanceOptions(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleWellnessLog = async () => {
    if (!wellbeingNote.trim()) return;
    setIsSaving(true);
    const path = `families/${profile.familyId}/healthLogs`;
    try {
      await addDoc(collection(db, 'families', profile.familyId, 'healthLogs'), {
        elderlyId: profile.uid,
        type: 'wellness',
        timestamp: new Date().toISOString(),
        data: { transcript: wellbeingNote },
        summary: `User self-log: ${wellbeingNote}`
      });
      setWellbeingNote("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setIsSaving(false);
    }
  };
  
  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-px bg-editorial-accent/10 border border-editorial-accent/15 rounded-3xl overflow-hidden shadow-sm lg:-mx-6 lg:-mt-8 lg:h-[calc(100vh-80px)] lg:overflow-hidden lg:border-b pb-16 lg:pb-0">
      <section className="col-span-12 lg:col-span-4 bg-white p-6 md:p-12 flex flex-col lg:overflow-y-auto">
        <div className="mb-12">
          <h2 className="text-[52px] leading-none font-serif italic mb-2 tracking-tight">أهلاً، {profile.displayName}</h2>
          <p className="text-lg text-gray-500 font-serif">Good afternoon, {profile.displayName}.</p>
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

              <div className="space-y-4">
                {reminders.sort((a: any, b: any) => (a.time || '').localeCompare(b.time || '')).map((r: any) => (
                  <div key={r.id} className={`p-6 rounded-[24px] border ${r.status === 'completed' ? 'bg-editorial-bg/30 opacity-50' : 'bg-editorial-bg border-editorial-accent/5 shadow-sm'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xl font-serif text-editorial-highlight">{r.time}</span>
                      <span className={`text-[10px] uppercase font-bold tracking-widest px-2 py-0.5 rounded-full ${
                        r.type === 'medication' ? 'bg-red-50 text-red-600' : 
                        r.type === 'appointment' ? 'bg-blue-50 text-blue-600' : 'bg-green-50 text-green-600'
                      }`}>
                        {r.type}
                      </span>
                    </div>
                    <p className="font-medium text-lg text-editorial-ink">{r.title}</p>
                    {r.status === 'pending' && (
                       <button 
                        onClick={async () => {
                          const ref = doc(db, 'families', profile.familyId, 'reminders', r.id);
                          await setDoc(ref, { status: 'completed' }, { merge: true });
                        }}
                        className="mt-3 text-xs font-bold text-editorial-accent underline hover:text-black transition"
                       >
                         Mark as done
                       </button>
                    )}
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
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-editorial-ink/40 backdrop-blur-sm flex items-center justify-center z-[100] p-6"
            >
              <motion.div 
                initial={{ scale: 0.9, y: 20 }}
                animate={{ scale: 1, y: 0 }}
                className="bg-white rounded-[40px] p-10 w-full max-w-md shadow-2xl"
              >
                <div className="flex justify-between items-center mb-8">
                  <h3 className="text-2xl font-serif italic">Add Schedule Item</h3>
                  <button onClick={() => setIsAddingTask(false)} className="p-2 hover:bg-gray-100 rounded-full transition">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="space-y-6">
                  <div>
                    <label className="editorial-caps text-xs text-gray-400 block mb-2">What's the task?</label>
                    <input 
                      value={newTask.title}
                      onChange={(e) => setNewTask({...newTask, title: e.target.value})}
                      placeholder="e.g. Morning Medication"
                      className="w-full p-4 bg-editorial-bg border-none rounded-2xl font-serif text-lg focus:ring-2 focus:ring-editorial-accent transition-all"
                    />
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="editorial-caps text-xs text-gray-400 block mb-2">Time</label>
                      <input 
                        type="time"
                        value={newTask.time}
                        onChange={(e) => setNewTask({...newTask, time: e.target.value})}
                        className="w-full p-4 bg-editorial-bg border-none rounded-2xl font-serif text-lg focus:ring-2 focus:ring-editorial-accent transition-all"
                      />
                    </div>
                    <div>
                      <label className="editorial-caps text-xs text-gray-400 block mb-2">Type</label>
                      <select 
                        value={newTask.type}
                        onChange={(e) => setNewTask({...newTask, type: e.target.value})}
                        className="w-full p-4 bg-editorial-bg border-none rounded-2xl font-serif text-lg focus:ring-2 focus:ring-editorial-accent transition-all appearance-none"
                      >
                        <option value="medication">Medicine</option>
                        <option value="appointment">Appointment</option>
                        <option value="check-in">Check-in</option>
                      </select>
                    </div>
                  </div>

                  <button 
                    onClick={handleAddTask}
                    disabled={!newTask.title.trim()}
                    className="w-full py-5 bg-editorial-accent text-white rounded-full font-bold shadow-lg hover:bg-black transition-all disabled:opacity-50 mt-4"
                  >
                    Add to Schedule
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-auto pt-8">
          <AnimatePresence mode="wait">
            {!showAssistanceOptions ? (
              <motion.button 
                key="main-btn"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onClick={() => setShowAssistanceOptions(true)}
                className="w-full py-6 rounded-full bg-editorial-ink text-white flex items-center justify-center gap-3 hover:bg-black/90 transition-all transform active:scale-95 shadow-xl"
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
                <button 
                  onClick={() => handleAssistance('emergency_services')}
                  className="w-full py-5 rounded-full bg-red-600 text-white flex items-center justify-center gap-3 hover:bg-red-700 transition-all transform active:scale-95 shadow-xl"
                >
                  <Phone className="w-5 h-5" />
                  <span className="text-lg font-bold">Emergency Services</span>
                  <span className="font-serif italic text-sm opacity-80">(قوات الطوارئ)</span>
                </button>
                <button 
                  onClick={() => handleAssistance('family')}
                  className="w-full py-5 rounded-full bg-editorial-ink text-white flex items-center justify-center gap-3 hover:bg-black transition-all transform active:scale-95 shadow-xl"
                >
                  <Users className="w-5 h-5" />
                  <span className="text-lg font-bold">Alert Family</span>
                  <span className="font-serif italic text-sm opacity-80">(تنبيه العائلة)</span>
                </button>
                <button 
                  onClick={() => setShowAssistanceOptions(false)}
                  className="w-full text-xs editorial-caps text-gray-400 py-2 hover:text-editorial-accent transition-colors"
                >
                  Cancel / إرسال إلغاء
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

        <div className="w-full h-40 bg-white rounded-[32px] p-8 border border-editorial-accent/5 shadow-sm overflow-hidden text-left mt-8">
           <h3 className="editorial-caps text-gray-400 mb-4">Atheer Insights</h3>
           <p className="text-lg leading-relaxed text-gray-600 font-serif italic">
             {healthLogs && healthLogs.length > 0 
               ? `Last logged: ${healthLogs[0].summary || healthLogs[0].data?.transcript}` 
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
              <span className="text-[10px] text-editorial-highlight font-bold bg-amber-50 px-3 py-1 rounded-full border border-amber-100">Live</span>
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
            <p className="text-xs font-bold uppercase tracking-widest">Shared Progress</p>
            <div className="flex items-start gap-4 p-4 bg-editorial-bg rounded-[24px]">
              <div className="mt-1 w-5 h-5 rounded-full border-2 border-editorial-accent"></div>
              <div>
                <p className="font-bold">Daily Mobility Goal</p>
                <p className="text-sm text-gray-500">Assigned: Exercise routine</p>
              </div>
            </div>
            <div className="flex items-start gap-4 p-4 grayscale opacity-40">
              <div className="mt-1 w-5 h-5 rounded-full bg-editorial-accent border-2 border-editorial-accent"></div>
              <div>
                <p className="font-bold">Morning Vitals</p>
                <p className="text-sm text-gray-500">Completed by Khalid</p>
              </div>
            </div>
          </div>

          <div className="mt-auto pt-12 border-t border-editorial-accent/10">
             <div className="bg-editorial-accent p-8 rounded-[32px] text-white shadow-xl">
               <p className="editorial-caps opacity-60 mb-4">Safety Check</p>
               <p className="text-lg leading-snug font-serif italic">No unusual behavior detected in the last 12 hours. Wellness sensors active.</p>
             </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function CaregiverDashboard({ profile, familyMembers, reminders, logs, alerts, liveLocations, isSharing, onToggleSharing, familyData }: any) {
  const activeAlerts = alerts.filter((a: any) => a.status === 'active');
  const elderly = familyMembers.find((m: any) => m.role === UserRole.ELDERLY);
  const [logText, setLogText] = useState("");
  const [isAddingReminder, setIsAddingReminder] = useState(false);
  const [newReminder, setNewReminder] = useState({ title: '', time: '09:00', type: 'medication' });
  const [rightSidebarTab, setRightSidebarTab] = useState<'schedule' | 'history'>('schedule');
  const [showCode, setShowCode] = useState(false);

  const handleAddReminder = async () => {
    if (!newReminder.title.trim() || !elderly) return;
    const path = `families/${profile.familyId}/reminders`;
    try {
      await addDoc(collection(db, 'families', profile.familyId, 'reminders'), {
        elderlyId: elderly.uid,
        title: newReminder.title,
        time: newReminder.time,
        type: newReminder.type,
        status: 'pending',
        voiceNotice: true,
        timestamp: new Date().toISOString()
      });
      setIsAddingReminder(false);
      setNewReminder({ title: '', time: '09:00', type: 'medication' });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const handleManualLog = async () => {
    if (!logText.trim() || !elderly) return;
    const path = `families/${profile.familyId}/healthLogs`;
    try {
      await addDoc(collection(db, 'families', profile.familyId, 'healthLogs'), {
        elderlyId: elderly.uid,
        type: 'wellness',
        timestamp: new Date().toISOString(),
        data: { transcript: logText },
        summary: `Family Member manual log: ${logText}`
      });
      setLogText("");
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  return (
    <div className="flex flex-col lg:grid lg:grid-cols-12 gap-px bg-editorial-accent/10 border-b border-editorial-accent/10 lg:-mx-6 lg:-mt-8 lg:h-[calc(100vh-80px)] lg:overflow-hidden pb-16 lg:pb-0">
      <section className="col-span-12 lg:col-span-3 bg-white p-6 lg:p-8 flex flex-col lg:overflow-y-auto">
        <div className="mb-8">
          <h2 className="text-3xl font-serif mb-2 tracking-tight">Family Overview</h2>
          <p className="text-sm text-gray-500">Care coordination hub</p>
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
                className="w-full py-2 bg-editorial-accent text-white rounded-lg text-xs font-bold hover:bg-black transition"
              >
                Save Family Log Entry
              </button>
            </div>
          </div>

          {activeAlerts.length > 0 && (
            <div className="space-y-4">
              <h3 className="editorial-caps text-red-600">Priority Alerts</h3>
              {activeAlerts.map((alert: any) => (
                <div key={alert.id} className="p-5 bg-red-50 border border-red-100 rounded-[24px]">
                  <p className="font-bold text-red-900">{alert.type?.toUpperCase() || 'EMERGENCY'}</p>
                  <p className="text-xs text-red-600 mt-1">{alert.timestamp ? format(new Date(alert.timestamp), 'p') : 'Just now'}</p>
                  <button className="mt-4 w-full py-2 bg-red-600 text-white rounded-xl text-xs font-bold">Clear Alert</button>
                </div>
              ))}
            </div>
          )}

          <div className="p-6 rounded-[24px] bg-editorial-bg border border-editorial-accent/5">
            <h3 className="editorial-caps text-editorial-accent mb-4">Closest Responder</h3>
            {elderly?.lastLocation && (
              <DistanceCalculator 
                target={{ lat: elderly.lastLocation.lat, lng: elderly.lastLocation.lng }} 
                origins={familyMembers.filter((m: any) => m.role === UserRole.FAMILY_MEMBER)} 
                liveLocations={liveLocations}
              />
            )}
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
             <h3 className="editorial-caps text-editorial-accent">Live Monitoring</h3>
             <p className="text-xs font-serif italic text-gray-500">Tracking movements & safety</p>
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
             <span className="text-[10px] px-3 py-1 bg-green-100 text-green-700 rounded-full font-bold">ACTIVE</span>
           </div>
        </div>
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
                elderlyLocation={elderly?.lastLocation ? { lat: elderly.lastLocation.lat, lng: elderly.lastLocation.lng } : undefined}
                familyMembers={familyMembers}
                liveLocations={liveLocations}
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
                    className="p-1.5 bg-editorial-accent text-white rounded-lg hover:bg-black transition shadow-sm"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                
                <div className="space-y-6">
                  {reminders
                    .sort((a: any, b: any) => (a.time || '').localeCompare(b.time || ''))
                    .map((r: any) => (
                    <div key={r.id} className={`flex items-start gap-4 transition-all ${r.status === 'completed' ? 'opacity-40 grayscale' : ''}`}>
                      <div className={`mt-1.5 w-3 h-3 rounded-full flex-shrink-0 ${r.status === 'completed' ? 'bg-editorial-accent' : 'bg-editorial-highlight shadow-[0_0_8px_rgba(217,119,6,0.4)]'}`}></div>
                      <div className="flex-1">
                        <p className="font-bold text-sm">{r.title}</p>
                        <p className="text-[10px] text-gray-400 uppercase tracking-widest">{r.time}</p>
                      </div>
                      {r.status === 'pending' && (
                        <button 
                          onClick={async () => {
                            const ref = doc(db, 'families', profile.familyId, 'reminders', r.id);
                            await setDoc(ref, { status: 'completed' }, { merge: true });
                          }}
                          className="text-[10px] font-bold text-editorial-accent hover:underline"
                        >
                          Done
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                 <h3 className="editorial-caps text-editorial-accent mb-6">Activity Timeline</h3>
                 <div className="space-y-6 relative before:absolute before:left-[11px] before:top-2 before:bottom-2 before:w-px before:bg-editorial-accent/10">
                   {logs.slice(0, 4).map((log: any) => (
                     <div key={log.id} className="relative pl-8">
                       <div className="absolute left-0 top-1.5 w-6 h-6 rounded-full bg-white border border-editorial-accent/20 flex items-center justify-center">
                         <div className="w-1.5 h-1.5 rounded-full bg-editorial-accent"></div>
                       </div>
                       <p className="text-xs font-bold leading-tight">{log.data?.transcript || log.summary || "Routine Check-in"}</p>
                       <p className="text-[9px] text-gray-400 uppercase tracking-wider mt-1">{log.timestamp ? format(new Date(log.timestamp), 'p') : ''}</p>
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
    </div>
  );
}
