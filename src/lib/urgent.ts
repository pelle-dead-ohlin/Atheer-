// Words that sound like an emergency, understood on the device itself. Only for when Atheer's AI can't be
// reached: when it answers, it decides, because it understands the whole sentence.

/** One spelling for what people write in several ways */
const plain = (text: string) => text.toLowerCase()
  .replace(/[’‘`]/g, "'")
  .replace(/[\u064B-\u0652\u0640]/g, '') // Arabic vowel marks and stretched letters
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و');

const ENGLISH = [
  /\b(fell|fallen)\b(?! (asleep|in love|behind|out with))/,
  /\b(can't|can not|cannot|couldn't|unable to) (\w+ )?(get up|stand|breathe|move|speak|swallow)\b/,
  /\bnot breathing\b/,
  /\b(chest|heart)\b.{0,20}\b(pain|hurts?|hurting|aches?|tight|attack)\b/,
  /\b(pain|pressure)\b.{0,20}\b(chest|heart)\b/,
  /\b(stroke|choking|unconscious|fainted|passed out|seizure|bleeding|overdose|took too many|ambulance|emergency)\b/,
  /\b(there is|there's|on) (a )?fire\b/,
  /(^|\bplease |\bneed )help( me)?( please| now)?\s*([!.,]|$)/,
  /\bhelp me( please| now)?\s*([!.,]|$)/,
  /\bneed assistance\b/,
];

const RELATIVE = 'امي|ابوي|ابويه|يدي|يدتي|يدوه|جدي|جدتي|عمي|عمتي|خالي|خالتي|زوجي|زوجتي|حرمتي|الوالد|الوالده|ماما|بابا';

// Emirati and standard Arabic
const ARABIC = [
  /(^|[\s،.])و?(طحت|طايح|طايحه|وقعت|سقطت)(?=$|[\s،.!])/, // I fell
  new RegExp(`(^|\\s)(${RELATIVE}) طاح|طاحت? (${RELATIVE})(?=$|[\\s،.!])`), // my mother fell
  /(ما|مب|مو|مش|لا) ?(اقدر|قادر|قادره|اروم|رايم|رايمه|استطيع) (\S+ )?(اقوم|اوقف|انهض|اتحرك|اتنفس|اتكلم|ابلع)/, // I can't get up, breathe
  /(صدري|قلبي) (\S+ )?(يعور|يالم|يولم|يوجع|ضيق|ضيج)/, // my chest hurts
  /(الم|وجع|عوار|ضيق|ضيج)\S* (\S+ )?(ب|بال|ال)?(صدر|قلب|قلبي|صدري)(?=$|[\s،.!])/, // pain in my chest
  /(ضيق|ضيج)\S* (في )?(ال)?(تنفس|نفس)/, // short of breath
  /اختنق|مخنوق|نزيف|[انتي]نزف|اغمي|مغمي|جلطه|سكته|نوبه قلبيه|ازمه قلبيه|تسمم|حريق|اسعاف|طوارئ/,
  /(الحق|انقذ|ساعد)(و|ي)?ني(?! (في|ب|علي))/, // save me, help me
  /(احتاج|محتاج|محتاجه) مساعده(?! (في|ب|علي))/, // I need help
];

export function soundsUrgent(text: string): boolean {
  const words = plain(text);
  return [...ENGLISH, ...ARABIC].some(pattern => pattern.test(words));
}

const LONGEST_MS = 10_000;

/**
 * Lets the AI think about what someone said, and makes sure that a call for help goes out, once. The AI decides
 * whether it is one. If it fails, or takes longer than anyone in trouble can wait, the words themselves decide.
 */
export async function watchOver<T>(text: string, alert: () => void, think: (alert: () => void) => Promise<T>): Promise<T> {
  let sent = false;
  const once = () => {
    if (sent) return;
    sent = true;
    alert();
  };
  const urgent = soundsUrgent(text);
  const tooLong = urgent ? setTimeout(once, LONGEST_MS) : undefined;
  try {
    return await think(once);
  } catch (err) {
    if (urgent) once();
    throw err;
  } finally {
    clearTimeout(tooLong);
  }
}
