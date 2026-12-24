'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  buildPaymentConfig, createDefaultSettings, getAdminRuntimeSettings, getPublicSiteSettings,
  getPaystackMode, isSafePublicImageUrl, normalizeGroup, sanitizeAdminSettings,
  saveRuntimeSettings, validatePaystackTransition, validateSiteContentPatch,
} = require('../runtime-settings');

const dummyKeys = { paystackPublicKey: 'pk_test_dummy123', paystackSecretKey: 'sk_test_dummy123' };
const paymentSettings = (keys = {}) => { const settings = createDefaultSettings(); return { ...settings, payments: { ...settings.payments, paystackPublicKey: '', paystackSecretKey: '', ...keys } }; };
function mockClient(settings) {
  const rows = new Map(Object.entries(settings));
  const writes = [];
  return {
    writes, rows,
    async query(sql, params) {
      if (sql.includes('SELECT setting_key, setting_value')) return { rows: [...rows].map(([setting_key, setting_value]) => ({ setting_key, setting_value })) };
      if (sql.includes('INSERT INTO site_settings')) {
        const [key, json] = params;
        rows.set(key, JSON.parse(json)); writes.push(key); return { rowCount: 1 };
      }
      throw new Error('Unexpected mock query');
    },
  };
}

test('CMS copy, logo and images have backward-compatible defaults and preserve unrelated values', async () => {
  const settings = paymentSettings(dummyKeys);
  const original = normalizeGroup('storefront', { heroHeadlines: ['Keep this heading'], aboutHeading: 'Existing about heading' }, settings.storefront);
  const next = normalizeGroup('storefront', { heroSubtitle: 'New hero introduction' }, original);
  assert.equal(next.heroSubtitle, 'New hero introduction');
  assert.equal(next.aboutHeading, 'Existing about heading');
  assert.deepEqual(next.heroHeadlines, ['Keep this heading']);
  assert.equal(next.heroImageUrl, '');
  const client = mockClient(settings);
  await saveRuntimeSettings({ storefront: { contactHeading: 'Speak to us', heroImageUrl: '/images/campaign.webp' }, brand: { brandLogoUrl: 'https://example.test/logo.png' } }, 1, client);
  assert.deepEqual(client.writes, ['brand','storefront']);
  const publicSettings = await getPublicSiteSettings(client);
  assert.equal(publicSettings.contactHeading, 'Speak to us');
  assert.equal(publicSettings.heroImageUrl, '/images/campaign.webp');
  assert.equal(publicSettings.brandLogoUrl, 'https://example.test/logo.png');
  assert.ok(!JSON.stringify(publicSettings).includes(dummyKeys.paystackSecretKey));
  assert.equal(client.rows.get('payments').paystackSecretKey, dummyKeys.paystackSecretKey);
});

test('CMS rejects active media URLs, traversal, malformed content and empty public labels', () => {
  for (const value of ['javascript:alert(1)', 'data:image/svg+xml,x', '//example.test/logo.png', '/images/../secret', 'https://user:pass@example.test/logo.png', 'http://example.test/logo.png']) {
    assert.equal(isSafePublicImageUrl(value), false);
    assert.ok(validateSiteContentPatch({ brand: { brandLogoUrl: value } }));
  }
  for (const value of ['', '/images/hero.webp', '/uploads/product-images/hero.png','https://example.test/media.webp']) assert.equal(isSafePublicImageUrl(value), true);
  assert.equal(validateSiteContentPatch({ storefront: { heroSubtitle: 'New copy' } }), null);
  assert.ok(validateSiteContentPatch({ storefront: { heroSubtitle: '' } }));
  assert.ok(validateSiteContentPatch({ storefront: { heroHeadlines: [] } }));
});

test('test-mode payment config detects matching keys and masks owner secret fields', async () => {
  const testSettings = paymentSettings(dummyKeys);
  assert.equal(getPaystackMode(testSettings), 'test');
  const config = buildPaymentConfig(testSettings);
  assert.equal(config.paystack.mode, 'test');
  assert.equal(config.paystack.enabled, true);
  assert.equal(config.paystack.publicKey, dummyKeys.paystackPublicKey);
  assert.ok(!JSON.stringify(config).includes(dummyKeys.paystackSecretKey));
  const masked = sanitizeAdminSettings(testSettings);
  assert.equal(masked.payments.paystackSecretKey, '');
  assert.equal(masked.payments.paystackSecretKeyConfigured, true);
  assert.equal(masked.payments.paystackMode, 'test');
  assert.equal((await getAdminRuntimeSettings(mockClient(testSettings))).payments.paystackSecretKey, '');
  const liveSettings = paymentSettings({ paystackPublicKey:'pk_live_dummy123',paystackSecretKey:'sk_live_dummy123' });
  assert.equal(getPaystackMode(liveSettings), 'live');
  assert.equal(getPaystackMode(paymentSettings({ ...dummyKeys, paystackSecretKey:'sk_live_dummy123' })), 'disabled');
  assert.equal(buildPaymentConfig(paymentSettings({ paystackPublicKey:'pk_test_dummy123' })).paystack.enabled, false);
  assert.ok(validatePaystackTransition(paymentSettings(), liveSettings));
  assert.equal(validatePaystackTransition(liveSettings, liveSettings), null);
});

test('invalid or mismatched new key pairs never write settings, test-only saves and explicit disable work', async () => {
  const client = mockClient(paymentSettings());
  await assert.rejects(saveRuntimeSettings({ payments: { paystackPublicKey:'pk_test_dummy123', paystackSecretKey:'sk_live_dummy123' } },1,client), { status:400 });
  assert.deepEqual(client.writes, []);
  await assert.rejects(saveRuntimeSettings({ payments: { paystackPublicKey:'pk_live_dummy123', paystackSecretKey:'sk_live_dummy123' } },1,client), { status:400 });
  assert.deepEqual(client.writes, []);
  await saveRuntimeSettings({ payments: dummyKeys },1,client);
  await saveRuntimeSettings({ payments: { currency:'NGN' } },1,client);
  assert.equal(client.rows.get('payments').paystackSecretKey, dummyKeys.paystackSecretKey);
  await saveRuntimeSettings({ payments: { paystackPublicKey:'',paystackSecretKey:'' } },1,client);
  assert.equal(getPaystackMode({ payments:client.rows.get('payments') }), 'disabled');
});
