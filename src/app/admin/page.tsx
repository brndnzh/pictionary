import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminDesk, ClaimButton } from "@/components/AdminDesk";
import { getQueue } from "@/lib/game";
import { getCurrentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  const queue = user ? await getQueue(user.id) : null;
  if (!queue || (!queue.isAdmin && !queue.canClaim)) notFound();
  return (
    <main className="sheet">
      <h1>Queue</h1>
      {queue.isAdmin ? (
        <p>
          <Link href="/admin/reports">Reports</Link>
        </p>
      ) : null}
      {queue.isAdmin ? (
        <AdminDesk today={queue.today} seeded={queue.seeded} queue={queue.queue} />
      ) : (
        <ClaimButton />
      )}
    </main>
  );
}
