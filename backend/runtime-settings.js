require('dotenv').config();

const db = require('./db');
const { encryptMailKey, validResendKey, validSenderAddress, getResendKey, resolveEmailMode } = require('./mail-credentials');

const DEFAULT_PORT = Number(process.env.PORT || 5000);
const MIN_FEATURED_VIDEO_COUNT = 2;
const MAX_FEATURED_VIDEO_COUNT = 5;
const STOREFRONT_CONTENT_DEFAULTS = {
  heroEyebrow: "THE ASTERIA COLLECTION",
  heroSubtitle: "Watches, jewelry and accessories that complement the way you dress, every day.",
  heroCtaText: "Explore collections",
  collectionsHeading: "Find your next piece.",
  serviceBarText: "Watches, jewelry & accessories",
  aboutEyebrow: "THE HOUSE OF ASTERIA",
  aboutHeading: "The house of Asteria.",
  aboutBody: "Asteria brings watches, jewelry, rings, bangles and eyewear together in one online collection. Discover pieces by category and keep your favourites in your personal account.",
  aboutSectionHeading: "Explore Asteria",
  aboutSectionBody: "Explore each collection and view product details. Published items show current pricing and availability. Illustrative preview items are identified separately.",
  contactHeading: "Contact client care.",
  contactBody: "Ask about a piece, get help with an order, or contact the store with a question.",
  footerDescription: "An online destination for watches, jewelry and accessories.",
};
const STOREFRONT_CONTENT_LIMITS = {
  heroEyebrow: 60,
  heroSubtitle: 260,
  heroCtaText: 50,
  collectionsHeading: 100,
  serviceBarText: 120,
  aboutEyebrow: 60,
  aboutHeading: 100,
  aboutBody: 1600,
  aboutSectionHeading: 100,
  aboutSectionBody: 1600,
  contactHeading: 100,
  contactBody: 1000,
  footerDescription: 500,
};
const PUBLIC_IMAGE_FIELDS = {
  brand: ['brandLogoUrl'],
  storefront: ['heroImageUrl', 'aboutImageUrl'],
};

// Website media may be an existing bundled image or a secure public image URL.
// Never accept active schemes, protocol-relative paths or credentials in URLs.
const isSafePublicImageUrl = (value) => {
  if (typeof value !== 'string' || value.length > 1000 || /[\x00-\x1F\x7F\\]/.test(value)) return false;
  const imageUrl = value.trim();
  if (!imageUrl) return true;
  if (/^\/(?:images|uploads\/product-images)\/[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(imageUrl)) {
    return !imageUrl.split('/').some(segment => segment === '..' || segment === '.');
  }
  try {
    const url = new URL(imageUrl);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
};


const parseBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (value === undefined || value === null || value === '') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase());
};

const normalizeText = (value, maxLength = 255, fallback = '') => {
  const normalized = String(value ?? fallback).trim();
  return normalized.slice(0, maxLength);
};

const normalizeOptionalText = (value, maxLength = 255) => {
  const normalized = String(value ?? '').trim();
  return normalized ? normalized.slice(0, maxLength) : '';
};

const normalizePort = (value, fallback = 587) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
};

const hasOwn = (input, key) =>
  Boolean(input) && Object.prototype.hasOwnProperty.call(input, key);

const pickOptionalText = (input, key, maxLength, fallback = '') =>
  hasOwn(input, key) ? normalizeOptionalText(input[key], maxLength) : fallback;

const pickText = (input, key, maxLength, fallback = '') =>
  hasOwn(input, key) ? normalizeText(input[key], maxLength, fallback) : fallback;

const pickPublicImage = (input, key, fallback = '') => {
  if (!hasOwn(input, key)) return fallback;
  return isSafePublicImageUrl(input[key]) ? input[key].trim() : fallback;
};

