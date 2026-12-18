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
        <h1>Sign in first.</h1>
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
  const account = await getAccount(user.id);
  return (
    <main className="sheet">
      <p className="kicker">{account?.isGuest ? "Guest" : "Account"}</p>
      <h1>{user.username}</h1>
      {account?.isGuest ? (
        <p>
          <Link href="/register">Claim a username</Link>
        </p>
      ) : null}
      {account ? (
        <p className="stat-row">
          <span title="Days in a row played">{account.streak.played}</span>
          <span title="Days in a row guessed right">{account.streak.correct}</span>
        </p>
      ) : null}
      {account?.queueLink ? (
        <p>
          <Link href="/admin">Queue</Link>
          {account.editor ? (
            <>
              {" · "}
              <Link href="/admin/reports">Reports</Link>
            </>
          ) : null}
        </p>
      ) : null}
      <AccountActions />
      <h2>Yours</h2>
      {account && account.drawings.length > 0 ? (
        <div className="account-grid">
          {account.drawings.map((drawing) => (
            <article key={drawing.id} className="mini">
              <img src={`/api/drawings/${drawing.id}`} alt="" />
              <p>
                {drawing.word ?? `No. ${drawing.dayNumber}`}
                {drawing.current ? " · today" : ""}
              </p>
              <p className="stat-row">
                <span title="Guesses that named it">{drawing.percent == null ? "—" : `${drawing.percent}%`}</span>
                <span title="Place among that day's drawings">
                  {drawing.rank == null ? "—" : `#${drawing.rank} of ${drawing.of}`}
                </span>
                <span title="Average time when right">{drawing.seconds == null ? "—" : `${drawing.seconds}s`}</span>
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
