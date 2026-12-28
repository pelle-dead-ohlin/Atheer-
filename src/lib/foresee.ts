import type { Look } from './tools';

// The AI knows nothing about the family until it looks, and every look is another trip to it and back. When the words
// already say what a question is about, the page looks it up first and sends it along. If nothing here fits, or it
// fits badly, the AI can still look for itself.

/** To pass something on, write it down or remember it, nobody has to know anything */
const ORDERS = /\b(remind|tell|ask|write|add|send|message)\b|ذكر|خبر|قول|اسأل|سجل|اكتب|أرسل|ارسل|أضف|اضف|ضيف/i;

const WEEK = /\bweek\b|\b(last|past) (few|seven|7) days\b|أسبوع|اسبوع|سبعة? (أيام|ايام)/i;
const SCHEDULE = [
  /\b(take|took|taken|had)\b.*\b(tablets?|pills?|medicines?|medication|dose|drops|insulin)\b/i,
  /\b(what|which|when|anything|do i have|is there)\b.*\b(today|tonight|this evening|tomorrow|left|next|now|due|appointments?|doctor|schedule)\b/i,
  /(أخذت|اخذت|خذيت|خديت|كليت).*(دوا|أدوي|ادوي|حب)/,
  /(ماذا|ما الذي|شو|وش|ايش|إيش|متى|هل).*(اليوم|لليوم|الليلة|باجر|بكرة|غد|بقي|بقى|باقي|موعد|مواعيد|دكتور|طبيب|جدول)/,
];
const NOTES = /\bhow\b.*\b(is|are|was|did|has|have|does|doing|feeling)\b|كيف|شلون/i;

/** What to look up for this question. How someone is, is only a question about notes when the family asks it. */
export function foresee(question: string, elderly: boolean): Look[] {
  if (ORDERS.test(question)) return [];
  if (WEEK.test(question)) return ['week'];
  if (SCHEDULE.some(words => words.test(question))) return ['schedule'];
  return !elderly && NOTES.test(question) ? ['notes'] : [];
}