const validateSiteContentPatch = (payload = {}) => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return 'Settings must be an object.';
  for (const [group, keys] of Object.entries(PUBLIC_IMAGE_FIELDS)) {
    if (!hasOwn(payload, group)) continue;
    const patch = payload[group];
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return 'Settings groups must be objects.';
    for (const key of keys) {
      if (hasOwn(patch, key) && !isSafePublicImageUrl(patch[key])) {
        return 'Image URLs must be secure HTTPS links or valid bundled/uploaded image paths (or blank for the default image).';
      }
    }
  }
  const storefront = payload.storefront;
  if (storefront && typeof storefront === 'object') {
    for (const [key, maxLength] of Object.entries(STOREFRONT_CONTENT_LIMITS)) {
      if (!hasOwn(storefront, key)) continue;
      const value = storefront[key];
      if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
        return key + ' must contain 1 to ' + maxLength + ' characters.';
      }
    }
    if (hasOwn(storefront, 'heroHeadlines') &&
        (!Array.isArray(storefront.heroHeadlines) || !storefront.heroHeadlines.length ||
         storefront.heroHeadlines.length > 4 ||
         storefront.heroHeadlines.some(value => typeof value !== 'string' || !value.trim() || value.trim().length > 140))) {
      return 'Enter a homepage heading of 1 to 140 characters.';
    }
  }
  if (payload.brand && hasOwn(payload.brand, 'storeName') &&
      (typeof payload.brand.storeName !== 'string' || !payload.brand.storeName.trim() || payload.brand.storeName.trim().length > 120)) {
    return 'Enter a store name of 1 to 120 characters.';
  }
  return null;
};

const pickPort = (input, key, fallback = 587) =>
  hasOwn(input, key) ? normalizePort(input[key], fallback) : fallback;

const pickBoolean = (input, key, fallback = false) =>
  hasOwn(input, key) ? parseBoolean(input[key], fallback) : fallback;

const normalizeHeadlines = (value, fallback) => {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const headlines = value
    .map((item) => normalizeOptionalText(item, 140))
    .filter(Boolean)
    .slice(0, 4);

  return headlines.length > 0 ? headlines : fallback;
};

const normalizeFeaturedVideos = (value, fallback = []) => {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const videos = value
    .map((item, index) => {
      if (typeof item === 'string') {
        const videoUrl = normalizeOptionalText(item, 255);

        if (!videoUrl) {
          return null;
        }

        return {
          title: `Featured film ${index + 1}`,
          videoUrl,
        };
      }

      if (!item || typeof item !== 'object') {
        return null;
      }

      const videoUrl = normalizeOptionalText(item.videoUrl || item.url, 255);

      if (!videoUrl) {
        return null;
      }

      return {
        title: normalizeText(item.title, 80, `Featured film ${index + 1}`),
        videoUrl,
      };
    })
    .filter(Boolean)
    .slice(0, MAX_FEATURED_VIDEO_COUNT);

  if (
    videos.length !== 0 &&
    (videos.length < MIN_FEATURED_VIDEO_COUNT || videos.length > MAX_FEATURED_VIDEO_COUNT)
  ) {
    return fallback;
  }

  return videos;
};

const createDefaultSettings = () => ({
  brand: {
    storeName: normalizeText(process.env.STORE_NAME, 120, 'Asteria Luxury House'),
    supportEmail: normalizeOptionalText(
      process.env.STORE_SUPPORT_EMAIL || process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER,
      255,
    ),
    supportPhone: normalizeOptionalText(process.env.STORE_SUPPORT_PHONE, 40),
    brandLogoUrl: '',
    whatsappNumber: normalizeOptionalText(process.env.WHATSAPP_NUMBER, 32),
  },
  storefront: {
    ...STOREFRONT_CONTENT_DEFAULTS,
    heroImageUrl: '',
    aboutImageUrl: '',
    featuredVideos: [],
    heroHeadlines: [
      'What would you love to collect today?',
      'Discover signature watches, rings, and rare jewelry.',
      'Curated luxury pieces, delivered with a smoother experience.',
    ],
  },
  payments: {
    bankAccountName: normalizeOptionalText(process.env.BANK_ACCOUNT_NAME, 160),
    bankAccountNumber: normalizeOptionalText(process.env.BANK_ACCOUNT_NUMBER, 80),
    bankInstructions: normalizeText(
      process.env.BANK_TRANSFER_INSTRUCTIONS,
      600,
      'Transfer the exact order total, then upload a clear proof of payment for review.',
    ),
    bankName: normalizeOptionalText(process.env.BANK_NAME, 120),
    bankTransferEnabled: parseBoolean(process.env.BANK_TRANSFER_ENABLED, true),
    currency: normalizeText(
      process.env.STORE_CURRENCY || process.env.PAYSTACK_CURRENCY,
      10,
      'NGN',
    ).toUpperCase(),
    locale: normalizeText(process.env.STORE_LOCALE, 20, 'en-NG'),
    paystackPublicKey: normalizeOptionalText(process.env.PAYSTACK_PUBLIC_KEY, 255),
    paystackSecretKey: normalizeOptionalText(process.env.PAYSTACK_SECRET_KEY, 255),
  },
  email: {
    appBaseUrl: normalizeText(
      process.env.APP_BASE_URL || process.env.FRONTEND_URL,
      255,
      `http://localhost:${DEFAULT_PORT}`,
    ),
    emailProvider: 'auto',
    resendFromEmail: normalizeOptionalText(process.env.RESEND_FROM_EMAIL, 255),
    resendApiKeyEncrypted: '',
    requireEmailVerification: parseBoolean(process.env.EMAIL_VERIFICATION_REQUIRED, true),
    smtpFromEmail: normalizeOptionalText(process.env.SMTP_FROM_EMAIL, 255),
    smtpHost: normalizeOptionalText(process.env.SMTP_HOST, 255),
    smtpPass: normalizeOptionalText(process.env.SMTP_PASS, 255),
    smtpPort: normalizePort(process.env.SMTP_PORT, 587),
    smtpSecure: parseBoolean(process.env.SMTP_SECURE, false),
    smtpUser: normalizeOptionalText(process.env.SMTP_USER, 255),
    supportEmail: normalizeOptionalText(
      process.env.STORE_SUPPORT_EMAIL || process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER,
      255,
    ),
  },
});

