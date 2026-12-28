import { createContext, useContext, useEffect, useState } from 'react';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, initializeAuth, inMemoryPersistence, onAuthStateChanged, User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserProfile } from '../types';

/** With a name: apart from whoever is signed in on this page, and forgotten when it closes. */
export function openFirebase(name?: string) {
  const app = initializeApp(firebaseConfig, name);
  const auth = name ? initializeAuth(app, { persistence: inMemoryPersistence }) : getAuth(app);
  // CRITICAL: The app will break without firestoreDatabaseId
  const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);

  // Local testing only: `VITE_USE_EMULATORS=true npm run dev` with the Firebase emulators running
  if (import.meta.env.DEV && import.meta.env.VITE_USE_EMULATORS === 'true') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  return { app, auth, db };
}
export const { auth, db } = openFirebase();

// Connection Validation
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration. The client is reported as offline.");
    } else {
      // It's normal to get a "not-found" or "permission-denied" if the doc doesn't exist/rules are tight
      console.log("Firestore connection check completed.");
    }
  }
}
testConnection();

interface FirebaseContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  /** Still loading, because there is no connection */
  offline: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  /** Use a profile that has already been saved */
  adoptProfile: (profile: UserProfile) => void;
}

const RETRY_MS = 3000;

const FirebaseContext = createContext<FirebaseContextType | undefined>(undefined);

export function FirebaseProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let turn = 0; // goes up when someone else signs in, or nobody: what was still loading then no longer counts
    const stop = onAuthStateChanged(auth, async (u) => {
      const mine = ++turn;
      setUser(u);
      setOffline(false);
      if (!u) {
        setProfile(null);
        return setLoading(false);
      }
      setLoading(true); // until we know whether they have a profile, or a first visit would be shown to everyone
      while (mine === turn) {
        try {
          const saved = await getDoc(doc(db, 'profiles', u.uid));
          if (mine !== turn) return;
          if (saved.exists()) setProfile(saved.data() as UserProfile);
          return setLoading(false);
        } catch (err: any) {
          // A tablet can start before the Wi-Fi does: keep trying, so that nobody has to refresh the page
          console.error('Could not load the profile:', err);
          if (mine === turn) setOffline(err.code === 'unavailable');
          await new Promise(resolve => setTimeout(resolve, RETRY_MS));
        }
      }
    });
    return () => { turn++; stop(); };
  }, []);

  const signInWithGoogle = async () => {
    const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  };

  const signOut = () => auth.signOut();

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!user) return;
    const docRef = doc(db, 'profiles', user.uid);
    await setDoc(docRef, updates, { merge: true });
    setProfile(prev => ({ ...prev, ...updates, preferences: { ...prev?.preferences, ...updates.preferences } }) as UserProfile);
  };

  return (
    <FirebaseContext.Provider value={{ user, profile, loading, offline, signInWithGoogle, signOut, updateProfile, adoptProfile: setProfile }}>
      {children}
    </FirebaseContext.Provider>
  );
}

export const useFirebase = () => {
  const context = useContext(FirebaseContext);
  if (!context) throw new Error('useFirebase must be used within FirebaseProvider');
  return context;
};
