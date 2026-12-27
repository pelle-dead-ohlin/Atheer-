import { ReactNode, useEffect, useRef, useState } from 'react';
import { MapPin, Phone } from 'lucide-react';
import { HelpState } from '../hooks/useHelpCall';
import { Point, mapsLink } from '../lib/care';
import { useLanguage } from '../lib/language';
import { ago, clockTime, isToday, when } from '../lib/when';
import { Words } from '../lib/words';
import { EmergencyAlert, UserProfile } from '../types';
import { Button, Dialog, pill } from './ui';

// Asking for help, and what the family sees when someone has.

const redBox = 'border-[1.5px] border-alert-edge bg-alert-card';

/** Before, during and after asking for help. `number` is left out while emergency calls are off. */
export default function HelpDialog({ state, number, onAlert, onCall, onAgain, onClose }: {
  state: HelpState;
  number?: string;
  onAlert: () => void;
  onCall: () => void;
  onAgain: () => void;
  onClose: () => void;
}) {
  const { w } = useLanguage();
  const body = useRef<HTMLDivElement>(null);
  // Its buttons change while it is open: keep the keyboard on one that is there
  useEffect(() => { body.current?.querySelector<HTMLElement>('[data-first]')?.focus(); }, [state]);

  const title = { asking: w.helpAsk, sending: w.sending, sent: w.alertSent, failed: w.alertFailed }[state];
  const text = { asking: number ? w.helpTextCall : w.helpText, sending: '', sent: w.alertSentText, failed: w.alertFailedText }[state];
  const call = number && (
    <>
      <a href={`tel:${number}`} onClick={state === 'asking' ? onCall : undefined} className={pill({ tone: state === 'asking' ? 'redQuiet' : 'red', size: 'large' })}>
        <Phone aria-hidden className="size-[1.25em] shrink-0" />{w.call(number)}
      </a>
      <p className="t-16 text-soft">{w.ifNothing(number)}</p>
    </>
  );

  return (
    <Dialog role="alertdialog" title={title} onClose={onClose}>
      <div ref={body} className="mt-2 flex flex-col gap-4">
        <div role="status" className="t-18">
          <span className="sr-only">{state === 'asking' ? '' : title}</span>
          {text && <p className={state === 'failed' ? 'font-semibold text-alert' : ''}>{text}</p>}
          {!number && <p className="mt-2 font-semibold">{w.noCall}</p>}
        </div>
        <div className="mt-1 flex flex-col gap-3">
          {state === 'asking' && <Button data-first tone="red" size="huge" onClick={onAlert}>{w.alertFamily}</Button>}
          {state === 'failed' && <Button data-first tone="red" size="large" onClick={onAgain}>{w.alertAgain}</Button>}
          {call}
          <Button data-first={state === 'sent' || state === 'sending' || undefined} tone="quiet" size="large" onClick={onClose}>
            {state === 'asking' ? w.cancel : w.close}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** "Fatima asked for help" */
export function helpTitle(w: Words, alert: EmergencyAlert, members: UserProfile[]) {
  const name = members.find(m => m.uid === (alert.raisedBy || alert.elderlyId))?.displayName || w.someone;
  return (w.help[alert.type] || w.help.manual_sos)(name);
}

/** A call for help, on the family's screens. The newest is large, older ones are one line each. */
export function AlertCard({ alert, title, closest, place, now, small = false, onClear }: {
  alert: EmergencyAlert;
  title: string;
  closest?: string;
  place?: Point;
  now: Date;
  small?: boolean;
  onClear: () => Promise<unknown>;
}) {
  const { w, lang } = useLanguage();
  const [clearing, setClearing] = useState(false);
  const clear = async () => {
    setClearing(true);
    await onClear();
    setClearing(false);
  };
  const { timestamp } = alert;
  const sent = !timestamp ? '' : isToday(timestamp, now) ? w.sentToday(clockTime(new Date(timestamp)), ago(timestamp, now, lang)) : w.sent(when(timestamp, now, lang));
  const size = small ? 'small' : 'normal';

  return (
    <section role="alert" className={`${redBox} ${small ? 'rounded-[22px] px-4.5 py-3.5' : 'rounded-card px-4.5 pt-4.5 pb-4'}`}>
      <h2 className={`text-alert ${small ? 'serif-22' : 'serif-28'}`}>{title}</h2>
      {!small && closest && <p className="mt-1.5 t-18 snug font-semibold">{closest}</p>}
      <p>{sent}</p>
      <div className={`flex flex-wrap gap-2.5 *:grow lg:*:grow-0 ${small ? 'mt-2.5' : 'mt-4'}`}>
        {place && (
          <a href={mapsLink(place)} target="_blank" rel="noreferrer" className={pill({ tone: small ? 'redQuiet' : 'red', size })}>
            <MapPin aria-hidden className="size-[1.25em] shrink-0" strokeWidth={2.2} />{w.openMaps}
          </a>
        )}
        <Button tone="redQuiet" size={size} disabled={clearing} onClick={clear}>{clearing ? w.clearing : w.clearAlert}</Button>
      </div>
      {!small && <p className="mt-3.5 t-16">{w.helpNote}</p>}
    </section>
  );
}

/** On the screen of the person who asked: the family knows. */
export function MyAlert({ children }: { children: ReactNode }) {
  const { w } = useLanguage();
  return (
    <section role="status" className={`${redBox} rounded-[28px] px-4.5 py-4.5`}>
      <h2 className="serif-27 text-alert">{w.myAlert}</h2>
      <p className="mt-1.5 t-18">{children}</p>
    </section>
  );
}
