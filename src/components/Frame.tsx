import { ReactNode, useId, useSyncExternalStore } from 'react';
import { Heart, Languages, LucideIcon, MessageSquare, Mic, Moon, Sun } from 'lucide-react';
import { useLanguage } from '../lib/language';
import { useLook } from '../lib/look';
import { CloseButton, useModal } from './ui';

// What surrounds every screen: the header, the round buttons at the bottom, and the panels that open over it.

export const column = 'mx-auto w-full max-w-140 px-5';

/** Not a touch screen, where a field that is in use brings the keyboard up over half of what there is to read */
export const hasMouse = () => matchMedia('(pointer: fine)').matches;

const computer = matchMedia('(min-width: 64rem)'); // like lg: in the styles
/** Whether there is room for things side by side, at the text size the browser is set to */
export const useWide = () => useSyncExternalStore(
  changed => { computer.addEventListener('change', changed); return () => computer.removeEventListener('change', changed); },
  () => computer.matches,
);

/** Swaps between light and dark: sun and moon, with the one in use filled in */
export function LookSwitch() {
  const { w } = useLanguage();
  const { look, setLook } = useLook();
  const dark = look === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={w.dark}
      title={w.dark}
      onClick={() => setLook(dark ? 'light' : 'dark')}
      className="grid h-[46px] shrink-0 place-items-center rounded-full"
    >
      <span className="relative flex rounded-full border-[1.5px] border-edge bg-card p-[3px]">
        <span aria-hidden className={`absolute size-8 rounded-full bg-olive transition-transform duration-200 ${dark ? 'translate-x-8 rtl:-translate-x-8' : ''}`} />
        {[Sun, Moon].map((Icon, i) => (
          <span key={i} className={`relative grid size-8 place-items-center ${dark === Boolean(i) ? 'text-on-olive' : 'text-soft'}`}>
            <Icon aria-hidden className="size-[18px]" strokeWidth={2.1} />
          </span>
        ))}
      </span>
    </button>
  );
}

