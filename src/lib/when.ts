import { Lang } from './words';

// Times, dates and distances in both languages, always with the digits 0-9.
const LOCALE: Record<Lang, string> = { en: 'en-GB', ar: 'ar-AE-u-ca-gregory-nu-latn' };

const two = (n: number) => String(n).padStart(2, '0');

/** "07:34", on this device's clock */
export const clockTime = (at: Date) => `${two(at.getHours())}:${two(at.getMinutes())}`;

const dayStart = (at: Date, daysBack = 0) => new Date(at.getFullYear(), at.getMonth(), at.getDate() - daysBack).getTime();
export const isToday = (iso: string, now: Date) => new Date(iso).getTime() >= dayStart(now);

/** Parts put together by hand, because browsers disagree on the commas. */
function dateWords(at: Date, lang: Lang, options: Intl.DateTimeFormatOptions) {
  const parts = new Intl.DateTimeFormat(LOCALE[lang], options).formatToParts(at);
  return (['weekday', 'day', 'month', 'year'] as const).filter(type => options[type]).map(type => parts.find(p => p.type === type)?.value).join(' ');
}

/** "07:34", "yesterday 19:20" or "12 Dec, 19:20" */
export function when(iso: string, now: Date, lang: Lang): string {
  const at = new Date(iso), time = clockTime(at);
  if (isToday(iso, now)) return time;
  if (at.getTime() >= dayStart(now, 1)) return `${lang === 'ar' ? 'أمس' : 'yesterday'} ${time}`;
  const year = at.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return `${dateWords(at, lang, { day: 'numeric', month: 'short', year })}${lang === 'ar' ? '،' : ','} ${time}`;
}

/** "just now", "2 minutes ago" */
export function ago(iso: string, now: Date, lang: Lang): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return lang === 'ar' ? 'الآن' : 'just now';
  const words = new Intl.RelativeTimeFormat(LOCALE[lang]);
  if (minutes < 60) return words.format(-minutes, 'minute');
  if (minutes < 24 * 60) return words.format(-Math.floor(minutes / 60), 'hour');
  return words.format(-Math.floor(minutes / 60 / 24), 'day');
}

/** "Wed 30 Dec", for a day written as yyyy-MM-dd */
export const dayName = (date: string, lang: Lang) =>
  dateWords(new Date(`${date}T12:00:00`), lang, { weekday: lang === 'ar' ? 'long' : 'short', day: 'numeric', month: 'short' });

/** "30 Dec 2026", for paper, which is kept for longer */
export const fullDay = (date: string, lang: Lang) =>
  dateWords(new Date(`${date}T12:00:00`), lang, { day: 'numeric', month: 'short', year: 'numeric' });

/** "Wed", or its usual one letter in Arabic, for the head of a column */
export const shortDay = (date: string, lang: Lang) =>
  new Intl.DateTimeFormat(LOCALE[lang], { weekday: lang === 'ar' ? 'narrow' : 'short' }).format(new Date(`${date}T12:00:00`));

/** "350 m", "2.1 km". Below a kilometre in steps of 10 m, because phones can't place themselves better. */
export function distance(km: number, lang: Lang): string {
  const metres = Math.max(10, Math.round(km * 100) * 10);
  if (metres < 1000) return `${metres} ${lang === 'ar' ? 'م' : 'm'}`;
  const number = new Intl.NumberFormat('en', { maximumFractionDigits: km < 100 ? 1 : 0 }).format(km);
  return `${number} ${lang === 'ar' ? 'كم' : 'km'}`;
}
