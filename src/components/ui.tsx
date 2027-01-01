import { ButtonHTMLAttributes, ReactNode, SyntheticEvent, useId, useLayoutEffect, useRef } from 'react';
import { CalendarDays, Check, LucideIcon, Pill, Plus, Smile, X } from 'lucide-react';
import { useLanguage } from '../lib/language';
import { Reminder } from '../types';

// The small pieces every screen is made of. Touch targets are at least 46 px, text at least 16 px.

// ---- Words ---------------------------------------------------------------------------------

const langOf = (text: string) => (/[\u0600-\u06FF]/.test(text) ? 'ar' : 'en');

/** Something a person typed or said. It keeps its own language and direction, whichever language the screen is in, and never makes the page wider. */
export function Said({ children, className = '' }: { children: string; className?: string }) {
  return <bdi lang={langOf(children)} className={`wrap-anywhere ${className}`}>{children}</bdi>;
}

export function Time({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <time className={`font-serif leading-[1.2] font-semibold lining-nums ${className}`}>{children}</time>;
}

/** A coloured dot and what it means */
export function Status({ colour, children, className = '' }: { colour: 'live' | 'amber' | 'alert'; children: ReactNode; className?: string }) {
  const dot = { live: 'bg-live', amber: 'bg-amber-dot', alert: 'bg-alert-solid' }[colour];
  return (
    <p role="status" className={`flex items-center gap-[9px] t-17 snug font-medium ${className}`}>
      <span aria-hidden className={`size-[11px] shrink-0 rounded-full ${dot}`} />
      <span>{children}</span>
    </p>
  );
}

const KINDS: Record<Reminder['type'], { icon: LucideIcon; colours: string }> = {
  medication: { icon: Pill, colours: 'bg-medicine-tint text-medicine' },
  appointment: { icon: CalendarDays, colours: 'bg-appointment-tint text-appointment' },
  'check-in': { icon: Smile, colours: 'bg-checkin-tint text-checkin' },
};
export const KIND_ICONS = { medication: Pill, appointment: CalendarDays, 'check-in': Smile };

export function KindPill({ type, className = 'tag-16' }: { type: Reminder['type']; className?: string }) {
  const { w } = useLanguage();
  const known = type in KINDS ? type : 'check-in';
  const { icon: Icon, colours } = KINDS[known];
  return (
    <span className={`inline-flex items-center gap-[7px] rounded-full py-1 ps-2.5 pe-[13px] snug font-semibold whitespace-nowrap ${colours} ${className}`}>
      <Icon aria-hidden className="size-[1.2em] shrink-0" strokeWidth={2.1} />
      {w.kind[known]}
    </span>
  );
}

/** The first letter of someone's name, in a circle */
export function Initial({ name, className = 'size-12 t-22' }: { name?: string; className?: string }) {
  const letter = Array.from(name?.trim() || '?')[0].toUpperCase();
  return (
    <span aria-hidden lang={langOf(letter)} className={`grid shrink-0 place-items-center rounded-full border border-edge bg-well font-serif leading-none font-medium text-mark ${className}`}>
      {letter}
    </span>
  );
}

// ---- Buttons --------------------------------------------------------------------------------

const TONES = {
  olive: 'border-olive bg-olive text-on-olive',
  strong: 'border-strong bg-strong text-on-strong',
  quiet: 'border-edge text-ink',
  red: 'border-alert-solid bg-alert-solid text-on-alert',
  redQuiet: 'border-alert text-alert',
};
const SIZES = {
  small: 'min-h-[46px] px-4.5 py-1.5 t-17',
  normal: 'min-h-[54px] px-5.5 py-2 t-18',
  large: 'min-h-[62px] px-4 py-2 t-20',
  huge: 'min-h-[78px] px-5.5 py-2 text-[length:min(1.6875rem_+_var(--more),9vw)]',
};
interface Shape {
  tone?: keyof typeof TONES;
  size?: keyof typeof SIZES;
}

/** The pill shape, also for links that work as buttons */
export const pill = ({ tone = 'olive', size = 'normal' }: Shape = {}) =>
  `inline-flex items-center justify-center gap-2.5 rounded-full border-2 text-center leading-tight font-semibold transition-transform active:scale-[.98] disabled:opacity-50 ${TONES[tone]} ${SIZES[size]}`;

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & Shape & { icon?: LucideIcon };

export function Button({ tone, size, icon: Icon, className = '', children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={`${pill({ tone, size })} ${className}`} {...rest}>
      {Icon && <Icon aria-hidden className="size-[1.25em] shrink-0" strokeWidth={2.2} />}
      <span>{children}</span>
    </button>
  );
}

/** Underlined words */
export function TextButton({ className = 't-17', ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`inline-flex min-h-[46px] min-w-[46px] items-center justify-center snug font-semibold text-mark underline underline-offset-4 disabled:opacity-50 ${className}`}
      {...rest}
    />
  );
}

