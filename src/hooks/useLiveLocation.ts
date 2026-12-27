import { useState, useEffect } from 'react';
import { db } from '../components/FirebaseProvider';
import { doc, setDoc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { UserLocation, UserProfile } from '../types';
import { Point } from '../lib/care';
import { recall, remember } from '../lib/store';

const REPORT_EVERY_MS = 30_000;
const prefKey = (uid: string) => `atheer_share_location_${uid}`;

/** Why the location is not being shared yet. The words for each are in lib/words.ts. */
export type LocationProblem = 'unsupported' | 'blocked' | 'searching';

export function useLiveLocation(profile: UserProfile | null) {
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState<LocationProblem | ''>('');
  const [liveLocations, setLiveLocations] = useState<UserLocation[]>([]);

  // Carry on sharing after a reload if this person had it switched on
  useEffect(() => {
    setIsActive(!!profile && recall(prefKey(profile.uid)) === '1');
  }, [profile?.uid]);

  // Subscribe to the family's shared locations
  useEffect(() => {
    if (!profile?.familyId) {
      setLiveLocations([]);
      return;
    }
    const q = query(
      collection(db, 'families', profile.familyId, 'locations'),
      where('isActive', '==', true)
    );
    return onSnapshot(
      q,
      snapshot => setLiveLocations(snapshot.docs.map(d => ({ id: d.id, ...d.data() }) as UserLocation)),
      err => console.error('Could not load family locations:', err)
    );
  }, [profile?.familyId]);

  // Broadcast this device's location
  useEffect(() => {
    if (!profile || !isActive) return;
    if (!navigator.geolocation) {
      setError('unsupported');
      setIsActive(false);
      return;
    }

    const ref = doc(db, 'families', profile.familyId, 'locations', profile.uid);
    let latest: Point | null = null;

    const report = () => {
      if (!latest) return;
      setDoc(ref, {
        userId: profile.uid,
        displayName: profile.displayName,
        ...latest,
        isActive: true,
        updatedAt: new Date().toISOString(),
      }).catch(err => console.error('Could not share location:', err));
    };

    const watchId = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const isFirst = !latest;
        latest = { lat: coords.latitude, lng: coords.longitude };
        setError('');
        if (isFirst) report();
      },
      err => {
        console.error('Geolocation error:', err.message);
        if (err.code === err.PERMISSION_DENIED) {
          setError('blocked');
          remember(prefKey(profile.uid), '');
          setIsActive(false);
        } else {
          setError('searching');
          // Position lost: stop reporting so the family sees it as out of date, not live
          if (err.code === err.POSITION_UNAVAILABLE) latest = null;
        }
      },
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 10000 }
    );
    // Report even when standing still, so the family can tell "not moving" from "phone off"
    const timer = setInterval(report, REPORT_EVERY_MS);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      clearInterval(timer);
    };
  }, [isActive, profile?.uid, profile?.familyId, profile?.displayName]);

  const start = () => {
    if (!profile) return;
    remember(prefKey(profile.uid), '1');
    setError('');
    setIsActive(true);
  };

  /** Stops sharing. Await it before signing out: it needs the user's access. */
  const stop = async () => {
    if (!profile || !isActive) return;
    remember(prefKey(profile.uid), '');
    setIsActive(false);
    setError('');
    const ref = doc(db, 'families', profile.familyId, 'locations', profile.uid);
    try {
      await setDoc(ref, { isActive: false, updatedAt: new Date().toISOString() }, { merge: true });
    } catch (err) {
      console.error('Could not mark location as off:', err); // also when nothing was ever shared
    }
  };

  return { isActive, error, liveLocations, start, stop, toggleActive: () => (isActive ? stop() : start()) };
}
