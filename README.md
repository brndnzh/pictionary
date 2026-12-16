# Inkday

A local daily drawing game. The site calls it **Inkday**. The folder is `pictionary` because that’s the repo name. Pictionary is someone else’s trademark, so the public name should stay original if this ever ships.

Everyone on a day draws the same word. You guess someone else’s picture, then draw the word yourself. Your drawing becomes one of the pictures later players have to name. If you’re first, you only draw.

## Run it

```bash
cd Projects/pictionary
npm install
npm test
npm run dev
```

Open http://localhost:3000.

Drawings, accounts, and the current day live in `data/` on this computer. That folder is not committed.

## Play a day

1. **Play today.** If the pool is empty, you see the word and draw. No guess.
2. **Dev → New player.** That starts a fresh person on the same day.
3. They get 30 seconds to guess a drawing, then 30 seconds to draw the word.
4. **Dev → New player** again. Better drawings are more likely to come up, and a weaker one still can.
5. **Dev → New day.** Today becomes yesterday. Home shows yesterday’s best drawing and the word.

Dev only answers on localhost (or if `DEV_TOOLS=1`). It can also reset the day, set the word before anyone plays, show the word, release a quarantined drawing, and skip the image checks.

## What a guess counts as

A short name counts. `balloon` and `hot air balloon` both count for balloon, and a small typo counts on a longer word. A list, a pile of extra words, or profanity does not. Short words have to be exact, so `car` is not `cat`. The rules are in `src/lib/fairplay.mjs` and covered by `npm test`.

The server keeps the clock. A late guess or drawing does not get extra time.

## What stays out of the pool

On submit, a separate local process checks the PNG:

- blank, filled-in, or photo-like
- the answer written out, using Tesseract on this machine
- profanity read out of the picture
- a family-friendly image check using NSFWJS on TensorFlow.js, also on this machine

Nothing is sent to an AI API. The first real drawing downloads the OCR language data and the image model, so it can take a minute. If that download fails, the drawing stays out and Dev can release it, or you can turn on **Skip image checks** while you test the loop.

## Accounts

Guests are fine. Register to put a username on your drawings. Registering while you’re a guest renames that guest, so the drawings keep the credit. Passwords are hashed with scrypt. Sessions are httpOnly cookies. Delete account anonymizes drawings to “Anonymous” and drops the login. There is no email reset, because there’s no mail server.

## Scripts

- `npm run dev` — local site
- `npm test` — guess grading, word list, and drawing weights
- `npm run build` / `npm start` — production mode on this machine
