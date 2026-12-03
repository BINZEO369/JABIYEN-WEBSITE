# JABIYEN Google SMTP

JABIYEN uses Nodemailer with Google Gmail/Google Workspace SMTP. Customer authentication remains server-side and does not use Supabase Auth.

## Google setup

1. Use the Gmail or Google Workspace mailbox that will send JABIYEN mail.
2. Enable 2-Step Verification for that Google account.
3. Create a Google App Password for Mail (use a name such as `JABIYEN SMTP`).
4. Put the generated 16-character app password in `SMTP_PASSWORD`. Do not use the normal Google account password.
5. If the mailbox is Google Workspace-managed, the Workspace administrator may need to allow SMTP/App Password use.

## Environment variables

Required for sending mail:

```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=your-sender@gmail.com
SMTP_PASSWORD=your-google-app-password
SMTP_FROM_NAME=JABIYEN
SMTP_FROM_EMAIL=your-sender@gmail.com
APP_BASE_URL=https://jabiyen-website.vercel.app
```

`SMTP_HOST` defaults to `smtp.gmail.com`, `SMTP_PORT` defaults to `465`, `SMTP_SECURE` defaults to `true` for port 465, and `SMTP_FROM_EMAIL` defaults to `SMTP_USER`. The expiry settings are optional:

```env
EMAIL_VERIFICATION_EXPIRES_HOURS=24
PASSWORD_RESET_EXPIRES_MINUTES=30
```

When the standalone API is deployed on a different hostname, also set `JABIYEN_API_ORIGIN` to that API origin so verification links point to the API route. Password-reset links continue to use `APP_BASE_URL` because the reset form belongs to the storefront.

All SMTP variables are server-only. Never prefix them with `NEXT_PUBLIC_`, commit the real values, or expose them to browser code. Add the values to both the Vercel project environment and the standalone API environment if both deployments are used.

## Implemented mail flows

- Signup now requires email verification. No customer session is created until the verification link is consumed. If SMTP is unavailable or the verification email cannot be delivered, the newly created account is rolled back and signup fails safely.
- `POST /api/auth/email-verification/request` requires the signed-in customer and sends a verification link.
- `POST /api/auth/email-verification/resend` accepts `{ "email": "..." }` and sends a new link for an unverified account.
- `GET /api/auth/verify-email?token=...&email=...` consumes the link and marks `users.email_verified_at`.
- `POST /api/auth/password-reset/request` accepts `{ "email": "..." }` and always returns a generic response to prevent account enumeration.
- `POST /api/auth/password-reset/confirm` accepts `{ "email": "...", "token": "...", "password": "..." }`, hashes the new password with the existing scrypt scheme, consumes the token, and revokes existing sessions.
- `POST /api/account/verifications` remains available for authenticated clients and now sends the same verification email.

Only SHA-256 token hashes are stored in `user_verifications`; raw tokens are sent only in HTTPS links and are never persisted.
