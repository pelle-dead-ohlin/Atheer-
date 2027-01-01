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
  /\b(not|isn't) breathing\b/,
  /\b(won't|will not|doesn't|can't) wake up\b/,
  /\b(stopped breathing|unresponsive|collapsed|had a fall)\b/,
  /\b(not|isn't) (waking up|responding(?! to))\b/,
  /\b(chest|heart)\b.{0,20}\b(pain|hurts?|hurting|aches?|tight|attack)\b/,
  /\b(pain|pressure)\b.{0,20}\b(chest|heart)\b/,
  /\b(stroke|choking|unconscious|fainted|passed out|seizure|bleeding|overdose|took too many|ambulance|emergency)\b/,
  /\b(there is|there's|on) (a )?fire\b/,
  /(^|\bplease |\bneed )help( me)?( please| now)?\s*([!.,]|$)/,
  /\bhelp me( please| now)?\s*([!.,]|$)/,
  /\bneed assistance\b/,
];

const RELATIVE = 'امي|ابوي|ابويه|يدي|يدتي|يدوه|جدي|جدتي|عمي|عمتي|خالي|خالتي|زوجي|زوجتي|حرمتي|الوالد|الوالده|ماما|بابا';

// "He fell" on something is also "he signed" it, unless it is the floor
const HE_FELL = 'وقع(?! علي (?!الارض))';

// People who have "the" before them
const THE_PERSON = 'البنت|الولد|العجوز|الشايب|الشيبه|الخدامه|الشغاله|الريال|الحرمه|الياهل|الطفل|الطفله|ابي|اخوي|اخي|اختي';

// Anyone else can have any name, so it goes by what is no person: a word with "the", as in "the wall fell", and what
// people drop or what goes down. Nor does it count that nobody fell, or what to do if someone does.
const NO_ONE = 'ما|مب|مو|مش|لا|لم|ولا|محد|حد|هل|اذا|لو|تلفوني|نظارتي|مفتاحي|شعري|شعرها|ريموت|(حرار|ضغط)\\S*';
const SOMEONE = `(^|\\s)(?!(ال(?!له\\s)|(${NO_ONE})\\s))\\S+\\s+`;

// Emirati and standard Arabic
const ARABIC = [
  /(^|[\s،.])و?(طحت|طايح|طايحه|وقعت|سقطت)(?=$|[\s،.!])/, // I fell
  new RegExp(`(^|\\s)(${RELATIVE}) (طاح|سقط|${HE_FELL})|طاحت? (${RELATIVE})(?=$|[\\s،.!])`), // my mother fell
  new RegExp(`${SOMEONE}و?طاحت?(?=$|[،.!؟?]|\\s+(و|الحين|اليوم|عند))`), // Fatima fell
  new RegExp(`(^|\\s)(${THE_PERSON}) (طاحت?|سقط|${HE_FELL})(?=$|[\\s،.!؟?])`),
  /^\s*و?طاحت?[\s.!،]*$/,
  new RegExp(`(^|${SOMEONE})و?(طاحت?|سقط|${HE_FELL}) (في|من|علي) (?!(يد|ايد|الحب|حب|مشكل|الامتحان|امتحان))`), // she fell in the bathroom, but not in love
  new RegExp(`(^|${SOMEONE})و?(طاحت (?!(ال|من|عين))|طاح (?!(ال|من|عين|مطر|سعر|سن|شعر|تلفون|علي |في |تحت)))\\S`), // the same as the first, the other way round
  /(ما|مب|مو|مش|لا) ?(اقدر|قادر|قادره|اروم|رايم|رايمه|استطيع) (\S+ )?(اقوم|اوقف|انهض|اتحرك|اتنفس|اتكلم|ابلع)/, // I can't get up, breathe
  /(ما|مب|مو|مش|لا) ?([تي](قدر|روم|ستطيع)|قادر|قادره|رايم|رايمه) (\S+ )?[تي](قوم|وقف|نهض|تحرك|تنفس|تكلم|بلع)(?=$|[\s،.!])/, // she or he can't
  /(ما|لا) ?[تي](ستطيع|قدر) ال(تنفس|وقوف|نهوض|حركه)/,
  /(^|\s)(ما|مب|مو|مش|لا) [تي](تنفس|تحرك)(?=$|[\s،.!])/, // not breathing, not moving
  /(فقد|فقدت|فاقد|فاقده|غاب|غابت)( عن)? الوعي/,
  /(صدر|قلب)(ي|ه|ها) (\S+ )?(يعور|يالم|يولم|يوجع|ضيق|ضيج)/, // my, his or her chest hurts
  /(الم|وجع|عوار|ضيق|ضيج)\S* (\S+ )?(ب|بال|ال)?(صدر|قلب)(ي|ه|ها)?(?=$|[\s،.!])/, // pain in the chest
  /(ضيق|ضيج)\S* (في )?(ال)?(تنفس|نفس)/, // short of breath
  /ختنق|مخنوق|نزيف|[انتي]نزف|اغمي|مغمي|جلطه|سكته|نوبه قلبيه|ازمه قلبيه|تسمم|حريق|اسعاف|طوارئ/,
  /(الحق|انقذ|ساعد)(و|ي)?ني(?! (في|ب|علي))/, // save me, help me
  /(^|\s)الحقوا(?=$|[\s،.!])/, // come quickly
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
