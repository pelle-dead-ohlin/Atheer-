import { useEffect, useState } from 'react';
import { useFirebase } from '../components/FirebaseProvider';
import { useLanguage } from '../lib/language';
import { connectPhone, Reach } from '../lib/push';
import { UserProfile } from '../types';
import { useDeviceAlerts } from './useDeviceAlerts';

/** Once alerts are on, keeps this device reachable while Atheer is closed. Gives back what it can get. */
export function usePhone(profile: UserProfile, { enabled, permission }: ReturnType<typeof useDeviceAlerts>): Reach {
  const { lang } = useLanguage();
  const { updateProfile } = useFirebase();
  const [reach, setReach] = useState<Reach>('open');
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    connectPhone(profile, lang, phones => updateProfile({ preferences: { phones } })).then(now => { if (current) setReach(now); });
    return () => { current = false; };
  }, [enabled, permission, lang, profile.uid]);
  return reach;
}