/** A picture in a circle. `label` says what it does. */
export function RoundButton({ label, icon: Icon, className = 'size-[46px] bg-olive text-on-olive', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return (
    <button type="button" aria-label={label} title={label} className={`grid shrink-0 place-items-center rounded-full disabled:opacity-50 ${className}`} {...rest}>
      <Icon aria-hidden className="size-1/2" strokeWidth={2.1} />
    </button>
  );
}
export const AddButton = (props: { label: string; onClick: () => void; className?: string }) => <RoundButton icon={Plus} {...props} />;

export function CloseButton({ onClick }: { onClick: () => void }) {
  const { w } = useLanguage();
  return <Button tone="quiet" size="small" icon={X} onClick={onClick} className="shrink-0">{w.close}</Button>;
}

export function Switch({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={onClick} className="grid h-12 w-[60px] shrink-0 place-items-center">
      <span className={`flex h-[34px] w-[60px] items-center rounded-full border-2 px-1 ${on ? 'border-live bg-live' : 'border-edge'}`}>
        <span className={`size-[22px] rounded-full transition-transform ${on ? 'translate-x-[26px] bg-on-live rtl:-translate-x-[26px]' : 'bg-edge'}`} />
      </span>
    </button>
  );
}

/** One choice out of a few, all in view */
export function Choices<T extends string>({ label, name, value, options, onChange }: {
  label: string;
  name: string;
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 t-17 font-semibold">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(({ value: option, label: words, icon: Icon }) => (
          <label key={option} className={`inline-flex min-h-[46px] items-center gap-2 rounded-full border-2 px-4 t-17 leading-tight font-semibold has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-ink ${option === value ? 'border-olive bg-olive text-on-olive' : 'border-edge'}`}>
            <input type="radio" name={name} checked={option === value} onChange={() => onChange(option)} className="sr-only" />
            {Icon && <Icon aria-hidden className="size-[1.2em] shrink-0" strokeWidth={2.1} />}
            {words}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export const field = 'w-full rounded-[18px] border-[1.5px] border-edge bg-well px-4.5 py-3 t-18 text-ink placeholder:text-soft';

/** What someone finishing a reminder sees: a tick and who did it */
export function DoneBy({ name, me, className = 't-16' }: { name?: string; me: string; className?: string }) {
  const { w } = useLanguage();
  return (
    <p className={`flex items-center gap-1.5 text-soft ${className}`}>
      <Check aria-hidden className="size-[1.1em] shrink-0" strokeWidth={2.4} />
      <span className="wrap-anywhere">{!name ? w.done : name === me ? w.doneByYou : w.doneBy(name)}</span>
    </p>
  );
}

// ---- Boxes ----------------------------------------------------------------------------------

export const box = 'rounded-card border border-line bg-card shadow-resting';

/** For what is waiting for someone */
export const amberBox = 'border-[1.5px] border-amber-edge bg-amber-card';

export function Card({ children, className = 'px-4.5 pt-4 pb-4.5' }: { children: ReactNode; className?: string }) {
  return <section className={`${box} ${className}`}>{children}</section>;
}

/** A title with its buttons beside it, or below it when there is no room */
export function Heading({ title, children, className = 'serif-24' }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div className="flex min-h-[46px] flex-wrap items-center justify-between gap-x-3">
      <h2 className={className}>{title}</h2>
      <div className="flex items-center gap-3.5">{children}</div>
    </div>
  );
}

/**
 * Keeps a <dialog> open over everything else while it is mounted. The browser holds the focus inside it
 * and gives it back afterwards. `data-first` marks what to focus, if not the first button. While `held`, it can't be closed.
 */
export function useModal(onClose: () => void, held = false) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => dialog.close(); // while it is still on the page, or the focus is lost
  }, []);
  return {
    ref,
    // Escape, or the back button on Android. Choosing no photo after all says "cancel" too, and that is not for the window.
    onCancel: (e: SyntheticEvent) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      if (!held) onClose();
    },
    // Browsers may close it without asking first
    onClose: (e: SyntheticEvent<HTMLDialogElement>) => {
      if (!e.currentTarget.isConnected || e.currentTarget.open) return;
      if (held) e.currentTarget.showModal();
      else onClose();
    },
  };
}

/** A small window in the middle of the screen */
export function Dialog({ title, onClose, held, children, role }: { title: ReactNode; onClose: () => void; held?: boolean; children: ReactNode; role?: 'alertdialog' }) {
  const id = useId();
  return (
    <dialog {...useModal(onClose, held)} role={role} aria-labelledby={id} className="m-auto max-h-[calc(100dvh-24px)] w-[min(100%-24px,31.25rem)] max-w-none overflow-y-auto rounded-[28px] border border-line bg-card p-[20px] text-ink shadow-lifted backdrop:bg-[rgb(0_0_0/.5)] sm:p-7">
      <h2 id={id} className="serif-26 text-balance">{title}</h2>
      {children}
    </dialog>
  );
}