const normalizeGroup = (key, input = {}, defaults = createDefaultSettings()[key]) => {
  switch (key) {
    case 'brand':
      return {
        storeName: pickText(input, 'storeName', 120, defaults.storeName),
        brandLogoUrl: pickPublicImage(input, 'brandLogoUrl', defaults.brandLogoUrl),
        supportEmail: pickOptionalText(input, 'supportEmail', 255, defaults.supportEmail),
        supportPhone: pickOptionalText(input, 'supportPhone', 40, defaults.supportPhone),
        whatsappNumber: pickOptionalText(input, 'whatsappNumber', 32, defaults.whatsappNumber),
      };
    case 'storefront':
      return {
        ...Object.fromEntries(Object.entries(STOREFRONT_CONTENT_LIMITS).map(([field, maxLength]) => [field, pickText(input, field, maxLength, defaults[field]) || STOREFRONT_CONTENT_DEFAULTS[field]])),
        heroImageUrl: pickPublicImage(input, 'heroImageUrl', defaults.heroImageUrl),
        aboutImageUrl: pickPublicImage(input, 'aboutImageUrl', defaults.aboutImageUrl),
        featuredVideos: normalizeFeaturedVideos(input.featuredVideos, defaults.featuredVideos),
        heroHeadlines: normalizeHeadlines(input.heroHeadlines, defaults.heroHeadlines),
      };
    case 'payments':
      return {
        bankAccountName: pickOptionalText(input, 'bankAccountName', 160, defaults.bankAccountName),
        bankAccountNumber:
          pickOptionalText(input, 'bankAccountNumber', 80, defaults.bankAccountNumber),
        bankInstructions: pickText(input, 'bankInstructions', 600, defaults.bankInstructions),
        bankName: pickOptionalText(input, 'bankName', 120, defaults.bankName),
        bankTransferEnabled: pickBoolean(input, 'bankTransferEnabled', defaults.bankTransferEnabled),
        currency: pickText(input, 'currency', 10, defaults.currency).toUpperCase(),
        locale: pickText(input, 'locale', 20, defaults.locale),
        paystackPublicKey:
          pickOptionalText(input, 'paystackPublicKey', 255, defaults.paystackPublicKey),
        paystackSecretKey:
          pickOptionalText(input, 'paystackSecretKey', 255, defaults.paystackSecretKey),
      };
    case 'email':
      return {
        appBaseUrl: pickText(input, 'appBaseUrl', 255, defaults.appBaseUrl),
        emailProvider: ['auto','resend','smtp','disabled'].includes(input.emailProvider) ? input.emailProvider : defaults.emailProvider,
        resendFromEmail: pickOptionalText(input, 'resendFromEmail', 255, defaults.resendFromEmail),
        resendApiKeyEncrypted: pickOptionalText(input, 'resendApiKeyEncrypted', 1000, defaults.resendApiKeyEncrypted),
        requireEmailVerification: pickBoolean(
          input,
          'requireEmailVerification',
          defaults.requireEmailVerification,
        ),
        smtpFromEmail: pickOptionalText(input, 'smtpFromEmail', 255, defaults.smtpFromEmail),
        smtpHost: pickOptionalText(input, 'smtpHost', 255, defaults.smtpHost),
        smtpPass: pickOptionalText(input, 'smtpPass', 255, defaults.smtpPass),
        smtpPort: pickPort(input, 'smtpPort', defaults.smtpPort),
        smtpSecure: pickBoolean(input, 'smtpSecure', defaults.smtpSecure),
        smtpUser: pickOptionalText(input, 'smtpUser', 255, defaults.smtpUser),
        supportEmail: pickOptionalText(input, 'supportEmail', 255, defaults.supportEmail),
      };
    default:
      return defaults;
  }
};

