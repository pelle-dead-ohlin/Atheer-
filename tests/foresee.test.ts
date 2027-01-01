import assert from 'node:assert/strict';
import { test } from 'node:test';
import { foresee } from '../src/lib/foresee';
import type { Look } from '../src/lib/tools';

// What a question is clearly about is looked up at once, so that the AI doesn't have to ask for it first.

const expect = (what: Look[], elderly: boolean, ...questions: string[]) => {
  const medicines = ['Metformin 500 mg', 'Vitamin D with food', 'Tablet after lunch', 'الأسبرين'];
  for (const q of questions) assert.deepEqual(foresee(q, elderly, medicines), what, q);
};

test('medicines that were taken, and what is planned: the schedule', () => {
  expect(['schedule'], true,
    'I took my lunch tablet', 'I’ve taken my medicine', 'Did I take my pills?', 'What is left for today?', 'What do I have tomorrow?', 'When is the eye doctor?', 'What’s next?', 'Do I have an appointment this evening?',
    'أخذت الدواء', 'خذيت حبة الضغط', 'ماذا بقي لليوم؟', 'شو عندي باجر؟', 'متى موعد الدكتور؟', 'هل أخذت حبوبي؟');
});

test('how many tablets are left: the schedule, for both', () => {
  for (const elderly of [true, false]) expect(['schedule'], elderly,
    'How many tablets are left?', 'How many pills do I have?', 'Are we running out of Metformin?', 'Is the Metformin running low?', 'كم حبة باقي؟', 'كم باقي من الدواء؟', 'خلص الدواء؟', 'هل الدواء قرب يخلص؟', 'How much Metformin is left?', 'Have we run out of vitamin D?', 'كم باقي من الأسبرين؟', 'خلص أسبرين أمي؟');
});

test('but not how much there is of anything else', () => {
  for (const elderly of [true, false]) expect([], elderly,
    'Are we running out of milk?', 'How much milk is left?', 'Did he run out of the house?', 'Is she running low on energy?', 'Are we running out of food?', 'Are we running out of time after lunch?',
    'كم مرة قالت أمي إنها تحبني؟', 'كم باقي من الحليب؟', 'خلص الدوام؟');
  assert.deepEqual(foresee('Are we running out of Metformin?', false), [], 'a name says nothing if it is not one of theirs');
  expect(['notes'], false, 'How much did she sleep?');
});

test('how the days went: the week', () => {
  expect(['week'], false, 'How was the week?', 'How was my mother’s week?', 'Which medicines were late this week?', 'كيف كان الأسبوع؟', 'شو صار آخر سبعة أيام؟');
  expect(['week'], true, 'How was my week?');
});

test('how someone is: the notes, for the family', () => {
  expect(['notes'], false, 'How is my mother doing?', 'How did she sleep?', 'How has Mum been?', 'كيف حال أمي؟', 'كيف نامت أمي؟', 'شلونها اليوم؟');
  expect([], true, 'How are you?', 'I slept badly', 'كيف حالك؟', 'ما نمت زين');
});

test('nothing more than the question needs: to pass on, write down or remind, Atheer has to know nothing', () => {
  expect([], true,
    'Remind me to take my blood pressure tablet at eight', 'Tell Sara I need milk', 'Tell Sara I took my medicine', 'I fell in the kitchen and I cannot get up', 'I slept well', 'Good morning', 'My knee hurts today', 'The doctor said it is only a bruise',
    'ذكرني بدواء الضغط الساعة ثمان المسا', 'خبر سارة أني أحتاج حليب', 'طحت في المطبخ', 'صباح الخير', 'ركبتي توجعني اليوم');
  expect([], false, 'Write down that lunch went well', 'Eye doctor on Thursday at ten', 'Add a reminder for her tablet at nine', 'سجل ملاحظة: كان الغداء جيدًا', 'موعد طبيب العيون يوم الخميس الساعة عشر', 'Ask her every morning at nine how she is', 'Tell Sara we are running out of milk', 'خبر سارة أن الدواء خلص');
});
