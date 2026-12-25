# Rayato launch guide

The repository is a release candidate. GitHub stores code. Vercel runs the web application. Supabase provides identity and data. Razorpay handles checkout. These services need separate restaurant-owned accounts and secrets. No production deployment or customer charge is part of this guide.

## 1. Create a restaurant environment

- Create a dedicated [Supabase](https://supabase.com/dashboard) project for Rayato. Use an appropriate region and enable backup and recovery on the chosen plan. Keep test and production projects separate. Do not use an unrelated client's database.
- In SQL Editor run [schema.sql](supabase/schema.sql). This creates a private kitchen store and an AI request counter. Row-level security is enabled. Browser roles have no table access. The server uses a secret key.
- Keep email sign-in and email confirmation enabled. Open the latest email link in the same browser profile and device that requested it. For optional numeric codes, configure custom SMTP and include `{{ .Token }}` in both **Confirm sign up** and **Magic link or OTP** templates. Test both new and returning users. See [passwordless email sign-in](https://supabase.com/docs/guides/auth/auth-email-passwordless).
- Supabase's default mail service is for limited tests with project team email addresses. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) with a verified sender before customer testing or launch. Keep team access restricted to authorized staff.
- Have the designated owner sign in first. Check the email is verified under Authentication → Users and copy that user's UUID into `RAYATO_OWNER_ID`. Use a separate verified customer UUID to test isolation. An email address or a ChatGPT Sites ID cannot replace a Supabase UUID.
- Under project settings obtain the project URL, publishable key and server secret from [API keys](https://supabase.com/docs/guides/api/api-keys). Keep all values in the appropriate Vercel environment. Do not share the secret in a chat, browser bundle, Git history or screenshots.

## 2. Import the repository

1. Sign in to the restaurant's [Vercel account](https://vercel.com/new) on a plan permitting commercial use. Connect GitHub and grant access only to this repository. Do not use the personal Hobby account for commercial operations.
2. Import `ryantomk/rayato`. Choose Next.js, repository root, Node.js 24, npm and the default build command. No static export or custom output directory is needed.
3. Use the environment settings below. Start with a test deployment. Do not assign production secrets to previews or untrusted branches. Protect previews, while ensuring the payment webhook can reach a stable staging URL.
4. Deploy. Set `SITE_URL` and the Supabase Site URL to the exact HTTPS origin used to sign in. Under Authentication → URL Configuration add that origin followed by `/auth/callback` to Redirect URLs. Avoid wildcards. Redeploy after changes. Remove local redirects before launch and restrict production to the approved origin.
5. Visit `/dashboard`, sign in with the owner email and check the kitchen. Check that a different customer cannot see its requests, payments, settings or inventory controls.

| Vercel variable | Value |
| --- | --- |
| SUPABASE_URL | Dedicated project HTTPS URL |
| SUPABASE_PUBLISHABLE_KEY | Publishable key of this project |
| SUPABASE_SECRET_KEY | Server secret, stored as sensitive |
| RAYATO_OWNER_ID | Verified owner's Auth UUID |
| RAYATO_TEST_CUSTOMERS | Optional comma-separated verified tester UUIDs for the closed test kitchen |
| RAYATO_MODE | Start with test. The orders setting uses separate data and requires real contact details. |
| SITE_URL | Public HTTPS origin of this deployment |
| RAZORPAY_KEY_ID | Matching Razorpay test Key ID |
| RAZORPAY_KEY_SECRET | Matching test secret, stored as sensitive |
| RAZORPAY_WEBHOOK_SECRET | Separate random webhook secret, also entered in Razorpay |
| RAYATO_LIVE_APPROVED | Keep at no during setup and cash-only operation |
| RAYATO_AI_MODEL | Optional AI Gateway model identifier. Leave blank to keep free local menu lookup. |
| AI_GATEWAY_API_KEY | Only if required for your approved AI Gateway setup. Vercel can use OIDC. |

Never configure RAYATO_LOCAL_DEMO on a server. The app accepts that switch only in local development. For local testing with your own Supabase sandbox, disable demo mode and copy .env.example to .env.local, then fill it privately. Keep test and production keys entirely separate.

### Connect a local Windows copy to a test project

1. In Supabase Authentication → URL Configuration, allow exactly `http://127.0.0.1:3000/auth/callback` in the test project. Use the same host and port throughout.
2. Stop any local server with Ctrl+C. Run these commands in PowerShell from the repository. They clear the temporary demo flag and open your private settings without overwriting an existing file.

```powershell
Remove-Item Env:RAYATO_LOCAL_DEMO -ErrorAction SilentlyContinue
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
code .env.local
```

3. Set `SITE_URL=http://127.0.0.1:3000`, `RAYATO_LOCAL_DEMO=0`, `RAYATO_MODE=test`, and `RAYATO_LIVE_APPROVED=no`. Add your project's URL, publishable key and secret key using the variable names in the table. Leave Razorpay blank. Never commit this file or paste keys in messages.
4. Save the file and run `npm.cmd run dev`. Open [owner sign-in](http://127.0.0.1:3000/signin#manage) in the browser you use for email. If no owner is set, sign-in will show restricted access. This is expected. Copy the verified owner's UUID from Supabase Authentication → Users into `RAYATO_OWNER_ID` in the private file. Restart the server and open [the kitchen](http://127.0.0.1:3000/dashboard).

## 3. Exercise test checkout

1. Use new test credentials for this merchant. Retire all previously disclosed keys. Set up automatic capture in the merchant dashboard. The site uses Standard Checkout and checks capture independently.
2. In [Razorpay test mode](https://dashboard.razorpay.com/), add a webhook on the **new** Vercel origin. Its path is `/api/kitchen?webhook=1`. Select payment.captured, payment.failed, order.paid and refund.processed. Use the same separate webhook secret. Check that a POST reaches the route without a sign-in wall or a redirect. A signature-free POST must be rejected.
3. Sign in as an invited customer. Request a test order, then use the owner's Requests panel to accept it. Open My account as the customer. Check the amount and start checkout.
4. Test success, dismissal and failure separately. If test Checkout asks for a UPI ID, use `success@razorpay` and `failure@razorpay` respectively. Do not scan a QR code with a real banking app. See [Razorpay test UPI](https://razorpay.com/docs/payments/payments/test-upi-details/).
5. Verify the saved order, actual captured amount and currency in Razorpay, customer receipt, kitchen record and webhook delivery. Check failed, duplicate and delayed callbacks. Verify partial and full refunds with test data. No pending, declined or duplicated charge should permit completion. A simulated local pass does not verify merchant onboarding, hosted delivery or capture.
6. The original ChatGPT Site URL is independent. Retire obsolete webhook subscriptions only after verifying their replacement and resolving outstanding test orders.

## 4. Prepare real service

- Confirm pricing, GST applicability and rounding with the restaurant. The imported list has 53 menu rows plus a chest-piece option. Prices use 5% extra GST. A quarter and a half of the same dish have independent prices and stock.
- Confirm the map pin and business listing, phone, hours, opening days, photographs, allergens, cancellation terms, refund policy, legal name, contact address and privacy wording. Approve the delivery and COD rules in [the owner guide](OWNER.md).
- Confirm the proposed 90-minute reservation slots, final seating time and handling of walk-ins. Keep table counts synchronized with other channels. The app does not track external reservations. Staff check delivery distance manually.
- With an approved merchant setup, use a separate production Supabase project and set RAYATO_MODE to orders. Keep public ordering paused until the owner has reviewed stock and settings. The production record starts separately from test data. With live approval off, only eligible pay-later methods are available.
- For online payments, require merchant activation, correct website registration, separate live credentials and live webhook, successful sandbox tests, documented refund handling and explicit owner approval. Only then set RAYATO_LIVE_APPROVED to yes on the production deployment. Verify the first authorized transaction and settlement before ramping up. No real payment is authorized by this repository.
- Onboard staff on phones and test stock edits, pauses, customer sign-out, failed email delivery, offline access, payment recovery, denied access, refunds and account deletion requests. Never ask customers to share payment credentials.
- If enabling AI, choose a supported Vercel AI Gateway model, set a provider budget and review data handling. The optional signed-in feature is limited to five requests per account per minute. Questions are opt-in. The response is filtered to known in-stock items. A model or network failure falls back to local lookup.

## 5. Operations and recovery

- Review access and retention regularly. Keep order data private. Restrict database access to designated staff. Set an archive and deletion schedule that respects required accounting records. Test backups by restoring to a disposable project before opening.
- This is a single-location implementation. Each environment uses one revision-checked kitchen snapshot in Postgres. It reads and updates the full state. Load-test expected peaks, monitor database size and conflicts, and plan per-order storage and archival before high-volume use. No background worker automatically retries unresolved payments or sends outbound WhatsApp messages.
- If a release fails, pause requests in Settings, preserve current transaction evidence, roll back code in Vercel, and verify stock, access, and payments before reopening. Code rollback does not revert the database. Keep a working webhook for pending transactions. Never restore a disclosed secret.
- For changes, use a branch and check previews before merging. See [Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github), [Razorpay Standard Checkout](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) and [webhook validation](https://razorpay.com/docs/webhooks/validate-test/).
