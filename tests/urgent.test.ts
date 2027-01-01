import assert from 'node:assert/strict';
import { test } from 'node:test';
import { soundsUrgent, watchOver } from '../src/lib/urgent';

// What the device itself has to understand while Atheer's AI can't be reached.

const URGENT = [
  'I fell in the kitchen and I cannot get up',
  'I fell down and my chest hurts',
  'I’ve fallen',
  "I can't get up",
  'I can’t breathe',
  'there is a pain in my chest',
  'My heart hurts',
  'my mother is not breathing',
  'I think it is a stroke',
  'Help me please',
  'please help me, I am on the floor',
  'Help!',
  'call an ambulance',
  'I took too many tablets',
  'I am bleeding a lot',
  'Dad passed out',
  'There is a fire in the kitchen',
  'I need assistance',
  'طحت في المطبخ ومب قادرة أقوم',
  'طِحْت',
  'ما أروم أقوم',
  'ما أقدر أتنفس',
  'صدري يعورني',
  'عندي ألم في صدري',
  'قلبي يوجعني',
  'عندي ضيق تنفس',
  'الحقوني',
  'أحتاج مساعدة',
  'ساعدوني',
  'وقعت على الأرض',
  'أمي طاحت',
  'طاحت أمي في الحمام',
  'أبوي أغمي عليه',
  'اتصلوا بالإسعاف',
  'رجلي تنزف وايد',
  'في حريق في المطبخ',
  // About someone else, by name or without one
  'فاطمة طاحت وما تقدر تقوم',
  'فاطمة طاحت',
  'طاحت فاطمة',
  'طاحت في الحمام',
  'طاح من الدرج',
  'أبوي وقع',
  'أبوي وقع على الأرض',
  'عمر وقع على الأرض',
  'ما تقدر تقوم',
  'ما يقدر يتنفس',
  'فاطمة ما تتنفس',
  'صدرها يعورها',
  'قلبه يوجعه',
  'She isn’t breathing',
  'Mum won’t wake up',
  'البنت طاحت',
  'الولد طاح من الدرج',
  'العجوز طاحت في الحمام',
  'عبد الله طاح',
  'أبي سقط',
  'فاطمة طاحت الحين',
  'فاطمة طاحت اليوم في الحمام',
  'سالم طاح عند الباب',
  'فاطمة طاحت؟',
  'طاحت!',
  'طاح سالم',
  'طاح سالم في الحمام',
  'سالم ما يتحرك',
  'مب يتنفس',
  'أمي لا تستطيع التنفس',
  'لا يستطيع النهوض',
  'عندها ألم في صدرها',
  'يحس بألم في قلبه',
  'فقدت الوعي',
  'سالم فقد الوعي',
  'غابت عن الوعي',
  'أبوي يختنق',
  'الحقوا على فاطمة',
  'He stopped breathing',
  'She is not waking up',
  'She is not responding',
  'Mum collapsed',
  'Dad had a fall',
];

const CALM = [
  '',
  'I fell asleep on the sofa',
  'I fell in love with this song',
  'I feel good today',
  'I slept badly',
  'Remind me to take my heart tablet at eight',
  'My heart is full of joy',
  'I can’t find my glasses',
  'Can Sara help me with dinner tomorrow?',
  'I need help with my phone',
  'Did you call the doctor?',
  'Thank you for your help',
  'What time is it?',
  'ذكريني آخذ الدواء الساعة ثمان',
  'نمت زين الحمد لله',
  'أحتاج مساعدة في الطبخ',
  'ما أقدر ألقى نظارتي',
  'عندي موعد فحص القلب باجر',
  'وين سارة؟',
  'الجدار طاح',
  'اليوم طاح مطر',
  'شكرًا على المساعدة',
  'طاحت الموية',
  'طاحت مني الكاسة',
  'التلفون طاح من يدي',
  'فاطمة ما طاحت',
  'الحمد لله ما طاحت في الحمام',
  'ما تقدر تروح السوق اليوم',
  'صدرها رحب',
  'أبوي وقع على العقد',
  'المدير وقع على الورقة اليوم',
  'عمر وقع على الورقة',
  'محد طاح',
  'الحمدلله محد طاح',
  'ولا طاحت',
  'هل طاحت فاطمة',
  'إذا طاحت فاطمة شو أسوي',
  'تلفوني طاح',
  'نظارتي طاحت',
  'مفتاحي طاح في السيارة',
  'حرارتها طاحت والحمد لله',
  'سالم وقع في الحب',
  'سالم سقط في الامتحان',
  'ريموت طاح تحت الكنبة',
  'طاح مطر وايد',
  'Sara is not responding to my messages',
];

for (const words of URGENT) test(`urgent: ${words}`, () => assert.equal(soundsUrgent(words), true));
for (const words of CALM) test(`calm: ${words || '(nothing)'}`, () => assert.equal(soundsUrgent(words), false));

// ---- Raising it, whatever the AI does

const FALL = 'I fell and I cannot get up', CHAT = 'I slept well';
/** Counts the alerts while the AI thinks for `ms`, then answers, alerts or fails */
function watch(words: string, ms: number, then: 'answers' | 'alerts' | 'fails') {
  const seen = { alerts: 0 };
  const result = watchOver(words, () => { seen.alerts++; }, async alert => {
    await new Promise(r => setTimeout(r, ms));
    if (then === 'fails') throw new Error('offline');
    if (then === 'alerts') alert();
    return 'answer';
  });
  return { seen, result };
}
const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

test('when the AI answers in time, it decides', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const calm = watch(FALL, 3000, 'answers'), alarmed = watch(CHAT, 3000, 'alerts');
  t.mock.timers.tick(3000);
  assert.equal(await calm.result, 'answer');
  await alarmed.result;
  t.mock.timers.tick(60_000);
  assert.deepEqual([calm.seen.alerts, alarmed.seen.alerts], [0, 1]);
});

test('when the AI fails, the words decide', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fall = watch(FALL, 1000, 'fails'), chat = watch(CHAT, 1000, 'fails');
  t.mock.timers.tick(1000);
  await assert.rejects(fall.result, /offline/);
  await assert.rejects(chat.result, /offline/);
  assert.deepEqual([fall.seen.alerts, chat.seen.alerts], [1, 0]);
});

test('a call for help does not wait longer than ten seconds for the AI, and goes out once', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const fall = watch(FALL, 25_000, 'alerts'), chat = watch(CHAT, 25_000, 'answers');
  t.mock.timers.tick(9_999);
  await settle();
  assert.equal(fall.seen.alerts, 0);
  t.mock.timers.tick(1);
  await settle();
  assert.deepEqual([fall.seen.alerts, chat.seen.alerts], [1, 0]);
  t.mock.timers.tick(20_000);
  await Promise.all([fall.result, chat.result]);
  assert.deepEqual([fall.seen.alerts, chat.seen.alerts], [1, 0]);
});
