# ShuttlerHub admin protection

This branch shares the Supabase project with production. Opening the preview is safe. Signing in, enrolling a factor or managing a match uses the real project. Use the local mock suite for testing.

## Before switching

1. Back up the database. Confirm you can access the Supabase dashboard separately from your club login. Keep recovery access for both the email account and authenticator. Never share the QR code, OTP, secret key or an access token.
2. In Supabase Authentication, keep public sign-ups disabled for this private club. Enable authenticator app (TOTP) enrollment and verification. Keep email OTP enabled. Verify the email template and eight-digit code setting agree.
3. Review [Auth rate limits](https://supabase.com/dashboard/project/frycdpwdfdmyqxjoxamf/auth/rate-limits). For this single-admin club, keep at least 60 seconds between emails to the same user. Where configurable, cap token verifications at 10 per IP per 5 minutes and keep any stricter existing limits. Keep provider limits on MFA challenges and verifications. Record the previous settings before changing them. Supabase, not the browser countdown, enforces these limits. The built-in email sender has a low hourly quota. Avoid repeated test sends.
4. Create a managed Cloudflare Turnstile widget for shuttlerhub.vercel.app. For previews, allow only the specific trusted preview hostname if needed. Set the public site key in Vercel as TURNSTILE_SITE_KEY and rebuild. Never put the secret in Vercel, GitHub or a browser. Without the site key the widget is intentionally absent. Supply the secret only to Supabase Authentication's CAPTCHA protection settings. Enable Turnstile there only once the corresponding frontend is live. Old clients without the widget will then need to refresh.

## Coordinated cutover

1. Schedule a quiet period. Deploy the approved build, refresh the production tab and sign in with your existing administrator email. Scan the private QR using an authenticator, enter the six-digit code and verify the admin controls appear. Before the SQL switch, the original database permissions still apply. Keep this interval short. If the account already has an authenticator, use its code. The UI uses the first verified TOTP factor.
2. Keep the verified session open. Copy your own user UUID from Supabase Authentication → Users. In a private copy of phase1-security.sql replace REPLACE_WITH_ADMIN_USER_UUID with that UUID. Run the entire transaction once in SQL Editor. Never rerun schema.sql. If any check fails, roll back and resolve the issue before retrying. The UUID is used for preflight only. The existing admin identity check remains authoritative.
3. Confirm the admin can sign in again while the first window stays open. Run check-access.sql and confirm the three admin policies use private.admin_mfa(). Spectators should still see published results. Do not create test results on production.
4. If the authenticator is lost after enforcement, use the project owner's Supabase recovery access. Removing a factor alone will not restore admin access. Plan a controlled recovery with a backup. Do not disable RLS or put a service key in the browser.

The six-hour idle timer warns five minutes before signing out the local browser session. Taps, clicks, keyboard input and wheel scrolling reset it. Watching automatic score updates does not. Use Security to sign out other devices. It is not a server-side inactivity timeout. The SQL also checks the active Supabase session for each privileged request. The CSP allows inline styles for the existing animated dashboard and only hash-approved inline scripts. Update hashes deliberately when changing inline scripts.

## Local verification

Use npm ci, npm test, npm run build, then python tests/security.py with Playwright and CHROMIUM_PATH if needed. The security suite intercepts Supabase and Turnstile and applies the production CSP locally. No live account or secret is needed.
