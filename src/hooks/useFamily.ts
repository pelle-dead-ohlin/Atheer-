import { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../components/FirebaseProvider';
import { ensureCodeLookup } from '../lib/actions';
import { EmergencyAlert, Family, HealthLog, Reminder, UserProfile } from '../types';

/** Everything about one family, kept up to date while the screen is open. */
export function useFamily(familyId: string) {
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<UserProfile[]>();
  const [reminders, setReminders] = useState<Reminder[]>();
  const [logs, setLogs] = useState<HealthLog[]>();
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);

  useEffect(() => {
    const inFamily = (name: string) => collection(db, 'families', familyId, name);
    const arrived = new Set<string>();
    const problem = (what: string) => (err: Error) => console.error(`Could not load ${what}:`, err);

    const stop = [
      onSnapshot(doc(db, 'families', familyId), snap => { if (snap.exists()) setFamily(snap.data() as Family); }, problem('the family')),
      onSnapshot(query(collection(db, 'profiles'), where('familyId', '==', familyId)),
        snap => setMembers(snap.docs.map(d => d.data() as UserProfile)),
        err => { problem('the members')(err); setMembers(m => m || []); }),
      onSnapshot(inFamily('reminders'),
        snap => setReminders(snap.docs.map(d => ({ id: d.id, ...d.data() }) as Reminder)),
        err => { problem('the reminders')(err); setReminders(r => r || []); }),
      onSnapshot(query(inFamily('healthLogs'), orderBy('timestamp', 'desc'), limit(100)),
        snap => setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() }) as HealthLog)), problem('the notes')),
      // The database also shows us what is still waiting to be sent. A call for help only counts once it has arrived,
      // or her screen would say that the family knows while she has no connection.
      onSnapshot(query(inFamily('emergencyAlerts'), where('status', '==', 'active')), { includeMetadataChanges: true }, snap => {
        for (const d of snap.docs) if (!d.metadata.hasPendingWrites) arrived.add(d.id);
        setAlerts(snap.docs
          .filter(d => arrived.has(d.id))
          .map(d => ({ id: d.id, ...d.data() }) as EmergencyAlert)
          .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || '')));
      }, problem('the alerts')),
    ];
    return () => stop.forEach(s => s());
  }, [familyId]);

  // Family codes from before the lookup existed can't be joined until a member adds it
  useEffect(() => {
    if (family?.code) ensureCodeLookup(familyId, family.code).catch(err => console.error('Could not register family code:', err));
  }, [familyId, family?.code]);

  return { family, members: members || [], reminders: reminders || [], logs: logs || [], alerts, loaded: !!members && !!reminders, logsLoaded: !!logs };
}
