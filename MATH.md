# Who gets shown, and who wins

## The limit

Each player adds one drawing and, except the first, makes one guess. After N people you have about N pictures and N−1 guesses. Average looks per picture: about 1.

You cannot give every picture enough looks to rank them. If you want 5 looks on every picture you need about 5N guesses, and you only have N. Extra ratings are the only way to raise that budget. A fancier score does not create looks that were never taken.

Simulated with `node scripts/simulate-pool.mjs` (80 days). Picture quality is mixed: 15% great (named 90% of the time), 30% good (68%), the rest ordinary (42%).

| Rule | Players | Winner is great | Looks on the winner | Good pictures never shown |
| --- | ---: | ---: | ---: | ---: |
| Old: weight by average, crown the average | 40 | 54% | 4.0 | 49% |
| Same picks, crown the lower bound | 40 | 51% | 4.5 | 49% |
| Ladder of 8 | 40 | 63% | 7.9 | 61% |
| Ladder + 3 extra ratings each | 40 | 80% | 18 | 63% |
| Old rule | 200 | 66% | 6.0 | 51% |
| Ladder of 8 | 200 | 95% | 50 | 76% |
| Ladder + 3 extra ratings | 200 | 99% | 65 | 75% |

The old rule does not get sharper as the day gets bigger. The busiest picture goes from about 6 looks at 40 people to about 8 at 200. That is the "it doesn't converge" part. Good pictures also disappear: about half never get a single guess.

The ladder spends most guesses on 8 pictures, so the winner is actually tested. The cost is that more good pictures never get a look. That trade is the budget, not a bug in the formula.

## What the site does now

A picture starts unseen.

- Until 8 pictures have been judged, the next guess shows the oldest unseen one.
- After that, 22% of guesses show a random unseen picture (a tryout). The other 78% stay on the 8 with the highest upper bound (they might still be the best, including lucky newcomers).
- 12% of those ladder picks are uniform, so the leader is not shown every time.
- Inside the ladder, the pick is Thompson sampling on a Beta(2, 2) prior plus the counts.

Counts are guesses plus optional Good/Bad ratings. A guess is "could you name it." A rating is "now that you know the word, is this a good picture."

The winner is the picture with the highest **lower** bound (Wilson, 80%, on prior + counts), among pictures with at least 3 looks if any exist. A single lucky hit does not beat a picture people keep naming. `lcbScore(8, 10) > lcbScore(1, 1)`.

## Speed

When a guess is right, the server stores how long it took from the picture appearing to the answer. A drawing's average gives it a speed from 1 (instant) to 0 (used the whole 30 seconds). A drawing with no correct guesses sits at 0.5.

Rank score is the lower bound times `0.7 + 0.3 × speed`. Hit rate still decides most of it. Two drawings named equally often are separated by which one people got faster. The same factor is applied to the ladder's upper bound, so quick drawings also get shown a little more.

Ranks are tiered: 3+ looks, then 1–2, then unseen. An untested drawing never sits above a tested one. Your gallery's "#2 of 9" uses exactly the same order as the Best drawing on the result screen.

## Ratings and junk votes

After you finish, you can mark up to a few other pictures Good or Bad.

- Not your own.
- Once each.
- 12 a day.
- Two votes closer than 450ms are rejected.
- If 8 or more of your votes are in and at least 85% are Bad, later votes are stored and **not counted**. That is the "spam Bad so mine looks better" case. You still can't rate your own, so the useful version of the attack is burying everyone else.

This is not real bot defense. It catches a frantic clicker and a one-note griefer. It does not catch a room of accounts, a shared IP, or someone who mixes in just enough Good votes. Those need account age, finished rounds (already required), and later a ban list. On the `dev` branch, Ban pulls that player's pictures out of the pool.
