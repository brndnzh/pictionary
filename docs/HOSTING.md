# Hosting

Only `apps/web` goes on the internet. The editor (`apps/admin`) stays on your computer and connects to the same database when you want to edit the live game.

`DATABASE_URL` switches storage from `data/db.json` to Postgres. Every page calls the same save functions either way.

Do these in order. The drawing checker (`services/review`) still only runs on the computer that starts the site. On Vercel it can't start, so player drawings are saved and then held out of the pile until the checker is its own service (step 6).

## 1. Neon (the database)

1. Go to [neon.tech](https://neon.tech) and sign up with the GitHub account that owns `brndnzh/pictionary`.
2. Create a project. Name it `pictionary`. Pick the region closest to where players are. The free plan is enough to start.
3. Open the project and copy the **pooled** connection string. It has `-pooler` in the host.
4. Keep the string private. It is a password.

The tables are created on first connect. If you already made tables with an older version, they're upgraded in place on first connect too.

## 2. Copy the local save once (optional)

From `Projects/pictionary`, in PowerShell:

```powershell
$env:DATABASE_URL = "postgresql://…the pooled string…"
npm run import-db
Remove-Item Env:DATABASE_URL
```

That overwrites Neon with `data/db.json`. Skip it to start empty. The first visit then creates day 1.

## 3. Vercel (the website)

1. Go to [vercel.com](https://vercel.com) and sign up with the same GitHub account.
2. Add a new project and import `brndnzh/pictionary`.
3. Set **Root Directory** to `apps/web`. Framework is Next.js. Vercel installs from the repo root, so `packages/` comes along.
4. Production branch is `main`. Never `dev`.
5. Add one environment variable for Production: `DATABASE_URL` = the pooled Neon string.
6. Deploy.

Every push to `main` deploys. Never merge `dev` into `main`.

## 4. The domain

1. In the Vercel project, open Settings → Domains and add `pictionary.io`.
2. Vercel shows two DNS records. At the registrar where you bought the name, add those records and remove any old ones for the same host.
3. Wait until Vercel says the domain is valid. That can take a few minutes, sometimes a few hours.

`www` is optional. If you add it, redirect it to the bare name.

## 5. Edit the live game from your computer

Create `apps/admin/.env.local` (git ignores it):

```
DATABASE_URL=postgresql://…the pooled string…
```

Run `npm run admin` and open http://127.0.0.1:4100. The top bar turns red and shows the Neon host. You're editing the live game. Queue, reports, holds, and bans all work. The Testing controls are off against the live database.

Delete or rename that file to go back to the local save. The public site never needs to know the editor exists. There's no editor account and no editor URL on the site.

## 6. What still does not work on the host

`services/review` listens only on the machine that runs the site, and Vercel can't run it. A player drawing is still saved and still shows in that player's gallery, but it isn't dealt to other players. Queued house pictures don't go through the checker, so every day still opens with one.

The next build gives the checker a web address (`REVIEW_URL`) and runs `services/review` on a small always-on machine. Fly.io is the one that fits. Create the Fly account when that build is ready, not before. Until then, don't send the public to the site if you want their drawings to be playable. You can release held drawings by hand on the admin Reports page.

## Later accounts, not for this setup

- **Resend or Postmark** for password reset email. There is no reset yet.
- **Upstash** if rate limits should live outside the database.
- **Cloudflare**, free, if you want Turnstile in front of signup. The domain can stay pointed at Vercel.
