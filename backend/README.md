# Backend

This folder contains the Express and PostgreSQL API for `Asteria Luxury Store`.

## Main Files

- `server.js`: API routes, auth, payments, admin tools, static serving
- `schema.js`: schema creation and seed helpers
- `seed.js`: local catalog seed runner
- `db.js`: PostgreSQL connection layer
- `mailer.js`: HTTPS (Resend), SMTP, or local-only preview mail delivery
- `runtime-settings.js`: admin-editable runtime configuration
- `scripts/api-audit.js`: repeatable backend API smoke audit

## Scripts

```powershell
npm install
npm run seed
npm start
npm run audit:api
```

## Notes

- Default port: `5000`
- Base API path: `/api`
- Uploaded product images and payment proofs are stored under `uploads/`

See the root [README](../README.md) and [docs/API.md](../docs/API.md) for the full reference.

## Transactional email setup (Render free)
Render free services block common SMTP ports. In the owner dashboard, open Settings → Email delivery, choose Resend (HTTPS), enter a verified sender address and a sending-only Resend API key. Set the support inbox, leave customer verification off until the connection has been tested, then use Save & send test email, check the recipient inbox, and enable verification. The sender domain must be verified in Resend for delivery to arbitrary customers; onboarding@resend.dev is limited to the provider account's own email address. Never use sample credentials for real sending.

The API key entered in admin is encrypted before storage and never returned by the API. In production the encryption root is MAIL_CREDENTIAL_ENCRYPTION_KEY, if provided, or JWT_SECRET; rotating that root requires re-entering the mail key. Alternatively set RESEND_API_KEY and RESEND_FROM_EMAIL securely in Render's environment and select Automatic or Resend. Provider acceptance is reported separately from inbox receipt. No provider is assumed connected until credentials are present, and email failures do not undo placed orders or saved contact messages.

Account verification, password reset, newsletter acknowledgement, contact acknowledgement and admin notifications, payment/order confirmations, and order status updates use the same delivery path. Test payment notifications are explicitly identified as test orders.
