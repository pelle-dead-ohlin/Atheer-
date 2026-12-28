import { ReactNode, useEffect, useRef, useState } from 'react';
import { Check, MapPin, Phone } from 'lucide-react';
import { HelpState } from '../hooks/useHelpCall';
import { distanceKm, mapsLink, Person, Point } from '../lib/care';
import { useLanguage } from '../lib/language';
import { ago, clockTime, distance, isToday, when } from '../lib/when';
import { Words } from '../lib/words';
import { EmergencyAlert, UserProfile } from '../types';
import { Button, Dialog, pill, Said, TextButton } from './ui';

// Asking for help, and what the family sees when someone has.

const redBox = 'border-[1.5px] border-alert-edge bg-alert-card';

/**
 * Before, during and after asking for help. `number` is left out while emergency calls are off.
 * `reached` are the people whose phones it was sent to, `children` says who is on the way.
 */
export default function HelpDialog({ state, number, reached, children, onAlert, onCall, onAgain, onClose }: {
  state: HelpState;
  number?: string;
  reached: string[];
  children: ReactNode;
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
  const sent = reached.length > 0 ? w.alertReached(reached.join(w.comma)) : w.alertSentText;
  const text = { asking: number ? w.helpTextCall : w.helpText, sending: '', sent, failed: w.alertFailedText }[state];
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
          {state === 'sent' && children}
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
export function helpTitle(w: Words, alert: Pick<EmergencyAlert, 'type' | 'raisedBy' | 'elderlyId'>, members: UserProfile[]) {
  const name = members.find(m => m.uid === (alert.raisedBy || alert.elderlyId))?.displayName || w.someone;
  return (w.help[alert.type] || w.help.manual_sos)(name);
}

/** "Sara is on the way, 2.1 km away", one line for everyone who is coming */
export function Coming({ alert, people, className }: { alert: EmergencyAlert; people: Person[]; className: string }) {
  const { w, lang } = useLanguage();
  const there = people.find(p => p.uid === (alert.raisedBy || alert.elderlyId))?.at || alert.location;
  return Object.entries(alert.going || {}).map(([uid, { name }]) => {
    const helper = people.find(p => p.uid === uid);
    const far = there && helper?.live && helper.at ? distance(distanceKm(there, helper.at), lang) : undefined;
    return (
      <p key={uid} className={`flex items-start gap-2 snug font-semibold ${className}`}>
        <Check aria-hidden className="mt-[.15em] size-[1.15em] shrink-0 text-live" strokeWidth={2.8} />
        <span className="min-w-0 wrap-anywhere">{helper?.you ? w.youGoing : w.going(name, far)}</span>
      </p>
    );
  });
}

/** A call for help, on the family's screens. The newest is large, older ones are one line each. `children` says who is on the way. */
export function AlertCard({ alert, title, closest, place, now, small = false, going, children, onGoing, onClear }: {
  alert: EmergencyAlert;
  title: string;
  closest?: string;
  place?: Point;
  now: Date;
  small?: boolean;
  /** Whether the person looking at it is on the way */
  going: boolean;
  children: ReactNode;
  onGoing: (going: boolean) => Promise<unknown>;
  onClear: () => Promise<unknown>;
}) {
  const { w, lang } = useLanguage();
  const [busy, setBusy] = useState<'going' | 'clearing' | ''>('');
  const run = async (what: typeof busy, action: () => Promise<unknown>) => {
    setBusy(what);
    await action();
    setBusy('');
  };
  const { timestamp } = alert;
  const sent = !timestamp ? '' : isToday(timestamp, now) ? w.sentToday(clockTime(new Date(timestamp)), ago(timestamp, now, lang)) : w.sent(when(timestamp, now, lang));
  const size = small ? 'small' : 'normal';

  return (
    <section role="alert" className={`${redBox} ${small ? 'rounded-[22px] px-4.5 py-3.5' : 'rounded-card px-4.5 pt-4.5 pb-4'}`}>
      <h2 className={`text-alert ${small ? 'serif-22' : 'serif-28'}`}>{title}</h2>
      {alert.said && <p className="mt-1.5 t-19 snug font-medium"><Said>{`“${alert.said}”`}</Said></p>}
      {!small && closest &&<p className="mt-1.5 t-18 snug font-semibold">{closest}</p>}
      <p>{sent}</p>
      {children}
      <div className={`flex flex-wrap items-center gap-2.5 *:grow lg:*:grow-0 ${small ? 'mt-2.5' : 'mt-4'}`}>
        {!going && <Button tone={small ? 'redQuiet' : 'red'} size={size} disabled={busy === 'going'} onClick={() => run('going', () => onGoing(true))}>{w.goingButton}</Button>}
        {place && (
          <a href={mapsLink(place)} target="_blank" rel="noreferrer" className={pill({ tone: small || !going ? 'redQuiet' : 'red', size })}>
            <MapPin aria-hidden className="size-[1.25em] shrink-0" strokeWidth={2.2} />{w.openMaps}
          </a>
        )}
        <Button tone="redQuiet" size={size} disabled={busy === 'clearing'} onClick={() => run('clearing', onClear)}>{busy === 'clearing' ? w.clearing : w.clearAlert}</Button>
      </div>
      {going && <TextButton className="mt-1.5 t-17" disabled={busy === 'going'} onClick={() => run('going', () => onGoing(false))}>{w.notGoing}</TextButton>}
      {!small && <p className="mt-3.5 t-16">{w.helpNote}</p>}
    </section>
  );
}

/** On the screen of the person who asked: the family knows, and `coming` says who is on the way. */
export function MyAlert({ coming, children }: { coming: ReactNode; children: ReactNode }) {
  const { w } = useLanguage();
  return (
    <section role="status" className={`${redBox} rounded-[28px] px-4.5 py-4.5`}>
      <h2 className="serif-27 text-alert">{w.myAlert}</h2>
      {coming}
      <p className="mt-1.5 t-18">{children}</p>
    </section>
  );
}
