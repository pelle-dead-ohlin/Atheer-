import { useState, useEffect, useRef } from 'react';
import { db, OperationType, handleFirestoreError } from '../components/FirebaseProvider';
import { doc, setDoc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { UserLocation, UserProfile } from '../types';

export function useLiveLocation(profile: UserProfile | null) {
  const [isActive, setIsActive] = useState(false);
  const [liveLocations, setLiveLocations] = useState<UserLocation[]>([]);
  const watchId = useRef<number | null>(null);

  // Subscribe to live locations of other family members
  useEffect(() => {
    if (!profile?.familyId) return;

    const q = query(
      collection(db, 'families', profile.familyId, 'locations'),
      where('isActive', '==', true)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const locations = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as UserLocation[];
      setLiveLocations(locations);
    }, (err) => {
      handleFirestoreError(err, OperationType.GET, `families/${profile.familyId}/locations`);
    });

    return () => unsubscribe();
  }, [profile?.familyId]);

  // Handle location broadcasting
  useEffect(() => {
    if (!profile || !isActive) {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
        watchId.current = null;
        
        // Mark as inactive in Firestore when stopping
        const locationRef = doc(db, 'families', profile!.familyId, 'locations', profile!.uid);
        setDoc(locationRef, { isActive: false, updatedAt: new Date().toISOString() }, { merge: true })
          .catch(err => console.error("Error clearing active state:", err));
      }
      return;
    }

    if (!navigator.geolocation) {
      console.error("Geolocation not supported");
      setIsActive(false);
      return;
    }

    watchId.current = navigator.geolocation.watchPosition(
      async (position) => {
        const { latitude, longitude } = position.coords;
        const locationRef = doc(db, 'families', profile.familyId, 'locations', profile.uid);
        
        try {
          await setDoc(locationRef, {
            userId: profile.uid,
            displayName: profile.displayName,
            lat: latitude,
            lng: longitude,
            isActive: true,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `families/${profile.familyId}/locations/${profile.uid}`);
        }
      },
      (err) => {
        console.error("Geolocation error:", err);
        setIsActive(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );

    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
      }
    };
  }, [isActive, profile?.uid, profile?.familyId]);

  const toggleActive = () => setIsActive(!isActive);

  return { isActive, liveLocations, toggleActive };
}
