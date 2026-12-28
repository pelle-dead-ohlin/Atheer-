import { useRef, useState } from 'react';
import { helpTitle } from '../components/EmergencyPanel';
import { createAlert } from '../lib/actions';
import { ring } from '../lib/push';
import { AlertType, UserProfile } from '../types';

export type HelpState = 'asking' | 'sending' | 'sent' | 'failed';

const TOO_LONG_MS = 15_000;

/** Asking the family for help, from the question to knowing whether it reached them. */
export function useHelpCall(profile: UserProfile, elderlyId: string, members: UserProfile[]) {
  const [state, setState] = useState<HelpState | null>(null);
  const [reached, setReached] = useState<string[]>([]);
  const type = useRef<AlertType>('manual_sos');
  const attempt = useRef(0);
  const onItsWay = useRef<ReturnType<typeof createAlert> | null>(null);

  const send = (kind: AlertType) => {
    const mine = ++attempt.current;
    const show = (next: HelpState) => { if (attempt.current === mine) setState(next); };
    type.current = kind;
    setState('sending');
    setReached([]);

    // Without a connection a save doesn't fail, it waits. The person has to know within seconds that nobody was told...
    const late = setTimeout(() => show('failed'), TOO_LONG_MS);
    const sent = () => { clearTimeout(late); show('sent'); };
    // ...and trying again must not send a second alert while the first is still waiting.
    const alert = onItsWay.current ??= createAlert(profile, kind, elderlyId);
    const arrived = () => { onItsWay.current = null; };
    alert.saved.then(arrived, arrived);

    // At the same time, to the phones where Atheer is closed
    const phones = ring(members, profile.uid, w => ({
      title: helpTitle(w, { type: kind, raisedBy: profile.uid, elderlyId }, [profile, ...members]),
      body: w.helpAnswer,
    }), { tag: `alert-${alert.id}`, urgent: true });
    phones.then(names => {
      if (names.length === 0) return;
      if (attempt.current === mine) setReached(names);
      sent();
    });
    alert.saved.then(sent, async err => {
      console.error('Could not send alert:', err);
      if ((await phones).length > 0) return; // somebody does know
      clearTimeout(late);
      show('failed');
    });
  };

  return {
    state,
    /** Whose phones it was sent to, for when Atheer is closed there */
    reached,
    ask: () => { attempt.current++; setState('asking'); },
    send,
    again: () => send(type.current),
    close: () => { attempt.current++; setState(null); },
  };
}
