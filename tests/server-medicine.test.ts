import assert from 'node:assert/strict';
import { test } from 'node:test';
import { medicineRoute } from '../server/medicine';
import { json, serve } from './fake-gemini';

// Reads a photo of a medicine box or a prescription.

const image = Buffer.from('a small photo').toString('base64');
const medicine = { name: 'Metformin 500 mg', dose: '1 tablet after food', label: 'Take ONE tablet TWICE daily', how_often: 'every_day', times: ['08:00', '20:00'], times_printed: false, days: 0, pack: 30 };

test('gives back what is on the photo', async t => {
  const { given, post } = await serve(t, medicineRoute, json({ medicines: [medicine] }));
  const res = await post({ image, language: 'ar' });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { medicines: [medicine] });
  assert.deepEqual((given[0].contents as { parts: object[] }[])[0].parts[0], { inlineData: { data: image, mimeType: 'image/jpeg' } });
  assert.match(String(given[0].config!.systemInstruction), /Arabic/);
  const schema = given[0].config!.responseSchema as { properties: { medicines: { items: { required: string[]; properties: object } } } };
  assert.ok(schema.properties.medicines.items.required.includes('pack'));
  assert.ok('pack' in schema.properties.medicines.items.properties);
});

test('a photo without a medicine is an answer too', async t => {
  const { given, post } = await serve(t, medicineRoute, json({ medicines: [] }));
  assert.deepEqual(await (await post({ image })).json(), { medicines: [] });
  assert.equal(given.length, 1);
});

test('tries once more when the answer is not a list of medicines, then says so', async t => {
  t.mock.method(console, 'error', () => {});
  const { given, post } = await serve(t, medicineRoute, json({ medicines: 'none' }), json(null));
  const res = await post({ image });
  assert.equal(res.status, 502);
  assert.equal(given.length, 2);
});

for (const [what, wrong] of Object.entries({
  'nothing': {},
  'something that is not a photo': { image: 'https://example.com/photo.jpg' },
  'a photo that is too large': { image: 'A'.repeat(4_000_004) },
})) {
  test(`refuses ${what}`, async t => {
    const { given, post } = await serve(t, medicineRoute, json({ medicines: [] }));
    assert.equal((await post(wrong)).status, 400);
    assert.equal(given.length, 0);
  });
}
