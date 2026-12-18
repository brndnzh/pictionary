# Ideas

What's parked. The ladder, the lower-bound winner, speed, Good/Bad ratings, pixel grids, the hall, the word queue, and silent checks are already in.

## Next, in order

1. **Run the image checker as its own service.** It's already a separate package (`services/review`) that takes grid cells. Give it an HTTP endpoint and a `REVIEW_URL`, and stop spawning it from the website. Until that exists, a hosted site saves drawings but does not deal them out.
2. **Email for password reset.** Resend or Postmark. Until then a forgotten password is a lost account.
3. **Rate limits on start, guess, rate, and report.** By IP and by account. One line each with Upstash or the database.
4. **Stop loading the whole database on every click.** The Postgres tables are real, and the pages still read them through the old save shape. That is fine while the site is small. It is the next change once a day has a lot of players.

## Game

Share cards, streaks, the reports screen, artist pages, and “how others saw it” are in.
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
- Tune the OCR and image-model thresholds from real drawings. The numbers in `services/review/server.mjs` are first guesses.
- Keep the word list server-only. It is now.

## Money

No payments. Plausible later, without selling the puzzle: extra palettes and frames, an ad-free account, a highlighted byline, themed word packs. Don't paywall the daily round.

## Privacy

Drawings are user content. Say how long they're kept, and that delete-account anonymizes the byline but leaves the picture so the day still works. Needed before launch.