const getRuntimeSettings = async (client = db) => {
  const defaults = createDefaultSettings();
  const result = await client.query(`
    SELECT setting_key, setting_value
    FROM site_settings
    ORDER BY setting_key ASC;
  `);

  const settings = { ...defaults };

  result.rows.forEach((row) => {
    const key = String(row.setting_key || '').trim();

    if (!settings[key]) {
      return;
    }

    settings[key] = normalizeGroup(key, row.setting_value || {}, settings[key]);
  });

  return settings;
};

const getPaystackMode = (settings) => {
  const publicKey = settings?.payments?.paystackPublicKey || '';
  const secretKey = settings?.payments?.paystackSecretKey || '';
  if (/^pk_test_[A-Za-z0-9]+$/.test(publicKey) && /^sk_test_[A-Za-z0-9]+$/.test(secretKey)) return 'test';
  if (/^pk_live_[A-Za-z0-9]+$/.test(publicKey) && /^sk_live_[A-Za-z0-9]+$/.test(secretKey)) return 'live';
  return 'disabled';
};

const sanitizeAdminSettings = (settings) => ({
  ...settings,
  email: {
    ...Object.fromEntries(Object.entries(settings.email).filter(([key]) => !['resendApiKeyEncrypted', 'smtpPass'].includes(key))),
    resendApiKeyConfigured: validResendKey(getResendKey(settings)),
    smtpPassConfigured: Boolean(settings.email.smtpPass),
    emailMode: resolveEmailMode(settings),
  },
  payments: {
    ...settings.payments,
    paystackSecretKey: '',
    paystackSecretKeyConfigured: Boolean(settings.payments.paystackSecretKey),
    paystackMode: getPaystackMode(settings),
  },
});

const getAdminRuntimeSettings = async (client = db) => sanitizeAdminSettings(await getRuntimeSettings(client));

const validatePaystackTransition = (currentSettings, nextSettings) => {
  const previous = currentSettings.payments;
  const next = nextSettings.payments;
  if (previous.paystackPublicKey === next.paystackPublicKey && previous.paystackSecretKey === next.paystackSecretKey) return null;
  if (!next.paystackPublicKey && !next.paystackSecretKey) return null;
  if (getPaystackMode(nextSettings) === 'test') return null;
  return 'Paystack test mode requires matching pk_test_ and sk_test_ credentials. Live keys are not permitted for this test-only setup. To disable Paystack, clear both keys.';
};

const saveRuntimeSettings = async (partialSettings = {}, adminId = null, client = db) => {
  const currentSettings = await getRuntimeSettings(client);
  const nextSettings = { ...currentSettings };
  const knownKeys = ['brand', 'storefront', 'payments', 'email'];

  for (const key of knownKeys) {
    if (partialSettings[key] && typeof partialSettings[key] === 'object' && !Array.isArray(partialSettings[key])) {
      const patch = { ...partialSettings[key] };
      if (key === 'email') {
        // Ciphertext never crosses the admin API. Only owner-supplied new keys can replace it.
        delete patch.resendApiKeyEncrypted;
        if (hasOwn(patch, 'emailProvider') && !['auto','resend','smtp','disabled'].includes(patch.emailProvider)) {
          throw Object.assign(new Error('Choose a supported email provider.'), { status: 400 });
        }
        if (hasOwn(patch, 'resendApiKey') && patch.resendApiKey !== '') {
          if (typeof patch.resendApiKey !== 'string' || !validResendKey(patch.resendApiKey.trim())) {
            throw Object.assign(new Error('Enter a valid Resend sending API key.'), { status: 400 });
          }
          patch.resendApiKeyEncrypted = encryptMailKey(patch.resendApiKey.trim());
        }
        if (patch.clearResendKey === true) patch.resendApiKeyEncrypted = '';
        if (patch.smtpPass === '') delete patch.smtpPass;
        if (patch.clearSmtpPassword === true) patch.smtpPass = '';
        if (hasOwn(patch, 'appBaseUrl') && process.env.NODE_ENV === 'production') {
          let siteUrl;
          try { siteUrl = new URL(patch.appBaseUrl); } catch { /* handled below */ }
          const allowedOrigins = String(process.env.FRONTEND_URL || '').split(',').map(value => { try { return new URL(value.trim()).origin; } catch { return ''; } }).filter(Boolean);
          if (!siteUrl || siteUrl.protocol !== 'https:' || siteUrl.username || siteUrl.password || siteUrl.pathname !== '/' || siteUrl.search || siteUrl.hash || (allowedOrigins.length && !allowedOrigins.includes(siteUrl.origin))) {
            throw Object.assign(new Error('Use the configured HTTPS storefront URL for secure account and tracking links.'), { status: 400 });
          }
          patch.appBaseUrl = siteUrl.origin;
        }
        if (patch.resendFromEmail && !validSenderAddress(String(patch.resendFromEmail).trim())) {
          throw Object.assign(new Error('Enter a verified sender email address, without a display name.'), { status: 400 });
        }
      }
      nextSettings[key] = normalizeGroup(key, patch, currentSettings[key]);
    }
  }

  if (partialSettings.email && nextSettings.email.requireEmailVerification &&
      !['resend','smtp'].includes(resolveEmailMode(nextSettings)) &&
      (!currentSettings.email.requireEmailVerification || ['resend','smtp'].includes(resolveEmailMode(currentSettings))) &&
      process.env.NODE_ENV === 'production') {
    throw Object.assign(new Error('Connect and test email delivery before requiring new customers to verify their email.'), { status: 400 });
  }
  const paymentError = validatePaystackTransition(currentSettings, nextSettings);
  if (paymentError) {
    const error = new Error(paymentError);
    error.status = 400;
    throw error;
  }

  for (const key of knownKeys) {
    if (!partialSettings[key] || typeof partialSettings[key] !== 'object' || Array.isArray(partialSettings[key])) continue;
    await client.query(
      `
        INSERT INTO site_settings (setting_key, setting_value, updated_by_admin_id, updated_at)
        VALUES ($1, $2::jsonb, $3, CURRENT_TIMESTAMP)
        ON CONFLICT (setting_key)
        DO UPDATE
        SET
          setting_value = EXCLUDED.setting_value,
          updated_by_admin_id = EXCLUDED.updated_by_admin_id,
          updated_at = CURRENT_TIMESTAMP;
      `,
      [key, JSON.stringify(nextSettings[key]), adminId],
    );
  }

  return nextSettings;
};

