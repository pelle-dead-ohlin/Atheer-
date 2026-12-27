import { useRef, useState } from 'react';
import { createAlert } from '../lib/actions';
import { AlertType, UserProfile } from '../types';

export type HelpState = 'asking' | 'sending' | 'sent' | 'failed';

const TOO_LONG_MS = 15_000;

/** Asking the family for help, from the question to knowing whether it reached them. */
export function useHelpCall(profile: UserProfile, elderlyId: string) {
  const [state, setState] = useState<HelpState | null>(null);
  const type = useRef<AlertType>('manual_sos');
  const attempt = useRef(0);
  const onItsWay = useRef<Promise<void> | null>(null);

  const send = (kind: AlertType) => {
    const mine = ++attempt.current;
    const show = (next: HelpState) => { if (attempt.current === mine) setState(next); };
    type.current = kind;
    setState('sending');

    // Without a connection a save doesn't fail, it waits. The person has to know within seconds that nobody was told...
    const late = setTimeout(() => show('failed'), TOO_LONG_MS);
    // ...and trying again must not send a second alert while the first is still waiting.
    onItsWay.current ??= createAlert(profile, kind, elderlyId).finally(() => { onItsWay.current = null; });
    onItsWay.current.then(() => show('sent'), err => {
      console.error('Could not send alert:', err);
      show('failed');
    }).finally(() => clearTimeout(late));
  };

  return {
    state,
    ask: () => { attempt.current++; setState('asking'); },
    send,
    again: () => send(type.current),
    close: () => { attempt.current++; setState(null); },
  };
}
