# Ideas

Parked here so they don’t get lost. The local game already does the loop, the dev day/player switcher, weighted drawings, yesterday’s best on the home page, self-hosted accounts, fair-play grading, and on-machine moderation.

## Already in this version

- One shared word per day. First player only draws. Everyone after guesses, then draws.
- 30 second guess, 30 second draw, enforced on the server.
- Drawings enter the pool. Later players are shown one at random, weighted by how often people name it. A prior of 2/4 starts every drawing at 0.5, and a slice of the odds stays even so the best one is never the only one shown.
- The result screen shows the current best. Home shows the previous day’s best and the word.
- Dev controls for a new day, a new player, switching players, resetting the day, setting the word, releasing a held drawing, and skipping image checks.
- Guess rules: short phrases that actually name the thing count (`hot air balloon` for balloon). Lists, dumps of words, profanity, and neighboring short words don’t. A few aliases are built in (`bike` for bicycle).
- Local checks, no AI API: blank/photo heuristics, Tesseract for written answers, NSFWJS for explicit images.
- Accounts with scrypt passwords and cookie sessions. Guests can claim a username. Delete account anonymizes the byline.
- Stroke JSON is saved next to the PNG, and the result screen replays your lines.

## You mentioned, not built as a product yet

- **Real daily reset.** Right now a day advances when you press Dev → New day, so the loop can be tested without waiting. Production should roll the word at a chosen midnight (likely US Eastern, same idea as other dailies) and hide the dev dock unless `DEV_TOOLS=1`.
- **Accounts as the reason to come back.** The username already sits on the drawing. Still open: streaks, a profile, “your drawings” as a public page, and a reason to register before the first round ends.
- **Money.** No payments. Plausible later, without selling the puzzle itself: extra brushes, paper, and frames; an ad-free account; a highlighted byline; themed word packs. Accounts are the natural place for that. Don’t paywall the daily round.
- **Hosting is undecided.** No AWS, no database host, no file host. `data/` is a JSON file plus PNGs, which is enough for one machine. Moving it later wants a real database and object storage, chosen when the host is chosen.

## Fair play and safety, later

- Human report button and a small review queue. The automatic checks will miss things and will also flag innocent drawings.
- Appeal a quarantined drawing.
- Alt accounts can currently tank a score or farm “best drawing.” A public site needs a softer limit than “one play per account”: device signals, a hold before a brand-new account’s drawing is widely shown, and not counting a guess from an account created seconds earlier.
- Email verification and password reset once there’s a mail provider.
- OAuth (Google or similar) if self-hosted passwords feel like the wrong door. The local accounts can stay as the fallback.
- CAPTCHA or a similar gate if bots show up.
- Don’t ship the word list to the browser. It’s already server-only; keep it that way when the bundle changes.
- Tune the OCR and NSFW thresholds from the Dev panel’s coverage, color count, OCR text, and scores. The first real drawings should decide the numbers, not a guess.
- Stroke replay is stored. It can also feed moderation later (a written word looks different as strokes than a picture of a balloon).

## The game itself, later

- Archive of past days, not just the last few bests on the home page.
- Share card for yesterday (word included) and a spoiler-free card for “I played today.”
- Streaks and a personal record of words you got.
- Friends, or a private room with its own word. That’s a different mode, closer to a party game, and shouldn’t spend the daily.
- Sound. A pencil scratch and a timer tick, off by default if reduced-motion or a mute is set.
- Mobile: the canvas already takes a finger, but the tools and the 30 second window need a pass on a phone.
- Accessibility: the guess is a normal field; drawing still needs a keyboard or switch path, and the timer needs to be more than color.
- More than English. Separate word lists, not machine-translated one-liners.
- Seasonal lists and an editorial calendar, instead of walking one fixed list forever.
- Player-submitted words. Only with moderation. Easy to get wrong.
- “Too easy / too hard” as a second signal. Recognition rate is the main quality score and should stay that way.
- Animated replay of the day’s best drawing on the result screen, not only your own.
- Classroom or family mode with a shared code and a teacher-picked word.
- Cosmetics tied to an account: brush shapes, paper color, a frame around the best drawing.
- Notifications when the next word is up.
- A spectator view of the pool after you’ve played. The board is the start of that.
- Hints. Probably a bad trade. The 30 seconds is the game.
- Difficulty bands or a second word on weekends.
- Export your PNG.
- Comments. Easy to make it not family-friendly. Skip unless there’s a moderator.

## When it leaves this computer

- Replace `data/db.json` with a database and put PNGs in object storage or a volume.
- Run the review process beside the web server, with the models baked into the image so the first player isn’t waiting on a download.
- Decide the public name. Inkday is the working title so the site doesn’t use the Pictionary trademark.
- Privacy note: drawings are user content. Say how long they’re kept, and that delete-account anonymizes the byline but leaves the picture in the pool so the day still works.
- Rate limits beyond the small login caps already here.