const isPaystackEnabled = (settings) => getPaystackMode(settings) !== 'disabled';

const isBankTransferEnabled = (settings) =>
  Boolean(
    settings?.payments?.bankTransferEnabled &&
      settings?.payments?.bankName &&
      settings?.payments?.bankAccountName &&
      settings?.payments?.bankAccountNumber,
  );

const buildPaymentConfig = (settings) => ({
  bankTransfer: {
    accountName: settings.payments.bankAccountName,
    accountNumber: settings.payments.bankAccountNumber,
    bankName: settings.payments.bankName,
    enabled: isBankTransferEnabled(settings),
    instructions: settings.payments.bankInstructions,
    maxProofSizeMb: 5,
    proofTypes: ['image/jpeg', 'image/png', 'application/pdf'],
  },
  currency: settings.payments.currency,
  locale: settings.payments.locale,
  paystack: {
    enabled: isPaystackEnabled(settings),
    mode: getPaystackMode(settings),
    publicKey: isPaystackEnabled(settings) ? settings.payments.paystackPublicKey : null,
  },
});

const getPublicSiteSettings = async (client = db) => {
  const settings = await getRuntimeSettings(client);

  return {
    emailVerificationEnabled: Boolean(settings.email.requireEmailVerification),
    featuredVideos: settings.storefront.featuredVideos,
    heroHeadlines: settings.storefront.heroHeadlines,
    ...Object.fromEntries(Object.keys(STOREFRONT_CONTENT_LIMITS).map(field => [field, settings.storefront[field]])),
    heroImageUrl: settings.storefront.heroImageUrl,
    aboutImageUrl: settings.storefront.aboutImageUrl,
    brandLogoUrl: settings.brand.brandLogoUrl,
    storeName: settings.brand.storeName,
    supportEmail: settings.brand.supportEmail || settings.email.supportEmail,
    supportPhone: settings.brand.supportPhone,
    whatsappNumber: settings.brand.whatsappNumber,
  };
};

module.exports = {
  buildPaymentConfig,
  createDefaultSettings,
  getPublicSiteSettings,
  getRuntimeSettings,
  getAdminRuntimeSettings,
  getPaystackMode,
  sanitizeAdminSettings,
  validatePaystackTransition,
  isBankTransferEnabled,
  isPaystackEnabled,
  MAX_FEATURED_VIDEO_COUNT,
  MIN_FEATURED_VIDEO_COUNT,
  normalizeFeaturedVideos,
  normalizeGroup,
  isSafePublicImageUrl,
  validateSiteContentPatch,
  saveRuntimeSettings,
};
