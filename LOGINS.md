# Logins

The name under a picture is the point. Guests get a generated name. An account keeps the name you pick, which is also who a report points at.

## On this computer

Play without an account and you become `Guest-####`. The browser keeps an httpOnly cookie, `inkday_session`. The cookie value is random. The database stores only a hash of it, in `data/db.json`.

Register while you are that guest and the same player is renamed. Pictures already drawn pick up the new name. Password is scrypt-hashed. There is no email, so there is no reset. Delete account drops the login and sets those pictures to Anonymous. The pictures stay, or the day's pool breaks.

Log out from the account page. Log in with the username and password. A banned account can't log in.

To test as several people on one computer, use a second browser or a private window. Each one gets its own guest. On the `dev` branch only, the Dev button can also make a new guest, switch to an existing player, ban one, or start a new day.

## The editor

One account edits the queue of upcoming words at `/admin`. Set `ADMIN_USERNAME` to your username, register that name, and open `/admin` to claim it. Without `ADMIN_USERNAME`, any registered (not guest) account can claim the seat on a local run, and nobody can in production. Once claimed, the seat is held by that account.

A queued word can carry your drawing. When that day starts, the drawing goes straight into the pile under your name, so nobody has to open the day blind.

## On a site the size of Krillion

Same shape, different furniture.

Krillion's account is how a streak, a wardrobe, and a friends list stay yours. The daily puzzle still works if you're anonymous. The account is why you come back, and why a name can sit on something you made. pictionary.io wants the name on the drawing for the same reason, and so a report has a person on the other end.

What you'd swap when this leaves one laptop:

| Now | Later |
| --- | --- |
| `data/db.json` | Postgres: users, sessions, drawings, ratings, reports, bans |
| Cookie token, hashed in the JSON file | Same cookie idea, session row or Redis, httpOnly, Secure, SameSite |
| Password only | Email magic link or Google/Apple, password as a fallback |
| Ban button on the `dev` branch | Report queue and a ban screen for the editor |
| Guest rename | Keep it. It's the gentlest way to attach a name after the first round |

Don't put the word list or the session secret in the browser. The grid for a picture you're allowed to see is fine. The word stays on the server until the guess is in.

OAuth is optional. A lot of daily games start with email and a cookie and add Google when sign-up friction shows up. Building the user row yourself is the right first version. A hosted auth product (Clerk, Cognito, Auth0) saves the email plumbing and costs a vendor. Nothing here requires one.

Bans need the account. A guest can still be banned by that guest id, but they can just open a private window. That's why a public site eventually ties ratings and reports to a verified account, and why brand-new accounts' Good/Bad votes should count for less. The code already ignores a vote storm. It does not yet down-weight an account that is ten minutes old. That's the next knob, not a different login system.
