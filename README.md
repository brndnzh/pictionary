# pictionary.io

Guess a drawing. Draw the word. Your grid joins the pile.

The folder is `pictionary`. Run it locally:

```bash
cd Projects/pictionary
npm install
npm test
npm run dev
```

http://localhost:3000

`main` is the site that would be hosted. The `dev` branch puts the old lab button back. Days follow the Chicago date. Upcoming words live at `/admin` on your account. If that queue is empty, the day uses the harder fallback list in `src/lib/words.mjs`. Accounts and grids stay in `data/`, not in git.

Grids are 32×32 palette indexes. A 3×32×32 RGB tensor is the same picture with the colors looked up. See `toRgbTensor` in `src/lib/palette.mjs`. We store the indexes.

Who gets shown, and why the old average doesn't settle, is in `MATH.md`. How login works here and on a bigger site is in `LOGINS.md`. Later ideas are in `IDEAS.md`.

## What a guess counts as

A short name counts. `balloon` and `hot air balloon` both count for balloon, and a small typo counts on a longer word. A list, a pile of extra words, or profanity does not. Short words have to be exact, so `car` is not `cat`. The rules are in `src/lib/fairplay.mjs` and covered by `npm test`.

The server keeps the clock. A late guess or drawing does not get extra time.

## What stays out of the pool

On submit, a local process checks the grid (rendered just for that check):

- blank, filled-in, or photo-like
- the answer written out, using Tesseract on this machine
- profanity read out of the picture
- a family-friendly image check using NSFWJS on TensorFlow.js, also on this machine

Nothing is sent to an AI API. The player is not told the result. The drawing still shows up in their own gallery. If a check fails, or the checker itself can't run, that drawing is simply never dealt out.

## Accounts

Guests are fine. Register to put a username on your drawings. Registering while you’re a guest renames that guest, so the drawings keep the credit. Passwords are hashed with scrypt. Sessions are httpOnly cookies. Delete account anonymizes drawings to “Anonymous” and drops the login. There is no email reset, because there’s no mail server.

## Scripts

- `npm run dev` — local site
- `npm test` — guess grading, word list, and drawing weights
- `npm run build` / `npm start` — production mode on this machine
