# Rayato on Netlify

Import ryantomk/rayato from GitHub with main as the production branch and the repository root as base. Use the automatic Next.js adapter and the build settings in netlify.toml. Do not upload a static export.

1. Deploy the menu first without keys. Confirm the assigned HTTPS netlify.app address. Verify the menu loads, the kitchen is restricted, and no payments or orders can be submitted.
2. In Netlify project environment variables use the production branch context only for the trusted main deployment. Keep secrets out of pull request previews. Set SITE_URL to the exact HTTPS origin, RAYATO_MODE to test, and RAYATO_LIVE_APPROVED to no. Leave RAYATO_LOCAL_DEMO unset. Use the same SITE_URL at build and runtime.
3. Add SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY and RAYATO_OWNER_ID privately in Netlify for server functions. Mark the secret key sensitive. Use verified Supabase UUIDs. Never commit .env.local. Leave Razorpay credentials blank until checkout testing.
4. Add the exact HTTPS origin followed by /auth/callback to the Supabase redirect list. Redeploy and test owner sign-in and customer isolation. Configure custom SMTP before customer email sign-in. Remove local redirects before public launch.
5. Follow the checkout tests and operational checklist in LAUNCH.md using your Netlify origin and Netlify environment settings. Use fresh test keys. The webhook path is /api/kitchen?webhook=1. Verify failure recovery and order reconciliation. Monitor the team's credits because a pause interrupts checkout and webhooks. Keep live payments disabled until merchant approval and end-to-end testing.

For a public test kitchen with an existing test record, set RAYATO_PUBLIC_TEST=yes for production-context functions and redeploy. It applies to test mode only until the owner saves Settings. The saved switch then governs new requests. Confirm that SITE_URL is the exact public HTTPS origin. Guest checkout uses a seven-day HTTP-only host cookie. No database migration is required.
