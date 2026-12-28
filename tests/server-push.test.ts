import assert from 'node:assert/strict';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { test, TestContext } from 'node:test';
import express from 'express';
import webpush from 'web-push';
import { pushKeys, pushRoutes } from '../server/push';

/** An address like the ones browsers give out */
function phone(endpoint = 'https://fcm.googleapis.com/fcm/send/abc') {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return { endpoint, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') } };
}

async function server(t: TestContext, secret: string | undefined, answer: (endpoint: string) => number = () => 201) {
  const sent: { endpoint: string; payload: any; options: any }[] = [];
  const send = async (subscription: { endpoint: string }, payload: string, options: object) => {
    sent.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload), options });
    const statusCode = answer(subscription.endpoint);
    if (statusCode > 299) throw Object.assign(new Error('refused'), { statusCode });
    return { statusCode };
  };
  const listening = express().use(express.json(), pushRoutes(secret, send as never)).listen(0);
  t.after(() => listening.close());
  const post = async (path: string, body: unknown = {}) => {
    const res = await fetch(`http://127.0.0.1:${(listening.address() as AddressInfo).port}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  return { sent, post };
}

test('the keys come from the server’s secret, so they stay the same and nobody has to set them up', () => {
  assert.deepEqual(pushKeys('a secret'), pushKeys('a secret'));
  assert.notEqual(pushKeys('a secret').publicKey, pushKeys('another secret').publicKey);
  assert.ok(!JSON.stringify(pushKeys('a secret')).includes('a secret'));
});

test('the two keys belong together: phones accept what is signed with them', () => {
  const { publicKey, privateKey } = pushKeys('a secret');
  const { headers } = webpush.generateRequestDetails(phone(), 'hi', { vapidDetails: { subject: 'https://example.com', publicKey, privateKey } });
  const [, jwt, key] = /^vapid t=(.+), k=(.+)$/.exec(String(headers.Authorization))!;
  assert.equal(key, publicKey);
  const [head, body, signature] = jwt.split('.'), point = Buffer.from(publicKey, 'base64url');
  const jwk = { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') };
  assert.ok(verify('sha256', Buffer.from(`${head}.${body}`), { key: createPublicKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
});

test('tells the page which key phones have to use', async t => {
  const { post } = await server(t, 'a secret');
  assert.deepEqual(await post('/key'), { status: 200, body: { key: pushKeys('a secret').publicKey } });
});

test('sends a call for help to every phone, and says which ones it got through to', async t => {
  t.mock.method(console, 'error', () => {});
  const { sent, post } = await server(t, 'a secret', endpoint => (endpoint.endsWith('gone') ? 410 : 201));
  const message = { title: 'Fatima asked for help', body: 'Tap to answer.' };
  const { status, body } = await post('/send', { tag: 'alert-1', urgent: true, to: [
    { ...phone('https://fcm.googleapis.com/fcm/send/one'), ...message },
    { ...phone('https://web.push.apple.com/gone'), ...message },
    { ...phone('https://updates.push.services.mozilla.com/wpush/v2/two'), title: 'طلبت فاطمة المساعدة', body: 'الرد من داخل أثير.' },
  ] });
  assert.deepEqual([status, body], [200, { reached: [true, false, true] }]);
  assert.deepEqual(sent[0].payload, { ...message, tag: 'alert-1', urgent: true });
  assert.equal(sent[2].payload.title, 'طلبت فاطمة المساعدة');
  assert.equal(sent[0].options.urgency, 'high');
  assert.equal(sent[0].options.TTL, 3600, 'a call for help from yesterday would only frighten people');
});

test('only sends to the push services of browsers, never to other addresses', async t => {
  const { sent, post } = await server(t, 'a secret');
  const to = ['http://fcm.googleapis.com/x', 'https://example.com/x', 'https://fcm.googleapis.com.example.com/x', 'https://127.0.0.1/x', 'https://evilpush.apple.com/x', 'not an address', '']
    .map(endpoint => ({ ...phone(endpoint), title: 'Hello', body: 'You' }));
  assert.deepEqual((await post('/send', { tag: 'chat', to })).body, { reached: to.map(() => false) });
  assert.deepEqual(sent, []);
  await post('/send', { tag: 'chat', to: ['https://web.push.apple.com/x', 'https://wns2-par02p.notify.windows.com/x'].map(endpoint => ({ ...phone(endpoint), title: 'Hello', body: 'You' })) });
  assert.equal(sent.length, 2);
});

test('one broken address does not stop the others', async t => {
  t.mock.method(console, 'error', () => {});
  const { sent, post } = await server(t, 'a secret');
  const good = { ...phone(), title: 'Hello', body: 'You' };
  assert.deepEqual((await post('/send', { tag: 'chat', to: [null, 'x', {}, { ...good, keys: null }, { ...good, title: 7 }, good] })).body, { reached: [false, false, false, false, false, true] });
  assert.equal(sent.length, 1);
});

test('shortens what is too long for a notification', async t => {
  const { sent, post } = await server(t, 'a secret');
  await post('/send', { tag: 'chat', to: [{ ...phone(), title: 'S'.repeat(500), body: 'أ'.repeat(2000) }] });
  assert.ok(sent[0].payload.title.length <= 120);
  assert.ok(sent[0].payload.body.length <= 300 && sent[0].payload.body.endsWith('…'));
});

for (const [what, body] of Object.entries({
  'nobody': { tag: 'chat', to: [] },
  'no list': { tag: 'chat' },
  'far too many phones': { tag: 'chat', to: Array.from({ length: 101 }, () => ({})) },
  'no tag': { to: [{}] },
})) {
  test(`refuses a message for ${what}`, async t => {
    assert.equal((await (await server(t, 'a secret')).post('/send', body)).status, 400);
  });
}

test('says so when the server has no secret', async t => {
  const { post } = await server(t, undefined);
  assert.equal((await post('/key')).status, 503);
  assert.equal((await post('/send', { tag: 'chat', to: [phone()] })).status, 503);
});
