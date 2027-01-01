import { FormEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { ReminderView } from '../lib/care';
import { useLanguage } from '../lib/language';
import { Box } from '../lib/stock';
import { SLOW_MS } from '../lib/tools';
import { checkerOf, Need } from '../lib/watch';
import { amberBox, Button, Dialog, field, Said, TextButton, Time } from './ui';

// On the family's screens: medicines that nobody marked and tablets that run low, and who is seeing to it.

const card = (wide: boolean) => `${amberBox} ${wide ? 'rounded-card px-5 pt-5 pb-4' : 'rounded-[22px] px-4.5 pt-4 pb-3.5'}`;
const line = 'border-t border-amber-edge/60 py-3';

/** Runs one action at a time, so that its buttons can wait for it */
function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    await action();
    setBusy(false);
  };
  return { busy, run };
}

/** "Sara is checking" */
function InHand({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 t-17 snug font-semibold">
      <Check aria-hidden className="mt-[.15em] size-[1.15em] shrink-0 text-live" strokeWidth={2.8} />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}

/** In the overview, about someone who is cared for but not on screen: what they need. Tapping it goes to them. */
export function NeedLine({ need: { elder, missed, low }, onOpen }: { need: Need; onOpen: () => void }) {
  const { w } = useLanguage();
  return (
    <button type="button" onClick={onOpen} className="flex min-h-[46px] w-full items-center gap-[9px] py-1.5 text-start t-17 snug font-medium">
      <span aria-hidden className="size-[11px] shrink-0 rounded-full bg-amber-dot" />
      <span className="min-w-0 wrap-anywhere underline underline-offset-4">
        {missed.length > 0 && <span className="block">{w.care.missedLine(elder.displayName, missed.map(r => r.title).join(w.comma))}</span>}{' '}
        {low.length > 0 && <span className="block"><Said>{elder.displayName}</Said>{w.comma}{low.map(b => w.care.lowText(b.title, b.days)).join(w.comma)}</span>}
      </span>
    </button>
  );
}

/** Every medicine that nobody marked for an hour. `me` is the uid of who is looking. */
export function MissedCard({ missed, name, me, wide, onTaken, onCheck }: {
  missed: ReminderView[];
  name: string;
  me: string;
  wide: boolean;
  onTaken: (r: ReminderView) => void;
  onCheck: (rs: ReminderView[], on: boolean) => Promise<unknown>;
}) {
  const { w } = useLanguage();
  const id = useId();
  const { busy, run } = useBusy();

  const free = missed.filter(r => !checkerOf(r)), mine = missed.filter(r => checkerOf(r)?.uid === me);
  const others = missed.filter(r => !free.includes(r) && !mine.includes(r));
  const open = free.length > 0 ? free : others; // what this person can still take on
  const shared = missed.every(r => checkerOf(r)?.uid === checkerOf(missed[0])?.uid); // then the name is there once, not at each
  const checker = (r: ReminderView) => {
    const taker = checkerOf(r);
    return taker && <InHand>{taker.uid === me ? w.care.youChecking : w.care.checking(taker.name)}</InHand>;
  };

  return (
    <div className={card(wide)}>
      <h3 className={`text-amber ${wide ? 'serif-26' : 'serif-25'}`}>{w.care.missedTitle}</h3>
      <p className="mt-1 mb-2.5">{missed.length > 1 ? w.care.mayHaveMissed(name) : w.mayHaveMissed(name)}</p>
      <ul>
        {missed.map(r => (
          <li key={r.id} className={`flex flex-wrap items-center justify-end gap-x-3 gap-y-2 ${line}`}>
            <div className="flex min-w-min flex-[1_1_10rem] flex-wrap items-baseline gap-x-3">
              <Time className={`shrink-0 ${wide ? 'min-w-[4.6rem] t-24' : 'min-w-[3.6rem] t-20'}`}>{r.time}</Time>
              <div className="min-w-0 flex-[1_1_6rem]">
                <p id={id + r.id} className={`snug font-semibold ${wide ? 't-20' : 't-18'}`}><Said>{r.title}</Said></p>
                {!shared && checker(r)}
              </div>
            </div>
            <Button tone="quiet" size="small" icon={Check} aria-describedby={id + r.id} onClick={() => onTaken(r)}>{w.care.taken}</Button>
          </li>
        ))}
      </ul>
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 ${line} pb-0`}>
        {shared && checker(missed[0])}
        {mine.length > 0 && <TextButton disabled={busy} onClick={() => run(() => onCheck(mine, false))}>{w.care.stop}</TextButton>}
        {open.length > 0 && (
          <Button tone={free.length > 0 ? 'olive' : 'quiet'} size={free.length > 0 ? 'normal' : 'small'} className={wide ? '' : 'w-full'} disabled={busy} onClick={() => run(() => onCheck(open, true))}>
            {w.care.check(name)}
          </Button>
        )}
      </div>
    </div>
  );
}

function LowLine({ box, me, wide, onBuy, onBought }: { box: Box; me: string; wide: boolean; onBuy: (on: boolean) => Promise<unknown>; onBought: () => void }) {
  const { w } = useLanguage();
  const id = useId();
  const { busy, run } = useBusy();
  const { taker } = box, mine = taker?.uid === me;
  return (
    <li className={line}>
      <p id={id} className={`snug font-semibold wrap-anywhere ${wide ? 't-20' : 't-18'}`}>{w.care.lowText(box.title, box.days)}</p>
      {taker && <div className="mt-1.5"><InHand>{mine ? w.care.youBuying : w.care.buying(taker.name)}</InHand></div>}
      <div className={`mt-2.5 flex flex-wrap items-center gap-2.5 ${wide ? '' : '*:grow'}`}>
        {!mine && <Button tone={taker ? 'quiet' : 'olive'} size="small" aria-describedby={id} disabled={busy} onClick={() => run(() => onBuy(true))}>{w.care.buy}</Button>}
        <Button tone={mine ? 'olive' : 'quiet'} size="small" aria-describedby={id} onClick={onBought}>{w.care.bought}</Button>
        {mine && <TextButton aria-describedby={id} disabled={busy} onClick={() => run(() => onBuy(false))}>{w.care.stop}</TextButton>}
      </div>
    </li>
  );
}

/**
 * Those of `boxes` that run low. `me` is the uid of who is looking. It gets all of them, and stays when none is low: what
 * was bought counts here before it has been saved, and the dialog has to be there still if that fails.
 */
export function LowCard({ boxes, me, wide, onBuy, onBought }: {
  boxes: Box[];
  me: string;
  wide: boolean;
  onBuy: (box: Box, on: boolean) => Promise<unknown>;
  /** Has to fail if it could not be saved */
  onBought: (box: Box, count: number) => Promise<unknown>;
}) {
  const { w } = useLanguage();
  const [buying, setBuying] = useState(''); // the id, so that it adds to the count as it is now
  const low = boxes.filter(b => b.level);
  const bought = boxes.find(b => b.box === buying);
  return (
    <>
      {low.length > 0 && <section className={card(wide)}>
        <h3 className={`mb-2.5 text-amber ${wide ? 'serif-26' : 'serif-25'}`}>{w.care.lowTitle}</h3>
        <ul>{low.map(box => <LowLine key={box.box} box={box} me={me} wide={wide} onBuy={on => onBuy(box, on)} onBought={() => setBuying(box.box)} />)}</ul>
      </section>}
      {bought && (
        <CountDialog
          title={bought.title} ask={w.care.howManyBought} onClose={() => setBuying('')}
          onSave={count => onBought(bought, count)}
        />
      )}
    </>
  );
}

/** A number of tablets, in halves. The browser refuses to send a form with any other number in it. */
function TabletField({ label, most, value, onChange, ...rest }: { label: string; most: number; value: string; onChange: (value: string) => void; required?: boolean; 'data-first'?: boolean }) {
  return (
    <label>
      <span className="mb-2 block t-17 font-semibold">{label}</span>
      <input type="number" inputMode="decimal" min={0.5} max={most} step={0.5} value={value} onChange={e => onChange(e.target.value)} className={field} {...rest} />
    </label>
  );
}
const MOST = 1000, MOST_EACH = 20;

/** For a new medicine: how many there are, if someone wants to say so, and how many are taken each time. `note` is about the first number. */
export function StockFields({ count, each, note, onChange }: { count: string; each: string; note?: string; onChange: (changes: { count?: string; each?: string }) => void }) {
  const { w } = useLanguage();
  return (
    <div>
      <div className="flex flex-wrap gap-4 *:flex-[1_1_13rem]">
        <div>
          <TabletField label={w.care.count} most={MOST} value={count} onChange={count => onChange({ count })} />
          {note && <p className="mt-2 t-16 snug font-medium text-amber">{note}</p>}
        </div>
        <TabletField label={w.care.each} most={MOST_EACH} required={!!count} value={each} onChange={each => onChange({ each })} />
      </div>
      <p className="mt-2 t-16 snug text-soft">{w.care.optional}</p>
    </div>
  );
}

/**
 * Asks for a number of tablets. With `each`, also how many are taken each time, which is passed on if it was changed.
 * `onSave` has to fail if it could not be saved: then this stays open. Until that is known it can't be closed, or nobody
 * would hear of it. But without a connection that can take for ever, and this must not cover a call for help: after a
 * while it can be closed. There is no second try then, because the first one still waits, and what was bought would
 * count twice.
 */
export function CountDialog({ title, ask, each, onSave, onClose }: {
  title: string;
  ask: string;
  each?: number;
  onSave: (count: number, each?: number) => Promise<unknown>;
  onClose: () => void;
}) {
  const { w } = useLanguage();
  const [before] = useState(each); // as it was at the start: another device can change it in the meantime
  const [count, setCount] = useState('');
  const [taken, setTaken] = useState(String(before ?? 1));
  const [state, setState] = useState<'writing' | 'saving' | 'slow' | 'failed'>('writing');
  const saving = state === 'saving';
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setState('saving');
    const late = setTimeout(() => setState('slow'), SLOW_MS);
    try {
      const changed = before !== undefined && Number(taken) !== before; // if not, an old number must not go to all of them
      await onSave(Number(count), changed ? Number(taken) : undefined);
      if (open.current) onClose(); // or it would close the next one
    } catch (err) {
      console.error('Could not save the number of tablets:', err);
      setState('failed');
    } finally {
      clearTimeout(late);
    }
  };

  return (
    <Dialog title={<Said>{title}</Said>} held={saving} onClose={onClose}>
      {state === 'slow' ? (
        <div className="mt-4 flex flex-col gap-5">
          <p role="alert" className="t-18 snug font-medium">{w.care.slow}</p>
          <Button autoFocus onClick={onClose}>{w.close}</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-4 flex flex-col gap-5">
          <TabletField data-first required label={ask} most={MOST} value={count} onChange={setCount} />
          {before !== undefined && <TabletField required label={w.care.each} most={MOST_EACH} value={taken} onChange={setTaken} />}
          {state === 'failed' && <p role="alert" className="font-semibold text-alert">{w.fail.save} {w.again}</p>}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" className="grow" disabled={saving}>{saving ? w.saving : w.save}</Button>
            <Button tone="quiet" className="grow" disabled={saving} onClick={onClose}>{w.cancel}</Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
