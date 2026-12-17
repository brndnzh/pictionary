import { AdminDesk } from "@/components/AdminDesk";
import { claimAdmin, getQueue } from "@/lib/game";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ claim?: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <main className="sheet">
        <h1>Sign in first.</h1>
      </main>
    );
  }
  const params = await searchParams;
  if (params.claim === "1") {
    try {
      claimAdmin(user.id);
    } catch {
      /* the page below explains a taken seat */
    }
  }
  const queue = getQueue(user.id);
  if (!queue) {
    return (
      <main className="sheet">
        <h1>Sign in first.</h1>
      </main>
    );
  }
  if (!queue.isAdmin) {
    return (
      <main className="sheet">
        <h1>Queue</h1>
        {queue.editorOpen ? (
          <form action="/admin?claim=1">
            <button className="button" type="submit">
              I’ll edit the queue
            </button>
          </form>
        ) : (
          <p>Someone else edits the queue.</p>
        )}
      </main>
    );
  }
  return (
    <main className="sheet">
      <h1>Queue</h1>
      <AdminDesk today={queue.today} seeded={queue.seeded} queue={queue.queue} />
    </main>
  );
}
