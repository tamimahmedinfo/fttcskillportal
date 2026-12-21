import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPushNotificationPayload,
  getMailDestinationUrlForUserKind,
  isSafePushEndpoint,
  sanitizePushPrefs,
  sanitizePushSubscriptionPayload,
  sanitizeRelativeAppUrl,
} from './webPush.ts';

test('isSafePushEndpoint permits HTTPS push services and blocks SSRF/unsafe targets', () => {
  assert.equal(isSafePushEndpoint('https://fcm.googleapis.com/fcm/send/abc123'), true);
  assert.equal(isSafePushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/xyz'), true);

  assert.equal(isSafePushEndpoint('http://fcm.googleapis.com/fcm/send/abc123'), false);
  assert.equal(isSafePushEndpoint('https://localhost:3000/push'), false);
  assert.equal(isSafePushEndpoint('https://127.0.0.1/push'), false);
  assert.equal(isSafePushEndpoint('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePushEndpoint('https://192.168.1.10/push'), false);
  assert.equal(isSafePushEndpoint('https://10.0.0.1/push'), false);
  assert.equal(isSafePushEndpoint('https://172.16.0.5/push'), false);
  assert.equal(isSafePushEndpoint('https://user:pass@fcm.googleapis.com/push'), false);
  assert.equal(isSafePushEndpoint('javascript:alert(1)'), false);
});

test('sanitizePushSubscriptionPayload validates endpoint, keys, and default preferences', () => {
  const valid = sanitizePushSubscriptionPayload({
    endpoint: 'https://fcm.googleapis.com/fcm/send/sample-endpoint-123',
    keys: {
      p256dh: 'BOg5h8p8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8h8',
      auth: 'k3j4k5l6m7n8o9p0',
    },
    prefs: { internalMail: false },
  });
  assert.ok(valid);
  assert.deepEqual(valid?.prefs, { internalMail: false, admissionStatus: true });

  assert.equal(
    sanitizePushSubscriptionPayload({
      endpoint: 'https://127.0.0.1/bad',
      keys: { p256dh: 'BOg5h8p8h8h8h8h8h8h8h8h8h8h8h8h8h8h8', auth: 'k3j4k5l6m7n8' },
    }),
    null
  );
  assert.equal(
    sanitizePushSubscriptionPayload({
      endpoint: 'https://fcm.googleapis.com/fcm/send/sample',
      keys: { p256dh: 'short', auth: 'short' },
    }),
    null
  );
});

test('sanitizeRelativeAppUrl and payload builder keep URLs same-origin and bounded', () => {
  assert.equal(sanitizeRelativeAppUrl('/profile?tab=mail'), '/profile?tab=mail');
  assert.equal(sanitizeRelativeAppUrl('https://evil.example/phish'), '/');
  assert.equal(sanitizeRelativeAppUrl('//evil.example/phish'), '/');
  assert.equal(sanitizeRelativeAppUrl('/admin\r\nSet-Cookie: bad'), '/');

  const payload = buildPushNotificationPayload({
    title: 'নতুন মেইল'.repeat(30),
    body: 'বার্তার বিবরণ'.repeat(40),
    url: 'https://evil.example',
    tag: 'mail-1',
    category: 'internalMail',
    timestamp: 1700000000000,
  });
  assert.equal(payload.url, '/');
  assert.ok(payload.title.length <= 120);
  assert.ok(payload.body.length <= 280);
  assert.equal(getMailDestinationUrlForUserKind('admin'), '/admin');
  assert.equal(getMailDestinationUrlForUserKind('trainer'), '/trainer');
  assert.equal(getMailDestinationUrlForUserKind('student'), '/profile?tab=mail');
  assert.deepEqual(sanitizePushPrefs({ internalMail: true, admissionStatus: false }), {
    internalMail: true,
    admissionStatus: false,
  });
});
