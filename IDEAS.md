# Ideas

What's parked. The ladder, the lower-bound winner, speed, Good/Bad ratings, pixel grids, the hall, the word queue, and silent checks are already in.

## Next, in order

1. **Move the save file to Postgres.** `src/lib/store.ts` is the only file that touches `data/db.json`. Swap it for a database layer and every page above it stays the same. This is the one change that has to happen before hosting.
2. **Run the image checker as its own service.** It's already a separate process (`scripts/review-server.mjs`). Give it an HTTP endpoint and a `REVIEW_URL`, and stop spawning it from the website.
3. **A ban and report screen for the editor.** Reports are saved now, but only the `dev` branch can act on them.
4. **Email for password reset.** Resend or Postmark. Until then a forgotten password is a lost account.
5. **Rate limits on start, guess, rate, and report.** By IP and by account. One line each with Upstash or the database.

## Game

- **Share card.** Wordle's squares are the reason it spread. Something like "pictionary.io No. 14 · got it in 6s · my drawing #3 of 41" with no spoilers.
- **Streaks.** Days in a row played. It's the main reason people come back to dailies, and it's the reason to register.
- **Word difficulty.** The queue could show yesterday's hit rate per word, so you learn what's too easy before picking the next one.
- Sound. A pencil scratch and a timer tick, off by default.
- Mobile pass. The grid takes a finger, but the tools and the 30 second window need a phone layout.
- Accessibility: drawing still needs a keyboard path, and the timer needs to be more than color.
- Private rooms with their own word. A party mode. Shouldn't spend the daily.
- Notifications when the next word is up.
- More than English. Separate lists, not translations.

## Fair play, later

- A held-back start for brand-new accounts: their drawing reaches fewer people for the first day, and their Good/Bad votes count less.
- Alt accounts can tank a score. Device signals and account age, not "one play per account."
- CAPTCHA (Cloudflare Turnstile is free) if bots show up.
- Tune the OCR and image-model thresholds from real drawings. The numbers in `review-server.mjs` are first guesses.
- Keep the word list server-only. It is now.

## Money

No payments. Plausible later, without selling the puzzle: extra palettes and frames, an ad-free account, a highlighted byline, themed word packs. Don't paywall the daily round.

## Privacy

Drawings are user content. Say how long they're kept, and that delete-account anonymizes the byline but leaves the picture so the day still works. Needed before launch.
