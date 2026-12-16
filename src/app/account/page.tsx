import Link from "next/link";
import { AccountActions } from "@/components/AccountActions";
import { getAccount } from "@/lib/game";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <main className="sheet">
        <h1>You’re not signed in.</h1>
        <div className="row-actions">
          <Link className="button" href="/login">
            Log in
          </Link>
          <Link className="button secondary" href="/register">
            Create account
          </Link>
        </div>
      </main>
    );
  }
  const account = getAccount(user.id);
  return (
    <main className="sheet">
      <p className="kicker">{account?.isGuest ? "Guest" : "Account"}</p>
      <h1>{user.username}</h1>
      {account?.isGuest ? (
        <p>
          Drawings under this guest stay anonymous-looking until you <Link href="/register">claim a username</Link>.
        </p>
      ) : (
        <p>Your name is what other players see on a drawing.</p>
      )}
      <AccountActions />
      <h2>Your drawings</h2>
      {account && account.drawings.length > 0 ? (
        <div className="account-grid">
          {account.drawings.map((drawing) => (
            <article key={drawing.id} className="mini">
              <img src={`/api/drawings/${drawing.id}`} alt="Your drawing" />
              <p>{drawing.current ? "Today" : drawing.word ? drawing.word : `No. ${drawing.dayNumber}`}</p>
              <p className="hint">
                {drawing.status === "pool"
                  ? drawing.shownCount === 0
                    ? "No guesses yet"
                    : `${drawing.correctCount} of ${drawing.shownCount}`
                  : drawing.reason}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <p>None yet.</p>
      )}
    </main>
  );
}
