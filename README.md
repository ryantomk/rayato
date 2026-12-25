# Rayato · Kochi Kitchen

[Netlify setup](NETLIFY.md)

Rayato's restaurant storefront and kitchen dashboard, packaged for **Next.js 16, Node.js 24, Supabase and Netlify**. This repository runs independently of ChatGPT Sites. It does not include the hosted preview database, accounts, deployment IDs or credentials.

[Launch checklist](LAUNCH.md) · [Owner guide](OWNER.md) · [Environment template](.env.example) · [Database setup](supabase/schema.sql)

## Run on Windows

Install Node.js 24 and Git. Open PowerShell inside a development folder and run each line in order.

```powershell
git clone https://github.com/ryantomk/rayato.git
Set-Location rayato
npm.cmd ci
$env:RAYATO_LOCAL_DEMO = "1"
npm.cmd run dev
```

| Command | What it does |
| --- | --- |
| `git clone` | Downloads this repository onto your computer. |
| `Set-Location rayato` | Opens the new folder in PowerShell. |
| `npm.cmd ci` | Installs the exact versions from the lockfile. It replaces any existing node_modules folder. |
| `$env:RAYATO_LOCAL_DEMO = "1"` | Turns on two local test identities for this terminal. No Supabase account or real order is needed. |
| `npm.cmd run dev` | Starts a development server on the local computer. Keep the terminal open. |

Open [the menu](http://127.0.0.1:3000/). Open [sign in](http://127.0.0.1:3000/signin) and pick **Customer demo**. In a separate private browser window open the same sign-in page and pick **Kitchen demo**. If the terminal selects another port use that port in both windows.

1. Add a dish, open the bag, choose delivery, enter a sample address and request a cash order.
2. In the kitchen, refresh Requests and accept the order. Under My account, the customer should see Accepted.
3. In the kitchen, record a test collection and complete the ticket. Try a six-person reservation and approve it in Requests.
4. Press Ctrl+C to stop the server. Run `Remove-Item Env:RAYATO_LOCAL_DEMO` in PowerShell to end demo mode.

On macOS or Linux, use `cd rayato`, `npm ci` and `RAYATO_LOCAL_DEMO=1 npm run dev` after cloning. The demo uses a local demo.sqlite file. Keep the demo on loopback, with synthetic data only. Demo accounts are disabled in production builds and on Vercel.

## Test, build and publish changes

| Command | What it does |
| --- | --- |
| `npm.cmd test` | Runs kitchen, booking, menu, permissions and simulated Razorpay regression tests. |
| `npm.cmd run check` | Type-checks the project and runs the regression tests. |
| `npm.cmd run build` | Builds an optimized Next.js app. It does not publish or charge anyone. |
| `npm.cmd start` | Runs the production build locally using configured services. The local demo is disabled. |
| `git status` | Shows which files changed. |
| `git switch -c menu-update` | Creates and switches to a separate branch for the change. |
| `git add app/kitchen.ts` | Stages the menu file only. Substitute the path you edited. |
| `git diff --cached` | Shows exactly what the next commit will include. Check for secrets and private information. |
| `git commit -m "Update Rayato menu"` | Saves the staged changes in Git. |
| `git push -u origin menu-update` | Publishes that branch to GitHub. Review its preview before merging to main. |

After Git integration, merging into the Vercel production branch may publish automatically. Never commit environment values, database files or exported customer records.

## Where to edit

| File | Purpose |
| --- | --- |
| [app/rayato.tsx](app/rayato.tsx) | Menu, bag, favourites, checkout, reservations, reviews, journal and owner panels |
| [app/globals.css](app/globals.css) | Responsive layout, colours, typography and motion |
| [app/kitchen.ts](app/kitchen.ts) | Initial catalogue, portions, GST, limits, table allocation and order transitions |
| [app/restaurant.tsx](app/restaurant.tsx) | Contact, Maps, WhatsApp and restaurant settings |
| [app/payments.tsx](app/payments.tsx) | Payment selection, Razorpay modal and payment summaries |
| [app/runtime.ts](app/runtime.ts) | Verified identity, storage selection and conditional writes |
| [app/api/kitchen](app/api/kitchen) | Order authorization, inventory, payment validation and signed webhook handler |
| [app/api/session](app/api/session) | Guest sessions, email sign-in, optional codes and logout |
| [app/auth/callback](app/auth/callback) | Finish a sign-in link in the original browser |
| [app/api/assistant](app/api/assistant) | Optional, rate-limited catalogue suggestions through AI Gateway |
| [app/layout.tsx](app/layout.tsx) | Search metadata, sharing and restaurant structured data |

The owner's saved prices and stock override the seed list. Item positions are persistent identifiers. Migrate existing stock, prices, saved bags and historical orders before inserting, deleting or reordering menu items. Photographs illustrate categories. The DM Sans licence is in public/OFL.txt.
