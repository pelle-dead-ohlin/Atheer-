import { useFirebase } from './components/FirebaseProvider';
import { Loading } from './components/Frame';
import Home from './components/Home';
import Onboarding from './components/Onboarding';
import SignIn from './components/SignIn';
import { useDeviceAlerts } from './hooks/useDeviceAlerts';
import { UserRole } from './types';

export default function App() {
  const { user, profile, loading, offline } = useFirebase();
  // Here and not in Home, because the tap on "Sign in" is what allows sound
  const deviceAlerts = useDeviceAlerts(profile?.role === UserRole.ELDERLY);

  if (loading) return <Loading offline={offline} />;
  if (!user) return <SignIn />;
  if (!profile) return <Onboarding user={user} />;
  // The key starts afresh for the next person who signs in on this device
  return <Home key={profile.uid} profile={profile} deviceAlerts={deviceAlerts} />;
}
