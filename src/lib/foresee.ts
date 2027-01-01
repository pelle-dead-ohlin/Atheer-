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

// How many tablets are left. About anything else that runs out Atheer has nothing to look up, so these need a medicine too.
const LEFT = [
  /\bhow (many|much)\b/i,
  /^\W*(are|is|do|does|did|will|when|have|has)\b.*\b(run|runs|running|ran) (out|low)\b/i,
  /(^|\s)كم\s|خلص|نفد/,
];
const MEDICINE = /\b(tablets?|pills?|capsules?|medicines?|medication|drops|insulin)\b|(^|[^\p{L}])(و|ف)?(ب|ل)?(ال|ل)?(حب[ةه]|حبات|حبوب|دوا(?!م)|أدوي|ادوي)/iu;

const wordsOf = (text: string) => (text.toLowerCase().match(/[\p{L}\p{M}\d]+/gu) || []).map(word => word.replace(/^ال/, ''));
/** One of their medicines. Only the first word of its title is its name: "Vitamin D with food" is not about food */
const names = (question: string, medicines: string[]) => {
  const asked = wordsOf(question);
  return medicines.some(title => { const [name = ''] = wordsOf(title); return name.length > 3 && asked.includes(name); });
};
const tabletsLeft = (question: string, medicines: string[]) =>
  LEFT.some(words => words.test(question)) && (MEDICINE.test(question) || names(question, medicines));

const NOTES = /\bhow\b.*\b(is|are|was|did|has|have|does|doing|feeling)\b|كيف|شلون/i;

/** What to look up for this question. How someone is, is only a question about notes when the family asks it. `medicines`: the titles of theirs */
export function foresee(question: string, elderly: boolean, medicines: string[] = []): Look[] {
  if (ORDERS.test(question)) return [];
  if (WEEK.test(question)) return ['week'];
  if (SCHEDULE.some(words => words.test(question)) || tabletsLeft(question, medicines)) return ['schedule'];
  return !elderly && NOTES.test(question) && !/\bhow (many|much)\b.*\bleft\b/i.test(question) ? ['notes'] : [];
}
