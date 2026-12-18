# pictionary.io

Guess a drawing. Draw the word. Your grid joins the pile.

```bash
cd Projects/pictionary
npm install
npm test
npm run dev      # the site, http://localhost:3000
npm run admin    # the editor, http://127.0.0.1:4100
```

## Layout

```
apps/web         the public site. The only thing that gets deployed.
apps/admin       the editor: queue, reports, bans, test controls. Runs on your computer only.
packages/core    the game itself: rules, storage, rounds, accounts, page data, editor actions.
packages/ui      the drawing board, shared by both apps.
services/review  the drawing checker (OCR + family-friendly image check), a separate process.
scripts          one-off tools (Postgres import, pool simulation).
docs             how the math, logins, and hosting work.
```

The apps are thin. Each page or route reads a request, calls one function in `packages/core`, and renders the result. All the game logic lives in core, so both apps run the same rules on the same data.

Inside core:

- `rules/` pure functions with no storage: guess grading, ranking math, word list, palette, streaks. Covered by `npm test`.
- `store/` the save. `schema.ts` is the shape, `file.ts` and `postgres.ts` are the two backends, and `migrate.ts` upgrades old saves.
- `calendar.ts` days and midnight. `scoring.ts` which drawing is best and which one to deal next.
- `play.ts` one player's round. `accounts.ts` sign-up, login, sessions. `views.ts` read-only page data for the site.
- `editor.ts` what the admin app can do. It never takes a player id.

## The editor is not an account

The admin app has no login and doesn't know who you are on the site. It talks to the database directly, the way a database client would, so nothing it does is tied to your account. You play the site as `brndnzh` like anyone else.

A queued word can carry a picture. When that day starts, the picture goes into the pile as a **house drawing**: `userId` is empty and the byline is `pictionary.io`. The first real player guesses it instead of opening the day blind.

The admin app only answers requests from this computer. It binds to `127.0.0.1` and refuses any request from another host or another site's page. It never deploys.

It edits whichever database it's pointed at, and the top bar says which:

- **Local file**, the default: `data/db.json`. The Testing controls (start next day, reset today, set the word, skip review checks) only work here.
- **Live**: put the production `DATABASE_URL` in `apps/admin/.env.local`. The bar turns red. Queue and moderation work. Testing controls are off.

## Data

Without `DATABASE_URL`, both apps share `data/` at the repo root (not in git). With it, they use Postgres. See `docs/HOSTING.md`.

The core rule is one play per player per day, and drawings are only created by finishing a play. So a player can't have two drawings for a day. Postgres enforces it too, with unique indexes on `(user_id, day_id)` for both plays and drawings.

Grids are 32×32 palette indexes. A 3×32×32 RGB tensor is the same picture with the colors looked up (`toRgbTensor` in `packages/core/src/rules/palette.mjs`). We store the indexes and render PNGs on request.

## Branches

`main` is the site that gets hosted. `dev` is `main` plus a Dev button on the site for switching between test players. Merge `main` into `dev` to keep it current. Never merge `dev` into `main`.

## What a guess counts as

A short name counts. `balloon` and `hot air balloon` both count for balloon. A list, a pile of extra words, or profanity does not. Words of 6 letters or fewer must be exact, because they have too many real neighbors (`lovely` is not `lonely`). Longer words forgive one slip if the first letter matches, so `belting` is not `melting`. The rules are in `packages/core/src/rules/fairplay.mjs`.

The server keeps the clock. A late guess or drawing does not get extra time.

## What stays out of the pool

On submit, the grid goes to `services/review`, which renders it and checks for:

- blank or filled in
- the answer written out, using Tesseract on this machine
- profanity read out of the picture
- a family-friendly image check using NSFWJS on TensorFlow.js, also on this machine

Nothing is sent to an AI API. The player is not told the result. The drawing still shows up in their own gallery. If a check fails, or the checker can't run, that drawing is never dealt out. Held drawings show up on the admin Reports page with the reason and can be released.

## Accounts

Guests are fine. Register to put a username on your drawings. Registering while you're a guest renames that guest, so the drawings keep the credit. Passwords are hashed with scrypt. Sessions are httpOnly cookies. Delete account anonymizes drawings to "Anonymous" and drops the login. There is no email reset, because there's no mail server.

## Scripts

- `npm run dev` the site
- `npm run admin` the editor
- `npm test` guess grading, word list, ranking, streaks
- `npm run typecheck` both apps
- `npm run review` the checker on its own (the site starts it when needed)
- `npm run import-db` copy `data/db.json` into Postgres once
- `npm run simulate` the selection simulation in `docs/MATH.md`

Who gets shown and why is in `docs/MATH.md`. Logins are in `docs/LOGINS.md`. Later ideas are in `docs/IDEAS.md`.