export function Emblem({ className = 'size-[42px]' }: { className?: string }) {
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-olive text-on-olive ${className}`}>
      <Heart className="size-1/2" />
    </span>
  );
}

/** The strip along the top. `children` go before the light and dark switch, `end` after it. */
export function Header({ children, end, wide = false }: { children?: ReactNode; end?: ReactNode; wide?: boolean }) {
  const { w, lang } = useLanguage();
  return (
    <header className="border-b border-line">
      <div className={`flex min-h-[78px] flex-wrap items-center justify-end gap-3 py-3 ${wide ? 'px-8' : column}`}>
        <div className="flex min-w-min flex-1 items-center gap-[13px]">
          <Emblem />
          <p className={`flex min-w-min flex-wrap items-baseline gap-x-[7px] t-21 leading-[1.3] font-medium ${lang === 'ar' ? '' : 'tracking-[-.02em]'}`}>
            <span>{w.app}</span>
            <span className="font-serif slanted font-(--title-weight) text-mark max-[21.8rem]:sr-only">{w.familyCare}</span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">{children}<LookSwitch />{end}</div>
      </div>
    </header>
  );
}

/** Before anyone is signed in there is no bottom bar, so the language button is at the top. */
export function PlainHeader() {
  const { w, setLang } = useLanguage();
  return (
    <header className={`${column} flex flex-wrap items-center justify-between gap-3 py-4`}>
      <button type="button" lang={w.otherLang} onClick={() => setLang(w.otherLang)} className="inline-flex min-h-[46px] items-center gap-2.5 rounded-full border-[1.5px] border-edge bg-card px-4.5 t-17 font-semibold">
        <Languages aria-hidden className="size-5 text-mark" />
        {w.other}
      </button>
      <LookSwitch />
    </header>
  );
}

export function Loading({ offline = false }: { offline?: boolean }) {
  const { w } = useLanguage();
  return (
    <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-5 px-5 text-center">
      <Emblem className="size-[72px]" />
      <p className="serif-22">{w.loading}</p>
      {offline && <p className="t-18 text-balance">{w.noConnection}</p>}
    </div>
  );
}

const SCALE = {
  phone: { mic: 'size-[74px]', words: 't-16' },
  elder: { mic: 'size-[78px]', words: 't-18' },
  wide: { mic: 'size-[84px]', words: 't-16' },
};

/** Language, voice and chat: the three round buttons */
export function Trio({ size, onTalk, onChat }: { size: keyof typeof SCALE; onTalk: () => void; onChat: () => void }) {
  const { w, setLang } = useLanguage();
  const { mic, words } = SCALE[size];
  const one = (Icon: LucideIcon, label: string, circle: string, onClick: () => void, lang?: string) => (
    <button type="button" lang={lang} onClick={onClick} className={`flex min-w-[64px] flex-col items-center gap-1.5 text-center leading-[1.3] font-semibold ${words}`}>
      <span className={`grid place-items-center rounded-full ${circle}`}><Icon aria-hidden className="size-[44%]" /></span>
      <span>{label}</span>
    </button>
  );
  return (
    <nav aria-label={w.buttons} className="grid grid-cols-[minmax(min-content,1fr)_minmax(min-content,max-content)_minmax(min-content,1fr)] items-end justify-items-center gap-1 short:shrink-0 short:gap-4">
      {one(Languages, w.other, 'size-[54px] border-[1.5px] border-edge bg-card text-mark', () => setLang(w.otherLang), w.otherLang)}
      {one(Mic, w.talkTo, `${mic} bg-olive text-on-olive shadow-lifted`, onTalk)}
      {one(MessageSquare, w.chat, 'size-[54px] bg-strong text-on-strong', onChat)}
    </nav>
  );
}

/** Stays at the bottom while the page scrolls behind it */
export function BottomBar({ children }: { children: ReactNode }) {
  return (
    <div className="sticky bottom-0 z-10 border-t border-line bg-ground">
      <div className={`${column} flex flex-col gap-3 pt-3 pb-3.5 short:max-w-190 short:flex-row short:items-center short:justify-center short:gap-6`}>{children}</div>
    </div>
  );
}

/**
 * Opens over the screen and closes again: the whole screen on a phone, the side of it on a computer.
 * `urgent` is a call for help, which has to be seen whatever is open.
 */
export function Panel({ title, onClose, urgent, foot, full = false, children }: {
  title: string;
  onClose: () => void;
  urgent?: string;
  foot?: ReactNode;
  full?: boolean;
  children: ReactNode;
}) {
  const { w } = useLanguage();
  const id = useId();
  const inner = full ? 'px-5 lg:px-8' : column;
  return (
    <dialog
      {...useModal(onClose)}
      aria-labelledby={id}
      className={`h-dvh max-h-none w-full max-w-none flex-col bg-ground text-ink open:flex ${full ? '' : 'lg:ms-auto lg:w-125 lg:border-s lg:border-line lg:shadow-lifted'}`}
    >
      <div className="shrink-0 border-b border-line">
        <div className={`${inner} flex min-h-[78px] flex-wrap items-center justify-between gap-x-3.5 gap-y-1 py-3`}>
          <h1 id={id} className="min-w-min flex-1 serif-27">{title}</h1>
          <CloseButton onClick={onClose} />
        </div>
      </div>
      {urgent && (
        <div role="alert" className="shrink-0 bg-alert-solid text-on-alert">
          <button type="button" onClick={onClose} className={`${inner} flex min-h-[54px] items-center justify-between gap-4 py-2 text-start t-18 snug font-semibold`}>
            {urgent} <span className="underline underline-offset-4">{w.see}</span>
          </button>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
      {foot && <div className="shrink-0 border-t border-line"><div className={`${inner} pt-3 pb-3.5`}>{foot}</div></div>}
    </dialog>
  );
}
