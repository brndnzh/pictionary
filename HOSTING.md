# Hosting

The site can run on Vercel. The save file cannot. `DATABASE_URL` switches `src/lib/store.ts` to Postgres and leaves every page on the same save functions. With no `DATABASE_URL`, it still uses `data/db.json` on this machine.

Do these in order. Stop after step 6 if you only want a private test. The drawing checker still runs on the computer that starts the site. On Vercel it cannot start, so player drawings are saved and then held out of the pile until that checker is its own service.

## 1. Neon (the database)

1. Go to [neon.tech](https://neon.tech) and sign up with the GitHub account that owns `brndnzh/pictionary`.
2. Create a project. Name it `pictionary`. Pick the region closest to where players are. The free plan is enough to start.
3. Open the project and copy the **pooled** connection string. It has `-pooler` in the host. That is the one Vercel should use.
4. Keep the string private. It is a password.

## 2. Copy the local save once

From `Projects/pictionary`, in PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://…the pooled string…"
npm run import-db
```

That reads `data/db.json` and writes it into Neon. Run it once. After this, the live site does not read the file.

If you would rather start empty, skip this step. The first visit creates day 1.

## 3. Vercel (the website)

1. Go to [vercel.com](https://vercel.com) and sign up with the same GitHub account.
2. Add a new project and import `brndnzh/pictionary`.
3. Framework is Next.js. Production branch is `main`. Do not use `dev` as production. `dev` is only the test toolbar.
4. Add environment variables for Production:
   - `DATABASE_URL` = the pooled Neon string
   - `ADMIN_USERNAME` = `brndnzh`
5. Deploy.

Every push to `main` deploys. A push to `dev` can be a preview if you leave Vercel’s preview deployments on. Never merge `dev` into `main`.

## 4. The domain

1. In the Vercel project, open Settings → Domains and add `pictionary.io`.
2. Vercel shows two DNS records. At the registrar where you bought the name, add those records and remove any old ones for the same host.
3. Wait until Vercel says the domain is valid. That can take a few minutes, sometimes a few hours.

`www` is optional. If you add it, redirect it to the bare name.

## 5. Sign in on the live site

1. Open `https://pictionary.io` and log in as `brndnzh`.
2. Open `/admin`. You should see the queue, not the claim button, because `ADMIN_USERNAME` matches you.
3. If the import didn’t run, click the claim button once while logged in as `brndnzh`. In production nobody else can take that seat.

## 6. What still does not work on the host

The family-friendly check is a second program, `scripts/review-server.mjs`, and it only listens on this computer. Vercel cannot run it. A drawing is still saved, and it still shows in the artist’s gallery, but it is not dealt to other players.

Queued opening pictures are different. Those are yours, and they go into the pile without that check.

The next build is to give the checker a web address (`REVIEW_URL`) and run it on a small always-on machine (Fly.io is the one that fits). Create a Fly account when that build is ready, not before. Until then, don’t send the public to the site if you want their drawings to be playable.

## Later accounts, not for this setup

- **Resend or Postmark** for password reset email. There is no reset yet.
- **Upstash** if rate limits should live outside the database.
- **Cloudflare**, free, if you want Turnstile in front of signup. The domain can stay pointed at Vercel.
